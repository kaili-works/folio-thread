import { bookSelectionRule, keyPointRules, outputLanguageRule, reasonRules } from "../ai-locale";
import type { Locale } from "../../i18n/locale";
import { MAP_TEMPLATES, type MapTemplateKind } from "./templates";

// 阅读地图的生成逻辑：只依赖 OpenAI 兼容的 chat 接口，不依赖数据库与浏览器存储。
// 正式版由服务端注入 getAiConfig() 的配置，体验版用浏览器里的用户 key；两边共用同一份提示词。

export type AiProvider = "deepseek" | "openai" | "custom";

export interface AiSettings {
  provider: AiProvider;
  key: string;
  model: string;
  // 正式版通过 getAiConfig() 拿到的是完整 /chat/completions 地址
  url?: string;
  // 体验版只给 base URL，由 chatEndpoint 拼出完整地址
  baseUrl?: string;
}

const DEFAULT_BASE_URL: Record<Exclude<AiProvider, "custom">, string> = {
  deepseek: "https://api.deepseek.com",
  openai: "https://api.openai.com/v1",
};

function chatEndpoint(settings: AiSettings): string {
  if (settings.url) return settings.url;
  const base =
    settings.baseUrl ||
    (settings.provider === "custom" ? "" : DEFAULT_BASE_URL[settings.provider]);
  return `${base.replace(/\/+$/, "")}/chat/completions`;
}

export interface ChatMessage {
  role: "system" | "user";
  content: string;
}

export interface ChatOptions {
  temperature?: number;
  // 要求模型返回 JSON 对象；提示词里必须出现「JSON」字样
  json?: boolean;
  // DeepSeek 的 V4 模型默认带 reasoning，地图生成要多次调用，必须显式关闭
  thinking?: boolean;
}

export async function chat(
  settings: AiSettings,
  messages: ChatMessage[],
  options: ChatOptions = {},
): Promise<string> {
  if (!settings.key.trim()) throw new Error("missing-key");
  const res = await fetch(chatEndpoint(settings), {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${settings.key.trim()}`,
    },
    body: JSON.stringify({
      model: settings.model,
      messages,
      temperature: options.temperature ?? 0.7,
      ...(options.json ? { response_format: { type: "json_object" } } : {}),
      // 只对 DeepSeek 生效；OpenAI 会拒绝未知参数
      ...(settings.provider === "deepseek" && options.thinking === false
        ? { thinking: { type: "disabled" } }
        : {}),
    }),
  });
  if (!res.ok) throw new Error(`ai-${res.status}`);
  const data = await res.json();
  const content = data?.choices?.[0]?.message?.content;
  if (typeof content !== "string" || !content.trim()) throw new Error("empty-response");
  return content;
}

// 模型偶尔会包一层 ```json，这里做一次宽松提取
export function parseJsonReply<T>(raw: string): T {
  const cleaned = raw.replace(/```(?:json)?/gi, "").trim();
  const start = cleaned.indexOf("{");
  const end = cleaned.lastIndexOf("}");
  if (start < 0 || end <= start) throw new Error("bad-json");
  return JSON.parse(cleaned.slice(start, end + 1)) as T;
}

/* ---------- 提示词 ---------- */

// 书名拆成「界面书名 + 原文书名」两项：前者用于展示，后者用于上传 EPUB 自动匹配
const titleFieldsRule = (locale: Locale): string =>
  locale === "zh"
    ? "书名分两项输出：title 用中文书名（优先通行译名，不要带括号）；titleOriginal 填该书的原文书名。"
    : "Return the title twice: title in English, titleOriginal with the original-language title (same as title for English originals).";

export function generateThemePrompt(
  locale: Locale,
  context: { name: string; description: string; path?: string },
): ChatMessage[] {
  return [
    {
      role: "system",
      content:
        "你是一位严谨的阅读规划助手。只推荐你确信存在的书，不确定的信息一律不写，禁止编造作者或获奖记录。",
    },
    {
      role: "user",
      content: [
        `主题：${context.name}`,
        `说明：${context.description || "（无）"}`,
        ...(context.path
          ? [
              `阅读地图：${context.path}`,
              "请围绕这条路径组织书单，不必追求面面俱到。",
            ]
          : []),
        "请推荐 5-6 本可以按顺序读完的书，按由浅入深排序，覆盖该主题的核心脉络。",
        ...reasonRules(locale),
        outputLanguageRule(locale),
        titleFieldsRule(locale),
        ...bookSelectionRule(locale),
        '只输出 JSON，格式：{"books":[{"title":"书名","author":"作者","titleOriginal":"原文书名","reason":"推荐理由"}]}',
      ].join("\n"),
    },
  ];
}

export interface MapBookSuggestion {
  title?: string;
  // 原文书名，用于英文界面展示与上传 EPUB 自动匹配
  titleOriginal?: string;
  author?: string;
  year?: number;
  // 这本书填的是哪个书位（对应路线的 slots）
  slot?: string;
  // 这本书主责 mustCover 里的哪一条（从 0 开始）；三本书各主责一条，保证一一覆盖
  primary?: number;
  // 这本书覆盖了 mustCover 里的哪几条（从 0 开始）
  covers?: number[];
  // 这本书覆盖了 mustCover 里的哪一条（文字描述）
  fit?: string;
  reason?: string;
}

export interface MapRouteSuggestion {
  key?: string;
  label?: string;
  question?: string;
  audience?: string;
  mustCover?: string[];
  slots?: string[];
  books?: MapBookSuggestion[];
}

export interface GeneratedEntryMap {
  kind?: MapTemplateKind | "custom";
  // 模型对意图分类的把握，低于 0.6 时应走 custom
  kindConfidence?: number;
  kicker?: string;
  overview?: string;
  hotQuestions?: string[];
  routes?: MapRouteSuggestion[];
}

/* ---------- 阅读地图：两步生成 ---------- */

export interface MapRoutePlan {
  label: string;
  question: string;
  audience: string;
  mustCover: string[];
  slots: string[];
  avoid?: string;
}

// 第一步：只产路线骨架，不点名任何书。
// 一次让模型写满 4×3 本书时，它只会围绕主题平均分摊，路线越细越跑题；
// 拆开后每条路线先有 mustCover 与 slots，选书才有可对齐的契约。
export function generateMapSkeletonPrompt(
  locale: Locale,
  context: { name: string; description: string },
): ChatMessage[] {
  const describe = (kind: MapTemplateKind) =>
    MAP_TEMPLATES[kind].routes
      .map((route) =>
        [
          `- ${route.label[locale]}（${route.key}）：${route.brief[locale]}`,
          `  必须覆盖：${route.mustCover.map((item) => item[locale]).join("；")}`,
          `  书位：${route.slots.map((item) => item[locale]).join(" / ")}`,
          ...(route.avoid ? [`  不要收：${route.avoid[locale]}`] : []),
        ].join("\n"),
      )
      .join("\n");

  return [
    {
      role: "system",
      content:
        locale === "zh"
          ? "你是一位阅读地图设计师。你只设计读法与路线，不推荐具体书目。先判断用户的真实意图，优先套用六类固定模板；把握不足时用 custom，不要硬套。"
          : "You are a reading map designer. You design routes only, not book picks. Judge the user's real intent, fit it into one of six fixed templates, and use custom when confidence is low.",
    },
    {
      role: "user",
      content: [
        `主题：${context.name}`,
        `说明：${context.description || "（无）"}`,
        "先判断用户到底想做什么，再输出地图骨架。六类意图与固定路线：",
        "【进入领域】想从零了解一个学科、行业或领域。路线固定为：",
        describe("field"),
        "【学习技能】想学会一个技能、工具或方法，重点是练习。路线固定为：",
        describe("skill"),
        "【具体问题】有一个具体问题、困惑或决定要回答。路线固定为：",
        describe("question"),
        "【历史时刻】想理解一个历史时期、事件或转折。路线固定为：",
        describe("history"),
        "【情感共鸣】想找能回应某种感受、处境或共同经验的书。路线固定为：",
        describe("resonance"),
        "【特定类型】想读某个类型、题材或门类（如悬疑推理、科幻、历史小说）。路线固定为：",
        describe("genre"),
        "规则：",
        "1. 输出 kind 与 kindConfidence（0 到 1 的小数）。最合适的一类把握低于 0.6 时，kind 直接填 custom，不要硬套模板。",
        "判断边界：想读某一类作品（推理、科幻、武侠）= genre；想学会一种能力或工具（写作、摄影、编程）= skill；想找能回应某种感受的书 = resonance；有一个需要判断或回答的问题 = question；想进入一个学科或领域 = field；想理解某个时期、事件或转折 = history。以「如何判断 / 该不该 / 为什么」开头的主题通常是 question，即使解决它需要技能；只有用户明确想练习或掌握某项能力时才是 skill。用这套边界解释不通时用 custom。",
        "2. kind 不是 custom 时，routes 通常 4 条、按模板顺序，label 原样用模板名称；如果某条路线确实无法为本主题凑出 3 本可信的书，可以省略该路线只给 3 条。只改写 question、audience、mustCover、slots，让它们具体到本主题。",
        "3. mustCover 与 slots 必须针对本主题改写，不能照抄模板措辞；每条路线固定 3 条 mustCover、3 个书位，不多不少。",
        "4. 不同路线的 mustCover 不要重复同一批概念。",
        "5. kind 是 custom 时给 3-4 条路线，label 要能看出读法，不能写「路线一」；question、audience、mustCover、slots 同样要写全。",
        "6. 技能类先判断起步方式：动手型（工具、软件、手艺、运动）按 first-run → fundamentals → practice → advanced；知识型（统计、法律、语言语法）把 fundamentals 放在最前，顺序为 fundamentals → first-run → practice → advanced。",
        "7. 历史类若主题是长时段过程（如工业革命、印刷革命），把「关键事件」理解为「转折过程」，question 写清过程而不是某一天。",
        "8. 用一句话写阅读脉络，并给出 2-3 个当前值得回答的研究问题。",
        "9. 这一步只设计路线，不推荐任何书：输出里不能出现书名、作者。",
        outputLanguageRule(locale),
        '只输出 JSON，格式：{"kind":"field|skill|question|history|resonance|genre|custom","kindConfidence":0.8,"kicker":"地图副标题","overview":"阅读脉络","hotQuestions":["问题1","问题2"],"routes":[{"key":"origins","label":"路线名","question":"这条路线在回答什么","audience":"适合谁","mustCover":["要覆盖的概念1","概念2","概念3"],"slots":["书位1","书位2","书位3"]}]}',
      ].join("\n"),
    },
  ];
}

// 第二步：只给一条路线选书。模型一次只需对齐一条路线和三个概念，
// 输出 5 本候选并标注书位与命中概念，页面取前 3 本。
export function generateRouteShelfPrompt(
  locale: Locale,
  context: {
    themeName: string;
    themeOverview: string;
    route: MapRoutePlan;
    // 已经在两条路线出现，不能再复用
    exclude: string[];
    // 已在一条路线出现，只有确是核心时才允许复用
    reuseAllowed?: string[];
    // 上一轮没有覆盖到的 mustCover，定向补书
    missing?: string[];
    // 已经在两条路线用过的作者，不再使用
    blockedAuthors?: string[];
  },
): ChatMessage[] {
  return [
    {
      role: "system",
      content:
        "你是一位严谨的选书编辑。只推荐你确信存在的书；书名、作者拿不准就换成你确信的经典，禁止编造作者、版本或获奖记录。",
    },
    {
      role: "user",
      content: [
        `主题：${context.themeName}`,
        context.themeOverview ? `阅读脉络：${context.themeOverview}` : "",
        `路线：${context.route.label}`,
        `这条路线在回答：${context.route.question}`,
        `适合谁：${context.route.audience}`,
        ...(context.route.avoid ? [`不要收：${context.route.avoid}`] : []),
        "必须覆盖：",
        ...context.route.mustCover.map((item, index) => `${index}. ${item}`),
        "书位：",
        ...context.route.slots.map((item, index) => `${index + 1}. ${item}`),
        ...(context.missing && context.missing.length > 0
          ? [
              "上一轮选出的 3 本没有主责以下概念；新候选里必须各有一本把它们标为 primary：",
              ...context.missing.map((item) => `- ${item}`),
            ]
          : []),
        ...(context.blockedAuthors && context.blockedAuthors.length > 0
          ? [
              "以下作者已经在两条路线出现过，不要再用：",
              ...context.blockedAuthors.map((name) => `- ${name}`),
            ]
          : []),
        ...(context.exclude.length > 0
          ? ["以下书已经用过，不要出现：", ...context.exclude.map((title) => `- 《${title}》`)]
          : []),
        ...(context.reuseAllowed && context.reuseAllowed.length > 0
          ? [
              "以下书已经在别的路线出现过。只有当你确信它是本路线的核心时才可以复用，最多复用一本：",
              ...context.reuseAllowed.map((title) => `- 《${title}》`),
            ]
          : []),
        "要求：",
        "1. 给 5 本候选，按由浅入深排列，覆盖全部书位，每个书位至少一本。",
        "2. 每本标注 slot（填哪个书位）和 primary（主责 mustCover 的哪一条，用从 0 开始的序号，只能填一个）。5 本候选的 primary 必须合计覆盖 0、1、2 三条概念。",
        "3. 只放真正服务这条路的书；主题相关但更像别的路线的书不要放进来。",
        "4. reason 30 字以内，说明它在这次阅读里解决什么，不要复述简介。",
        "5. 同一本书最多出现在两条路线；同一作者也尽量不超过两条路线。",
        "6. fit 必须写一句具体证据：这本书的哪一部分回答了 primary 对应的概念；不要只复述概念名。",
        ...reasonRules(locale),
        outputLanguageRule(locale),
        titleFieldsRule(locale),
        ...bookSelectionRule(locale),
        '只输出 JSON，格式：{"books":[{"title":"书名","author":"作者","titleOriginal":"原文书名","year":1999,"slot":"书位","primary":0,"fit":"这本书如何回答该概念","reason":"推荐理由"}]}',
      ]
        .filter(Boolean)
        .join("\n"),
    },
  ];
}

// 骨架里的路线若缺 mustCover / slots，用对应模板补齐；
// 模板路线的 label 一律以模板为准，避免模型改名。
function planForRoute(
  kind: GeneratedEntryMap["kind"],
  route: MapRouteSuggestion,
  locale: Locale,
): MapRoutePlan {
  const templateRoute =
    kind && kind !== "custom"
      ? MAP_TEMPLATES[kind].routes.find((item) => item.key === route.key)
      : undefined;
  const clean = (value?: string) => (typeof value === "string" ? value.trim() : "");
  const cleanList = (value?: string[]) =>
    Array.isArray(value)
      ? value
          .filter((item): item is string => typeof item === "string")
          .map((item) => item.trim())
          .filter(Boolean)
      : [];
  const mustCover = cleanList(route.mustCover);
  const slots = cleanList(route.slots);
  const resolvedMust = mustCover.length > 0 ? mustCover : (templateRoute?.mustCover ?? []).map((item) => item[locale]);
  const resolvedSlots = slots.length > 0 ? slots : (templateRoute?.slots ?? []).map((item) => item[locale]);
  return {
    label: templateRoute ? templateRoute.label[locale] : clean(route.label),
    question: clean(route.question),
    audience: clean(route.audience),
    // 固定 3 条概念、3 个书位：3 本书才可能完整覆盖
    mustCover: resolvedMust.slice(0, 3),
    slots: resolvedSlots.slice(0, 3),
    avoid: templateRoute?.avoid?.[locale],
  };
}

// 模型偶尔把作者写成占位符；当作缺失处理，避免「未知」被当成同一作者
const UNKNOWN_AUTHORS = new Set([
  "未知",
  "未确认",
  "不详",
  "待确认",
  "编者",
  "主编",
  "unknown",
  "n/a",
  "na",
  "eds.",
  "editors",
  "-",
]);
function cleanAuthor(value?: string): string {
  const text = (value ?? "").trim();
  return UNKNOWN_AUTHORS.has(text.toLowerCase()) ? "" : text;
}

function cleanPrimary(value: unknown, mustCount: number): number | undefined {
  return typeof value === "number" &&
    Number.isInteger(value) &&
    value >= 0 &&
    value < mustCount
    ? value
    : undefined;
}

// 书名归一化：忽略空格、标点与书名号，避免「Photoshop 修色圣典」和
// 「Photoshop修色圣典」被当成两本书
function titleKey(value: string): string {
  return value
    .toLowerCase()
    .replace(/[《》〈〉「」『』（）()\[\]【】·:：,，.。!！?？'"“”‘’\-—_/\s]/g, "");
}

function primaryIndex(book: MapBookSuggestion, mustCount: number): number | null {
  const value = book.primary;
  return typeof value === "number" && Number.isInteger(value) && value >= 0 && value < mustCount
    ? value
    : null;
}

// 有 primary 时按「每本书主责一条」计算覆盖；旧数据没有 primary 时回落到 covers。
function coveredIndices(books: MapBookSuggestion[], mustCount: number): Set<number> {
  const usePrimary = books.some((book) => primaryIndex(book, mustCount) !== null);
  const covered = new Set<number>();
  for (const book of books) {
    if (usePrimary) {
      const index = primaryIndex(book, mustCount);
      if (index !== null) covered.add(index);
      continue;
    }
    for (const index of book.covers ?? []) {
      if (Number.isInteger(index) && index >= 0 && index < mustCount) covered.add(index);
    }
  }
  return covered;
}

function combinations<T>(items: T[], size: number): T[][] {
  if (size === 0) return [[]];
  if (items.length < size) return [];
  const [first, ...rest] = items;
  return [
    ...combinations(rest, size - 1).map((combo) => [first, ...combo]),
    ...combinations(rest, size),
  ];
}

// 从候选中选 3 本：优先覆盖 mustCover，其次书位不重复，最后保留原顺序
function selectBooks(
  candidates: MapBookSuggestion[],
  count: number,
  mustCount: number,
): MapBookSuggestion[] {
  if (candidates.length <= count) return candidates;
  let best = candidates.slice(0, count);
  let bestScore = -Infinity;
  for (const combo of combinations(candidates, count)) {
    const covered = coveredIndices(combo, mustCount).size;
    const slots = new Set(
      combo.map((book) => (book.slot ?? "").trim().toLowerCase()).filter(Boolean),
    ).size;
    const orderPenalty = combo.reduce((sum, book) => sum + candidates.indexOf(book), 0) * 0.01;
    const score = covered * 100 + slots * 10 - orderPenalty;
    if (score > bestScore) {
      bestScore = score;
      best = combo;
    }
  }
  return best;
}

// 给一条路线选 3 本书：先按书位与概念覆盖挑，未覆盖完时带缺项重试一次。
// 已在两条路线出现的书名不再出现；只出现一次的可以复用，不设单条路线上限。
async function pickRouteBooks(
  settings: AiSettings,
  locale: Locale,
  context: { name: string; description: string },
  skeleton: GeneratedEntryMap,
  route: MapRouteSuggestion,
  used: Map<string, number>,
  authorUses: Map<string, { name: string; count: number }>,
): Promise<MapBookSuggestion[]> {
  const plan = planForRoute(skeleton.kind, route, locale);
  // 先按归一化书名聚合，书名写法不同也算同一本
  const usage = new Map<string, { title: string; count: number }>();
  for (const [title, count] of used) {
    const key = titleKey(title);
    const prev = usage.get(key);
    usage.set(key, { title: prev?.title ?? title, count: (prev?.count ?? 0) + count });
  }
  const excludeKeys = new Set(
    [...usage.entries()].filter(([, item]) => item.count >= 2).map(([key]) => key),
  );
  const exclude = [...excludeKeys].map((key) => usage.get(key)?.title ?? key);
  const reuseAllowed = [...usage.entries()]
    .filter(([, item]) => item.count === 1)
    .map(([, item]) => item.title);
  const blockedAuthorKeys = new Set(
    [...authorUses.entries()].filter(([, item]) => item.count >= 2).map(([key]) => key),
  );
  const blockedAuthors = [...blockedAuthorKeys].map((key) => authorUses.get(key)?.name ?? key);
  let best: MapBookSuggestion[] = [];
  let missing: string[] = [];

  for (let attempt = 0; attempt < 2; attempt++) {
    const raw = await chat(
      settings,
      generateRouteShelfPrompt(locale, {
        themeName: context.name,
        themeOverview: skeleton.overview?.trim() ?? "",
        route: plan,
        exclude,
        reuseAllowed,
        missing: missing.length > 0 ? missing : undefined,
        blockedAuthors,
      }),
      { temperature: 0.4, json: true, thinking: false },
    );
    let parsed: { books?: MapBookSuggestion[] };
    try {
      parsed = parseJsonReply<{ books?: MapBookSuggestion[] }>(raw);
    } catch {
      continue;
    }
    const seen = new Set<string>();
    const allCandidates: MapBookSuggestion[] = [];
    for (const book of parsed.books ?? []) {
      const title = (book?.title ?? "").trim();
      const reason = (book?.reason ?? "").trim();
      const key = titleKey(title);
      const author = cleanAuthor(book?.author);
      if (!title || !reason || seen.has(key) || excludeKeys.has(key)) continue;
      seen.add(key);
      allCandidates.push({
        title,
        titleOriginal: (book?.titleOriginal ?? "").trim(),
        author,
        reason,
        slot: (book?.slot ?? "").trim(),
        primary: cleanPrimary(book?.primary, plan.mustCover.length),
        covers: Array.isArray(book?.covers)
          ? book.covers.filter(
              (value): value is number =>
                typeof value === "number" &&
                Number.isInteger(value) &&
                value >= 0 &&
                value < plan.mustCover.length,
            )
          : [],
        fit: (book?.fit ?? "").trim(),
      });
      if (allCandidates.length === 5) break;
    }

    // 优先没用过两次的作者；实在不够 3 本时再放开，避免整条路线被跳过
    const fresh = allCandidates.filter(
      (book) => !book.author || !blockedAuthorKeys.has(titleKey(book.author)),
    );
    const candidates = fresh.length >= 3 ? fresh : allCandidates;

    const selected = selectBooks(candidates, 3, plan.mustCover.length);
    if (
      best.length < 3 ||
      coveredIndices(selected, plan.mustCover.length).size >
        coveredIndices(best, plan.mustCover.length).size
    ) {
      best = selected;
    }

    const missingIndices = plan.mustCover
      .map((_, index) => index)
      .filter((index) => !coveredIndices(best, plan.mustCover.length).has(index));
    if (best.length === 3 && missingIndices.length === 0) return best;
    missing = missingIndices.map((index) => plan.mustCover[index]);
    // 只是凑不够 3 本时，不需要强调概念缺口
    if (candidates.length < 3) missing = [];
  }
  return best;
}

// 书目核对：确认书是否存在；存在但书名不准的给出准确书名，确认不了标 unknown。
export function verifyBooksPrompt(
  locale: Locale,
  context: {
    themeName: string;
    route: MapRoutePlan;
    books: MapBookSuggestion[];
  },
): ChatMessage[] {
  const lines = context.books.map(
    (book, index) =>
      `${index}. 《${book.title ?? ""}》 ${book.author ?? ""}${
        book.titleOriginal ? `（原文：${book.titleOriginal}）` : ""
      }`,
  );
  return [
    {
      role: "system",
      content:
        "你是图书版本核对员。只回答你确信存在的书；书名、作者必须准确，不确定就标 unknown，禁止猜测或编造。",
    },
    {
      role: "user",
      content: [
        `主题：${context.themeName}`,
        `路线：${context.route.label}`,
        "逐本核对以下书目：",
        ...lines,
        "对每本给出 status：",
        "- ok：书名与作者都准确；",
        "- corrected：书存在，但书名或作者写法不准确，给出准确值；",
        "- unknown：无法确认这本书存在。",
        outputLanguageRule(locale),
        '只输出 JSON：{"books":[{"index":0,"status":"ok|corrected|unknown","title":"准确中文书名","titleOriginal":"原文书名","author":"准确作者","note":""}]}',
      ].join("\n"),
    },
  ];
}

interface VerifyReplyBook {
  index?: number;
  status?: string;
  title?: string;
  titleOriginal?: string;
  author?: string;
}

async function verifyRouteBooks(
  settings: AiSettings,
  locale: Locale,
  themeName: string,
  plan: MapRoutePlan,
  books: MapBookSuggestion[],
): Promise<{ books: MapBookSuggestion[]; unknown: number[] }> {
  try {
    const raw = await chat(
      settings,
      verifyBooksPrompt(locale, { themeName, route: plan, books }),
      { temperature: 0, json: true, thinking: false },
    );
    const parsed = parseJsonReply<{ books?: VerifyReplyBook[] }>(raw);
    const byIndex = new Map<number, VerifyReplyBook>();
    for (const item of parsed.books ?? []) {
      if (typeof item.index === "number") byIndex.set(item.index, item);
    }
    const unknown: number[] = [];
    const next = books.map((book, index) => {
      const item = byIndex.get(index);
      if (!item) return book;
      if (item.status === "unknown") {
        unknown.push(index);
        return book;
      }
      if (item.status === "corrected") {
        const title = (item.title ?? "").trim();
        if (!title) return book;
        return {
          ...book,
          title,
          titleOriginal: (item.titleOriginal ?? "").trim() || book.titleOriginal,
          author: cleanAuthor(item.author) || book.author,
        };
      }
      return book;
    });
    return { books: next, unknown };
  } catch {
    // 核对失败不影响出图，保留原书名
    return { books, unknown: [] };
  }
}

// 只替换核对不通过的书，其余保持不动
async function replaceUnknownBooks(
  settings: AiSettings,
  locale: Locale,
  context: { name: string; description: string },
  skeleton: GeneratedEntryMap,
  plan: MapRoutePlan,
  books: MapBookSuggestion[],
  unknown: number[],
  exclude: string[],
): Promise<MapBookSuggestion[]> {
  if (unknown.length === 0) return books;
  try {
    // 替换时仍要补齐当前路线没覆盖的概念
    const covered = coveredIndices(books, plan.mustCover.length);
    const missing = plan.mustCover.filter((_, index) => !covered.has(index));
    const raw = await chat(
      settings,
      generateRouteShelfPrompt(locale, {
        themeName: context.name,
        themeOverview: skeleton.overview?.trim() ?? "",
        route: plan,
        exclude,
        missing,
      }),
      { temperature: 0.4, json: true, thinking: false },
    );
    const parsed = parseJsonReply<{ books?: MapBookSuggestion[] }>(raw);
    const usedTitles = new Set(books.map((book) => titleKey(book.title ?? "")));
    const excluded = new Set(exclude.map((title) => titleKey(title)));
    const candidates = (parsed.books ?? [])
      .map((book) => ({
        title: (book?.title ?? "").trim(),
        titleOriginal: (book?.titleOriginal ?? "").trim(),
        author: cleanAuthor(book?.author),
        reason: (book?.reason ?? "").trim(),
        slot: (book?.slot ?? "").trim(),
        primary: cleanPrimary(book?.primary, plan.mustCover.length),
        covers: Array.isArray(book?.covers)
          ? book.covers.filter(
              (value): value is number =>
                typeof value === "number" &&
                Number.isInteger(value) &&
                value >= 0 &&
                value < plan.mustCover.length,
            )
          : [],
        fit: (book?.fit ?? "").trim(),
      }))
      .filter((book) => {
        const key = titleKey(book.title);
        return book.title && book.reason && !excluded.has(key) && !usedTitles.has(key);
      });

    const next = [...books];
    const remaining = [...candidates];
    unknown.forEach((bookIndex) => {
      // 优先补同一条主责概念，避免替换后三本书的主责撞车
      const target = next[bookIndex].primary;
      let pickIndex =
        target === undefined ? 0 : remaining.findIndex((book) => book.primary === target);
      if (pickIndex < 0) pickIndex = 0;
      const replacement = remaining.splice(pickIndex, 1)[0];
      if (!replacement) return;
      next[bookIndex] = {
        ...next[bookIndex],
        title: replacement.title,
        titleOriginal: replacement.titleOriginal || next[bookIndex].titleOriginal,
        author: replacement.author || next[bookIndex].author,
        reason: replacement.reason,
        slot: replacement.slot || next[bookIndex].slot,
        primary: replacement.primary ?? next[bookIndex].primary,
        covers: replacement.covers.length > 0 ? replacement.covers : next[bookIndex].covers,
      };
      usedTitles.add(titleKey(replacement.title));
    });
    return next;
  } catch {
    return books;
  }
}

// 核对可能把不同写法修正成同一个书名，导致同书跨 3 条路线；
// 保留前两次出现，第三次及以后替换掉，避免页面校验判整图失败。
async function dedupeRoutes(
  settings: AiSettings,
  locale: Locale,
  context: { name: string; description: string },
  skeleton: GeneratedEntryMap,
  routes: { route: MapRouteSuggestion; plan: MapRoutePlan; books: MapBookSuggestion[] }[],
  excludeBase: string[],
): Promise<{ route: MapRouteSuggestion; plan: MapRoutePlan; books: MapBookSuggestion[] }[]> {
  const counts = new Map<string, number>();
  const marks = routes.map(({ books }) => {
    const indexes: number[] = [];
    // 同一条路线里书名必须唯一；核对阶段可能把两本不同的书改成同一个书名
    const local = new Set<string>();
    books.forEach((book, index) => {
      const key = titleKey(book.title ?? "");
      const count = (counts.get(key) ?? 0) + 1;
      counts.set(key, count);
      if (local.has(key) || count > 2) indexes.push(index);
      local.add(key);
    });
    return indexes;
  });
  if (marks.every((indexes) => indexes.length === 0)) return routes;

  const allTitles = [
    ...excludeBase,
    ...routes.flatMap(({ books }) => books.map((book) => book.title ?? "")),
  ].filter(Boolean);

  return Promise.all(
    routes.map(async ({ route, plan, books }, index) => {
      if (marks[index].length === 0) return { route, plan, books };
      const next = await replaceUnknownBooks(
        settings,
        locale,
        context,
        skeleton,
        plan,
        books,
        marks[index],
        allTitles,
      );
      return { route, plan, books: next };
    }),
  );
}

// 两步生成入口：先出骨架，再按路线顺序逐条选书。
// 顺序执行是为了累计每本书已出现的路线数，据此决定排除还是允许复用一本。
export async function generateEntryMap(
  settings: AiSettings,
  locale: Locale,
  context: { name: string; description: string },
): Promise<GeneratedEntryMap> {
  let skeleton: GeneratedEntryMap | null = null;
  for (let attempt = 0; attempt < 2 && !skeleton; attempt++) {
    const raw = await chat(settings, generateMapSkeletonPrompt(locale, context), {
      temperature: 0.4,
      json: true,
      thinking: false,
    });
    try {
      skeleton = parseJsonReply<GeneratedEntryMap>(raw);
    } catch {
      // 模型偶尔返回非法 JSON，重试一次
    }
  }
  if (!skeleton) throw new Error("bad-map-json");
  // 模板类地图要求 4 条路线按模板顺序排列；模型漏写 key 时按顺序补上，
  // 这样 mustCover / slots / label 仍能回落到模板。
  const templateRoutes =
    skeleton.kind && skeleton.kind !== "custom" ? MAP_TEMPLATES[skeleton.kind].routes : [];
  const routes = (skeleton.routes ?? [])
    .map((route, index) => {
      const fallbackKey = templateRoutes[index]?.key;
      return route.key || !fallbackKey ? route : { ...route, key: fallbackKey };
    })
    .filter((route) => planForRoute(skeleton.kind, route, locale).label);
  if (routes.length === 0) throw new Error("empty-map");

  const used = new Map<string, number>();
  const authorUses = new Map<string, { name: string; count: number }>();
  const pickedRoutes: { route: MapRouteSuggestion; plan: MapRoutePlan; books: MapBookSuggestion[] }[] = [];

  // 选书仍需串行：后一条路线要参考前面已用的书名与作者
  for (const route of routes) {
    const plan = planForRoute(skeleton.kind, route, locale);
    const picked = await pickRouteBooks(
      settings,
      locale,
      context,
      skeleton,
      route,
      used,
      authorUses,
    );
    // 单条路线凑不满就跳过；整张图至少保留 3 条路线
    if (picked.length < 3) continue;
    for (const book of picked) {
      const title = (book.title ?? "").trim();
      used.set(title, (used.get(title) ?? 0) + 1);
      const author = (book.author ?? "").trim();
      if (author) {
        const key = titleKey(author);
        const prev = authorUses.get(key);
        authorUses.set(key, { name: prev?.name ?? author, count: (prev?.count ?? 0) + 1 });
      }
    }
    pickedRoutes.push({ route, plan, books: picked });
  }
  if (pickedRoutes.length < 3) throw new Error("not-enough-books");

  // 核对之间互不依赖，4 条路线并行，避免串行等待
  const verified = await Promise.all(
    pickedRoutes.map(({ plan, books }) =>
      verifyRouteBooks(settings, locale, context.name, plan, books),
    ),
  );
  const allTitles = [
    ...used.keys(),
    ...pickedRoutes.flatMap(({ books }) => books.map((book) => book.title ?? "")),
  ].filter(Boolean);

  // 需要替换的书也按路线并行
  const finalRoutes = await Promise.all(
    pickedRoutes.map(async ({ route, plan }, index) => {
      const result = verified[index];
      let next = result.books;
      if (result.unknown.length > 0) {
        next = await replaceUnknownBooks(
          settings,
          locale,
          context,
          skeleton,
          plan,
          next,
          result.unknown,
          allTitles,
        );
      }
      return { route, plan, books: next };
    }),
  );

  const dedupedRoutes = await dedupeRoutes(
    settings,
    locale,
    context,
    skeleton,
    finalRoutes,
    [...used.keys()],
  );

  const filled: MapRouteSuggestion[] = dedupedRoutes.map(({ route, plan, books }) => ({
    ...route,
    label: plan.label || route.label,
    question: route.question?.trim() || plan.question,
    audience:
      route.audience?.trim() ||
      (locale === "zh" ? "想回答这个问题的读者" : "Readers who want to answer this question"),
    mustCover: plan.mustCover,
    slots: plan.slots,
    books,
  }));
  return { ...skeleton, routes: filled };
}

export function replaceItemPrompt(
  locale: Locale,
  context: {
    themeName: string;
    themeDescription: string;
    books: { title: string; author: string }[];
    index: number;
  },
): ChatMessage[] {
  const list = context.books
    .map((book, i) => `${i + 1}. 《${book.title}》 ${book.author}`)
    .join("\n");
  return [
    {
      role: "system",
      content:
        "你是一位严谨的阅读规划助手。只推荐你确信存在的书，不确定的信息一律不写，禁止编造作者或获奖记录。",
    },
    {
      role: "user",
      content: [
        `主题：${context.themeName}`,
        `主题说明：${context.themeDescription}`,
        `当前书单（按阅读顺序）：`,
        list,
        "",
        `请替换第 ${context.index + 1} 本《${context.books[context.index]?.title ?? ""}》。`,
        "要求：不与书单中其它书重复，难度与前后书目衔接，仍然服务于同一主题。",
        ...reasonRules(locale),
        outputLanguageRule(locale),
        titleFieldsRule(locale),
        ...bookSelectionRule(locale),
        '只输出 JSON，格式：{"title":"书名","author":"作者","titleOriginal":"原文书名","reason":"推荐理由"}',
      ].join("\n"),
    },
  ];
}

export function keyPointsPrompt(
  locale: Locale,
  context: {
    themeName: string;
    title: string;
    author: string;
    reason: string;
  },
): ChatMessage[] {
  return [
    {
      role: "system",
      content:
        "你是阅读助手。只写你确信的概念，不编造人名、数据、书名或章节号。",
    },
    {
      role: "user",
      content: [
        `主题：${context.themeName}`,
        `书目：《${context.title}》 ${context.author}`,
        `推荐理由：${context.reason || "（暂无）"}`,
        "请给出这本书涉及的 3 个知识点标签。",
        ...keyPointRules(locale),
        outputLanguageRule(locale),
        '只输出 JSON，格式：{"points":["标签1","标签2","标签3"]}',
      ].join("\n"),
    },
  ];
}

export function translatePrompt(target: Locale, text: string): ChatMessage[] {
  const lang = target === "zh" ? "简体中文" : "English";
  return [
    {
      role: "system",
      content: `你是翻译。把用户给的段落翻译成${lang}，保留语气与段落结构，不增删内容。`,
    },
    {
      role: "user",
      content: `只输出译文，不要解释，不要加引号：\n\n${text}`,
    },
  ];
}
