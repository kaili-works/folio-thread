import { NextResponse } from "next/server";
import { createServerSupabase } from "@/lib/supabase/server";
import { ApiError, requireUser } from "@/lib/auth";
import { rateLimit } from "@/lib/rate-limit";
import { consumeAiQuota } from "@/lib/ai-quota";
import { getRequestLocale } from "@/lib/request-locale";
import { errorResponse } from "@/lib/api-response";
import { tApi } from "@/lib/api-messages";
import { withRequestLog } from "@/lib/observability";
import { getMapAiSettings } from "@/lib/reading-map/chat";
import {
  collectExtras,
  generateCandidatePool,
  generateMapSkeleton,
} from "@/lib/reading-map/map";

type Context = { params: Promise<{ id: string }> };

// 第一步：只生成路线骨架并保存到 themes.entry_map，不选书。
export const POST = withRequestLog<Context>(
  "theme-map",
  async (_request, { params }) => {
  const { id } = await params;
  const supabase = await createServerSupabase();
  try {
    const user = await requireUser();
    if (!rateLimit(`theme-map:${user.id}`, 2, 60_000)) {
      return NextResponse.json(
        { error: tApi(await getRequestLocale(), "生成阅读地图过于频繁，请稍后再试") },
        { status: 429 },
      );
    }

    const { data: theme } = await supabase
      .from("themes")
      .select("id, name, description")
      .eq("id", id)
      .maybeSingle();
    if (!theme) throw new ApiError(404, "主题不存在");

    const locale = await getRequestLocale();

    const quota = await consumeAiQuota(supabase, user.id);
    if (!quota.allowed) {
      return NextResponse.json(
        { error: tApi(locale, "今日 AI 调用已达上限，请明天再试") },
        { status: 429 },
      );
    }

    const map = await generateMapSkeleton(getMapAiSettings(), locale, {
      name: theme.name,
      description: theme.description ?? "",
    });
    // 先建全局候选池，再让各路线从池里分书；池失败不影响骨架保存
    try {
      const pool = await generateCandidatePool(getMapAiSettings(), locale, {
        name: theme.name,
        description: theme.description ?? "",
        skeleton: map,
      });
      if (pool.length > 0) {
        map.candidatePool = pool;
        // 骨架阶段还没有路线选书，先把池中前几本放进「延伸阅读」；
        // 单路线选书后会自动把已被路线选走的书移出。
        const extras = collectExtras(pool, map.routes ?? []);
        if (extras.length > 0) map.extras = extras;
      }
    } catch {
      // 忽略候选池失败，路线仍可按旧逻辑自行选书
    }

    const { error } = await supabase
      .from("themes")
      .update({
        entry_map: map,
        // 选书进度从空开始，单路线接口成功后追加
        entry_route_ids: [],
        map_lang: locale,
      })
      .eq("id", id);
    if (error) throw new ApiError(500, `保存阅读地图失败：${error.message}`);

    return NextResponse.json({ map, map_lang: locale });
  } catch (e) {
    return errorResponse(e);
  }
  },
);
