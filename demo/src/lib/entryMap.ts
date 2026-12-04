import {
  createThemeWithItems,
  getTheme,
  listItems,
  listThemes,
  type ListItemRecord,
  type Localized,
  type ThemeRecord,
} from "./db";
import { MAP_TEMPLATE_KINDS, type MapTemplateKind } from "./mapTemplates";

// 阅读地图（entry_map）的数据契约与运行时校验。
// 地图是六类意图模板的实例：给出一条阅读脉络、当前热门研究问题，
// 以及按模板固定顺序排列的几种读法；每条路线对应一份序列书单，而不是单本书。

export type EntryMapKind = MapTemplateKind | "custom";

export interface EntryBook {
  title: Localized;
  author: Localized;
  reason: Localized;
}

export interface EntryRoute {
  id: string;
  label: Localized;
  question: Localized;
  audience: Localized;
  // 这条路线必须覆盖的概念与书位，由生成时写入；旧地图可以没有
  mustCover?: Localized[];
  slots?: Localized[];
  books: EntryBook[];
}

export interface EntryQuestion {
  id: string;
  label: Localized;
}

export interface EntryMap {
  id: string;
  kind: EntryMapKind;
  title: Localized;
  kicker: Localized;
  overview: Localized;
  hotQuestions: EntryQuestion[];
  routes: EntryRoute[];
}

export interface EntryMapIssue {
  path: string;
  message: string;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function checkString(value: unknown, path: string, issues: EntryMapIssue[]): boolean {
  if (typeof value !== "string" || !value.trim()) {
    issues.push({ path, message: "需要非空字符串" });
    return false;
  }
  return true;
}

function checkText(value: unknown, path: string, issues: EntryMapIssue[]): boolean {
  if (!isRecord(value)) {
    issues.push({ path, message: "需要 { zh, en } 文案对象" });
    return false;
  }
  let ok = true;
  for (const locale of ["zh", "en"] as const) {
    const text = value[locale];
    if (typeof text !== "string" || !text.trim()) {
      issues.push({ path: `${path}.${locale}`, message: "缺少非空文案" });
      ok = false;
    }
  }
  return ok;
}

function checkBook(value: unknown, path: string, issues: EntryMapIssue[]): void {
  if (!isRecord(value)) {
    issues.push({ path, message: "书目应为对象" });
    return;
  }
  checkText(value.title, `${path}.title`, issues);
  checkText(value.author, `${path}.author`, issues);
  checkText(value.reason, `${path}.reason`, issues);
}

function checkRoute(value: unknown, path: string, issues: EntryMapIssue[]): void {
  if (!isRecord(value)) {
    issues.push({ path, message: "路线应为对象" });
    return;
  }
  checkString(value.id, `${path}.id`, issues);
  checkText(value.label, `${path}.label`, issues);
  checkText(value.question, `${path}.question`, issues);
  checkText(value.audience, `${path}.audience`, issues);

  // mustCover / slots 是可选字段，存在时必须是文案数组
  for (const field of ["mustCover", "slots"] as const) {
    const list = value[field];
    if (list === undefined) continue;
    if (!Array.isArray(list) || list.length === 0) {
      issues.push({ path: `${path}.${field}`, message: "需要非空文案数组" });
      continue;
    }
    list.forEach((item, index) => checkText(item, `${path}.${field}[${index}]`, issues));
  }

  if (!Array.isArray(value.books) || value.books.length < 3) {
    issues.push({ path: `${path}.books`, message: "每条路线至少需要三本书" });
  } else {
    value.books.forEach((book, index) =>
      checkBook(book, `${path}.books[${index}]`, issues),
    );
  }
}

export function validateEntryMap(value: unknown, path = "entry_map"): EntryMapIssue[] {
  const issues: EntryMapIssue[] = [];
  if (!isRecord(value)) {
    issues.push({ path, message: "地图应为对象" });
    return issues;
  }

  checkString(value.id, `${path}.id`, issues);
  if (
    typeof value.kind !== "string" ||
    (value.kind !== "custom" &&
      !MAP_TEMPLATE_KINDS.includes(value.kind as MapTemplateKind))
  ) {
    issues.push({
      path: `${path}.kind`,
      message: "kind 必须是六类模板之一或 custom",
    });
  }
  checkText(value.title, `${path}.title`, issues);
  checkText(value.kicker, `${path}.kicker`, issues);
  checkText(value.overview, `${path}.overview`, issues);

  if (!Array.isArray(value.hotQuestions) || value.hotQuestions.length < 2) {
    issues.push({ path: `${path}.hotQuestions`, message: "至少需要两个研究问题" });
  } else {
    const seen = new Set<string>();
    value.hotQuestions.forEach((question, index) => {
      const questionPath = `${path}.hotQuestions[${index}]`;
      if (!isRecord(question)) {
        issues.push({ path: questionPath, message: "研究问题应为对象" });
        return;
      }
      const id = question.id;
      if (checkString(id, `${questionPath}.id`, issues) && typeof id === "string") {
        if (seen.has(id)) issues.push({ path: `${questionPath}.id`, message: "id 重复" });
        seen.add(id);
      }
      checkText(question.label, `${questionPath}.label`, issues);
    });
  }

  if (!Array.isArray(value.routes) || value.routes.length < 3 || value.routes.length > 4) {
    issues.push({ path: `${path}.routes`, message: "路线应为 3–4 条" });
  } else {
    const seen = new Set<string>();
    value.routes.forEach((route, index) => {
      const routePath = `${path}.routes[${index}]`;
      checkRoute(route, routePath, issues);
      if (isRecord(route) && typeof route.id === "string") {
        if (seen.has(route.id)) issues.push({ path: `${routePath}.id`, message: "id 重复" });
        seen.add(route.id);
      }
    });
  }

  if (Array.isArray(value.routes)) {
    // 同一本书最多出现在两条路线：核心书跨路线复用是合理的，
    // 但四条路线复用同一批书说明地图没有区分度。
    const titleUses = new Map<string, number>();
    value.routes.forEach((route, routeIndex) => {
      if (!isRecord(route) || !Array.isArray(route.books)) return;
      route.books.forEach((book, bookIndex) => {
        if (!isRecord(book) || !isRecord(book.title)) return;
        const title = book.title.zh;
        if (typeof title !== "string" || !title.trim()) return;
        const key = title.trim();
        const used = (titleUses.get(key) ?? 0) + 1;
        titleUses.set(key, used);
        if (used > 2) {
          issues.push({
            path: `${path}.routes[${routeIndex}].books[${bookIndex}].title`,
            message: "同一本书最多出现在两条路线",
          });
        }
      });
    });
  }

  return issues;
}

export function validateEntryMaps(value: unknown): EntryMapIssue[] {
  if (!Array.isArray(value)) {
    return [{ path: "entry_maps", message: "地图集合应为数组" }];
  }
  const issues = value.flatMap((map, index) => validateEntryMap(map, `entry_maps[${index}]`));
  const ids = value.map((map) => (isRecord(map) && typeof map.id === "string" ? map.id : null));
  ids.forEach((id, index) => {
    if (id && ids.indexOf(id) !== index) {
      issues.push({ path: `entry_maps[${index}].id`, message: "地图 id 重复" });
    }
  });
  return issues;
}

export function directionName(map: EntryMap, route: EntryRoute): Localized {
  return {
    zh: `${map.title.zh} · ${route.label.zh}`,
    en: `${map.title.en} — ${route.label.en}`,
  };
}

// 「用这条路线新建书单」落到现有主题与清单：
// 一个方向就是一条主题，选中的序列书目成为清单。
// 同名主题已存在时直接复用，避免重复点击写入多份。
export async function saveDirection(
  map: EntryMap,
  route: EntryRoute,
  books: EntryBook[] = route.books,
  locale: "zh" | "en" = "en",
): Promise<string> {
  if (books.length === 0) return "";
  const name = directionName(map, route);
  const themes = await listThemes();
  const existing = themes.find(
    (theme) => theme.name.zh === name.zh || theme.name.en === name.en,
  );
  if (existing) return existing.id;

  const id = crypto.randomUUID();
  const theme: ThemeRecord = {
    id,
    domain: "other",
    daily_budget_minutes: 30,
    status: "active",
    name,
    description: { zh: route.question.zh, en: route.question.en },
    entry_map: map,
    entry_route_ids: [route.id],
  };
  await createThemeWithItems(theme, entryBooksToItems(id, books, 0, locale));
  return id;
}

export function entryBooksToItems(
  themeId: string,
  books: EntryBook[],
  start = 0,
  lang: "zh" | "en" = "en",
): ListItemRecord[] {
  return books.map((book, index) => ({
    id: `${themeId}:${start + index}`,
    theme_id: themeId,
    order_index: start + index,
    title: book.title,
    author: book.author,
    reason: book.reason,
    lang,
    status: "unread",
    planned_minutes: 20,
    document_id: null,
  }));
}

// 「换新」：把一条路线上的候选书换成另一组，地图快照同步更新，
// 之后还能继续从这条路线往清单里加书。
export async function replaceRouteBooks(
  themeId: string,
  routeId: string,
  books: EntryBook[],
): Promise<void> {
  if (books.length === 0) return;
  const theme = await getTheme(themeId);
  if (!theme?.entry_map) return;
  const routes = theme.entry_map.routes.map((route) =>
    route.id === routeId ? { ...route, books } : route,
  );
  await createThemeWithItems(
    { ...theme, entry_map: { ...theme.entry_map, routes } },
    [],
  );
}

// 把同一张地图里挑中的书追加到已有清单，接在现有书之后。
// 同一本书不重复加入；可以只加一条路线里的部分书。
export async function appendBooksToTheme(
  themeId: string,
  books: EntryBook[],
  locale: "zh" | "en" = "en",
): Promise<number> {
  const theme = await getTheme(themeId);
  if (!theme) return 0;
  const items = await listItems(themeId);
  const existingTitles = new Set(
    items.map((item) => `${item.title.zh}\u0000${item.title.en}`),
  );
  const start = items.reduce(
    (max, item) => Math.max(max, item.order_index + 1),
    0,
  );
  const picked = books.filter(
    (book) => !existingTitles.has(`${book.title.zh}\u0000${book.title.en}`),
  );
  if (picked.length === 0) return 0;

  await createThemeWithItems(theme, entryBooksToItems(themeId, picked, start, locale));
  return picked.length;
}
