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
  // 是否来自全局候选池；仅用于选书评分，不展示
  fromPool?: boolean;
  // 是否为「受控复用」的兜底书；仅用于评测与去重豁免，不展示
  reused?: boolean;
  // 是否由「池外补书」规则加入；仅用于评测诊断，不展示
  filled?: boolean;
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
  // 全局候选书池：先统一选一批书，再分配到各路线，避免每条路线各自重复选同一批入门书
  candidatePool?: MapBookSuggestion[];
  // 主题级「延伸阅读」：主题相关但没被任何路线选中的书，不丢弃，留给用户手动加入
  extras?: MapBookSuggestion[];
  // 是否因凑不满路线而降级为部分地图（评测与内部使用）
  partial?: boolean;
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
        "2. kind 不是 custom 时，routes 通常 4 条、按模板顺序，label 原样用模板名称；如果某条路线确实无法为本主题凑出 2–3 本可信的书，可以省略该路线只给 3 条。只改写 question、audience、mustCover、slots，让它们具体到本主题。",
        "3. mustCover 与 slots 必须针对本主题改写，不能照抄模板措辞；每条路线写 1–2 条具体、可被书覆盖的 mustCover（没有合适的可以只写 1 条或留空），3 个书位只作软提示，不要求一一填满。",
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

// 全局候选池：先统一选一批书，再按路线分配，避免每条路线各自重复选同一批入门书。
export function generateCandidatePoolPrompt(
  locale: Locale,
  context: {
    themeName: string;
    themeOverview: string;
    routes: { label: string; question: string; slots: string[] }[];
  },
): ChatMessage[] {
  const slotList = Array.from(
    new Set(context.routes.flatMap((route) => route.slots)),
  ).filter(Boolean);
  return [
    {
      role: "system",
      content:
        "你是一位严谨的阅读规划编辑。只推荐你确信存在的书；书名、作者拿不准就换成你确信的经典，禁止编造作者、版本或获奖记录。",
    },
    {
      role: "user",
      content: [
        `主题：${context.themeName}`,
        context.themeOverview ? `阅读脉络：${context.themeOverview}` : "",
        "路线：",
        ...context.routes.map(
          (route) => `- ${route.label}：${route.question}`,
        ),
        "请先为这个主题建立一份全局候选书池，之后会从池里给各路线分书。",
        "先想 6 本你最想直接推荐给这个主题的书（像一份 6 本直接书单），再把它们扩展成 10–12 本的候选池，补上案例、进阶、工具等角色。",
        "要求：",
        "1. 给 10–12 本你确信存在的书，按由浅入深排列。",
        "2. 覆盖不同角色：入门/基础、概念/框架、案例/实践、进阶/专著、工具/手册；不要 10 本都是入门书。",
        ...(slotList.length > 0
          ? [
              "3. 每本书标一个 slot，从下面的书位名里选一个最贴切的，原样写：",
              ...slotList.map((slot) => `- ${slot}`),
            ]
          : []),
        "4. 只放真正服务这个主题的书；同一本书只出现一次。不要为了凑数放泛泛的畅销书。",
        "5. reason 只写一句 30 字以内的作用说明：这本书在阅读地图里解决什么；不要写作者身份、获奖或地位。",
        outputLanguageRule(locale),
        titleFieldsRule(locale),
        ...bookSelectionRule(locale),
        '只输出 JSON，格式：{"books":[{"title":"书名","author":"作者","titleOriginal":"原文书名","slot":"书位","reason":"作用说明"}]}',
      ]
        .filter(Boolean)
        .join("\n"),
    },
  ];
}

// 第二步：只给一条路线选书。模型看路线意图、avoid 与 1–2 个参考点，
// 输出 3–5 本候选，页面取 2–3 本。
export function generateRouteShelfPrompt(
  locale: Locale,
  context: {
    themeName: string;
    themeOverview: string;
    route: MapRoutePlan;
    // 已在其它路线出现，不能再复用
    exclude: string[];
    // 全局候选池：优先从池里给本路线挑书
    pool?: MapBookSuggestion[];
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
        ...(context.route.mustCover.length > 0
          ? [
              "可参考的覆盖点（不是硬性清单，能对应就对应）：",
              ...context.route.mustCover.map(
                (item, index) => `${index}. ${item}`,
              ),
            ]
          : []),
        "书位（软提示，不要求一一填满）：",
        ...context.route.slots.map((item, index) => `${index + 1}. ${item}`),
        ...(context.blockedAuthors && context.blockedAuthors.length > 0
          ? [
              "以下作者已经在两条路线出现过，不要再用：",
              ...context.blockedAuthors.map((name) => `- ${name}`),
            ]
          : []),
        ...(context.exclude.length > 0
          ? ["以下书已经用过，不要出现：", ...context.exclude.map((title) => `- 《${title}》`)]
          : []),
        ...(context.pool && context.pool.length > 0
          ? [
              "全局候选池（优先从这里选；池里没有合适的，再补新书）：",
              ...context.pool.map(
                (book, index) =>
                  `${index + 1}. 《${book.title ?? ""}》 ${book.author ?? ""} [${book.slot ?? ""}] —— ${book.reason ?? ""}`,
              ),
            ]
          : []),
        "要求：",
        "1. 先看路线意图、不要收的范围和候选池；选 2–3 本最真正服务这条路线的书，不要为了覆盖清单硬塞。",
        "2. 全局候选池优先：池里有真正合适的就用池里的；池里没有，再补 1 本新书。",
        "3. slot 可填可不填；如果填，必须从本路线书位里原样选一个。",
        "4. primary / fit 可选：能说清这本书对应哪个覆盖点，就填；不强制每本各主责一条。",
        "5. 只放真正服务这条路的书；主题相关但更像别的路线的书不要放进来。",
        "6. 同一本书不能出现在两条路线；同一作者也尽量不超过两条路线。",
        "7. reason 只写一句 30 字以内的作用说明：这本书在这条路线上解决什么；不要写作者身份、获奖或地位，也不要复述简介。",
        outputLanguageRule(locale),
        titleFieldsRule(locale),
        ...bookSelectionRule(locale),
        '只输出 JSON，格式：{"books":[{"title":"书名","author":"作者","titleOriginal":"原文书名","year":1999,"slot":"书位（可选）","primary":0,"fit":"这本书如何回答该概念（可选）","reason":"推荐理由"}]}',
      ]
        .filter(Boolean)
        .join("\n"),
    },
  ];
}

// 补第 3 本：候选池里没有合适的第三本时，让模型从池外再推荐一本。
export function generateRouteFillPrompt(
  locale: Locale,
  context: {
    themeName: string;
    themeOverview: string;
    route: MapRoutePlan;
    existing: MapBookSuggestion[];
    exclude: string[];
    pool: MapBookSuggestion[];
  },
): ChatMessage[] {
  return [
    {
      role: "system",
      content:
        "你是一位严谨的选书编辑。只推荐你确信存在的书；书名、作者拿不准就返回空数组，禁止编造作者、版本或获奖记录。",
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
        ...(context.route.mustCover.length > 0
          ? [
              "可参考的覆盖点（不是硬性清单，能对应就对应）：",
              ...context.route.mustCover.map((item, index) => `${index}. ${item}`),
            ]
          : []),
        "书位（软提示，不要求一一填满）：",
        ...context.route.slots.map((item, index) => `${index + 1}. ${item}`),
        "这条路线目前已经选了：",
        ...context.existing.map((book) => `- 《${book.title ?? ""}》 ${book.author ?? ""}`),
        ...(context.pool.length > 0
          ? [
              "以下书已经在全局候选池里，这次不要再从池里选：",
              ...context.pool.map((book) => `- 《${book.title ?? ""}》`),
            ]
          : []),
        ...(context.exclude.length > 0
          ? ["以下书已经被其它路线用过，不要出现：", ...context.exclude.map((title) => `- 《${title}》`)]
          : []),
        "请从候选池之外再推荐 1 本真正服务这条路线的书，用来补足第 3 本。",
        "要求：",
        "1. 必须是候选池之外的书；池里已有的书不要重复推荐。",
        "2. 只推荐你确信存在的书；不确定就返回空数组。",
        "3. slot 可填可不填；如果填，必须从本路线书位里原样选一个。",
        "4. reason 只写一句 30 字以内的作用说明，不写作者身份、获奖或地位。",
        outputLanguageRule(locale),
        titleFieldsRule(locale),
        ...bookSelectionRule(locale),
        '只输出 JSON，格式：{"books":[{"title":"书名","author":"作者","titleOriginal":"原文书名","slot":"书位（可选）","reason":"作用说明"}]}；找不到合适的就输出 {"books":[]}。',
      ]
        .filter(Boolean)
        .join("\n"),
    },
  ];
}

// 二轮定制重规划：第一轮模板路线里多条凑不齐 3 本时，用已选书做种子重设 3 条路线。
export function generateCustomRoutesPrompt(
  locale: Locale,
  context: {
    themeName: string;
    themeDescription: string;
    overview: string;
    routes: MapRouteSuggestion[];
  },
): ChatMessage[] {
  const routeLines = context.routes.map((route, index) => {
    const books = (route.books ?? [])
      .map(
        (book) =>
          `《${book.title ?? ""}》${book.author ? ` ${book.author}` : ""}`,
      )
      .filter(Boolean)
      .join("、");
    return [
      `- ${route.label ?? `路线${index + 1}`}：${route.question ?? ""}`,
      ...(books ? [`  已有书：${books}`] : []),
    ].join("\n");
  });
  return [
    {
      role: "system",
      content:
        "你是一位阅读地图设计师。你只重新设计路线，不推荐新书；优先让已经选到的好书留在合适的位置。",
    },
    {
      role: "user",
      content: [
        `主题：${context.themeName}`,
        `说明：${context.themeDescription || "（无）"}`,
        context.overview ? `阅读脉络：${context.overview}` : "",
        "第一轮模板路线中，多条路线凑不齐 3 本书。请根据主题和已经选到的书，重新设计 3 条定制路线。",
        "第一轮路线与书目：",
        ...routeLines,
        "规则：",
        "1. 输出 3 条路线，key 用英文短横线；label 控制在 4–8 个字，要能看出读法，不能写「路线一」。",
        "2. question 和 audience 针对本主题写；mustCover 写 1–2 条具体、可被书覆盖的覆盖点。",
        "3. slots 写 3 个书型或角色（如「快速上手指南」「单项目实例」「检查清单」），不是具体书名。",
        "4. slots 和 mustCover 里不能出现具体书名、作者，也不要照抄第一轮的书名。",
        "5. 让上面已经选到的好书尽量能放进新路线；不要为了平均而硬拆。",
        "6. 这一步只设计路线，不推荐任何新书，输出里不能出现新的书名。",
        outputLanguageRule(locale),
        '只输出 JSON，格式：{"routes":[{"key":"...","label":"...","question":"...","audience":"...","mustCover":["覆盖点"],"slots":["书型1","书型2","书型3"]}]}',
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
    // 轻量契约：mustCover 最多 2 条，只作参考；3 个书位只作软提示
    mustCover: resolvedMust.slice(0, 2),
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

// 书名别名归一化：去掉中英文括号里的原文书名、去掉冒号副标题。
// 用来识别「R数据科学」和「R数据科学（R for Data Science）」这类同书不同写法。
function baseTitleKey(value: string): string {
  const raw = (value ?? "").trim();
  if (!raw) return "";
  const stripped = raw
    .replace(/[（(][^）)]*[）)]/g, "")
    .split(/[：:]/)[0]
    .trim();
  return titleKey(stripped || raw);
}

// 一本书可能同时用中文名和原文名出现，两个都参与去重。
function bookKeys(book: {
  title?: string;
  titleOriginal?: string;
}): string[] {
  const keys = new Set<string>();
  for (const value of [book.title, book.titleOriginal]) {
    const raw = (value ?? "").trim();
    if (!raw) continue;
    const full = titleKey(raw);
    const base = baseTitleKey(raw);
    if (full) keys.add(full);
    if (base) keys.add(base);
  }
  return [...keys];
}

// 候选池里没有被任何路线选中的书，保留为主题级「延伸阅读」，
// 避免主题相关但路线不契合的好书被直接丢掉。
export function collectExtras(
  candidatePool: MapBookSuggestion[],
  routes: MapRouteSuggestion[],
  limit = 6,
): MapBookSuggestion[] {
  const used = new Set(
    routes.flatMap((route) => (route.books ?? []).flatMap((book) => bookKeys(book))),
  );
  const extras: MapBookSuggestion[] = [];
  const seen = new Set<string>();
  for (const book of candidatePool) {
    const keys = bookKeys(book);
    if (keys.length === 0) continue;
    if (keys.some((key) => used.has(key) || seen.has(key))) continue;
    keys.forEach((key) => seen.add(key));
    extras.push(book);
    if (extras.length >= limit) break;
  }
  return extras;
}

// 合并多份书单并按别名去重；先出现的优先。
function mergeBookLists(lists: MapBookSuggestion[][]): MapBookSuggestion[] {
  const seen = new Set<string>();
  const merged: MapBookSuggestion[] = [];
  for (const book of lists.flat()) {
    const keys = bookKeys(book);
    if (keys.length === 0) continue;
    if (keys.some((key) => seen.has(key))) continue;
    keys.forEach((key) => seen.add(key));
    merged.push(book);
  }
  return merged;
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

// 从候选中选 2–3 本：优先覆盖 mustCover 与路线书位，其次优先来自全局候选池的书。
// 只有两本分别占住不同书位时，才允许停在 2 本；否则优先补第三本。
function selectBooks(
  candidates: MapBookSuggestion[],
  maxCount: number,
  mustCount: number,
  slotNames: string[] = [],
): MapBookSuggestion[] {
  if (candidates.length <= 2) return candidates;
  const normalizeSlot = (value: string) =>
    value.trim().toLowerCase().replace(/\s+/g, "");
  const wantedSlots = slotNames.map(normalizeSlot).filter(Boolean);
  let best: MapBookSuggestion[] = [];
  let bestScore = -Infinity;
  const sizes =
    maxCount > 2 ? [maxCount, maxCount - 1] : [maxCount];
  for (const size of sizes) {
    for (const combo of combinations(candidates, size)) {
      const covered = coveredIndices(combo, mustCount).size;
      const matchedSlots = new Set<string>();
      const slotMatches = combo.filter((book) => {
        const slot = normalizeSlot(book.slot ?? "");
        if (!slot) return false;
        const hit = wantedSlots.find(
          (wanted) =>
            wanted === slot || wanted.includes(slot) || slot.includes(wanted),
        );
        if (hit) matchedSlots.add(hit);
        return Boolean(hit);
      }).length;
      // 两本挤在同一个书位，说明这本书位没有更合适的人选；
      // 此时视为「预计不够」，让第三本参与竞争。
      const pairStrong = size === 2 && matchedSlots.size >= 2;
      const sizePenalty = size === 2 ? (pairStrong ? 0 : 30) : 12;
      const poolCount = combo.filter((book) => book.fromPool).length;
      const fitCount = combo.filter((book) => (book.fit ?? "").trim()).length;
      const orderPenalty =
        combo.reduce((sum, book) => sum + candidates.indexOf(book), 0) *
        0.001;
      const score =
        covered * 15 +
        slotMatches * 20 +
        poolCount * 8 +
        fitCount * 3 -
        sizePenalty -
        orderPenalty;
      if (score > bestScore) {
        bestScore = score;
        best = combo;
      }
    }
  }
  return best;
}

// 兜底：严格唯一选不满 2 本时，先用池里未用过的书补；仍不够才从其它路线
// 受控复用一本最贴合本书位的书。宁可降级，也不让整条路线空着。
function fallbackRouteBooks(
  plan: MapRoutePlan,
  pool: MapBookSuggestion[],
  usedKeys: Set<string>,
  usedBooks: MapBookSuggestion[],
  need: number,
  existing: MapBookSuggestion[],
): MapBookSuggestion[] {
  if (need <= 0) return [];
  const normalizeSlot = (value: string) =>
    value.trim().toLowerCase().replace(/\s+/g, "");
  const planSlots = plan.slots.map(normalizeSlot).filter(Boolean);
  const matchesPlan = (book: MapBookSuggestion) => {
    const slot = normalizeSlot(book.slot ?? "");
    return Boolean(
      slot &&
        planSlots.some(
          (wanted) =>
            wanted === slot || wanted.includes(slot) || slot.includes(wanted),
        ),
    );
  };
  const local = new Set(existing.flatMap((book) => bookKeys(book)));
  const takeUnique = (books: MapBookSuggestion[]) => {
    const out: MapBookSuggestion[] = [];
    for (const book of books) {
      const keys = bookKeys(book);
      if (keys.length === 0 || keys.some((key) => local.has(key))) continue;
      keys.forEach((key) => local.add(key));
      out.push(book);
    }
    return out;
  };

  const unused = takeUnique(
    pool.filter(
      (book) =>
        !bookKeys(book).some((key) => usedKeys.has(key)),
    ),
  ).sort((a, b) => Number(matchesPlan(b)) - Number(matchesPlan(a)));
  const picked: MapBookSuggestion[] = unused.slice(0, need).map((book) => ({
    ...book,
    fromPool: true,
    reused: undefined,
  }));
  if (picked.length < need) {
    const reuse = takeUnique(usedBooks.filter(matchesPlan))[0];
    if (reuse) picked.push({ ...reuse, reused: true });
  }
  return picked;
}

// 给一条路线选 2–3 本书：先按书位与概念覆盖挑，未覆盖完时带缺项重试一次。
// 跨路线严格不重复；优先从全局候选池里选。
async function pickRouteBooks(
  settings: AiSettings,
  locale: Locale,
  context: { name: string; description: string },
  skeleton: GeneratedEntryMap,
  route: MapRouteSuggestion,
  used: Map<string, number>,
  usedBooks: MapBookSuggestion[],
  authorUses: Map<string, { name: string; count: number }>,
  candidatePool: MapBookSuggestion[] = [],
): Promise<MapBookSuggestion[]> {
  const plan = planForRoute(skeleton.kind, route, locale);
  // 严格不重复：只要在别的路线出现过（含别名写法），就不再出现
  const excludeKeys = new Set<string>();
  for (const book of usedBooks) {
    for (const key of bookKeys(book)) excludeKeys.add(key);
  }
  for (const title of used.keys()) {
    if (title.trim()) excludeKeys.add(titleKey(title));
  }
  const exclude = Array.from(
    new Set(
      usedBooks
        .map((book) => (book.title ?? "").trim())
        .filter(Boolean)
        .concat([...used.keys()]),
    ),
  );
  const blockedAuthorKeys = new Set(
    [...authorUses.entries()].filter(([, item]) => item.count >= 2).map(([key]) => key),
  );
  const blockedAuthors = [...blockedAuthorKeys].map((key) => authorUses.get(key)?.name ?? key);
  const poolKeys = new Set(candidatePool.flatMap((book) => bookKeys(book)));
  let best: MapBookSuggestion[] = [];

  for (let attempt = 0; attempt < 2; attempt++) {
    const raw = await chat(
      settings,
      generateRouteShelfPrompt(locale, {
        themeName: context.name,
        themeOverview: skeleton.overview?.trim() ?? "",
        route: plan,
        exclude,
        pool: candidatePool,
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
      const titleOriginal = (book?.titleOriginal ?? "").trim();
      const reason = (book?.reason ?? "").trim();
      const keys = bookKeys({ title, titleOriginal });
      const author = cleanAuthor(book?.author);
      if (
        !title ||
        !reason ||
        keys.length === 0 ||
        keys.some((key) => seen.has(key) || excludeKeys.has(key))
      ) {
        continue;
      }
      keys.forEach((key) => seen.add(key));
      allCandidates.push({
        title,
        titleOriginal,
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
        fromPool: keys.some((key) => poolKeys.has(key)) || undefined,
      });
      if (allCandidates.length === 5) break;
    }

    // 模型没写到的池中书补进候选：优先补书位匹配本路线的，最多再补 6 本
    const slotKey = (value?: string) =>
      (value ?? "").trim().toLowerCase().replace(/\s+/g, "");
    const planSlots = plan.slots.map(slotKey).filter(Boolean);
    const matchesPlan = (book: MapBookSuggestion) => {
      const slot = slotKey(book.slot);
      return Boolean(
        slot &&
          planSlots.some(
            (wanted) =>
              wanted === slot || wanted.includes(slot) || slot.includes(wanted),
          ),
      );
    };
    const orderedPool = [...candidatePool].sort(
      (a, b) => Number(matchesPlan(b)) - Number(matchesPlan(a)),
    );
    for (const book of orderedPool) {
      if (allCandidates.length >= 10) break;
      const title = (book.title ?? "").trim();
      const keys = bookKeys(book);
      if (
        !title ||
        keys.length === 0 ||
        keys.some((key) => seen.has(key) || excludeKeys.has(key))
      ) {
        continue;
      }
      keys.forEach((key) => seen.add(key));
      allCandidates.push({ ...book, fromPool: true });
    }

    // 优先没用过两次的作者；实在不够 2 本时再放开，避免整条路线被跳过
    const fresh = allCandidates.filter(
      (book) => !book.author || !blockedAuthorKeys.has(titleKey(book.author)),
    );
    const candidates = fresh.length >= 2 ? fresh : allCandidates;

    const selected = selectBooks(
      candidates,
      3,
      plan.mustCover.length,
      plan.slots,
    );
    const selectedCovered = coveredIndices(selected, plan.mustCover.length).size;
    const bestCovered = coveredIndices(best, plan.mustCover.length).size;
    if (
      best.length === 0 ||
      selectedCovered > bestCovered ||
      (selectedCovered === bestCovered && selected.length > best.length)
    ) {
      best = selected;
    }
    // 轻量契约：拿到 2 本以上就收手，不再为「覆盖缺失概念」重试
    if (best.length >= 2) break;
  }

  // 两本已占住两个不同书位时，允许停在 2 本；
  // 否则说明这本书位没有合适人选，再从候选池之外补 1 本。
  if (best.length === 2) {
    const normalizeSlot = (value?: string) =>
      (value ?? "").trim().toLowerCase().replace(/\s+/g, "");
    const wantedSlots = plan.slots.map((slot) => normalizeSlot(slot)).filter(Boolean);
    const matchedSlots = new Set<string>();
    for (const book of best) {
      const slot = normalizeSlot(book.slot);
      if (!slot) continue;
      const hit = wantedSlots.find(
        (wanted) =>
          wanted === slot || wanted.includes(slot) || slot.includes(wanted),
      );
      if (hit) matchedSlots.add(hit);
    }
    if (matchedSlots.size < 2) {
      try {
        const raw = await chat(
          settings,
          generateRouteFillPrompt(locale, {
            themeName: context.name,
            themeOverview: skeleton.overview?.trim() ?? "",
            route: plan,
            existing: best,
            exclude: [
              ...exclude,
              ...best.map((book) => (book.title ?? "").trim()).filter(Boolean),
            ],
            pool: candidatePool,
          }),
          { temperature: 0.4, json: true, thinking: false },
        );
        const parsed = parseJsonReply<{ books?: MapBookSuggestion[] }>(raw);
        const takenKeys = new Set<string>([
          ...excludeKeys,
          ...best.flatMap((book) => bookKeys(book)),
        ]);
        const poolKeysLocal = new Set(candidatePool.flatMap((book) => bookKeys(book)));
        for (const book of parsed.books ?? []) {
          const title = (book?.title ?? "").trim();
          const titleOriginal = (book?.titleOriginal ?? "").trim();
          const reason = (book?.reason ?? "").trim();
          const keys = bookKeys({ title, titleOriginal });
          if (!title || !reason || keys.length === 0) continue;
          // 必须来自候选池之外，且不能与已用书或本路线已选书重复
          if (keys.some((key) => takenKeys.has(key) || poolKeysLocal.has(key))) continue;
          best.push({
            title,
            titleOriginal,
            author: cleanAuthor(book?.author),
            reason,
            slot: (book?.slot ?? "").trim(),
            primary: cleanPrimary(book?.primary, plan.mustCover.length),
            fit: (book?.fit ?? "").trim(),
            filled: true,
          });
          break;
        }
      } catch {
        // 补书失败就保持 2 本
      }
    }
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
    const raw = await chat(
      settings,
      generateRouteShelfPrompt(locale, {
        themeName: context.name,
        themeOverview: skeleton.overview?.trim() ?? "",
        route: plan,
        exclude,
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

// 核对可能把不同写法修正成同一个书名，导致跨路线重复；
// 严格只保留第一次出现，之后替换掉。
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
    // 同一条路线里书名必须唯一；核对阶段可能把两本不同的书改成同一个书名。
    // 去重按 bookKeys（含原文名与去括号/副标题的别名）判断。
    const local = new Set<string>();
    books.forEach((book, index) => {
      const keys = bookKeys(book);
      let duplicate = false;
      for (const key of keys) {
        const count = (counts.get(key) ?? 0) + 1;
        counts.set(key, count);
        if (local.has(key) || count > 1) duplicate = true;
      }
      keys.forEach((key) => local.add(key));
      if (duplicate) indexes.push(index);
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

function defaultAudience(locale: Locale): string {
  return locale === "zh"
    ? "想回答这个问题的读者"
    : "Readers who want to answer this question";
}

// 骨架步骤：只产路线，不选书。
// 拆分接口后由 /api/themes/[id]/map 调用，地图快照直接存这里的结果。
export async function generateMapSkeleton(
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
  if (!skeleton) throw new Error("阅读地图生成失败，请重试");
  const map = skeleton;
  // 模板类地图要求 4 条路线按模板顺序排列；模型漏写 key 时按顺序补上，
  // 这样 mustCover / slots / label 仍能回落到模板。
  const templateRoutes =
    map.kind && map.kind !== "custom" ? MAP_TEMPLATES[map.kind].routes : [];
  const routes = (map.routes ?? [])
    .map((route, index) => {
      // custom 地图也要有 key，单路线接口靠它定位
      const fallbackKey = templateRoutes[index]?.key ?? `route-${index + 1}`;
      return route.key ? route : { ...route, key: fallbackKey };
    })
    .filter((route) => planForRoute(map.kind, route, locale).label)
    // 骨架阶段就把模板兜底结果写进快照，单路线接口不再重新推断
    .map((route) => {
      const plan = planForRoute(map.kind, route, locale);
      return {
        ...route,
        label: plan.label || route.label,
        question: route.question?.trim() || plan.question,
        audience: route.audience?.trim() || defaultAudience(locale),
        mustCover: plan.mustCover,
        slots: plan.slots,
      };
    });
  if (routes.length === 0) throw new Error("阅读地图没有生成路线，请重试");
  return { ...map, routes };
}

export interface RouteGenerationContext {
  themeName: string;
  themeDescription: string;
  // 已保存的地图快照，路线与 mustCover / slots 都以它为准
  skeleton: GeneratedEntryMap;
  routeKey: string;
  // 其它路线已选好的书：用于严格排除跨路线重复
  usedRoutes?: { key?: string; books?: MapBookSuggestion[] }[];
  // 全局候选池：优先从这里给路线分书
  candidatePool?: MapBookSuggestion[];
}

// 全局候选池：骨架之后先统一选一批书，再交给各路线分配。
// 失败时返回空数组，路线仍可按旧逻辑自行选书。
export async function generateCandidatePool(
  settings: AiSettings,
  locale: Locale,
  context: {
    name: string;
    description: string;
    skeleton: GeneratedEntryMap;
  },
): Promise<MapBookSuggestion[]> {
  const routes = context.skeleton.routes ?? [];
  if (routes.length === 0) return [];
  const promptContext = {
    themeName: context.name,
    themeOverview: context.skeleton.overview?.trim() ?? "",
    routes: routes.map((route) => ({
      label: route.label ?? "",
      question: route.question ?? "",
      slots: planForRoute(context.skeleton.kind, route, locale).slots,
    })),
  };
  let bestPool: MapBookSuggestion[] = [];
  for (let attempt = 0; attempt < 2; attempt++) {
    const raw = await chat(
      settings,
      generateCandidatePoolPrompt(locale, promptContext),
      { temperature: 0.5, json: true, thinking: false },
    );
    let parsed: { books?: MapBookSuggestion[] };
    try {
      parsed = parseJsonReply<{ books?: MapBookSuggestion[] }>(raw);
    } catch {
      continue;
    }
    const seen = new Set<string>();
    const pool: MapBookSuggestion[] = [];
    for (const book of parsed.books ?? []) {
      const title = (book?.title ?? "").trim();
      const titleOriginal = (book?.titleOriginal ?? "").trim();
      const reason = (book?.reason ?? "").trim();
      const keys = bookKeys({ title, titleOriginal });
      if (
        !title ||
        !reason ||
        keys.length === 0 ||
        keys.some((key) => seen.has(key))
      ) {
        continue;
      }
      keys.forEach((key) => seen.add(key));
      pool.push({
        title,
        titleOriginal,
        author: cleanAuthor(book?.author),
        reason,
        slot: (book?.slot ?? "").trim(),
      });
      if (pool.length === 12) break;
    }
    if (pool.length > bestPool.length) bestPool = pool;
    if (pool.length >= 6) return pool;
  }
  return bestPool.length >= 3 ? bestPool : [];
}

// 单路线步骤：为一条路线选 2–3 本书并核对。
// 接口拆开后由 /api/themes/[id]/map/routes/[key] 调用；已有路线通过 usedRoutes 传进来。
export async function generateRouteBooks(
  settings: AiSettings,
  locale: Locale,
  context: RouteGenerationContext,
): Promise<{ route: MapRouteSuggestion; books: MapBookSuggestion[] }> {
  const routes = context.skeleton.routes ?? [];
  const route = routes.find((item) => (item.key ?? "") === context.routeKey);
  if (!route) throw new Error("路线不存在");

  const plan = planForRoute(context.skeleton.kind, route, locale);
  const theme = { name: context.themeName, description: context.themeDescription };
  const used = new Map<string, number>();
  const usedBooks: MapBookSuggestion[] = [];
  const authorUses = new Map<string, { name: string; count: number }>();
  for (const other of context.usedRoutes ?? []) {
    for (const book of other.books ?? []) {
      const title = (book.title ?? "").trim();
      if (title) used.set(title, (used.get(title) ?? 0) + 1);
      usedBooks.push(book);
      const author = cleanAuthor(book.author);
      if (author) {
        const key = titleKey(author);
        const prev = authorUses.get(key);
        authorUses.set(key, {
          name: prev?.name ?? author,
          count: (prev?.count ?? 0) + 1,
        });
      }
    }
  }

  let picked = await pickRouteBooks(
    settings,
    locale,
    theme,
    context.skeleton,
    route,
    used,
    usedBooks,
    authorUses,
    context.candidatePool ?? [],
  );
  // 严格唯一凑不满 2 本时走兜底：优先补池中未用书，最后才受控复用一本。
  // 兜底书不再走核对，避免二次调用把好不容易补上的书又换掉。
  let usedFallback = false;
  if (picked.length < 2) {
    usedFallback = true;
    const usedKeys = new Set(usedBooks.flatMap((book) => bookKeys(book)));
    picked = [
      ...picked,
      ...fallbackRouteBooks(
        plan,
        context.candidatePool ?? [],
        usedKeys,
        usedBooks,
        2 - picked.length,
        picked,
      ),
    ];
  }
  if (picked.length === 0) return { route, books: [] };
  if (usedFallback) return { route, books: picked };

  const verified = await verifyRouteBooks(settings, locale, context.themeName, plan, picked);
  let books = verified.books;
  if (verified.unknown.length > 0) {
    const exclude = [
      ...(context.usedRoutes ?? []).flatMap((item) =>
        (item.books ?? []).map((book) => book.title ?? ""),
      ),
      ...books.map((book) => book.title ?? ""),
    ].filter(Boolean);
    books = await replaceUnknownBooks(
      settings,
      locale,
      theme,
      context.skeleton,
      plan,
      books,
      verified.unknown,
      exclude,
    );
  }

  return {
    route,
    books: await dedupeRouteBooks(
      settings,
      locale,
      theme,
      context.skeleton,
      plan,
      books,
      context.usedRoutes ?? [],
    ),
  };
}

// 核对可能把同一路线里的两本书改成同一个书名；跨路线同名也要控制在两条以内。
async function dedupeRouteBooks(
  settings: AiSettings,
  locale: Locale,
  context: { name: string; description: string },
  skeleton: GeneratedEntryMap,
  plan: MapRoutePlan,
  books: MapBookSuggestion[],
  usedRoutes: { key?: string; books?: MapBookSuggestion[] }[],
): Promise<MapBookSuggestion[]> {
  const counts = new Map<string, number>();
  for (const other of usedRoutes) {
    for (const book of other.books ?? []) {
      for (const key of bookKeys(book)) {
        counts.set(key, (counts.get(key) ?? 0) + 1);
      }
    }
  }
  const marks: number[] = [];
  const local = new Set<string>();
  books.forEach((book, index) => {
    // 受控复用是兜底手段，不参与跨路线去重
    if (book.reused) return;
    const keys = bookKeys(book);
    let duplicate = false;
    for (const key of keys) {
      const count = (counts.get(key) ?? 0) + 1;
      counts.set(key, count);
      if (local.has(key) || count > 1) duplicate = true;
    }
    keys.forEach((key) => local.add(key));
    if (duplicate) marks.push(index);
  });
  if (marks.length === 0) return books;

  const allTitles = [
    ...usedRoutes.flatMap((item) => (item.books ?? []).map((book) => book.title ?? "")),
    ...books.map((book) => book.title ?? ""),
  ].filter(Boolean);

  return replaceUnknownBooks(
    settings,
    locale,
    context,
    skeleton,
    plan,
    books,
    marks,
    allTitles,
  );
}

// 选定书之后的收尾：核对、替换不存在或偏题的书、跨路线去重、补足 2 本。
// 首次生成与二轮定制重规划共用，避免两套逻辑漂移。
async function finalizePickedRoutes(
  settings: AiSettings,
  locale: Locale,
  context: { name: string; description: string },
  skeleton: GeneratedEntryMap,
  pickedRoutes: { route: MapRouteSuggestion; plan: MapRoutePlan; books: MapBookSuggestion[] }[],
  candidatePool: MapBookSuggestion[],
  usedTitles: string[],
): Promise<{ routes: MapRouteSuggestion[]; partial: boolean; extras: MapBookSuggestion[] }> {
  const partial = pickedRoutes.length < 3;
  if (pickedRoutes.length === 0) throw new Error("not-enough-books");

  // 核对之间互不依赖，按路线并行，避免串行等待
  const verified = await Promise.all(
    pickedRoutes.map(({ plan, books }) =>
      verifyRouteBooks(settings, locale, context.name, plan, books),
    ),
  );
  const allTitles = [
    ...usedTitles,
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
    usedTitles,
  );

  // 最后一道确定性去重：核对与替换可能把不同写法修正成同一本书。
  // 这里不再依赖模型重写，按路线顺序保留第一次出现，并从池里补足 2 本。
  const seenFinal = new Set<string>();
  const finalUsed: MapBookSuggestion[] = [];
  const uniqueRoutes = dedupedRoutes.map(({ route, plan, books }) => {
    const kept: MapBookSuggestion[] = [];
    for (const book of books) {
      const keys = bookKeys(book);
      if (keys.some((key) => seenFinal.has(key))) continue;
      keys.forEach((key) => seenFinal.add(key));
      kept.push(book);
    }
    if (kept.length < 2) {
      const filled = fallbackRouteBooks(
        plan,
        candidatePool,
        seenFinal,
        [...finalUsed, ...kept],
        2 - kept.length,
        kept,
      );
      for (const book of filled) {
        bookKeys(book).forEach((key) => seenFinal.add(key));
        kept.push(book);
      }
    }
    finalUsed.push(...kept);
    return { route, plan, books: kept };
  });

  const filled: MapRouteSuggestion[] = uniqueRoutes.map(({ route, plan, books }) => ({
    ...route,
    label: plan.label || route.label,
    question: route.question?.trim() || plan.question,
    audience: route.audience?.trim() || defaultAudience(locale),
    mustCover: plan.mustCover,
    slots: plan.slots,
    books,
  }));
  const extras = collectExtras(candidatePool, filled);
  return { routes: filled, partial, extras };
}

// 按路线顺序串行选书：后一条路线要参考前面已用的书名与作者。
// 首次生成和二轮定制重规划共用。
async function pickAllRouteBooks(
  settings: AiSettings,
  locale: Locale,
  context: { name: string; description: string },
  skeleton: GeneratedEntryMap,
  candidatePool: MapBookSuggestion[],
): Promise<{
  pickedRoutes: { route: MapRouteSuggestion; plan: MapRoutePlan; books: MapBookSuggestion[] }[];
  usedTitles: string[];
}> {
  const routes = skeleton.routes ?? [];
  const used = new Map<string, number>();
  const authorUses = new Map<string, { name: string; count: number }>();
  const usedBooks: MapBookSuggestion[] = [];
  const pickedRoutes: { route: MapRouteSuggestion; plan: MapRoutePlan; books: MapBookSuggestion[] }[] = [];

  for (const route of routes) {
    const plan = planForRoute(skeleton.kind, route, locale);
    let picked = await pickRouteBooks(
      settings,
      locale,
      context,
      skeleton,
      route,
      used,
      usedBooks,
      authorUses,
      candidatePool,
    );
    // 严格唯一凑不满 2 本时走兜底：优先补池中未用书，最后才受控复用一本
    if (picked.length < 2) {
      const usedKeys = new Set(usedBooks.flatMap((book) => bookKeys(book)));
      picked = [
        ...picked,
        ...fallbackRouteBooks(
          plan,
          candidatePool,
          usedKeys,
          usedBooks,
          2 - picked.length,
          picked,
        ),
      ];
    }
    // 单条路线至少 2 本；凑不满 2 本才跳过，整张图至少保留 3 条路线
    if (picked.length < 2) continue;
    for (const book of picked) {
      const title = (book.title ?? "").trim();
      used.set(title, (used.get(title) ?? 0) + 1);
      usedBooks.push(book);
      const author = (book.author ?? "").trim();
      if (author) {
        const key = titleKey(author);
        const prev = authorUses.get(key);
        authorUses.set(key, {
          name: prev?.name ?? author,
          count: (prev?.count ?? 0) + 1,
        });
      }
    }
    pickedRoutes.push({ route, plan, books: picked });
  }
  return { pickedRoutes, usedTitles: [...used.keys()] };
}

// 两步生成入口：先出骨架，再按路线顺序逐条选书。
// 顺序执行是为了累计每本书已出现的路线数，据此决定排除还是允许复用一本。
export async function generateEntryMap(
  settings: AiSettings,
  locale: Locale,
  context: { name: string; description: string },
): Promise<GeneratedEntryMap> {
  const skeleton = await generateMapSkeleton(settings, locale, context);
  // 先生成全局候选池；失败时退回旧行为，不阻断地图生成
  try {
    const pool = await generateCandidatePool(settings, locale, {
      ...context,
      skeleton,
    });
    if (pool.length > 0) skeleton.candidatePool = pool;
  } catch {
    // 忽略候选池失败
  }
  const candidatePool = skeleton.candidatePool ?? [];
  const { pickedRoutes, usedTitles } = await pickAllRouteBooks(
    settings,
    locale,
    context,
    skeleton,
    candidatePool,
  );
  const { routes: filled, partial, extras } = await finalizePickedRoutes(
    settings,
    locale,
    context,
    skeleton,
    pickedRoutes,
    candidatePool,
    usedTitles,
  );
  const current: GeneratedEntryMap = {
    ...skeleton,
    routes: filled,
    ...(extras.length > 0 ? { extras } : {}),
    ...(partial ? { partial: true } : {}),
  };
  // 第一轮多条路线不足 3 本时，直接转 3 条定制路线；失败则保留当前地图。
  const shortRoutes = filled.filter((route) => (route.books ?? []).length < 3).length;
  const tooShort = filled.some((route) => (route.books ?? []).length < 2);
  if (shortRoutes >= 2 || tooShort) {
    try {
      return await replanCustomRoutes(settings, locale, context, current);
    } catch {
      // 重规划失败时保留第一轮结果
    }
  }
  return current;
}

// 二轮定制重规划：第一轮有多条路线不足 3 本时，用已选书做种子重设 3 条定制路线，
// 再按新路线重新分配/补书；好书的候选仍留在池里，不会被直接丢掉。
export async function replanCustomRoutes(
  settings: AiSettings,
  locale: Locale,
  context: { name: string; description: string },
  map: GeneratedEntryMap,
): Promise<GeneratedEntryMap> {
  const oldRoutes = map.routes ?? [];
  if (oldRoutes.length === 0) throw new Error("not-enough-books");

  const seedBooks = mergeBookLists(oldRoutes.map((route) => route.books ?? []));
  const raw = await chat(
    settings,
    generateCustomRoutesPrompt(locale, {
      themeName: context.name,
      themeDescription: context.description,
      overview: map.overview?.trim() ?? "",
      routes: oldRoutes,
    }),
    { temperature: 0.4, json: true, thinking: false },
  );
  let parsed: { routes?: MapRouteSuggestion[] };
  try {
    parsed = parseJsonReply<{ routes?: MapRouteSuggestion[] }>(raw);
  } catch {
    throw new Error("阅读地图生成失败，请重试");
  }

  const customRoutes = (parsed.routes ?? []).slice(0, 3).map((route, index) => {
    const plan = planForRoute("custom", route, locale);
    const key = (route.key ?? "").trim() || `custom-${index + 1}`;
    return {
      ...route,
      key,
      label: plan.label || route.label || `路线 ${index + 1}`,
      question: route.question?.trim() || plan.question,
      audience: route.audience?.trim() || defaultAudience(locale),
      mustCover: plan.mustCover,
      slots: plan.slots,
    };
  });
  if (customRoutes.length < 3) throw new Error("路线生成不完整，请重试");
  // 路线 key 必须唯一，单路线接口和 entry_route_ids 都依赖它
  const seenKeys = new Set<string>();
  customRoutes.forEach((route, index) => {
    let key = route.key ?? `custom-${index + 1}`;
    while (seenKeys.has(key)) key = `${key}-${index + 1}`;
    route.key = key;
    seenKeys.add(key);
  });

  const skeleton: GeneratedEntryMap = {
    ...map,
    kind: "custom",
    routes: customRoutes,
  };
  const combinedPool = mergeBookLists([map.candidatePool ?? [], seedBooks]);
  const { pickedRoutes, usedTitles } = await pickAllRouteBooks(
    settings,
    locale,
    context,
    skeleton,
    combinedPool,
  );
  const { routes: filled, partial, extras } = await finalizePickedRoutes(
    settings,
    locale,
    context,
    skeleton,
    pickedRoutes,
    combinedPool,
    usedTitles,
  );
  return {
    ...skeleton,
    routes: filled,
    candidatePool: combinedPool,
    ...(extras.length > 0 ? { extras } : {}),
    ...(partial ? { partial: true } : {}),
  };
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
