import type { Locale } from "@/i18n/locale";
import {
  getBookData,
  listAllItems,
  listAllProgress,
  listThemes,
  type ListItemRecord,
  type Localized,
  type ThemeRecord,
} from "./db";

// 与正式版一致的估算口径：300 字 / 分钟
const READING_SPEED = 300;

export interface PackChapter {
  index: number;
  title: string;
  words: number;
  minutes: number;
}

export interface PackBook {
  theme_id: string;
  theme_name: string;
  budget_minutes: number;
  document_id: string;
  title: string;
  author: string;
  chapters: PackChapter[];
}

export interface TodayPack {
  books: PackBook[];
  chapters: number;
  total_minutes: number;
}

function pick(value: Localized, locale: Locale): string {
  return value[locale] || value.zh;
}

// 单本书：从第一个未完成章节开始按预算累加，超出截断（至少选一章）
async function sliceBook(
  theme: ThemeRecord,
  item: ListItemRecord,
  completedMap: Record<string, number[]>,
  locale: Locale,
): Promise<PackBook | null> {
  if (!item.document_id) return null;

  const book = await getBookData(item.document_id);
  if (!book) return null;

  const completed = new Set(completedMap[item.document_id] ?? []);
  const budgetWords = (theme.daily_budget_minutes || 30) * READING_SPEED;
  const chapters: PackChapter[] = [];
  let used = 0;

  for (let index = 0; index < book.chapters.length; index += 1) {
    if (completed.has(index)) continue;
    const chapter = book.chapters[index];
    const words = chapter.word_count || 0;
    if (chapters.length > 0 && used + words > budgetWords) break;
    chapters.push({
      index,
      title: chapter.title || String(index + 1),
      words,
      minutes: Math.max(1, Math.round(words / READING_SPEED)),
    });
    used += words;
    if (used >= budgetWords) break;
  }

  if (chapters.length === 0) return null;

  return {
    theme_id: theme.id,
    theme_name: pick(theme.name, locale),
    budget_minutes: theme.daily_budget_minutes || 30,
    document_id: item.document_id,
    title: pick(item.title, locale),
    author: pick(item.author, locale),
    chapters,
  };
}

// 单个主题：按顺序找第一本「读完还有剩余章节」的已绑定书
async function sliceTheme(
  theme: ThemeRecord,
  items: ListItemRecord[],
  completedMap: Record<string, number[]>,
  locale: Locale,
): Promise<PackBook | null> {
  const candidates = items
    .filter(
      (item) =>
        item.theme_id === theme.id && item.status !== "shelved" && item.document_id,
    )
    .sort((a, b) => a.order_index - b.order_index);

  for (const item of candidates) {
    const sliced = await sliceBook(theme, item, completedMap, locale);
    if (sliced) return sliced;
  }
  return null;
}

/**
 * 生成今天的份额（纯计算，不落库）：
 * 优先主题优先，全部排不出来时回退到普通主题；搁置主题永远不参与。
 * 勾掉一章后重新调用即可得到重新切分的份额。
 */
export async function buildTodayPack(locale: Locale): Promise<TodayPack> {
  const [themes, items, completedMap] = await Promise.all([
    listThemes(),
    listAllItems(),
    listAllProgress(),
  ]);

  const candidates = themes.filter((theme) => theme.status !== "shelved");
  const priorityThemes = candidates.filter((theme) => theme.status === "priority");

  const run = async (source: ThemeRecord[]): Promise<PackBook[]> => {
    const results = await Promise.all(
      source.map((theme) => sliceTheme(theme, items, completedMap, locale)),
    );
    return results.filter((book): book is PackBook => book !== null);
  };

  let books = await run(priorityThemes.length > 0 ? priorityThemes : candidates);

  if (priorityThemes.length > 0 && books.length === 0) {
    const normal = candidates.filter((theme) => theme.status !== "priority");
    books = await run(normal);
  }

  const chapterCount = books.reduce((sum, book) => sum + book.chapters.length, 0);
  const totalMinutes = books.reduce(
    (sum, book) => sum + book.chapters.reduce((acc, chapter) => acc + chapter.minutes, 0),
    0,
  );

  return { books, chapters: chapterCount, total_minutes: totalMinutes };
}
