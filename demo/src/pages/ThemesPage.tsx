import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { Icon } from "@/components/Icon";
import { useDemoI18n } from "../i18n";
import {
  appendBooksToTheme,
  entryBooksToItems,
  replaceRouteBooks,
  validateEntryMap,
  type EntryBook,
  type EntryMap,
} from "../lib/entryMap";
import {
  MAP_TEMPLATE_KINDS,
  MAP_TEMPLATES,
  type MapTemplateKind,
} from "../lib/mapTemplates";
import {
  chat,
  generateEntryMap,
  generateRouteShelfPrompt,
  generateThemePrompt,
  hasAiKey,
  keyPointsPrompt,
  loadAiSettings,
  parseJsonReply,
  replaceItemPrompt,
} from "../lib/ai";
import { getTheme, listThemes, type ListItemRow, type ThemeRow } from "../lib/demoApi";
import {
  createThemeWithItems,
  deleteItem,
  deleteTheme,
  listBooks,
  replaceThemeItems,
  setThemeBudget,
  setThemeStatus,
  updateItem,
  type BookMeta,
  type ListItemRecord,
  type ThemeRecord,
} from "../lib/db";

interface ActiveTheme {
  theme: ThemeRow;
  items: ListItemRow[];
}

const localized = (value: string) => ({ zh: value, en: value });
// AI 返回的 mustCover / slots 是单语言字符串；缺失时回落到模板文案
const planList = (
  value: string[] | undefined,
  fallback: { zh: string; en: string }[],
): { zh: string; en: string }[] => {
  const cleaned = (value ?? [])
    .filter((item): item is string => typeof item === "string")
    .map((item) => item.trim())
    .filter(Boolean);
  return cleaned.length > 0 ? cleaned.map(localized).slice(0, 3) : fallback.slice(0, 3);
};
// 生成结果同时带界面书名与原文书名：zh 存中文名、en 存原文名，
// 切换语言展示与上传 EPUB 自动匹配（match.ts 会同时比较 zh/en）都能用。
const bilingualTitle = (
  title: string | undefined,
  original: string | undefined,
  locale: "zh" | "en",
) => {
  const primary = (title ?? "").trim();
  const source = (original ?? "").trim() || primary;
  return locale === "zh"
    ? { zh: primary, en: source }
    : { zh: source, en: primary };
};
const bookTitleKey = (book: { title: { zh: string; en: string } }) =>
  `${book.title.zh}\u0000${book.title.en}`;
const pickedBookKey = (routeId: string, book: EntryBook) =>
  `${routeId}\u0000${bookTitleKey(book)}`;

export default function ThemesPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { locale, t, d } = useDemoI18n();
  const nameRef = useRef<HTMLInputElement>(null);
  // 只接受最后一次地图生成请求的结果
  const mapRequestRef = useRef(0);

  const [themes, setThemes] = useState<ThemeRow[]>([]);
  const [active, setActive] = useState<ActiveTheme | null>(null);
  const [books, setBooks] = useState<BookMeta[]>([]);
  const [loading, setLoading] = useState(true);
  const [reloadKey, setReloadKey] = useState(0);
  const [error, setError] = useState<string | null>(null);

  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [creating, setCreating] = useState(false);
  // 新建主题分三步：主题信息 → 阅读地图 → 生成清单
  const [createStep, setCreateStep] = useState<1 | 2 | 3>(1);
  const [pickedKeys, setPickedKeys] = useState<Set<string>>(new Set());
  // 阅读地图按模板为当前主题现生成，不在示例地图里做匹配
  const [customMap, setCustomMap] = useState<EntryMap | null>(null);
  const [customMapKey, setCustomMapKey] = useState<string | null>(null);
  const [mapBusy, setMapBusy] = useState(false);
  const [mapError, setMapError] = useState<string | null>(null);

  const text = (value: { zh: string; en: string }) => value[locale] || value.zh;
  const kindLabel = (kind: EntryMap["kind"]) => {
    switch (kind) {
      case "field":
        return d.emKindField;
      case "skill":
        return d.emKindSkill;
      case "question":
        return d.emKindQuestion;
      case "history":
        return d.emKindHistory;
      case "resonance":
        return d.emKindResonance;
      case "genre":
        return d.emKindGenre;
      case "custom":
        return d.emKindCustom;
    }
  };
  const createQuery = `${name} ${description}`.trim();
  const activeMap = customMapKey === createQuery ? customMap : null;
  const pickedBooks = activeMap
    ? activeMap.routes.flatMap((route) =>
        route.books
          .filter((book) => pickedKeys.has(pickedBookKey(route.id, book)))
          .map((book) => ({ routeId: route.id, book })),
      )
    : [];
  const themeMap = active?.theme.entry_map ?? null;
  const existingTitles = new Set((active?.items ?? []).map((item) => item.title.trim()));
  const remainingRoutes = themeMap
    ? themeMap.routes
        .map((route) => ({
          route,
          books: route.books.filter(
            (book) => !existingTitles.has((book.title[locale] || book.title.zh).trim()),
          ),
        }))
        .filter(({ books }) => books.length > 0)
    : [];

  // 主题或地图变化后，不沿用上一张地图的路线
  useEffect(() => {
    setPickedKeys(new Set());
  }, [activeMap?.id]);

  const [budgetDraft, setBudgetDraft] = useState("30");
  const [aiBusy, setAiBusy] = useState<string | null>(null);
  const [manageOpen, setManageOpen] = useState(false);
  // 手机端主题选择抽屉
  const [pickerOpen, setPickerOpen] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [confirmItemId, setConfirmItemId] = useState<string | null>(null);
  const [regenerating, setRegenerating] = useState(false);
  const [extending, setExtending] = useState<string | null>(null);
  const [swapping, setSwapping] = useState<string | null>(null);
  const [swappingBook, setSwappingBook] = useState<string | null>(null);
  const [extendPicks, setExtendPicks] = useState<Record<string, Set<string>>>({});

  // 主题轨与书库
  useEffect(() => {
    let alive = true;
    void Promise.all([listThemes(locale), listBooks()]).then(([result, library]) => {
      if (!alive) return;
      setThemes(result.themes);
      setBooks(library);
      if (!id && result.themes[0]) {
        navigate(`/themes/${result.themes[0].id}`, { replace: true });
      }
      if (result.themes.length === 0) setLoading(false);
    });
    return () => {
      alive = false;
    };
  }, [locale, id, reloadKey, navigate]);

  // 当前主题的清单
  useEffect(() => {
    if (!id) {
      setActive(null);
      return;
    }
    let alive = true;
    void getTheme(id, locale).then((result) => {
      if (!alive) return;
      setActive(result);
      setBudgetDraft(String(result?.theme.daily_budget_minutes ?? 30));
      setLoading(false);
    });
    return () => {
      alive = false;
    };
  }, [id, locale, reloadKey]);

  // 切换主题时收起未完成的新建流程，避免把上一步的状态带过去
  useEffect(() => {
    setCreateStep(1);
    setPickedKeys(new Set());
  }, [id]);

  useEffect(() => {
    if (!themeMap || !active) {
      setExtendPicks({});
      return;
    }
    const existing = new Set(active.items.map((item) => item.title.trim()));
    const next: Record<string, Set<string>> = {};
    for (const route of themeMap.routes) {
      const books = route.books.filter(
        (book) => !existing.has((book.title[locale] || book.title.zh).trim()),
      );
      if (books.length > 0) next[route.id] = new Set(books.map(bookTitleKey));
    }
    setExtendPicks(next);
  }, [themeMap, active]);

  const refresh = useCallback(() => {
    setReloadKey((value) => value + 1);
  }, []);

  const generateMap = async () => {
    const requestId = ++mapRequestRef.current;
    const settings = loadAiSettings();
    if (!hasAiKey(settings)) {
      setCustomMap(null);
      setCustomMapKey(null);
      setMapError(d.aiNeedKey);
      return;
    }

    const query = createQuery;
    setMapBusy(true);
    setMapError(null);
    try {
      // 两步生成：先出路线骨架（mustCover / slots），再逐条路线选书
      const parsed = await generateEntryMap(settings, locale, {
        name: name.trim(),
        description: description.trim(),
      });
      if (requestId !== mapRequestRef.current) return;
      const isCustom = parsed.kind === "custom";
      if (
        !isCustom &&
        (!parsed.kind || !MAP_TEMPLATE_KINDS.includes(parsed.kind as MapTemplateKind))
      ) {
        throw new Error("invalid-kind");
      }
      const kind = isCustom ? ("custom" as const) : (parsed.kind as MapTemplateKind);
      let routes: EntryMap["routes"];

      if (kind === "custom") {
        if (
          !Array.isArray(parsed.routes) ||
          parsed.routes.length < 3 ||
          parsed.routes.length > 4
        ) {
          throw new Error("invalid-routes");
        }
        routes = parsed.routes.slice(0, 4).map((route, index) => ({
          id: `custom-route-${index + 1}`,
          label: localized(route?.label?.trim() ?? ""),
          question: localized(route?.question?.trim() ?? ""),
          audience: localized(route?.audience?.trim() ?? ""),
          mustCover: planList(route?.mustCover, []),
          slots: planList(route?.slots, []),
          books: (route?.books ?? []).map((book) => ({
            title: bilingualTitle(book.title, book.titleOriginal, locale),
            author: localized(book.author?.trim() ?? ""),
            reason: localized(book.reason?.trim() ?? ""),
          })),
        }));
      } else {
        const template = MAP_TEMPLATES[kind];
        // 允许 3–4 条：某条路线凑不满书时会被跳过
        if (
          !Array.isArray(parsed.routes) ||
          parsed.routes.length < 3 ||
          parsed.routes.length > 4
        ) {
          throw new Error("invalid-routes");
        }
        const templateByKey = new Map(template.routes.map((item) => [item.key, item] as const));
        const usedKeys = new Set<string>();
        const mapped: EntryMap["routes"] = [];
        parsed.routes.forEach((route, index) => {
          const templateRoute =
            (route.key ? templateByKey.get(route.key) : undefined) ?? template.routes[index];
          if (!templateRoute || usedKeys.has(templateRoute.key)) return;
          usedKeys.add(templateRoute.key);
          mapped.push({
            id: `generated-route-${templateRoute.key}`,
            label: templateRoute.label,
            question: localized(route?.question?.trim() ?? ""),
            audience: localized(route?.audience?.trim() ?? ""),
            mustCover: planList(route?.mustCover, templateRoute.mustCover),
            slots: planList(route?.slots, templateRoute.slots),
            books: (route?.books ?? []).map((book) => ({
              title: bilingualTitle(book.title, book.titleOriginal, locale),
              author: localized(book.author?.trim() ?? ""),
              reason: localized(book.reason?.trim() ?? ""),
            })),
          });
        });
        if (mapped.length < 3) throw new Error("invalid-routes");
        routes = mapped;
      }
      const custom: EntryMap = {
        id: `generated-${Date.now()}`,
        kind,
        title: localized(name.trim()),
        kicker: localized(
          parsed.kicker?.trim() ||
            `${kindLabel(kind)} · ${name.trim()}`,
        ),
        overview: localized(parsed.overview?.trim() ?? ""),
        hotQuestions: (parsed.hotQuestions ?? [])
          .filter((question) => question?.trim())
          .slice(0, 3)
          .map((question, index) => ({
            id: `generated-question-${index + 1}`,
            label: localized(question.trim()),
          })),
        routes,
      };

      const issues = validateEntryMap(custom);
      if (issues.length > 0) throw new Error("invalid-map");

      setCustomMap(custom);
      setCustomMapKey(query);
      setPickedKeys(new Set());
    } catch {
      if (requestId !== mapRequestRef.current) return;
      setCustomMap(null);
      setCustomMapKey(null);
      setMapError(d.createMapFailed);
    } finally {
      if (requestId === mapRequestRef.current) setMapBusy(false);
    }
  };

  const startCreate = (event: FormEvent) => {
    event.preventDefault();
    if (!name.trim()) return;
    setError(null);
    setPickedKeys(new Set());
    setCustomMap(null);
    setCustomMapKey(null);
    setMapError(null);
    setCreateStep(2);
    void generateMap();
  };

  const createTheme = async () => {
    if (!name.trim()) {
      setCreateStep(1);
      return;
    }
    if (pickedBooks.length === 0) {
      setError(d.createPickFirst);
      return;
    }

    setError(null);
    setCreating(true);
    try {
      const themeId = crypto.randomUUID();
      const routeIds = Array.from(new Set(pickedBooks.map((pick) => pick.routeId)));
      const theme: ThemeRecord = {
        id: themeId,
        domain: "other",
        daily_budget_minutes: 30,
        status: "active",
        name: { zh: name.trim(), en: name.trim() },
        description: { zh: description.trim(), en: description.trim() },
        entry_map: activeMap ?? undefined,
        entry_route_ids: routeIds,
      };

      await createThemeWithItems(
        theme,
        entryBooksToItems(themeId, pickedBooks.map((pick) => pick.book), 0, locale),
      );
      setName("");
      setDescription("");
      setError(null);
      setCreateStep(1);
      setPickedKeys(new Set());
      setLoading(false);
      navigate(`/themes/${themeId}`);
      refresh();
    } catch {
      setError(d.errGeneric);
    } finally {
      setCreating(false);
    }
  };

  const bind = async (itemId: string, documentId: string) => {
    await updateItem(itemId, { document_id: documentId || null });
    refresh();
  };

  const saveBudget = async () => {
    if (!active) return;
    const minutes = Math.min(180, Math.max(5, Number(budgetDraft) || 30));
    await setThemeBudget(active.theme.id, minutes);
    refresh();
  };

  const togglePriority = async () => {
    if (!active) return;
    await setThemeStatus(
      active.theme.id,
      active.theme.status === "priority" ? "active" : "priority",
    );
    refresh();
  };

  const toggleShelve = async () => {
    if (!active) return;
    await setThemeStatus(
      active.theme.id,
      active.theme.status === "shelved" ? "active" : "shelved",
    );
    refresh();
  };

  const requestDelete = async () => {
    if (!active) return;
    if (confirmDeleteId !== active.theme.id) {
      setConfirmDeleteId(active.theme.id);
      return;
    }
    setConfirmDeleteId(null);
    await deleteTheme(active.theme.id);
    navigate("/themes");
    refresh();
  };

  const toggleLock = async (item: ListItemRow) => {
    await updateItem(item.id, { locked: !item.locked });
    refresh();
  };

  const requestDeleteItem = async (item: ListItemRow) => {
    if (item.locked) return;
    if (confirmItemId !== item.id) {
      setConfirmItemId(item.id);
      return;
    }
    setConfirmItemId(null);
    await deleteItem(item.id);
    refresh();
  };

  const extendList = async (routeId: string, books: EntryBook[]) => {
    if (!active || books.length === 0) return;
    setExtending(routeId);
    try {
      await appendBooksToTheme(active.theme.id, books, locale);
      refresh();
    } catch {
      setError(d.errGeneric);
    } finally {
      setExtending(null);
    }
  };

  // 换新时把路线契约完整传给模型：优先用快照里的 mustCover / slots，
  // 旧地图没有这两个字段时按路线 id 回查模板。
  const routePlan = (map: EntryMap, route: EntryMap["routes"][number]) => {
    const templateRoute =
      map.kind !== "custom"
        ? MAP_TEMPLATES[map.kind].routes.find(
            (item) => `generated-route-${item.key}` === route.id,
          )
        : undefined;
    const mustCover = (route.mustCover ?? []).map((item) => text(item));
    const slots = (route.slots ?? []).map((item) => text(item));
    return {
      label: text(route.label),
      question: text(route.question),
      audience: text(route.audience),
      mustCover:
        mustCover.length > 0
          ? mustCover
          : (templateRoute?.mustCover ?? []).map((item) => text(item)),
      slots:
        slots.length > 0 ? slots : (templateRoute?.slots ?? []).map((item) => text(item)),
    };
  };

  // 地图第二步：只换一本书，其余书目与勾选保持不变
  const swapCreateBook = async (routeId: string, bookIndex: number) => {
    if (!activeMap) return;
    const settings = loadAiSettings();
    if (!hasAiKey(settings)) {
      setError(d.aiNeedKey);
      return;
    }
    const route = activeMap.routes.find((item) => item.id === routeId);
    if (!route) return;

    const exclude = new Set<string>();
    for (const item of activeMap.routes) {
      for (const book of item.books) exclude.add(text(book.title));
    }

    setError(null);
    setSwappingBook(`${routeId}:${bookIndex}`);
    try {
      const raw = await chat(
        settings,
        generateRouteShelfPrompt(locale, {
          themeName: name.trim(),
          themeOverview: text(activeMap.overview),
          route: {
            label: text(route.label),
            question: text(route.question),
            audience: text(route.audience),
            mustCover: (route.mustCover ?? []).map((item) => text(item)),
            slots: (route.slots ?? []).map((item) => text(item)),
          },
          exclude: Array.from(exclude),
        }),
      );
      const parsed = parseJsonReply<{
        books?: { title?: string; titleOriginal?: string; author?: string; reason?: string }[];
      }>(raw);
      const replacement = (parsed.books ?? []).find((book) => {
        const title = (book.title ?? "").trim();
        return Boolean(title && book.reason && !exclude.has(title));
      });
      if (!replacement?.title || !replacement.reason) throw new Error("empty");
      const reason = replacement.reason.trim();
      setCustomMap({
        ...activeMap,
        routes: activeMap.routes.map((item) =>
          item.id === routeId
            ? {
                ...item,
                books: item.books.map((book, index) =>
                  index === bookIndex
                    ? {
                        title: bilingualTitle(replacement.title, replacement.titleOriginal, locale),
                        author: localized(replacement.author?.trim() ?? ""),
                        reason: localized(reason),
                      }
                    : book,
                ),
              }
            : item,
        ),
      });
    } catch {
      setError(d.aiError);
    } finally {
      setSwappingBook(null);
    }
  };

  // 换新：让模型给某条路线重新出 3 本没出现过的书，
  // 只替换这条路线在地图快照里的候选书，不影响已加入清单的书。
  const swapRouteBooks = async (routeId: string) => {
    const map = active?.theme.entry_map;
    if (!active || !map) return;
    const settings = loadAiSettings();
    if (!hasAiKey(settings)) {
      setError(d.aiNeedKey);
      return;
    }
    const route = map.routes.find((item) => item.id === routeId);
    if (!route) return;

    const exclude = new Set<string>();
    for (const item of map.routes) {
      for (const book of item.books) exclude.add(book.title[locale] || book.title.zh);
    }
    for (const item of active.items) exclude.add(item.title.trim());

    setError(null);
    setSwapping(routeId);
    try {
      const raw = await chat(
        settings,
        generateRouteShelfPrompt(locale, {
          themeName: active.theme.name,
          themeOverview: text(map.overview),
          route: routePlan(map, route),
          exclude: Array.from(exclude),
        }),
      );
      const parsed = parseJsonReply<{
        books?: { title?: string; titleOriginal?: string; author?: string; reason?: string }[];
      }>(raw);
      const seen = new Set<string>();
      const books: EntryBook[] = [];
      for (const book of parsed.books ?? []) {
        const title = book.title?.trim();
        const reason = book.reason?.trim();
        if (!title || !reason || exclude.has(title) || seen.has(title)) continue;
        seen.add(title);
        books.push({
          title: bilingualTitle(title, book.titleOriginal, locale),
          author: localized(book.author?.trim() ?? ""),
          reason: localized(reason),
        });
        if (books.length === 3) break;
      }
      if (books.length < 3) throw new Error("not-enough-books");
      await replaceRouteBooks(active.theme.id, routeId, books);
      refresh();
    } catch {
      setError(d.errGeneric);
    } finally {
      setSwapping(null);
    }
  };

  const regenerateList = async () => {
    if (!active) return;
    const settings = loadAiSettings();
    if (!hasAiKey(settings)) {
      setError(d.aiNeedKey);
      return;
    }
    setError(null);
    setRegenerating(true);
    try {
      const raw = await chat(
        settings,
        generateThemePrompt(locale, {
          name: active.theme.name,
          description: active.theme.description,
        }),
      );
      const parsed = parseJsonReply<{
        books?: { title?: string; titleOriginal?: string; author?: string; reason?: string }[];
      }>(raw);
      const generated = (parsed.books ?? []).filter((book) => book.title && book.reason);
      if (generated.length === 0) throw new Error("empty");

      // 同名书保留原来的 EPUB 绑定；锁定的书原位保留，不参与替换
      const bindings = new Map(
        active.items.map((item) => [item.title, item.document_id] as const),
      );
      const lockedItems = active.items.filter((item) => item.locked);
      const lockedTitles = new Set(lockedItems.map((item) => item.title));
      const pool = generated.filter((book) => !lockedTitles.has(book.title ?? ""));

      const makeItem = (book: (typeof pool)[number]): ListItemRecord => ({
        id: `${active.theme.id}:${crypto.randomUUID()}`,
        theme_id: active.theme.id,
        order_index: 0,
        title: bilingualTitle(book.title, book.titleOriginal, locale),
        author: { zh: book.author ?? "", en: book.author ?? "" },
        reason: { zh: book.reason ?? "", en: book.reason ?? "" },
        lang: locale,
        status: "unread",
        planned_minutes: 20,
        document_id: bindings.get(book.title ?? "") ?? null,
      });

      const next: ListItemRecord[] = [];
      let poolIndex = 0;
      for (const old of active.items) {
        if (old.locked) {
          next.push({
            id: old.id,
            theme_id: old.theme_id,
            order_index: next.length,
            title: { zh: old.title, en: old.title },
            author: { zh: old.author, en: old.author },
            reason: { zh: old.reason, en: old.reason },
            lang: old.lang,
            status: old.status,
            planned_minutes: old.planned_minutes,
            document_id: old.document_id,
            key_points: old.key_points,
            locked: true,
          });
          continue;
        }
        if (poolIndex < pool.length) {
          next.push({ ...makeItem(pool[poolIndex]), order_index: next.length });
          poolIndex += 1;
        }
      }
      while (poolIndex < pool.length) {
        next.push({ ...makeItem(pool[poolIndex]), order_index: next.length });
        poolIndex += 1;
      }

      await replaceThemeItems(active.theme.id, next);
      refresh();
    } catch {
      setError(d.aiError);
    } finally {
      setRegenerating(false);
    }
  };

  const replaceBook = async (item: ListItemRow) => {
    if (!active) return;
    const settings = loadAiSettings();
    if (!hasAiKey(settings)) {
      setError(d.aiNeedKey);
      return;
    }
    setError(null);
    setAiBusy(item.id);
    try {
      const raw = await chat(
        settings,
        replaceItemPrompt(locale, {
          themeName: active.theme.name,
          themeDescription: active.theme.description,
          books: active.items.map((row) => ({ title: row.title, author: row.author })),
          index: item.order_index,
        }),
      );
      const result = parseJsonReply<{
        title?: string;
        titleOriginal?: string;
        author?: string;
        reason?: string;
      }>(raw);
      if (!result.title || !result.reason) throw new Error("bad-json");
      await updateItem(item.id, {
        title: bilingualTitle(result.title, result.titleOriginal, locale),
        author: { zh: result.author ?? "", en: result.author ?? "" },
        reason: { zh: result.reason, en: result.reason },
        document_id: null,
      });
      refresh();
    } catch {
      setError(d.aiError);
    } finally {
      setAiBusy(null);
    }
  };

  const generatePoints = async (item: ListItemRow) => {
    if (!active) return;
    const settings = loadAiSettings();
    if (!hasAiKey(settings)) {
      setError(d.aiNeedKey);
      return;
    }
    setError(null);
    setAiBusy(item.id);
    try {
      const raw = await chat(
        settings,
        keyPointsPrompt(locale, {
          themeName: active.theme.name,
          title: item.title,
          author: item.author,
          reason: item.reason,
        }),
      );
      const result = parseJsonReply<{ points?: string[] }>(raw);
      const points = (result.points ?? [])
        .map((point) => point.trim())
        .filter(Boolean)
        .slice(0, 3);
      if (points.length === 0) throw new Error("bad-json");

      const existing = item.key_points ?? { zh: [], en: [] };
      const nextPoints =
        locale === "zh" ? { ...existing, zh: points } : { ...existing, en: points };
      await updateItem(item.id, { key_points: nextPoints });
      refresh();
    } catch {
      setError(d.aiError);
    } finally {
      setAiBusy(null);
    }
  };

  return (
    <div className="container app-main themes-page">
      <div className="page-head">
        <span className="kicker">{t.themesKicker}</span>
        <h1>{t.themesTitle}</h1>
      </div>

      <form className="theme-create" onSubmit={startCreate}>
        <ol className="create-progress">
          {[
            { step: 1, label: d.createStepTheme },
            { step: 2, label: d.createStepPath },
            { step: 3, label: d.createStepGenerate },
          ].map((item) => (
            <li
              key={item.step}
              className={
                createStep === item.step ? "on" : createStep > item.step ? "done" : ""
              }
            >
              <span className="num">{String(item.step).padStart(2, "0")}</span>
              {item.label}
            </li>
          ))}
        </ol>

        {createStep === 1 && (
          <>
            <div className="theme-create-grid">
              <label className="theme-create-field">
                <span>{d.createNameLabel}</span>
                <input
                  ref={nameRef}
                  type="text"
                  value={name}
                  onChange={(event) => setName(event.target.value)}
                  placeholder={d.createNamePlaceholder}
                  required
                />
              </label>
              <label className="theme-create-field">
                <span>{d.createDescLabel}</span>
                <input
                  type="text"
                  value={description}
                  onChange={(event) => setDescription(event.target.value)}
                  placeholder={d.createDescPlaceholder}
                />
              </label>
            </div>
            <p className="theme-create-help">{d.createHelp}</p>
            <div className="theme-create-acts">
              <button type="submit" className="btn-sm">
                {d.createNextPath}
              </button>
              <Link to="/settings" className="btn-ghost btn-sm">
                {d.aiSettings}
              </Link>
            </div>
          </>
        )}

        {createStep === 2 && (
          <div className="create-step">
            <div className="create-step-head">
              <h2>{d.createPathTitle}</h2>
            </div>

            {activeMap ? (
              <div className="create-path">
                <p className="create-path-matched">
                  <span className="chip">{kindLabel(activeMap.kind)}</span>
                  {d.createMapGenerated(text(activeMap.title))}
                </p>
                <p className="create-path-overview">{text(activeMap.overview)}</p>

                {activeMap.hotQuestions.length > 0 && (
                  <div className="em-tensions">
                    <span className="em-side-label">{d.emTensionsLabel}</span>
                    <ul>
                      {activeMap.hotQuestions.map((question) => (
                        <li key={question.id}>{text(question.label)}</li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>
            ) : (
              <div className="create-map-status" aria-live="polite">
                <p>{mapBusy ? d.createMapGenerating : mapError || d.createMapFailed}</p>
                {!mapBusy && (
                  <div className="theme-create-acts">
                    <button
                      type="button"
                      className="btn-sm"
                      onClick={() => void generateMap()}
                    >
                      {d.createMapRetry}
                    </button>
                    <Link to="/settings" className="btn-ghost btn-sm">
                      {d.aiSettings}
                    </Link>
                  </div>
                )}
              </div>
            )}

            {activeMap && (
              <div className="create-book-grid">
                {activeMap.routes.map((route) => (
                  <section className="create-book-route" key={route.id}>
                    <h3>{text(route.label)}</h3>
                    <p className="create-book-question">{text(route.question)}</p>
                    {(route.mustCover?.length ?? 0) > 0 && (
                      <div className="create-book-concepts">
                        {route.mustCover?.map((item) => (
                          <span className="chip" key={text(item)}>
                            {text(item)}
                          </span>
                        ))}
                      </div>
                    )}
                    <div className="create-book-list">
                      {route.books.map((book, bookIndex) => {
                        const key = pickedBookKey(route.id, book);
                        const checked = pickedKeys.has(key);
                        const swappingThis = swappingBook === `${route.id}:${bookIndex}`;
                        return (
                          <label
                            className={`create-book${checked ? " picked" : ""}`}
                            key={key}
                          >
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={() => {
                                setPickedKeys((prev) => {
                                  const next = new Set(prev);
                                  if (next.has(key)) next.delete(key);
                                  else next.add(key);
                                  return next;
                                });
                              }}
                            />
                            <span>
                              <strong>{text(book.title)}</strong>
                              <small>{text(book.author)}</small>
                            </span>
                            <button
                              type="button"
                              className="create-book-swap"
                              disabled={swappingThis}
                              onClick={(event) => {
                                event.preventDefault();
                                event.stopPropagation();
                                void swapCreateBook(route.id, bookIndex);
                              }}
                            >
                              {swappingThis ? d.swappingBook : d.swapBook}
                            </button>
                          </label>
                        );
                      })}
                    </div>
                  </section>
                ))}
              </div>
            )}

            <p className="create-path-hint">
              {d.createPathHint(activeMap?.routes.length ?? 0)}
              {pickedBooks.length > 0 && (
                <span className="create-picked-count">
                  {d.createPickedCount(pickedBooks.length)}
                </span>
              )}
            </p>

            <div className="theme-create-acts">
              <button
                type="button"
                className="btn-sm"
                disabled={pickedBooks.length === 0}
                onClick={() => setCreateStep(3)}
              >
                {d.createNextGenerate}
              </button>
              <button
                type="button"
                className="btn-quiet btn-sm"
                onClick={() => setCreateStep(1)}
              >
                {d.createBack}
              </button>
            </div>
          </div>
        )}

        {createStep === 3 && (
          <div className="create-step">
            <div className="create-step-head">
              <span className="kicker">{d.createStepGenerate}</span>
              <h2>{d.createGenerateTitle}</h2>
            </div>

            <dl className="create-summary">
              <div>
                <dt>{d.createNameLabel}</dt>
                <dd>{name}</dd>
              </div>
              {description.trim() && (
                <div>
                  <dt>{d.createDescLabel}</dt>
                  <dd>{description}</dd>
                </div>
              )}
              <div>
                <dt>{d.createPathLabel}</dt>
                <dd>{activeMap ? text(activeMap.title) : "—"}</dd>
              </div>
              <div>
                <dt>{d.createBooksLabel}</dt>
                <dd>
                  {d.createPickedCount(pickedBooks.length)}
                  <ul className="create-picked-list">
                    {pickedBooks.map(({ routeId, book }) => {
                      const route = activeMap?.routes.find((item) => item.id === routeId);
                      return (
                        <li key={pickedBookKey(routeId, book)}>
                          《{text(book.title)}》
                          {route ? ` · ${text(route.label)}` : ""}
                        </li>
                      );
                    })}
                  </ul>
                </dd>
              </div>
            </dl>

            <div className="theme-create-acts">
              <button
                type="button"
                className="btn-sm"
                disabled={creating || pickedBooks.length === 0}
                onClick={() => void createTheme()}
              >
                {creating ? d.emSaving : d.createGenerate}
              </button>
              <button
                type="button"
                className="btn-ghost btn-sm"
                onClick={() => setCreateStep(2)}
              >
                {d.createBack}
              </button>
            </div>
          </div>
        )}
      </form>

      {error && (
        <p className="demo-error">
          {error} ·{" "}
          <Link to="/settings" className="demo-text-link">
            {d.aiSettings}
          </Link>
        </p>
      )}

      {/* 手机端：主题收成一行入口，点开用底部抽屉切换 */}
      {themes.length > 0 && (
        <>
          <button
            type="button"
            className="theme-select-bar"
            onClick={() => setPickerOpen(true)}
            aria-haspopup="dialog"
            aria-expanded={pickerOpen}
          >
            <span className="ls">
              <span className="kicker">{d.myThemes(themes.length)}</span>
              <span className="name">
                {active?.theme.name ?? d.myThemes(themes.length)}
              </span>
              {active && (
                <span className="budget">
                  {active.theme.daily_budget_minutes} {d.unitMinutes}
                </span>
              )}
            </span>
            <span className="chev" aria-hidden="true">
              <svg
                width="12"
                height="12"
                viewBox="0 0 10 10"
                fill="none"
                stroke="currentColor"
                strokeWidth={1.8}
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <path d="M2 4 L5 7 L8 4" />
              </svg>
            </span>
          </button>

          {pickerOpen && (
            <div
              className="theme-picker"
              role="dialog"
              aria-modal="true"
              aria-label={d.myThemes(themes.length)}
              onClick={() => setPickerOpen(false)}
            >
              <div className="theme-sheet" onClick={(event) => event.stopPropagation()}>
                <div className="theme-sheet-grab" aria-hidden="true" />
                <div className="theme-sheet-head">
                  <b>{d.myThemes(themes.length)}</b>
                </div>
                {themes.map((theme) => {
                  const isActive = theme.id === id;
                  return (
                    <div
                      key={theme.id}
                      className={`picker-item${isActive ? " on" : ""}${
                        theme.status === "shelved" ? " shelved" : ""
                      }`}
                    >
                      <button
                        type="button"
                        className="picker-main"
                        onClick={() => {
                          navigate(`/themes/${theme.id}`);
                          setPickerOpen(false);
                        }}
                      >
                        <span className="txt">
                          <span className="nm">
                            {theme.name}
                            {theme.status === "priority" && (
                              <span className="chip solid">{d.priority}</span>
                            )}
                            {theme.status === "shelved" && (
                              <span className="chip">{d.shelve}</span>
                            )}
                          </span>
                          <span className="sub">
                            {d.railMeta(
                              theme.book_count,
                              theme.done_count,
                              theme.daily_budget_minutes,
                            )}
                          </span>
                        </span>
                        <span className="check" aria-hidden="true">
                          {isActive ? "✓" : ""}
                        </span>
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </>
      )}

      {loading && themes.length === 0 ? (
        <div className="page-loading">{t.loadingThemes}</div>
      ) : themes.length === 0 ? (
        <div className="theme-empty">
          <span className="kicker">{d.themesEmptyTitle}</span>
          <p className="muted">{d.themesEmptyBody}</p>
        </div>
      ) : (
        <div className="themes">
          <aside className="rail">
            <div className="rail-head">
              <span className="kicker">{d.myThemes(themes.length)}</span>
              {active && (
                <button
                  type="button"
                  className="rail-manage"
                  onClick={() => setManageOpen((open) => !open)}
                >
                  {manageOpen ? d.manageClose : d.manage}
                </button>
              )}
            </div>
            {themes.map((theme) => {
              const isActive = theme.id === id;
              const pct =
                theme.book_count > 0
                  ? Math.round((theme.done_count / theme.book_count) * 100)
                  : 0;
              return (
                <div
                  key={theme.id}
                  className={`rail-item${isActive ? " active" : ""}${
                    theme.status === "shelved" ? " shelved" : ""
                  }`}
                >
                  <button
                    type="button"
                    className="pick"
                    onClick={() => navigate(`/themes/${theme.id}`)}
                  >
                    <span className="t">
                      {theme.name}
                      {theme.status === "priority" && (
                        <span className="chip solid">{d.priority}</span>
                      )}
                      {theme.status === "shelved" && (
                        <span className="chip">{d.shelve}</span>
                      )}
                    </span>
                    <span className="meta">
                      {d.railMeta(
                        theme.book_count,
                        theme.done_count,
                        theme.daily_budget_minutes,
                      )}
                    </span>
                    {theme.book_count > 0 && (
                      <span className="rail-track">
                        <i style={{ width: `${pct}%` }} />
                      </span>
                    )}
                  </button>
                  {isActive && manageOpen && (
                    <div className="acts">
                      <button
                        type="button"
                        className={`item-act${theme.status === "priority" ? " on" : ""}`}
                        title={
                          theme.status === "priority" ? d.unsetPriority : d.setPriority
                        }
                        aria-label={
                          theme.status === "priority" ? d.unsetPriority : d.setPriority
                        }
                        aria-pressed={theme.status === "priority"}
                        onClick={() => void togglePriority()}
                      >
                        <Icon name="pin" />
                      </button>
                      <button
                        type="button"
                        className="item-act"
                        title={theme.status === "shelved" ? d.restore : d.shelve}
                        aria-label={theme.status === "shelved" ? d.restore : d.shelve}
                        aria-pressed={theme.status === "shelved"}
                        onClick={() => void toggleShelve()}
                      >
                        <Icon name={theme.status === "shelved" ? "restore" : "shelve"} />
                      </button>
                      <button
                        type="button"
                        className={`item-act danger${
                          confirmDeleteId === theme.id ? " confirming" : ""
                        }`}
                        title={
                          confirmDeleteId === theme.id
                            ? d.confirmDeleteTheme
                            : d.deleteTheme
                        }
                        aria-label={
                          confirmDeleteId === theme.id
                            ? d.confirmDeleteTheme
                            : d.deleteTheme
                        }
                        onClick={() => void requestDelete()}
                      >
                        <Icon name="trash" />
                      </button>
                    </div>
                  )}
                </div>
              );
            })}
            <div className="rail-new">
              <button
                type="button"
                onClick={() => {
                  setCreateStep(1);
                  nameRef.current?.focus();
                }}
              >
                ＋ {d.createNameLabel}
              </button>
            </div>
          </aside>

          {active ? (
            <section className="sheet">
              <div className="sheet-head">
                <div style={{ minWidth: 0 }}>
                  <span className="kicker">{d.currentList}</span>
                  <h2>{active.theme.name}</h2>
                  {active.theme.description && <p className="sub">{active.theme.description}</p>}
                </div>
                <div className="sheet-acts">
                  <button
                    type="button"
                    className="btn-line btn-sm"
                    onClick={() => void regenerateList()}
                    disabled={regenerating}
                  >
                    {regenerating ? d.regenerating : d.regenerate}
                  </button>
                </div>
              </div>

              <div className="sheet-stats">
                <div className="cell">
                  <div className="k">{d.statList}</div>
                  <div className="v">{d.bookCount(active.items.length)}</div>
                </div>
                <div className="cell">
                  <div className="k">{d.statUploaded}</div>
                  <div className="v">{d.bookCount(active.theme.done_count)}</div>
                </div>
                <div className="cell">
                  <div className="k">{d.statPending}</div>
                  <div className="v">
                    {d.bookCount(active.items.length - active.theme.done_count)}
                  </div>
                </div>
                <div className="cell cell-budget">
                  <div className="k">{d.statBudget}</div>
                  <div className="v budget">
                    <input
                      type="number"
                      min={5}
                      max={180}
                      value={budgetDraft}
                      aria-label={d.statBudget}
                      onChange={(event) => setBudgetDraft(event.target.value)}
                    />
                    <small>{d.unitMinutes}</small>
                    <button type="button" className="btn-quiet btn-xs" onClick={() => void saveBudget()}>
                      {d.save}
                    </button>
                  </div>
                </div>
              </div>

              <p className="sheet-rule muted">{d.todayPackRule}</p>

              <div className="toolbar">
                <span className="hint">{d.readingPath}</span>
              </div>

              <div className="path">
                {active.items.map((item, index) => (
                  <div
                    key={item.id}
                    className={`node${item.document_id ? "" : " pending"}`}
                  >
                    <span className="dot" aria-hidden="true" />
                    <div className="node-head">
                      <span className="node-idx">{String(index + 1).padStart(2, "0")}</span>
                      <h3 className="node-title">
                        {item.document_id ? (
                          <Link to={`/read/${item.document_id}?from=theme`}>{item.title}</Link>
                        ) : (
                          item.title
                        )}
                      </h3>
                      <span className="node-end">
                        {item.locked && <span className="chip">{d.locked}</span>}
                        {item.document_id ? (
                          <span className="chip ok">{d.uploaded}</span>
                        ) : (
                          <span className="chip">{d.needsEpub}</span>
                        )}
                      </span>
                    </div>
                    <p className="node-meta">{item.author}</p>
                    <p className="node-meta demo-node-reason">{item.reason}</p>
                    <div className="node-chips">
                      {(item.key_points?.[locale] ?? []).length > 0 ? (
                        (item.key_points?.[locale] ?? []).map((point) => (
                          <span className="chip" key={point}>
                            {point}
                          </span>
                        ))
                      ) : (
                        <span className="chip dash">{d.pointsPending}</span>
                      )}
                    </div>
                    <div className="node-foot">
                      <label className="demo-bind-inline">
                        <span>{d.bindLabel}</span>
                        <select
                          value={item.document_id ?? ""}
                          onChange={(event) => void bind(item.id, event.target.value)}
                        >
                          <option value="">{d.unbound}</option>
                          {books.map((book) => (
                            <option key={book.id} value={book.id}>
                              {book.title}
                            </option>
                          ))}
                        </select>
                      </label>
                      {item.document_id ? (
                        <Link className="link" to={`/read/${item.document_id}?from=theme`}>
                          {d.startReading} →
                        </Link>
                      ) : (
                        <Link className="link quiet" to="/library">
                          {d.goLibrary}
                        </Link>
                      )}
                    </div>
                    <div className="manage-row">
                      <button
                        type="button"
                        className="item-act"
                        title={d.replaceItem}
                        aria-label={d.replaceItem}
                        disabled={aiBusy !== null || item.locked}
                        onClick={() => void replaceBook(item)}
                      >
                        <Icon name="swap" />
                      </button>
                      <button
                        type="button"
                        className="item-act"
                        title={d.genPoints}
                        aria-label={d.genPoints}
                        disabled={aiBusy !== null}
                        onClick={() => void generatePoints(item)}
                      >
                        <Icon name="plus" />
                      </button>
                      <button
                        type="button"
                        className={`item-act${item.locked ? " on" : ""}`}
                        title={item.locked ? d.unlock : d.lock}
                        aria-label={item.locked ? d.unlock : d.lock}
                        aria-pressed={Boolean(item.locked)}
                        onClick={() => void toggleLock(item)}
                      >
                        <Icon name="lock" />
                      </button>
                      <button
                        type="button"
                        className={`item-act danger${
                          confirmItemId === item.id ? " confirming" : ""
                        }`}
                        title={
                          item.locked
                            ? d.locked
                            : confirmItemId === item.id
                              ? d.confirmDeleteItem
                              : d.deleteItem
                        }
                        aria-label={
                          confirmItemId === item.id ? d.confirmDeleteItem : d.deleteItem
                        }
                        disabled={item.locked}
                        onClick={() => void requestDeleteItem(item)}
                      >
                        <Icon name="trash" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
              {themeMap && remainingRoutes.length > 0 && (
                <div className="sheet-extend">
                  <div className="sheet-extend-head">
                    <span className="kicker">{d.extendKicker}</span>
                    <h3>{d.extendTitle}</h3>
                    <p className="sub">{d.extendBody}</p>
                  </div>
                  <div className="extend-grid">
                    {remainingRoutes.map(({ route, books }) => {
                      const picked = books.filter((book) =>
                        extendPicks[route.id]?.has(bookTitleKey(book)),
                      );
                      return (
                        <div className="extend-card" key={route.id}>
                          <h4>{text(route.label)}</h4>
                          <p>{text(route.question)}</p>
                          <div className="extend-books">
                            {books.map((book) => {
                              const key = bookTitleKey(book);
                              return (
                                <label className="extend-book" key={key}>
                                  <input
                                    type="checkbox"
                                    checked={extendPicks[route.id]?.has(key) ?? false}
                                    onChange={() => {
                                      setExtendPicks((prev) => {
                                        const next = { ...prev };
                                        const set = new Set(next[route.id] ?? []);
                                        if (set.has(key)) set.delete(key);
                                        else set.add(key);
                                        next[route.id] = set;
                                        return next;
                                      });
                                    }}
                                  />
                                  <span>{text(book.title)}</span>
                                </label>
                              );
                            })}
                          </div>
                          <div className="extend-actions">
                            <button
                              type="button"
                              className="btn-line btn-sm"
                              disabled={extending !== null || swapping !== null || picked.length === 0}
                              onClick={() => void extendList(route.id, picked)}
                            >
                              {extending === route.id
                                ? d.extendAdding
                                : d.extendAddPicked(picked.length)}
                            </button>
                            <button
                              type="button"
                              className="btn-ghost btn-sm"
                              disabled={swapping !== null || extending !== null}
                              onClick={() => void swapRouteBooks(route.id)}
                            >
                              {swapping === route.id ? d.extendSwapping : d.extendSwap}
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </section>
          ) : (
            <section className="sheet">
              <div className="list-empty">
                <p className="muted">{d.createHelp}</p>
              </div>
            </section>
          )}
        </div>
      )}
    </div>
  );
}
