import type { Locale } from "@/i18n/locale";
import { listAllNotes } from "./aiDb";
import { getBookData, listAllItems, listAllProgress, listThemes } from "./db";

export interface ThemeStat {
  id: string;
  name: string;
  status: string;
  budget: number;
  items: number;
  bound: number;
  chaptersTotal: number;
  chaptersRead: number;
  wordsTotal: number;
  wordsRead: number;
  pct: number;
}

export interface StatsSummary {
  themes: ThemeStat[];
  totals: {
    themes: number;
    items: number;
    bound: number;
    chaptersTotal: number;
    chaptersRead: number;
    wordsRead: number;
    notes: number;
    pct: number;
  };
}

function pickName(name: { zh: string; en: string }, locale: Locale): string {
  return name[locale] || name.zh;
}

export async function buildStats(locale: Locale): Promise<StatsSummary> {
  const [themes, items, progress, notes] = await Promise.all([
    listThemes(),
    listAllItems(),
    listAllProgress(),
    listAllNotes(),
  ]);

  const themeStats: ThemeStat[] = [];

  for (const theme of themes) {
    const own = items.filter((item) => item.theme_id === theme.id);
    const bound = own.filter((item) => item.document_id);

    let chaptersTotal = 0;
    let chaptersRead = 0;
    let wordsTotal = 0;
    let wordsRead = 0;

    for (const item of bound) {
      const book = await getBookData(item.document_id as string);
      if (!book) continue;
      const done = new Set(progress[item.document_id as string] ?? []);
      book.chapters.forEach((chapter, index) => {
        const words = chapter.word_count || 0;
        chaptersTotal += 1;
        wordsTotal += words;
        if (done.has(index)) {
          chaptersRead += 1;
          wordsRead += words;
        }
      });
    }

    themeStats.push({
      id: theme.id,
      name: pickName(theme.name, locale),
      status: theme.status,
      budget: theme.daily_budget_minutes,
      items: own.length,
      bound: bound.length,
      chaptersTotal,
      chaptersRead,
      wordsTotal,
      wordsRead,
      pct: chaptersTotal > 0 ? Math.round((chaptersRead / chaptersTotal) * 100) : 0,
    });
  }

  const chaptersTotal = themeStats.reduce((sum, stat) => sum + stat.chaptersTotal, 0);
  const chaptersRead = themeStats.reduce((sum, stat) => sum + stat.chaptersRead, 0);

  return {
    themes: themeStats,
    totals: {
      themes: themeStats.length,
      items: themeStats.reduce((sum, stat) => sum + stat.items, 0),
      bound: themeStats.reduce((sum, stat) => sum + stat.bound, 0),
      chaptersTotal,
      chaptersRead,
      wordsRead: themeStats.reduce((sum, stat) => sum + stat.wordsRead, 0),
      notes: notes.length,
      pct: chaptersTotal > 0 ? Math.round((chaptersRead / chaptersTotal) * 100) : 0,
    },
  };
}
