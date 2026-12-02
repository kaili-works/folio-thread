import presets from "../data/presets.json";
import {
  createThemeWithItems,
  ensureSeeded,
  type ListItemRecord,
  type Localized,
  type ThemeRecord,
} from "./db";

// 书单市集：把起点预置的三个主题做成可复制的书单模板。
// 复制只写本地库，不改动 presets.json。

interface PresetBook {
  id: string;
  title: Localized;
  author: Localized;
  reason: Localized;
  lang: string;
  planned_minutes: number;
  sample?: string;
}

interface PresetTheme {
  id: string;
  domain: string;
  daily_budget_minutes: number;
  name: Localized;
  description: Localized;
  books: PresetBook[];
}

export interface MarketEntry {
  id: string;
  domain: string;
  budget: number;
  name: Localized;
  description: Localized;
  books: PresetBook[];
}

const data = presets as unknown as { themes: PresetTheme[] };

export function listMarket(): MarketEntry[] {
  return data.themes.map((theme) => ({
    id: theme.id,
    domain: theme.domain,
    budget: theme.daily_budget_minutes,
    name: theme.name,
    description: theme.description,
    books: theme.books,
  }));
}

export async function cloneMarketTheme(entry: MarketEntry): Promise<string> {
  // 先确保预置主题已播种，避免首次访问直接从市集复制时把预置数据挤掉
  await ensureSeeded();
  const id = crypto.randomUUID();
  const theme: ThemeRecord = {
    id,
    domain: entry.domain,
    daily_budget_minutes: entry.budget,
    status: "active",
    name: entry.name,
    description: entry.description,
  };
  const items: ListItemRecord[] = entry.books.map((book, index) => ({
    id: `${id}:${index}`,
    theme_id: id,
    order_index: index,
    title: book.title,
    author: book.author,
    reason: book.reason,
    lang: book.lang,
    status: "unread",
    planned_minutes: book.planned_minutes,
    document_id: null,
  }));
  await createThemeWithItems(theme, items);
  return id;
}
