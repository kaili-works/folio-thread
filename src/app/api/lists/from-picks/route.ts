import { withRequestLog } from "@/lib/observability";
import { NextResponse } from "next/server";
import { createServerSupabase } from "@/lib/supabase/server";
import { ApiError, requireUser } from "@/lib/auth";
import { rateLimit } from "@/lib/rate-limit";
import { findWeReadBook } from "@/lib/weread";
import { getRequestLocale } from "@/lib/request-locale";
import { errorResponse } from "@/lib/api-response";
import { tApi } from "@/lib/api-messages";
import { findExampleMap, type ExampleMap } from "@/lib/reading-map/examples";
import type { GeneratedEntryMap } from "@/lib/reading-map/map";
import type { Locale } from "@/i18n/locale";

type Pick = {
  title?: string;
  author?: string;
  titleOriginal?: string;
  reason?: string;
  // 来自哪条路线，仅用于溯源，写书单时不存
  routeKey?: string;
};

type Book = {
  id: string;
  title: string;
  author: string | null;
};

// 忽略空格、标点与书名号，避免同名书因写法不同匹配不上
function titleKey(value: string): string {
  return value
    .trim()
    .toLowerCase()
    .replace(/[《》〈〉「」『』（）()\[\]【】·:：,，.。!！?？'"“”‘’\-—_/\s]/g, "");
}

// 把示例地图按当前语言落成 themes.entry_map 的快照结构
function exampleMapToEntryMap(
  map: ExampleMap,
  locale: Locale,
): GeneratedEntryMap {
  return {
    kind: map.kind,
    kicker: map.kicker[locale],
    overview: map.overview[locale],
    hotQuestions: map.hotQuestions.map((item) => item.label[locale]),
    routes: map.routes.map((route) => ({
      key: route.id,
      label: route.label[locale],
      question: route.question[locale],
      audience: route.audience[locale],
      mustCover: route.mustCover.map((item) => item[locale]),
      slots: route.slots.map((item) => item[locale]),
      books: route.books.map((book, index) => ({
        title: book.title[locale],
        titleOriginal: book.title[locale === "zh" ? "en" : "zh"],
        author: book.author[locale],
        reason: book.reason[locale],
        slot: route.slots[index]?.[locale],
        primary: index,
        covers: [index],
      })),
    })),
  };
}

// 第三步：把用户在阅读地图里勾选的书落成一份书单。
async function handlePOST(request: Request) {
  const supabase = await createServerSupabase();
  try {
    const user = await requireUser();
    if (!rateLimit(`from-picks:${user.id}`, 6, 60_000)) {
      return NextResponse.json(
        { error: tApi(await getRequestLocale(), "生成书单过于频繁，请稍后再试") },
        { status: 429 },
      );
    }

    const body = await request.json().catch(() => ({}));
    const themeId =
      typeof body?.theme_id === "string" ? body.theme_id : undefined;
    const exampleMapId =
      typeof body?.example_map_id === "string"
        ? body.example_map_id
        : undefined;
    if (!themeId && !exampleMapId) throw new ApiError(400, "缺少主题");

    const rawPicks: Pick[] = Array.isArray(body?.picks) ? body.picks : [];
    if (rawPicks.length > 24) throw new ApiError(400, "所选书目过多");
    const seen = new Set<string>();
    const picks = rawPicks
      .map((pick) => ({
        title: (pick?.title ?? "").trim(),
        author: (pick?.author ?? "").trim(),
        titleOriginal: (pick?.titleOriginal ?? "").trim(),
        reason: (pick?.reason ?? "").trim().slice(0, 2000),
      }))
      .filter((pick) => {
        if (!pick.title) return false;
        const key = titleKey(pick.title);
        if (!key || seen.has(key)) return false;
        seen.add(key);
        return true;
      });
    if (picks.length === 0) throw new ApiError(400, "请至少选择一本书");

    const locale = await getRequestLocale();

    let theme: { id: string; name: string; description: string | null };
    if (themeId) {
      const { data } = await supabase
        .from("themes")
        .select("id, name, description")
        .eq("id", themeId)
        .maybeSingle();
      if (!data) throw new ApiError(404, "主题不存在");
      theme = data;
    } else {
      const example = findExampleMap(exampleMapId!);
      if (!example) throw new ApiError(404, "示例地图不存在");
      const { data: created, error: themeErr } = await supabase
        .from("themes")
        .insert({
          user_id: user.id,
          name: example.title[locale],
          description: example.overview[locale],
          daily_budget_minutes: 30,
          daily_budget_weight: 1.0,
          entry_mode: "map",
          entry_map: exampleMapToEntryMap(example, locale),
          entry_route_ids: [],
          map_lang: locale,
        })
        .select("id, name, description")
        .single();
      if (themeErr || !created) {
        throw new ApiError(
          500,
          `创建主题失败：${themeErr?.message ?? "未知错误"}`,
        );
      }
      theme = created;
    }

    // 书库受 RLS 限制，只会返回本人可读的书
    const { data: booksData } = await supabase
      .from("documents")
      .select("id, title, author")
      .order("created_at", { ascending: true });
    const books = (booksData ?? []) as Book[];

    const listId = typeof body?.list_id === "string" ? body.list_id : null;

    let list: any = null;
    let startOrder = 1;
    const existingTitles = new Set<string>();

    if (listId) {
      // 拓展阅读：往已有书单追加，先排除书单里已有的书
      const { data: existing } = await supabase
        .from("reading_lists")
        .select("id, status, theme_id")
        .eq("id", listId)
        .maybeSingle();
      if (!existing) throw new ApiError(404, "书单不存在");
      if (existing.theme_id && existing.theme_id !== theme.id) {
        throw new ApiError(400, "书单与主题不匹配");
      }
      list = existing;

      const { data: existingItems } = await supabase
        .from("list_items")
        .select("order_index, document_id, candidate_metadata")
        .eq("reading_list_id", listId)
        .is("deleted_at", null);
      for (const item of existingItems ?? []) {
        startOrder = Math.max(startOrder, (item.order_index ?? 0) + 1);
        const title =
          (item.document_id
            ? books.find((book) => book.id === item.document_id)?.title
            : (item.candidate_metadata as { title?: string } | null)?.title) ?? "";
        if (title) existingTitles.add(titleKey(title));
      }
    } else {
      const { data: created, error: listErr } = await supabase
        .from("reading_lists")
        .insert({ user_id: user.id, theme_id: theme.id, status: "draft" })
        .select()
        .single();
      if (listErr || !created) {
        throw new ApiError(500, `创建书单失败：${listErr?.message ?? "未知错误"}`);
      }
      list = created;
    }

    const freshPicks = picks.filter(
      (pick) => !existingTitles.has(titleKey(pick.title)),
    );

    const matched = freshPicks.map((pick) => {
      const key = titleKey(pick.title);
      const exact = books.find((book) => titleKey(book.title) === key);
      const loose =
        exact ??
        books.find((book) => {
          const bookKey = titleKey(book.title);
          return bookKey.includes(key) || key.includes(bookKey);
        });
      return { pick, book: loose };
    });

    // 库内没有的书查一次微信读书，命中就带上阅读链接
    const wereadHits = await Promise.all(
      matched.map(({ pick, book }) =>
        book ? Promise.resolve(null) : findWeReadBook(pick.title, pick.author),
      ),
    );

    if (matched.length > 0) {
      const rows = matched.map(({ pick, book }, index) => {
        const base = {
          reading_list_id: list.id,
          order_index: startOrder + index,
          reason: pick.reason,
          lang: locale,
          estimated_minutes: 30,
          source: book ? "library" : "ai_web",
          status: "unread",
        };
        if (book) {
          return {
            ...base,
            document_id: book.id,
            availability: "readable",
          };
        }
        const weread = wereadHits[index];
        return {
          ...base,
          document_id: null,
          availability: "pending_supplement",
          candidate_metadata: {
            title: pick.title,
            author: pick.author,
            ...(pick.titleOriginal ? { titleOriginal: pick.titleOriginal } : {}),
            ...(weread
              ? { weread: { bookId: weread.bookId, readerLink: weread.readerLink } }
              : {}),
          },
        };
      });

      const { error: itemErr } = await supabase.from("list_items").insert(rows);
      if (itemErr) throw new ApiError(500, `写入书单条目失败：${itemErr.message}`);
    }

    const { data: savedItems } = await supabase
      .from("list_items")
      .select(
        "id, order_index, reason, lang, availability, status, locked, document_id, candidate_metadata",
      )
      .eq("reading_list_id", list.id)
      .is("deleted_at", null)
      .order("order_index");

    // list_items 有两个外键指向 documents，直接 embed 会有关系歧义，这里手动拼书名/作者
    const bookById = new Map(books.map((book) => [book.id, book]));
    const items = (savedItems ?? []).map((item: any) => {
      const book = item.document_id ? bookById.get(item.document_id) : null;
      return {
        ...item,
        documents: book ? { title: book.title, author: book.author } : null,
      };
    });

    return NextResponse.json({
      list,
      items,
      appended: matched.length,
      created: !listId,
      source: "map",
      theme: { id: theme.id, name: theme.name, description: theme.description },
    });
  } catch (e) {
    return errorResponse(e);
  }
}

export const POST = withRequestLog("lists/from-picks", handlePOST);
