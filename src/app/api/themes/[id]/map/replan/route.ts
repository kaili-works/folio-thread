import { NextResponse } from "next/server";
import { createServerSupabase } from "@/lib/supabase/server";
import { ApiError, requireUser } from "@/lib/auth";
import { rateLimit } from "@/lib/rate-limit";
import { consumeAiQuota } from "@/lib/ai-quota";
import { getRequestLocale } from "@/lib/request-locale";
import { errorResponse } from "@/lib/api-response";
import { tApi } from "@/lib/api-messages";
import { withRequestLog } from "@/lib/observability";
import type { Locale } from "@/i18n";
import { getMapAiSettings } from "@/lib/reading-map/chat";
import {
  replanCustomRoutes,
  type GeneratedEntryMap,
  type MapRouteSuggestion,
} from "@/lib/reading-map/map";

type Context = { params: Promise<{ id: string }> };

// 二轮定制重规划：第一轮多条路线不足 3 本时，用已选书做种子重设 3 条定制路线。
export const POST = withRequestLog<Context>(
  "theme-map-replan",
  async (_request, { params }) => {
  const { id } = await params;
  const supabase = await createServerSupabase();
  try {
    const user = await requireUser();
    if (!rateLimit(`theme-map-replan:${user.id}`, 3, 60_000)) {
      return NextResponse.json(
        { error: tApi(await getRequestLocale(), "生成阅读地图过于频繁，请稍后再试") },
        { status: 429 },
      );
    }

    const locale = await getRequestLocale();
    const { data: theme } = await supabase
      .from("themes")
      .select("id, name, description, entry_map, map_lang")
      .eq("id", id)
      .maybeSingle();
    if (!theme) throw new ApiError(404, "主题不存在");

    const map = theme.entry_map as GeneratedEntryMap | null;
    const routes: MapRouteSuggestion[] = Array.isArray(map?.routes) ? map.routes : [];
    if (routes.length === 0) throw new ApiError(400, "请先生成阅读地图");

    const mapLang = theme.map_lang;
    if (mapLang && mapLang !== locale) {
      throw new ApiError(409, "阅读地图的语言与当前界面不一致，请重新生成");
    }
    const lang: Locale = mapLang === "en" ? "en" : mapLang === "zh" ? "zh" : locale;

    const quota = await consumeAiQuota(supabase, user.id);
    if (!quota.allowed) {
      return NextResponse.json(
        { error: tApi(locale, "今日 AI 调用已达上限，请明天再试") },
        { status: 429 },
      );
    }

    const nextMap = await replanCustomRoutes(
      getMapAiSettings(),
      lang,
      { name: theme.name, description: theme.description ?? "" },
      map as GeneratedEntryMap,
    );
    const doneIds =
      nextMap.routes
        ?.filter((route) => (route.books ?? []).length >= 2)
        .map((route) => route.key)
        .filter((key): key is string => Boolean(key)) ?? [];

    const { error } = await supabase
      .from("themes")
      .update({ entry_map: nextMap, entry_route_ids: doneIds })
      .eq("id", id);
    if (error) throw new ApiError(500, `保存阅读地图失败：${error.message}`);

    return NextResponse.json({ map: nextMap, route_ids: doneIds });
  } catch (e) {
    return errorResponse(e);
  }
  },
);
