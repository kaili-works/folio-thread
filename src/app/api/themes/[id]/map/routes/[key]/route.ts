import { NextResponse } from "next/server";
import { createServerSupabase } from "@/lib/supabase/server";
import { ApiError, requireUser } from "@/lib/auth";
import { rateLimit } from "@/lib/rate-limit";
import { getRequestLocale } from "@/lib/request-locale";
import { errorResponse } from "@/lib/api-response";
import { tApi } from "@/lib/api-messages";
import { withRequestLog } from "@/lib/observability";
import type { Locale } from "@/i18n";
import { getMapAiSettings } from "@/lib/reading-map/chat";
import {
  collectExtras,
  generateRouteBooks,
  type GeneratedEntryMap,
  type MapRouteSuggestion,
} from "@/lib/reading-map/map";

type Context = { params: Promise<{ id: string; key: string }> };

// 第二步：给一条路线选 2–3 本书，核对后写回快照。
export const POST = withRequestLog<Context>(
  "theme-map-route",
  async (_request, { params }) => {
  const { id, key } = await params;
  const supabase = await createServerSupabase();
  try {
    const user = await requireUser();
    if (!rateLimit(`theme-map-route:${user.id}`, 8, 60_000)) {
      return NextResponse.json(
        { error: tApi(await getRequestLocale(), "选书过于频繁，请稍后再试") },
        { status: 429 },
      );
    }

    const locale = await getRequestLocale();
    const { data: theme } = await supabase
      .from("themes")
      .select("id, name, description, entry_map, entry_route_ids, map_lang")
      .eq("id", id)
      .maybeSingle();
    if (!theme) throw new ApiError(404, "主题不存在");

    const map = theme.entry_map as GeneratedEntryMap | null;
    const routes: MapRouteSuggestion[] = Array.isArray(map?.routes) ? map.routes : [];
    if (routes.length === 0) throw new ApiError(400, "请先生成阅读地图");

    // 地图快照是单语言的；界面切换语言后需要重新生成，否则书与骨架会混杂
    const mapLang = theme.map_lang;
    if (mapLang && mapLang !== locale) {
      throw new ApiError(409, "阅读地图的语言与当前界面不一致，请重新生成");
    }
    const lang: Locale = mapLang === "en" ? "en" : mapLang === "zh" ? "zh" : locale;

    const index = routes.findIndex((route) => route.key === key);
    if (index < 0) throw new ApiError(404, "路线不存在");

    const { route, books } = await generateRouteBooks(getMapAiSettings(), lang, {
      themeName: theme.name,
      themeDescription: theme.description ?? "",
      skeleton: map as GeneratedEntryMap,
      routeKey: key,
      usedRoutes: routes.filter((_, i) => i !== index),
      candidatePool: Array.isArray(map?.candidatePool) ? map.candidatePool : [],
    });
    if (books.length === 0) {
      throw new ApiError(503, "这条路线的书没凑够，请重试");
    }

    const nextRoutes = routes.map((item, i) =>
      i === index ? { ...item, books } : item,
    );
    const extras = collectExtras(
      Array.isArray(map?.candidatePool) ? map.candidatePool : [],
      nextRoutes,
    );
    const nextMap: GeneratedEntryMap = {
      ...(map as GeneratedEntryMap),
      routes: nextRoutes,
      extras: extras.length > 0 ? extras : undefined,
    };
    const doneIds = Array.from(new Set([...(theme.entry_route_ids ?? []), key]));

    const { error } = await supabase
      .from("themes")
      .update({ entry_map: nextMap, entry_route_ids: doneIds })
      .eq("id", id);
    if (error) throw new ApiError(500, `保存阅读地图失败：${error.message}`);

    return NextResponse.json({
      route: { ...route, books },
      map: nextMap,
      route_ids: doneIds,
    });
  } catch (e) {
    return errorResponse(e);
  }
  },
);
