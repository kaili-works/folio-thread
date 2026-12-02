import { keyPointRules, outputLanguageRule, reasonRules } from "@/lib/ai-locale";
import type { Locale } from "@/i18n/locale";

// 体验版的 AI 调用：浏览器直连 OpenAI 兼容的 /chat/completions。
// Key 只写 sessionStorage（关闭标签页即失效），provider / model 写 localStorage。

export type AiProvider = "deepseek" | "openai";

export interface AiSettings {
  provider: AiProvider;
  key: string;
  model: string;
}

export const PROVIDERS: Record<
  AiProvider,
  { label: string; baseUrl: string; models: string[] }
> = {
  deepseek: {
    label: "DeepSeek",
    baseUrl: "https://api.deepseek.com",
    models: ["deepseek-chat", "deepseek-reasoner"],
  },
  openai: {
    label: "OpenAI",
    baseUrl: "https://api.openai.com/v1",
    models: ["gpt-4o-mini", "gpt-4o"],
  },
};

const PROVIDER_KEY = "ft_demo_ai_provider";
const MODEL_KEY = "ft_demo_ai_model";
const KEY_KEY = "ft_demo_ai_key";

export function loadAiSettings(): AiSettings {
  let provider: AiProvider = "deepseek";
  let model = "";
  try {
    provider = localStorage.getItem(PROVIDER_KEY) === "openai" ? "openai" : "deepseek";
    model = localStorage.getItem(MODEL_KEY) ?? "";
  } catch {
    // 隐私模式：用默认值
  }
  let key = "";
  try {
    key = sessionStorage.getItem(KEY_KEY) ?? "";
  } catch {
    // 同上
  }
  return { provider, key, model: model || PROVIDERS[provider].models[0] };
}

export function saveAiSettings(settings: AiSettings): void {
  try {
    localStorage.setItem(PROVIDER_KEY, settings.provider);
    localStorage.setItem(MODEL_KEY, settings.model);
    sessionStorage.setItem(KEY_KEY, settings.key);
  } catch {
    // 写入失败只影响本次配置
  }
}

export function clearAiKey(): void {
  try {
    sessionStorage.removeItem(KEY_KEY);
  } catch {
    // 忽略
  }
}

export function hasAiKey(settings: AiSettings = loadAiSettings()): boolean {
  return Boolean(settings.key.trim());
}

export type TestResult = { ok: boolean; detail: string };

// 用 GET /models 验证 key：不消耗 token，也能区分 key 无效 / 网络不通
export async function testConnection(settings: AiSettings): Promise<TestResult> {
  if (!settings.key.trim()) return { ok: false, detail: "no-key" };
  try {
    const res = await fetch(`${PROVIDERS[settings.provider].baseUrl}/models`, {
      headers: { Authorization: `Bearer ${settings.key.trim()}` },
    });
    return { ok: res.ok, detail: String(res.status) };
  } catch {
    return { ok: false, detail: "network" };
  }
}

export interface ChatMessage {
  role: "system" | "user";
  content: string;
}

export async function chat(settings: AiSettings, messages: ChatMessage[]): Promise<string> {
  if (!settings.key.trim()) throw new Error("missing-key");
  const res = await fetch(`${PROVIDERS[settings.provider].baseUrl}/chat/completions`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${settings.key.trim()}`,
    },
    body: JSON.stringify({
      model: settings.model,
      messages,
      temperature: 0.7,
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

export function generateThemePrompt(
  locale: Locale,
  context: { name: string; description: string },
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
        "请推荐 5-6 本可以按顺序读完的书，按由浅入深排序，覆盖该主题的核心脉络。",
        ...reasonRules(locale),
        outputLanguageRule(locale),
        '只输出 JSON，格式：{"books":[{"title":"书名","author":"作者","reason":"推荐理由"}]}',
      ].join("\n"),
    },
  ];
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
        '只输出 JSON，格式：{"title":"书名","author":"作者","reason":"推荐理由"}',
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
