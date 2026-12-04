import type { Locale } from "@/i18n/locale";
import type { EntryMap } from "./entryMap";
import {
  getTheme as dbGetTheme,
  listAllItems,
  listThemes as dbListThemes,
  type ListItemRecord,
  type Localized,
  type LocalizedList,
  type ThemeRecord,
} from "./db";

// 数据访问层的体验版实现：读 IndexedDB。
// 返回值刻意与正式版 /api/* 的形状保持一致（主题是 snake_case 行、清单项单独一组），
// 后续换实现时页面代码不需要改动。

export interface ThemeRow {
  id: string;
  name: string;
  description: string;
  domain: string;
  daily_budget_minutes: number;
  status: string;
  book_count: number;
  done_count: number;
  entry_map?: EntryMap;
  entry_route_ids?: string[];
}

export interface ListItemRow {
  id: string;
  theme_id: string;
  order_index: number;
  title: string;
  author: string;
  reason: string;
  lang: string;
  status: string;
  planned_minutes: number;
  document_id: string | null;
  key_points?: LocalizedList;
  locked?: boolean;
}

function pick(value: Localized, locale: Locale): string {
  return value[locale] || value.zh;
}

function toThemeRow(theme: ThemeRecord, items: ListItemRecord[], locale: Locale): ThemeRow {
  const own = items.filter((item) => item.theme_id === theme.id);
  return {
    id: theme.id,
    name: pick(theme.name, locale),
    description: pick(theme.description, locale),
    domain: theme.domain,
    daily_budget_minutes: theme.daily_budget_minutes,
    status: theme.status,
    book_count: own.length,
    done_count: own.filter((item) => item.document_id).length,
    entry_map: theme.entry_map,
    entry_route_ids: theme.entry_route_ids,
  };
}

function toItemRow(item: ListItemRecord, locale: Locale): ListItemRow {
  return {
    id: item.id,
    theme_id: item.theme_id,
    order_index: item.order_index,
    title: pick(item.title, locale),
    author: pick(item.author, locale),
    reason: pick(item.reason, locale),
    lang: item.lang,
    status: item.status,
    planned_minutes: item.planned_minutes,
    document_id: item.document_id,
    key_points: item.key_points,
    locked: item.locked,
  };
}

export async function listThemes(locale: Locale): Promise<{ themes: ThemeRow[] }> {
  const [themes, items] = await Promise.all([dbListThemes(), listAllItems()]);
  return { themes: themes.map((theme) => toThemeRow(theme, items, locale)) };
}

export async function getTheme(
  id: string,
  locale: Locale,
): Promise<{ theme: ThemeRow; items: ListItemRow[] } | null> {
  const theme = await dbGetTheme(id);
  if (!theme) return null;
  const all = await listAllItems();
  const own = all
    .filter((item) => item.theme_id === id)
    .sort((a, b) => a.order_index - b.order_index);
  return {
    theme: toThemeRow(theme, all, locale),
    items: own.map((item) => toItemRow(item, locale)),
  };
}
