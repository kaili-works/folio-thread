﻿"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { createClient } from "@/lib/supabase/client";
import AppNav from "@/components/AppNav";
import { Icon, type IconName } from "@/components/Icon";
import { useI18n, useT } from "@/i18n";
import { DOMAIN_KEYS, domainLabel, normalizeDomain } from "@/lib/domains";
import type {
  GeneratedEntryMap,
  MapBookSuggestion,
  MapRouteSuggestion,
} from "@/lib/reading-map/map";

type Theme = {
  id: string;
  name: string;
  description: string;
  daily_budget_minutes: number;
  status: string;
  domain: string | null;
  entry_map?: GeneratedEntryMap | null;
  entry_route_ids?: string[] | null;
  map_lang?: string | null;
  entry_mode?: "map" | "minimal" | null;
};

// 优先在前，搁置在后，其余保持原顺序
function sortThemes(list: Theme[]) {
  const rank = (s: string) =>
    s === "priority" ? 0 : s === "shelved" ? 2 : 1;
  return [...list].sort((a, b) => rank(a.status) - rank(b.status));
}

// 一次性轻提示：首次使用关键动作时出现，可永久关闭
const HINT_KEYS = {
  start: "dr_hint_start_v1",
  mode: "dr_hint_mode_v1",
  pick: "dr_hint_pick_v1",
} as const;
type HintKey = keyof typeof HINT_KEYS;

function HintNote({
  text,
  closeLabel,
  onClose,
}: {
  text: string;
  closeLabel: string;
  onClose: () => void;
}) {
  return (
    <div className="ft-hint" role="note">
      <span>{text}</span>
      <button type="button" aria-label={closeLabel} onClick={onClose}>
        ×
      </button>
    </div>
  );
}

// 书籍操作图标：16px 线性图标，文字说明交给下方「清单操作说明」
function ActIcon({
  name,
}: {
  name: "up" | "down" | "swap" | "lock" | "unlock" | "shelve" | "restore" | "delete" | "pin";
}) {
  const common = {
    viewBox: "0 0 16 16",
    fill: "none",
    stroke: "currentColor",
    strokeWidth: 1.4,
    strokeLinecap: "round" as const,
    strokeLinejoin: "round" as const,
    "aria-hidden": true,
  };
  if (name === "up")
    return (
      <svg {...common}>
        <path d="M8 13V3.5M4.5 7L8 3.5 11.5 7" />
      </svg>
    );
  if (name === "down")
    return (
      <svg {...common}>
        <path d="M8 3v9.5M4.5 9 8 12.5 11.5 9" />
      </svg>
    );
  if (name === "swap")
    return (
      <svg {...common}>
        <path d="M3 5.5h8.5M9 3l2.5 2.5L9 8" />
        <path d="M13 10.5H4.5M7 8l-2.5 2.5L7 13" />
      </svg>
    );
  if (name === "pin")
    return (
      <svg {...common}>
        <path d="M8 2.4l1.7 3.5 3.8.6-2.75 2.7.65 3.8L8 11.2l-3.4 1.8.65-3.8L2.5 6.5l3.8-.6z" />
      </svg>
    );
  if (name === "lock")
    return (
      <svg {...common}>
        <rect x="3.5" y="7" width="9" height="6" rx="1.2" />
        <path d="M5.5 7V5.5a2.5 2.5 0 0 1 5 0V7" />
      </svg>
    );
  if (name === "unlock")
    return (
      <svg {...common}>
        <rect x="3.5" y="7" width="9" height="6" rx="1.2" />
        <path d="M5.5 7V5.5a2.5 2.5 0 0 1 4.8-1" />
      </svg>
    );
  if (name === "shelve")
    return (
      <svg {...common}>
        <path d="M2.5 3.5h11v3h-11z" />
        <path d="M3.5 6.5v6h9v-6M6.5 9h3" />
      </svg>
    );
  if (name === "restore")
    return (
      <svg {...common}>
        <path d="M4 6.5H2.5v-1.5" />
        <path d="M2.8 6.3A5 5 0 1 1 3 10" />
      </svg>
    );
  return (
    <svg {...common}>
      <path d="M3 4.5h10M6 4.5V3h4v1.5M4.5 4.5l.6 8.5h5.8l.6-8.5" />
    </svg>
  );
}

type ListItem = {
  id: string;
  order_index: number;
  reason: string;
  // 推荐理由写入时的界面语言；与当前语言不一致时提示重写
  lang?: string | null;
  availability: string;
  status: string;
  locked: boolean;
  document_id: string | null;
  candidate_metadata: {
    title?: string;
    author?: string;
    key_points?: string[];
    // 已经查过微信读书但没找到可读书源
    weread_checked?: boolean;
    weread_checked_at?: number;
    weread?: {
      bookId: string;
      readerLink: string;
      progress?: number;
      synced_at?: string;
    };
  } | null;
  documents: { title: string; author: string } | null;
};

// 路线图标按模板取，表达每条路线在做什么；同类内不重复，跨类可复用
type MapKind = NonNullable<GeneratedEntryMap["kind"]>;

const ROUTE_ICONS: Record<MapKind, IconName[]> = {
  field: ["themes", "history", "telescope", "wrench"],
  skill: ["path", "pencil", "user", "stairs"],
  question: ["search", "user", "lock", "leaf"],
  history: ["history", "flag", "user", "globe"],
  resonance: ["heart", "user", "pencil", "leaf"],
  genre: ["heart", "themes", "scroll", "stairs"],
  custom: ["guide", "swap", "lock", "check"],
};

function routeIcon(kind: MapKind | undefined, index: number): IconName {
  const icons = kind ? ROUTE_ICONS[kind] : undefined;
  return icons?.[index] ?? "path";
}

// 和服务端 from-picks 一致的书名归一化，用于判断某本书是否已在清单
function normalizeTitle(value: string): string {
  return value
    .trim()
    .toLowerCase()
    .replace(/[《》〈〉「」『』（）()\[\]【】·:：,，.。!！?？'"“”‘’\-—_/\s]/g, "");
}

// 阅读地图里的书用「路线 key + 书名」做勾选标识，同书复用到两条路线也能分开选
function mapBookKey(
  route: MapRouteSuggestion,
  routeIndex: number,
  book: MapBookSuggestion,
  bookIndex: number,
): string {
  const title = (book.title ?? "").trim() || `book-${bookIndex}`;
  return `${route.key ?? `route-${routeIndex}`}::${title}`;
}

function collectMapBooks(
  map: GeneratedEntryMap | null | undefined,
): { key: string; route: MapRouteSuggestion; book: MapBookSuggestion }[] {
  return (map?.routes ?? []).flatMap((route, routeIndex) =>
    (route.books ?? []).map((book, bookIndex) => ({
      key: mapBookKey(route, routeIndex, book, bookIndex),
      route,
      book,
    })),
  );
}

// 主题级「延伸阅读」：不默认勾选，只作为可手动加入的备选。
function collectMapExtras(
  map: GeneratedEntryMap | null | undefined,
): { key: string; route: MapRouteSuggestion; book: MapBookSuggestion }[] {
  const route: MapRouteSuggestion = { key: "extras" };
  return (map?.extras ?? []).map((book, bookIndex) => ({
    key: mapBookKey(route, -1, book, bookIndex),
    route,
    book,
  }));
}

function collectPickableBooks(
  map: GeneratedEntryMap | null | undefined,
): { key: string; route: MapRouteSuggestion; book: MapBookSuggestion }[] {
  return [...collectMapBooks(map), ...collectMapExtras(map)];
}

// 节点上的状态文案由页面内按语言生成
export default function ThemesPage() {
  const supabase = createClient();
  const t = useT();
  const { locale } = useI18n();

  const [themes, setThemes] = useState<Theme[]>([]);
  // 每个主题最新清单的项数与已读数，用于左轨摘要
  const [themeStats, setThemeStats] = useState<
    Record<string, { total: number; done: number }>
  >({});
  const [themesLoaded, setThemesLoaded] = useState(false);
  const [activeTheme, setActiveTheme] = useState<Theme | null>(null);
  const [items, setItems] = useState<ListItem[]>([]);
  const [listId, setListId] = useState<string | null>(null);
  const [listStatus, setListStatus] = useState<string>("draft");
  const [generating, setGenerating] = useState(false);
  const [mapGenerating, setMapGenerating] = useState(false);
  const [mapProgress, setMapProgress] = useState<{
    done: number;
    total: number;
    label?: string;
  } | null>(null);
  // 新建主题时选择的生成方式
  const [newThemeMode, setNewThemeMode] = useState<"map" | "minimal">("map");
  // 点击「创建主题」后才弹出生成方式选择
  const [modePickerOpen, setModePickerOpen] = useState(false);
  const [creatingTheme, setCreatingTheme] = useState(false);
  const [routeGenerating, setRouteGenerating] = useState<string | null>(null);
  const [selectedBooks, setSelectedBooks] = useState<string[]>([]);
  const [creatingFromPicks, setCreatingFromPicks] = useState(false);
  const [hints, setHints] = useState({
    start: false,
    mode: false,
    pick: false,
  });
  const [replacingId, setReplacingId] = useState<string | null>(null);
  const [rewritingId, setRewritingId] = useState<string | null>(null);
  const [listLoading, setListLoading] = useState(false);
  // 清单查询失败（最常见：数据库缺少迁移导致整条查询 400）
  const [listError, setListError] = useState("");
  const listSectionRef = useRef<HTMLElement | null>(null);
  // 新建主题后完整阅读地图出现的位置
  const mapBoardRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    try {
      setHints({
        start: !localStorage.getItem(HINT_KEYS.start),
        mode: !localStorage.getItem(HINT_KEYS.mode),
        pick: !localStorage.getItem(HINT_KEYS.pick),
      });
    } catch {
      // 隐私模式下 localStorage 不可用时保持不提示
    }
  }, []);
  // 只有刚新建的地图主题才在新建区展示完整版，其余主题只看清单区精简版
  const [freshMapThemeId, setFreshMapThemeId] = useState<string | null>(null);
  // 清单区的精简地图默认收起，需要时再展开
  const [compactMapOpen, setCompactMapOpen] = useState(false);
  // 同步防重：多个「生成地图」入口被连续点击时只发一轮请求
  const mapRunningRef = useRef(false);
  // 热点问题默认只露一条
  const [questionsOpen, setQuestionsOpen] = useState(false);
  const [message, setMessage] = useState("");
  // 清单里展开推荐理由的条目
  const [expandedId, setExpandedId] = useState<string | null>(null);
  // 防误操作：换一本 / 删除在条目前原地二次确认
  const [confirmAction, setConfirmAction] = useState<{
    kind: "replace" | "delete";
    itemId: string;
  } | null>(null);
  // 清单视图：列表（默认）/ 路径
  const [view, setView] = useState<"path" | "list">("list");
  // 一句话调整面板
  const [adjustOpen, setAdjustOpen] = useState(false);
  // 每本书的章节级进度，按 document_id 索引
  const [bookProgress, setBookProgress] = useState<
    Record<string, { done: number; total: number; current: number }>
  >({});
  // 本人书库，供「绑定本地书」下拉使用
  const [libraryDocs, setLibraryDocs] = useState<
    { id: string; title: string; author: string | null }[]
  >([]);
  const [bindingId, setBindingId] = useState<string | null>(null);
  const [genPoints, setGenPoints] = useState(false);
  const syncGuard = useRef(false);
  // 微信读书 key 是否配置；null 表示尚未确认
  const [wereadConfigured, setWereadConfigured] = useState<boolean | null>(null);
  // 每个清单只自动补一次知识点，避免失败后反复请求
  const autoPointsRef = useRef<Set<string>>(new Set());
  // 每个清单只自动补查一次微信读书链接
  const wereadEnrichRef = useRef<Set<string>>(new Set());

  // 一句话重新生成
  const [regenHint, setRegenHint] = useState("");
  const [regenning, setRegenning] = useState(false);
  const [regenPreview, setRegenPreview] = useState<{
    list_id: string;
    removed: any[];
    proposed: { title: string; author: string; reason: string; availability: string }[];
    source: string;
  } | null>(null);
  const [regenMessage, setRegenMessage] = useState("");
  const [undoInfo, setUndoInfo] = useState<{
    restore_ids: string[];
    delete_ids: string[];
  } | null>(null);

  // 创建主题表单（常驻），侧栏「新建主题」直接聚焦到这里
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const nameInputRef = useRef<HTMLInputElement>(null);
  // 当前主题的每日预算（可编辑）
  const [themeBudget, setThemeBudget] = useState("30");
  // 移动端：主题合并入口的底部抽屉
  const [pickerOpen, setPickerOpen] = useState(false);

  async function loadThemes(keepSelection = false) {
    const [{ data }, { data: lists }] = await Promise.all([
      supabase.from("themes").select("*").order("created_at", { ascending: false }),
      supabase
        .from("reading_lists")
        .select("id, theme_id, created_at")
        .order("created_at", { ascending: false }),
    ]);
    const list = sortThemes((data as Theme[]) ?? []);
    setThemes(list);
    setThemesLoaded(true);
    // 从灵感地图跳来时带上 ?theme=<id>，优先选中新建的书单；
    // 其余情况默认选中第一个主题，新建主题后保留选中状态
    const requestedThemeId = new URLSearchParams(window.location.search).get(
      "theme",
    );
    const requestedTheme = requestedThemeId
      ? list.find((theme) => theme.id === requestedThemeId)
      : undefined;
    if (requestedTheme) {
      selectTheme(requestedTheme);
    } else if (!keepSelection && list.length > 0 && !activeTheme) {
      selectTheme(list[0]);
    }

    // 左轨摘要：每个主题取最新一份清单，统计可推进项与已读数
    const latestList = new Map<string, string>();
    for (const l of lists ?? []) {
      if (!latestList.has(l.theme_id)) latestList.set(l.theme_id, l.id);
    }
    const listTheme = new Map((lists ?? []).map((l) => [l.id, l.theme_id]));
    const stats: Record<string, { total: number; done: number }> = {};
    for (const id of latestList.values()) {
      const themeId = listTheme.get(id);
      if (themeId) stats[themeId] = { total: 0, done: 0 };
    }
    const listIds = Array.from(latestList.values());
    if (listIds.length > 0) {
      const { data: its } = await supabase
        .from("list_items")
        .select("reading_list_id, status")
        .in("reading_list_id", listIds)
        .is("deleted_at", null);
      for (const it of its ?? []) {
        const themeId = listTheme.get(it.reading_list_id);
        if (!themeId || !stats[themeId]) continue;
        stats[themeId].total += 1;
        if (it.status === "completed") stats[themeId].done += 1;
      }
    }
    setThemeStats(stats);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }

  async function syncWeread(listIdValue: string, themeId: string) {
    if (syncGuard.current) return;
    syncGuard.current = true;
    try {
      const res = await fetch("/api/weread/sync", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ list_id: listIdValue }),
      });
      if (res.ok) {
        const json = await res.json().catch(() => ({}));
        if (json.changed > 0) await loadList(themeId);
      }
    } catch {
      // 同步失败不影响清单展示，下次进入再试
    } finally {
      syncGuard.current = false;
    }
  }

  // 静默给「待补充」的书补一次微信读书链接，避免清单里一直没有阅读入口
  function enrichWereadQuiet(
    id: string,
    listItems: ListItem[],
    themeId: string,
  ) {
    const missing = listItems.some(
      (it) =>
        it.availability === "pending_supplement" &&
        it.candidate_metadata?.title &&
        !it.candidate_metadata?.weread,
    );
    if (
      !missing ||
      wereadEnrichRef.current.has(id) ||
      wereadConfigured === false
    )
      return;
    wereadEnrichRef.current.add(id);
    void fetch("/api/lists/weread-enrich", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ list_id: id }),
    })
      .then((res) => (res.ok ? res.json() : null))
      .then((json) => {
        if (json?.updated > 0 || json?.notFound > 0) void loadList(themeId);
        if (json?.disabled > 0) {
          // key 未配置属于常驻状态，由书单区的提示条展示
          setWereadConfigured(false);
        } else if (json?.failed > 0) {
          setMessage(t.themes.wereadCheckFailed);
        }
      })
      .catch(() => {});
  }

  async function loadList(themeId: string) {
    setListLoading(true);
    setListError("");
    const { data: lists, error: listsError } = await supabase
      .from("reading_lists")
      .select("*")
      .eq("theme_id", themeId)
      .order("created_at", { ascending: false })
      .limit(1);
    if (listsError) {
      setItems([]);
      setListId(null);
      setBookProgress({});
      setListError(listsError.message);
      setListLoading(false);
      return;
    }
    const list = lists?.[0];
    if (!list) {
      setListId(null);
      setListStatus("draft");
      setItems([]);
      setBookProgress({});
      setListLoading(false);
      return;
    }
    setListId(list.id);
    setListStatus(list.status);
    // list_items 与 documents 互不依赖，并行请求；documents 受 RLS 限制只返回本人书库。
    const [{ data: its, error: itemsError }, { data: docs }] = await Promise.all([
      supabase
        .from("list_items")
        .select(
          "id, order_index, reason, lang, availability, status, locked, document_id, candidate_metadata",
        )
        .eq("reading_list_id", list.id)
        .is("deleted_at", null)
        .order("order_index"),
      supabase.from("documents").select("id, title, author"),
    ]);
    // 查询失败时不要静默显示空清单（常见于数据库缺列），把错误暴露出来
    if (itemsError) {
      setItems([]);
      setListId(list.id);
      setListStatus(list.status);
      setBookProgress({});
      setListError(itemsError.message);
      setListLoading(false);
      return;
    }

    const docMap = new Map((docs ?? []).map((d: any) => [d.id, d]));
    const mapped = (its ?? []).map((it: any) => {
      const d = it.document_id ? docMap.get(it.document_id) : null;
      return {
        ...it,
        documents: d ? { title: d.title, author: d.author } : null,
      };
    });
    setItems(mapped as ListItem[]);
    enrichWereadQuiet(list.id, mapped as ListItem[], themeId);
    setLibraryDocs((docs ?? []) as any[]);
    setListLoading(false);

    // 每本书的章节级进度：路径视图显示「第几章 / 百分比」
    const docIds = Array.from(
      new Set(
        (its ?? [])
          .map((it: any) => it.document_id)
          .filter((v: string | null): v is string => Boolean(v)),
      ),
    );
    if (docIds.length === 0) {
      setBookProgress({});
      await syncWeread(list.id, themeId);
      return;
    }
    const [{ data: chapterRows }, { data: progRows }] = await Promise.all([
      supabase
        .from("chapters")
        .select("id, document_id, order_index")
        .in("document_id", docIds)
        .order("order_index"),
      supabase
        .from("reading_progress")
        .select("chapter_id, document_id, status")
        .in("document_id", docIds)
        .eq("status", "completed"),
    ]);
    const doneSet = new Set((progRows ?? []).map((p: any) => p.chapter_id));
    const next: Record<string, { done: number; total: number; current: number }> =
      {};
    for (const docId of docIds) {
      const chapters = (chapterRows ?? [])
        .filter((c: any) => c.document_id === docId)
        .sort((a: any, b: any) => a.order_index - b.order_index);
      if (chapters.length === 0) continue;
      const done = chapters.filter((c: any) => doneSet.has(c.id)).length;
      const firstOpen = chapters.findIndex((c: any) => !doneSet.has(c.id));
      next[docId] = {
        done,
        total: chapters.length,
        current: firstOpen >= 0 ? firstOpen + 1 : chapters.length,
      };
    }
    setBookProgress(next);
    await syncWeread(list.id, themeId);
  }

  useEffect(() => {
    loadThemes();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function selectTheme(next: Theme) {
    setActiveTheme(next);
    setThemeBudget(String(next.daily_budget_minutes ?? 30));
    setMessage("");
    // 切换主题时精简地图回到收起状态
    setCompactMapOpen(false);
    // 已生成的书默认全选，用户取消勾选后再落清单
    setSelectedBooks(collectMapBooks(next.entry_map).map((item) => item.key));
    loadList(next.id);
  }

  function itemStateLabel(it: ListItem) {
    if (it.availability === "pending_supplement") return t.themes.statePending;
    if (it.status === "completed") return t.themes.stateDone;
    if (it.status === "in_progress") return t.themes.stateReading;
    if (it.status === "skipped") return t.themes.stateSkipped;
    if (it.status === "shelved") return t.themes.stateShelved;
    return t.themes.stateUnread;
  }

  async function saveThemeBudget() {
    if (!activeTheme) return;
    const minutes = Number(themeBudget);
    if (!Number.isFinite(minutes) || minutes < 5 || minutes > 180) {
      setMessage(t.themes.budgetInvalid);
      return;
    }
    const res = await fetch(`/api/themes/${activeTheme.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ daily_budget_minutes: Math.round(minutes) }),
    });
    const json = await res.json().catch(() => ({}));
    if (res.ok) {
      setActiveTheme(json.theme);
      setThemes((prev) =>
        prev.map((t) => (t.id === json.theme.id ? json.theme : t)),
      );
      setMessage(t.themes.budgetSaved);
    } else {
      setMessage(t.themes.budgetSaveFailed(json.error ?? res.status));
    }
  }

  async function patchThemeDomain(theme: Theme, domain: string) {
    const res = await fetch(`/api/themes/${theme.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ domain: domain || null }),
    });
    const json = await res.json().catch(() => ({}));
    if (!res.ok) {
      setMessage(t.themes.domainSaveFailed(json.error ?? res.status));
      return;
    }
    const updated = json.theme as Theme;
    setThemes((prev) => prev.map((x) => (x.id === updated.id ? updated : x)));
    setActiveTheme((prev) => (prev?.id === updated.id ? updated : prev));
    setMessage(
      t.themes.domainUpdated(
        updated.domain ? domainLabel(updated.domain, locale) : t.themes.uncategorized,
      ),
    );
  }

  async function patchThemeStatus(theme: Theme, status: string) {
    const res = await fetch(`/api/themes/${theme.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status }),
    });
    const json = await res.json().catch(() => ({}));
    if (!res.ok) {
      setMessage(t.themes.itemUpdateFailed(json.error ?? res.status));
      return;
    }
    const updated = json.theme as Theme;
    setThemes((prev) =>
      sortThemes(prev.map((x) => (x.id === updated.id ? updated : x))),
    );
    setActiveTheme((prev) => (prev?.id === updated.id ? updated : prev));
    setMessage(t.themes.statusUpdated(status));
  }

  async function deleteTheme(theme: Theme) {
    if (!confirm(t.themes.deleteConfirm(theme.name))) {
      return;
    }
    const res = await fetch(`/api/themes/${theme.id}`, { method: "DELETE" });
    const json = await res.json().catch(() => ({}));
    if (!res.ok) {
      setMessage(t.themes.deleteFailed(json.error ?? res.status));
      return;
    }
    setThemes((prev) => prev.filter((x) => x.id !== theme.id));
    if (activeTheme?.id === theme.id) {
      setActiveTheme(null);
      setItems([]);
      setListId(null);
      setListStatus("");
      setSelectedBooks([]);
    }
    setMessage(t.themes.deleted(theme.name));
  }

  function dismissHint(key: HintKey) {
    try {
      localStorage.setItem(HINT_KEYS[key], "1");
    } catch {
      // 忽略写入失败
    }
    setHints((prev) => ({ ...prev, [key]: false }));
  }

  function openModePicker(e: React.FormEvent) {
    e.preventDefault();
    if (!name.trim()) {
      setMessage(t.themes.nameRequired);
      nameInputRef.current?.focus();
      return;
    }
    setMessage("");
    dismissHint("start");
    setModePickerOpen(true);
  }

  async function submitTheme() {
    if (creatingTheme) return;
    setCreatingTheme(true);
    setMessage("");
    try {
      const res = await fetch("/api/themes", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name,
          description,
          entry_mode: newThemeMode,
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (res.ok) {
        setModePickerOpen(false);
        dismissHint("mode");
        setName("");
        setDescription("");
        setMessage("");
        selectTheme(json.theme);
        // 保留刚选中的新主题，避免刷新列表后又被默认选择覆盖
        loadThemes(true);
        // 新建后直接把视线带到地图区（极简模式则带到清单区）
        window.setTimeout(() => {
          const target =
            newThemeMode === "map"
              ? mapBoardRef.current
              : listSectionRef.current;
          target?.scrollIntoView({
            behavior: "smooth",
            block: "start",
          });
        }, 150);
        // 地图模式：建完立即出全景，不再要求用户逐条点选书
        if (newThemeMode === "map") {
          setFreshMapThemeId(json.theme.id);
          void runMapGeneration(json.theme);
        }
      } else {
        setModePickerOpen(false);
        setMessage(t.themes.createFailed(json.error ?? res.status));
      }
    } finally {
      setCreatingTheme(false);
    }
  }

  async function generateList() {
    if (!activeTheme) return;
    setGenerating(true);
    setMessage("");
    const res = await fetch("/api/lists/generate", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ theme_id: activeTheme.id }),
    });
    const json = await res.json().catch(() => ({}));
    setGenerating(false);
    if (res.ok) {
      setItems(json.items ?? []);
      setListId(json.list?.id ?? null);
      setListStatus(json.list?.status ?? "draft");
      setMessage(t.themes.listGenerated(json.hint));
      // 路径要显示知识点，生成清单后顺手在后台提炼
      if (json.list?.id) void generateKeyPoints(json.list.id, true);
    } else {
      setMessage(t.themes.listGenerateFailed(json.error ?? res.status));
    }
  }

  // 把服务端返回的快照合并回当前主题
  function applyThemeMap(
    themeId: string,
    map: GeneratedEntryMap,
    routeIds?: string[] | null,
  ) {
    setActiveTheme((prev) =>
      prev && prev.id === themeId
        ? {
            ...prev,
            entry_map: map,
            entry_route_ids: routeIds ?? prev.entry_route_ids ?? [],
          }
        : prev,
    );
    setThemes((prev) =>
      prev.map((item) =>
        item.id === themeId
          ? {
              ...item,
              entry_map: map,
              entry_route_ids: routeIds ?? item.entry_route_ids ?? [],
            }
          : item,
      ),
    );
  }

  // 一次点击跑完整张地图：先出骨架，再自动逐条路线选书
  async function runMapGeneration(theme: Theme) {
    if (mapGenerating || mapRunningRef.current) return;
    mapRunningRef.current = true;
    setMapGenerating(true);
    setMapProgress(null);
    setMessage("");
    try {
      const res = await fetch(`/api/themes/${theme.id}/map`, { method: "POST" });
      const json = await res.json().catch(() => ({}));
      if (!res.ok || !json.map) {
        setMessage(t.themes.mapFailed(json.error ?? res.status));
        return;
      }
      let latestMap = json.map as GeneratedEntryMap;
      let latestRouteIds: string[] = [];
      // 先不显示半成品；全部路线和可能的二次规划都跑完后再一次性应用
      const routes = latestMap.routes ?? [];
      const total = routes.length;
      let failed = 0;
      for (let index = 0; index < routes.length; index++) {
        const route = routes[index];
        const key = route.key ?? `route-${index + 1}`;
        setMapProgress({ done: index, total, label: route.label });
        const routeRes = await fetch(
          `/api/themes/${theme.id}/map/routes/${encodeURIComponent(key)}`,
          { method: "POST" },
        );
        const routeJson = await routeRes.json().catch(() => ({}));
        if (!routeRes.ok || !routeJson.map) {
          failed += 1;
          continue;
        }
        latestMap = routeJson.map as GeneratedEntryMap;
        latestRouteIds = routeJson.route_ids ?? latestRouteIds;
      }
      setMapProgress({ done: total, total });
      let finalMessage =
        failed === 0
          ? t.themes.mapReady(total)
          : t.themes.mapPartial(total - failed, total);
      // 第一轮多条路线不足 3 本时，不硬凑，转 3 条定制路线
      if (failed === 0) {
        const finalRoutes = latestMap.routes ?? [];
        const shortRoutes = finalRoutes.filter(
          (route) => (route.books ?? []).length < 3,
        ).length;
        const tooShort = finalRoutes.some(
          (route) => (route.books ?? []).length < 2,
        );
        if (shortRoutes >= 2 || tooShort) {
          setMessage(t.themes.mapReplanning);
          const replanRes = await fetch(
            `/api/themes/${theme.id}/map/replan`,
            { method: "POST" },
          );
          const replanJson = await replanRes.json().catch(() => ({}));
          if (replanRes.ok && replanJson.map) {
            latestMap = replanJson.map as GeneratedEntryMap;
            latestRouteIds = replanJson.route_ids ?? latestRouteIds;
            finalMessage = t.themes.mapReplanned;
          } else {
            finalMessage = t.themes.mapReplanFailed(
              replanJson.error ?? replanRes.status,
            );
          }
        }
      }
      applyThemeMap(theme.id, latestMap, latestRouteIds);
      setSelectedBooks([]);
      setMessage(finalMessage);
    } finally {
      mapRunningRef.current = false;
      setMapGenerating(false);
      setMapProgress(null);
    }
  }

  function generateMap() {
    if (activeTheme) void runMapGeneration(activeTheme);
  }

  // 清单还是空的时候，从清单区进入上方的完整地图挑书
  function openMapBoard() {
    if (!activeTheme) return;
    setFreshMapThemeId(activeTheme.id);
    const scrollToBoard = () =>
      mapBoardRef.current?.scrollIntoView({
        behavior: "smooth",
        block: "start",
      });
    if (activeTheme.entry_map) {
      window.setTimeout(scrollToBoard, 150);
      return;
    }
    void runMapGeneration(activeTheme)
      .catch(() => {})
      .finally(() => {
        window.setTimeout(scrollToBoard, 150);
      });
  }

  // 切换生成方式：地图转极简只隐藏地图，数据保留；极简转地图时按需补生成
  async function switchThemeMode(mode: "map" | "minimal") {
    if (!activeTheme || mapGenerating) return;
    const res = await fetch(`/api/themes/${activeTheme.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ entry_mode: mode }),
    });
    const json = await res.json().catch(() => ({}));
    if (!res.ok) {
      setMessage(t.themes.budgetSaveFailed(json.error ?? res.status));
      return;
    }
    const updated: Theme = {
      ...activeTheme,
      entry_mode: mode,
    };
    setActiveTheme(updated);
    setThemes((prev) =>
      prev.map((item) => (item.id === updated.id ? updated : item)),
    );
    setMessage(mode === "map" ? t.themes.mapModeOn : t.themes.mapModeOff);
    if (mode === "map") {
      // 刚开启地图时把完整版放到新建区，生成进度看得见
      setFreshMapThemeId(updated.id);
      if (!updated.entry_map) void runMapGeneration(updated);
      window.setTimeout(() => {
        mapBoardRef.current?.scrollIntoView({
          behavior: "smooth",
          block: "start",
        });
      }, 150);
    }
  }

  // 重新给一条路线选书；自动跑完后作为「重新选书」使用
  async function pickRouteBooks(routeKey: string) {
    if (!activeTheme || routeGenerating) return;
    setRouteGenerating(routeKey);
    setMessage("");
    const res = await fetch(
      `/api/themes/${activeTheme.id}/map/routes/${encodeURIComponent(routeKey)}`,
      { method: "POST" },
    );
    const json = await res.json().catch(() => ({}));
    setRouteGenerating(null);
    if (!res.ok || !json.map) {
      setMessage(t.themes.routePickFailed(json.error ?? res.status));
      return;
    }
    applyThemeMap(activeTheme.id, json.map as GeneratedEntryMap, json.route_ids);
    // 重新选书后，这条路线原先勾选的旧书作废
    const prefix = `${routeKey}::`;
    setSelectedBooks((prev) => prev.filter((key) => !key.startsWith(prefix)));
    const books = (json.route?.books ?? []) as MapBookSuggestion[];
    setMessage(t.themes.routePicked(json.route?.label ?? routeKey, books.length));
  }

  function togglePick(key: string) {
    const adding = !selectedBooks.includes(key);
    setSelectedBooks((prev) =>
      prev.includes(key) ? prev.filter((item) => item !== key) : [...prev, key],
    );
    if (adding) dismissHint("pick");
  }

  // 阅读地图第三步：用勾选的书创建清单，已有清单则追加为拓展阅读
  async function createListFromPicks() {
    if (!activeTheme || creatingFromPicks) return;
    const listed = new Set(
      items.flatMap((item) => {
        const title = item.documents?.title ?? item.candidate_metadata?.title;
        return title ? [normalizeTitle(title)] : [];
      }),
    );
    const picks = collectPickableBooks(activeTheme.entry_map)
      .filter((item) => selectedBooks.includes(item.key))
      .filter(({ book }) => !listed.has(normalizeTitle(book.title ?? "")))
      .map(({ book }) => ({
        title: (book.title ?? "").trim(),
        author: (book.author ?? "").trim(),
        titleOriginal: (book.titleOriginal ?? "").trim(),
        reason: (book.reason ?? "").trim(),
      }))
      .filter((pick) => pick.title);
    if (picks.length === 0) {
      setMessage(t.themes.pickedCount(0));
      return;
    }
    setCreatingFromPicks(true);
    setMessage("");
    const res = await fetch("/api/lists/from-picks", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        theme_id: activeTheme.id,
        list_id: listId ?? undefined,
        picks,
      }),
    });
    const json = await res.json().catch(() => ({}));
    setCreatingFromPicks(false);
    if (!res.ok) {
      setMessage(t.themes.listFromPicksFailed(json.error ?? res.status));
      return;
    }
    setItems(json.items ?? []);
    setListId(json.list?.id ?? null);
    setListStatus(json.list?.status ?? "draft");
    setSelectedBooks([]);
    // 书单落地后把完整地图收起，避免和书单详情里的精简地图重复占屏
    setFreshMapThemeId(null);
    setMessage(
      json.created
        ? t.themes.listFromPicks(json.appended ?? picks.length)
        : t.themes.appendResult(json.appended ?? 0),
    );
    // 和旧生成流程一致，清单落好后在后台提炼知识点
    if (json.list?.id) void generateKeyPoints(json.list.id, true);
  }

  async function refreshList() {
    if (!activeTheme) return;
    setMessage("");
    const res = await fetch("/api/lists/refresh", { method: "POST" });
    const json = await res.json().catch(() => ({}));
    if (res.ok) {
      setMessage(t.themes.refreshed(json.matched?.length ?? 0));
      loadList(activeTheme.id);
    } else {
      setMessage(t.themes.refreshFailed(json.error ?? res.status));
    }
  }

  async function regenerate() {
    if (!activeTheme) return;
    setRegenning(true);
    setRegenMessage("");
    setRegenPreview(null);
    setUndoInfo(null);
    const res = await fetch("/api/lists/regenerate", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ theme_id: activeTheme.id, hint: regenHint }),
    });
    const json = await res.json().catch(() => ({}));
    setRegenning(false);
    if (res.ok && json.proposed) {
      setRegenPreview({
        list_id: json.list_id,
        removed: json.removed ?? [],
        proposed: json.proposed ?? [],
        source: json.source,
      });
      if (json.message) setRegenMessage(json.message);
    } else {
      setRegenMessage(t.themes.regenFailed(json.error ?? res.status));
    }
  }

  async function applyRegenerate() {
    if (!regenPreview) return;
    setRegenMessage("");
    const res = await fetch("/api/lists/regenerate", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        list_id: regenPreview.list_id,
        new_items: regenPreview.proposed,
      }),
    });
    const json = await res.json().catch(() => ({}));
    if (res.ok) {
      setUndoInfo({
        restore_ids: json.removed_ids ?? regenPreview.removed.map((i) => i.id),
        delete_ids: json.inserted_ids ?? [],
      });
      setRegenPreview(null);
      if (activeTheme) await loadList(activeTheme.id);
      // 新替换进来的书还没有知识点，后台补一下
      void generateKeyPoints(undefined, true);
      setRegenMessage(t.themes.regenApplied);
    } else {
      setRegenMessage(t.themes.regenApplyFailed(json.error ?? res.status));
    }
  }

  function cancelRegenerate() {
    setRegenPreview(null);
    setRegenMessage("");
  }

  async function undoRegenerate() {
    if (!listId || !undoInfo) return;
    setRegenMessage("");
    const res = await fetch("/api/lists/regenerate", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        list_id: listId,
        undo: true,
        restore_ids: undoInfo.restore_ids,
        delete_ids: undoInfo.delete_ids,
      }),
    });
    const json = await res.json().catch(() => ({}));
    if (res.ok) {
      setUndoInfo(null);
      if (activeTheme) await loadList(activeTheme.id);
      setRegenMessage(t.themes.regenUndone);
    } else {
      setRegenMessage(t.themes.regenUndoFailed(json.error ?? res.status));
    }
  }

  // 按章节标题提炼每本书的知识点标签
  async function generateKeyPoints(targetListId?: string, quiet = false) {
    const id = targetListId ?? listId;
    if (!id) return;
    setGenPoints(true);
    if (!quiet) setMessage(t.themes.keyPointsRunning);
    const res = await fetch("/api/lists/keypoints", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ list_id: id }),
    });
    const json = await res.json().catch(() => ({}));
    setGenPoints(false);
    if (res.ok) {
      if (activeTheme) await loadList(activeTheme.id);
      if (!quiet) setMessage(t.themes.keyPointsDone(json.updated ?? 0));
    } else if (!quiet) {
      setMessage(t.themes.keyPointsFailed(json.error ?? res.status));
    }
  }

  async function confirmList() {
    if (!listId) return;
    setMessage("");
    const { error } = await supabase
      .from("reading_lists")
      .update({ status: "active" })
      .eq("id", listId);
    if (error) {
      setMessage(t.themes.confirmFailed(error.message));
      return;
    }
    setListStatus("active");
    setMessage(t.themes.confirmedMsg);
    void generateKeyPoints();
  }

  async function moveItem(itemId: string, dir: "up" | "down") {
    const idx = items.findIndex((i) => i.id === itemId);
    if (idx < 0) return;
    const swapIdx = dir === "up" ? idx - 1 : idx + 1;
    if (swapIdx < 0 || swapIdx >= items.length) return;
    const a = items[idx];
    const b = items[swapIdx];
    await supabase.from("list_items").update({ order_index: b.order_index }).eq("id", a.id);
    await supabase.from("list_items").update({ order_index: a.order_index }).eq("id", b.id);
    if (activeTheme) loadList(activeTheme.id);
  }

  async function replaceItem(itemId: string) {
    if (replacingId) return;
    setReplacingId(itemId);
    setMessage("");
    const res = await fetch("/api/lists/replace-item", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ item_id: itemId }),
    });
    const json = await res.json().catch(() => ({}));
    setReplacingId(null);
    if (res.ok) {
      if (activeTheme) await loadList(activeTheme.id);
      setMessage(t.themes.replaced(json.title ?? ""));
    } else {
      setMessage(t.themes.replaceFailed(json.error ?? res.status));
    }
  }

  // 手动把清单项绑定到本人书库中的书（或取消绑定）
  async function bindDocument(itemId: string, documentId: string | null) {
    if (bindingId) return;
    setBindingId(itemId);
    setMessage("");
    const res = await fetch(`/api/lists/items/${itemId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ document_id: documentId }),
    });
    const json = await res.json().catch(() => ({}));
    setBindingId(null);
    if (!res.ok) {
      setMessage(t.themes.bindFailed(json.error ?? res.status));
      return;
    }
    const doc = documentId
      ? libraryDocs.find((d) => d.id === documentId)
      : null;
    setItems((prev) =>
      prev.map((it) =>
        it.id === itemId
          ? {
              ...it,
              document_id: documentId,
              availability: documentId ? "readable" : "pending_supplement",
              documents: doc
                ? { title: doc.title, author: doc.author ?? "" }
                : null,
            }
          : it,
      ),
    );
    setMessage(doc ? t.themes.bindDone(doc.title) : t.themes.bindCleared);
  }

  // 存量理由不是当前界面语言时，按当前语言重写（书不变）
  async function rewriteReason(itemId: string) {
    if (rewritingId) return;
    setRewritingId(itemId);
    setMessage("");
    const res = await fetch("/api/lists/item-reason", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ item_id: itemId }),
    });
    const json = await res.json().catch(() => ({}));
    setRewritingId(null);
    if (res.ok) {
      setItems((prev) =>
        prev.map((it) =>
          it.id === itemId
            ? {
                ...it,
                reason: json.reason ?? it.reason,
                lang: json.lang ?? locale,
              }
            : it,
        ),
      );
      setMessage(t.themes.reasonRewritten);
    } else {
      setMessage(t.themes.reasonRewriteFailed(json.error ?? res.status));
    }
  }

  async function deleteItem(itemId: string) {
    await supabase
      .from("list_items")
      .update({ deleted_at: new Date().toISOString() })
      .eq("id", itemId);
    if (activeTheme) loadList(activeTheme.id);
  }

  async function toggleLock(itemId: string) {
    const it = items.find((i) => i.id === itemId);
    if (!it) return;
    await supabase
      .from("list_items")
      .update({ locked: !it.locked })
      .eq("id", itemId);
    if (activeTheme) loadList(activeTheme.id);
  }

  async function setItemStatus(itemId: string, status: string) {
    await supabase
      .from("list_items")
      .update({ status })
      .eq("id", itemId);
    if (activeTheme) loadList(activeTheme.id);
  }

  const trackedItems = items.filter(
    (it) => it.status !== "skipped" && it.status !== "shelved",
  );
  const completedCount = trackedItems.filter(
    (it) => it.status === "completed",
  ).length;
  const trackedTotal = trackedItems.length;
  const pendingCount = items.filter(
    (it) => it.availability === "pending_supplement",
  ).length;
  const listPct =
    trackedTotal > 0 ? Math.round((completedCount / trackedTotal) * 100) : 0;
  const listFinished = trackedTotal > 0 && completedCount >= trackedTotal;

  const activeMap = activeTheme?.entry_map ?? null;
  const themeMode: "map" | "minimal" =
    activeTheme?.entry_mode === "map" ? "map" : "minimal";
  const mapBooks = collectPickableBooks(activeMap);
  // 清单里已有的书（含待补链接的候选书），地图里标记为不可重复选择
  const listedTitles = new Set(
    items.flatMap((item) => {
      const title = item.documents?.title ?? item.candidate_metadata?.title;
      return title ? [normalizeTitle(title)] : [];
    }),
  );
  const selectedCount = mapBooks.filter(
    (item) =>
      selectedBooks.includes(item.key) &&
      !listedTitles.has(normalizeTitle(item.book.title ?? "")),
  ).length;
  // 地图里还没加入书单的书：用于书单底部的「书单延伸」入口
  const unlistedMapBooks = mapBooks.filter(
    (item) => !listedTitles.has(normalizeTitle(item.book.title ?? "")),
  ).length;

  // 路径上的「当前节点」：优先在读，其次第一本未开始
  const nowItemId =
    trackedItems.find((it) => it.status === "in_progress")?.id ??
    trackedItems.find((it) => it.status === "unread")?.id ??
    null;
  // 有书缺知识点时，给一个手动补生成的入口
  const hasMissingPoints = trackedItems.some(
    (it) => !it.candidate_metadata?.key_points?.length,
  );

  // 路径直接显示知识点：清单缺标签时自动在后台补一次
  useEffect(() => {
    if (!listId || items.length === 0) return;
    if (autoPointsRef.current.has(listId)) return;
    if (!items.some((it) => !it.candidate_metadata?.key_points?.length)) return;
    autoPointsRef.current.add(listId);
    void generateKeyPoints(listId, true);
    // 只在清单或条目变化时触发，generateKeyPoints 不参与依赖
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [listId, items]);

  // 提示 6 秒后自动消失，避免浮动提示长期遮挡
  useEffect(() => {
    if (!message) return;
    const timer = window.setTimeout(() => setMessage(""), 6000);
    return () => window.clearTimeout(timer);
  }, [message]);

  // 进入页面确认微信读书 key 是否配置，用于书单区的常驻提示
  useEffect(() => {
    void fetch("/api/weread/status")
      .then((res) => (res.ok ? res.json() : null))
      .then((json) => {
        if (typeof json?.configured === "boolean") {
          setWereadConfigured(json.configured);
        }
      })
      .catch(() => {});
  }, []);

  // 抽屉打开时按 Esc 关闭
  useEffect(() => {
    if (!pickerOpen) return;
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") setPickerOpen(false);
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [pickerOpen]);

  // 生成方式弹窗：Esc 关闭
  useEffect(() => {
    if (!modePickerOpen) return;
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape" && !creatingTheme) setModePickerOpen(false);
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [modePickerOpen, creatingTheme]);

  // 领域 / 优先 / 搁置 / 删除：主题轨与移动端抽屉共用
  function renderThemeActions(theme: Theme) {
    return (
      <div className="acts">
        <select
          className="domain-select"
          value={normalizeDomain(theme.domain) ?? ""}
          onChange={(e) => patchThemeDomain(theme, e.target.value)}
          aria-label={t.themes.domainLabel}
          title={t.themes.domainHint}
        >
          <option value="">{t.themes.uncategorized}</option>
          {DOMAIN_KEYS.map((d) => (
            <option key={d} value={d}>
              {domainLabel(d, locale)}
            </option>
          ))}
        </select>
        <button
          className={`item-act${theme.status === "priority" ? " on" : ""}`}
          title={
            theme.status === "priority"
              ? t.themes.unpriority
              : t.themes.priority
          }
          aria-label={
            theme.status === "priority"
              ? t.themes.unpriority
              : t.themes.priority
          }
          aria-pressed={theme.status === "priority"}
          onClick={() =>
            patchThemeStatus(
              theme,
              theme.status === "priority" ? "active" : "priority",
            )
          }
        >
          <ActIcon name="pin" />
        </button>
        <button
          className="item-act"
          title={theme.status === "shelved" ? t.themes.restore : t.themes.shelve}
          aria-label={
            theme.status === "shelved" ? t.themes.restore : t.themes.shelve
          }
          aria-pressed={theme.status === "shelved"}
          onClick={() =>
            patchThemeStatus(
              theme,
              theme.status === "shelved" ? "active" : "shelved",
            )
          }
        >
          <ActIcon name={theme.status === "shelved" ? "restore" : "shelve"} />
        </button>
        <button
          className="item-act danger"
          title={t.themes.remove}
          aria-label={t.themes.remove}
          onClick={() => deleteTheme(theme)}
        >
          <ActIcon name="delete" />
        </button>
      </div>
    );
  }

  // 阅读地图渲染：full 用于新建主题下方的完整版，compact 用于清单区的精简版
  function renderMapBoard(compact: boolean) {
    if (!activeTheme) return null;

    if (!activeMap) {
      return (
        <div className={`reading-map${compact ? " map-compact" : ""}`}>
          <div className="map-empty">
            <div style={{ minWidth: 0 }}>
              <span className="kicker">{t.themes.mapKicker}</span>
              <p className="muted">
                {mapGenerating ? t.themes.mapBuilding : t.themes.mapIntro}
              </p>
            </div>
            {!mapGenerating && (
              <button
                className="btn-sm"
                onClick={generateMap}
                disabled={mapGenerating}
              >
                {t.themes.mapGenerate}
              </button>
            )}
          </div>
        </div>
      );
    }

    const routes = activeMap.routes ?? [];
    const extras = activeMap.extras ?? [];
    const hotQuestions = activeMap.hotQuestions ?? [];

    if (compact) {
      return (
        <div className="reading-map map-compact">
          <div className="map-compact-head">
            <b>
              <Icon name="path" size={14} />
              {activeMap.kicker || t.themes.mapKicker}
            </b>
            <span className="muted">
              {t.themes.pickedCount(selectedCount)}
            </span>
            <span className="grow" />
            <button
              type="button"
              className="btn-quiet btn-xs"
              onClick={() => setCompactMapOpen((v) => !v)}
              aria-expanded={compactMapOpen}
            >
              {compactMapOpen ? t.themes.mapCollapse : t.themes.mapExpand}
            </button>
          </div>
          {compactMapOpen && (
            <>
              <div className="map-compact-routes">
                {routes.map((route, routeIndex) => {
                  const routeKey = route.key ?? `route-${routeIndex + 1}`;
                  const books = route.books ?? [];
                  return (
                    <div key={routeKey} className="map-compact-route">
                      <span className="label" title={route.label || routeKey}>
                        <Icon
                          name={routeIcon(activeMap.kind, routeIndex)}
                          size={13}
                        />
                        {route.label || routeKey}
                      </span>
                      {books.length > 0 && (
                        <ul className="map-books">
                          {books.map((book, bookIndex) => {
                            const key = mapBookKey(
                              route,
                              routeIndex,
                              book,
                              bookIndex,
                            );
                            const inList = listedTitles.has(
                              normalizeTitle(book.title ?? ""),
                            );
                            return (
                              <li key={key}>
                                <label className={inList ? "in-list" : ""}>
                                  <input
                                    type="checkbox"
                                    checked={
                                      !inList && selectedBooks.includes(key)
                                    }
                                    disabled={inList}
                                    onChange={() => togglePick(key)}
                                  />
                                  <span className="txt">
                                    <span className="t" title={book.title}>
                                      {book.title}
                                      {inList && (
                                        <span className="chip ghost in-list-chip">
                                          {t.themes.inList}
                                        </span>
                                      )}
                                    </span>
                                  </span>
                                </label>
                              </li>
                            );
                          })}
                        </ul>
                      )}
                    </div>
                  );
                })}
              </div>
              <div className="map-acts">
                <span className="muted">
                  {t.themes.pickedCount(selectedCount)}
                </span>
                <button
                  className="btn-sm"
                  onClick={createListFromPicks}
                  disabled={creatingFromPicks || selectedCount === 0}
                >
                  {creatingFromPicks
                    ? t.themes.creatingList
                    : listId
                      ? t.themes.addToList
                      : t.themes.createList}
                </button>
              </div>
            </>
          )}
        </div>
      );
    }

    return (
      <div className="reading-map">
        <div className="map-head">
          <div style={{ minWidth: 0 }}>
            <h3>{activeMap.kicker || t.themes.mapKicker}</h3>
          </div>
          <div className="map-head-acts">
            <button
              className="btn-ghost btn-xs"
              onClick={generateMap}
              disabled={mapGenerating}
            >
              {mapGenerating
                ? t.themes.mapGenerating
                : t.themes.mapRegenerate}
            </button>
            <button
              className="btn-ghost btn-xs"
              onClick={() => switchThemeMode("minimal")}
              disabled={mapGenerating}
            >
              {t.themes.toMinimal}
            </button>
            <button
              className="btn-ghost btn-xs"
              onClick={() => setFreshMapThemeId(null)}
            >
              {t.themes.mapCollapse}
            </button>
          </div>
        </div>

        {mapProgress && (
          <p className="map-progress">
            {t.themes.mapProgress(
              Math.min(mapProgress.done + 1, mapProgress.total),
              mapProgress.total,
              mapProgress.label ?? "",
            )}
          </p>
        )}

        {hotQuestions.length > 0 && (
          <p className="map-questions">
            {(questionsOpen ? hotQuestions : hotQuestions.slice(0, 1)).map(
              (question) => (
                <span key={question} className="chip ghost">
                  {question}
                </span>
              ),
            )}
            {hotQuestions.length > 1 && (
              <button
                type="button"
                className="chip ghost map-questions-toggle"
                onClick={() => setQuestionsOpen((v) => !v)}
              >
                {questionsOpen
                  ? t.themes.questionsLess
                  : t.themes.questionsMore}
              </button>
            )}
          </p>
        )}

        <div className="map-routes">
          {routes.map((route, routeIndex) => {
            const routeKey = route.key ?? `route-${routeIndex + 1}`;
            const books = route.books ?? [];
            const done = books.length >= 3;
            return (
              <div
                key={routeKey}
                className={`map-route${done ? " done" : ""}`}
              >
                <div className="map-route-head">
                  <div style={{ minWidth: 0 }}>
                    <b>
                      <Icon name={routeIcon(activeMap.kind, routeIndex)} size={14} />
                      {route.label || routeKey}
                    </b>
                  </div>
                  <button
                    className="btn-line btn-xs"
                    onClick={() => pickRouteBooks(routeKey)}
                    disabled={routeGenerating !== null || mapGenerating}
                  >
                    {routeGenerating === routeKey
                      ? t.themes.routePicking
                      : done
                        ? t.themes.routeRepick
                        : t.themes.routePick}
                  </button>
                </div>
                {route.audience && (
                  <p className="map-audience" title={route.audience}>
                    {t.themes.mapAudience(route.audience)}
                  </p>
                )}
                {books.length > 0 && (
                  <ul className="map-books">
                    {books.map((book, bookIndex) => {
                      const key = mapBookKey(
                        route,
                        routeIndex,
                        book,
                        bookIndex,
                      );
                      const inList = listedTitles.has(
                        normalizeTitle(book.title ?? ""),
                      );
                      return (
                        <li key={key}>
                          <label className={inList ? "in-list" : ""}>
                            <input
                              type="checkbox"
                              checked={!inList && selectedBooks.includes(key)}
                              disabled={inList}
                              onChange={() => togglePick(key)}
                            />
                            <span className="txt">
                              <span className="t">
                                {book.title}
                                {book.author ? (
                                  <span className="a"> · {book.author}</span>
                                ) : null}
                                {inList && (
                                  <span className="chip ghost in-list-chip">
                                    {t.themes.inList}
                                  </span>
                                )}
                              </span>
                              {book.reason && (
                                <span className="r">{book.reason}</span>
                              )}
                            </span>
                          </label>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </div>
            );
          })}
        </div>

        {extras.length > 0 && (
          <div className="map-route map-extras">
            <div className="map-route-head">
              <div style={{ minWidth: 0 }}>
                <b>
                  <Icon name="scroll" size={14} />
                  {t.themes.mapExtras}
                </b>
              </div>
            </div>
            <p className="map-audience">{t.themes.mapExtrasHint}</p>
            <ul className="map-books">
              {extras.map((book, bookIndex) => {
                const key = mapBookKey({ key: "extras" }, -1, book, bookIndex);
                const inList = listedTitles.has(
                  normalizeTitle(book.title ?? ""),
                );
                return (
                  <li key={key}>
                    <label className={inList ? "in-list" : ""}>
                      <input
                        type="checkbox"
                        checked={!inList && selectedBooks.includes(key)}
                        disabled={inList}
                        onChange={() => togglePick(key)}
                      />
                      <span className="txt">
                        <span className="t">
                          {book.title}
                          {book.author ? (
                            <span className="a"> · {book.author}</span>
                          ) : null}
                          {inList && (
                            <span className="chip ghost in-list-chip">
                              {t.themes.inList}
                            </span>
                          )}
                        </span>
                        {book.reason && (
                          <span className="r">{book.reason}</span>
                        )}
                      </span>
                    </label>
                  </li>
                );
              })}
            </ul>
          </div>
        )}

        {hints.pick && selectedBooks.length === 0 && !mapGenerating && (
          <HintNote
            text={t.themes.hintPick}
            closeLabel={t.themes.hintClose}
            onClose={() => dismissHint("pick")}
          />
        )}
        <div
          className={`map-acts${
            hints.pick && selectedBooks.length === 0 && !mapGenerating
              ? " hint-pulse"
              : ""
          }`}
        >
          <span className="muted">{t.themes.pickedCount(selectedCount)}</span>
          <button
            className="btn-sm"
            onClick={createListFromPicks}
            disabled={creatingFromPicks || selectedCount === 0}
          >
            {creatingFromPicks
              ? t.themes.creatingList
              : listId
                ? t.themes.addToList
                : t.themes.createList}
          </button>
        </div>
      </div>
    );
  }

  return (
    <>
      <AppNav />
      <div className="container app-main themes-page">
        <div className="page-head">
          <span className="kicker">{t.themes.kicker}</span>
          <h1>{t.themes.title}</h1>
        </div>

        {/* 创建主题：常驻表单，点击创建后再选生成方式 */}
        {hints.start && themesLoaded && themes.length === 0 && (
          <HintNote
            text={t.themes.hintStart}
            closeLabel={t.themes.hintClose}
            onClose={() => dismissHint("start")}
          />
        )}
        <form
          className={`theme-create${
            hints.start && themesLoaded && themes.length === 0
              ? " hint-pulse"
              : ""
          }`}
          onSubmit={openModePicker}
        >
          <div className="theme-create-grid">
            <label className="theme-create-field">
              <span>{t.themes.nameLabel}</span>
              <input
                ref={nameInputRef}
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder={t.themes.namePlaceholder}
                required
              />
            </label>
            <label className="theme-create-field">
              <span>{t.themes.descLabel}</span>
              <input
                type="text"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder={t.themes.descPlaceholder}
              />
            </label>
          </div>
          <div className="theme-create-acts">
            <button type="submit" className="btn-sm">
              {t.themes.create}
            </button>
          </div>
        </form>

        {modePickerOpen && (
          <div
            className="theme-mode-overlay"
            onClick={() => {
              if (!creatingTheme) setModePickerOpen(false);
            }}
          >
            <div
              className="theme-mode-modal"
              role="dialog"
              aria-modal="true"
              aria-label={t.themes.modeLabel}
              onClick={(e) => e.stopPropagation()}
            >
              <div className="theme-mode-head">
                <b>{t.themes.modeLabel}</b>
                <button
                  type="button"
                  className="btn-quiet btn-xs"
                  onClick={() => setModePickerOpen(false)}
                  disabled={creatingTheme}
                >
                  {t.themes.cancel}
                </button>
              </div>
              <div
                className="theme-create-mode"
                role="radiogroup"
                aria-label={t.themes.modeLabel}
              >
                <label
                  className={`${newThemeMode === "map" ? "on" : ""}${
                    hints.mode ? " hint-pulse" : ""
                  }`}
                >
                  <input
                    type="radio"
                    name="entry_mode"
                    checked={newThemeMode === "map"}
                    onChange={() => setNewThemeMode("map")}
                  />
                  <span className="txt">
                    <b>{t.themes.modeMap}</b>
                    <span>{t.themes.modeMapDesc}</span>
                  </span>
                </label>
                <label className={newThemeMode === "minimal" ? "on" : ""}>
                  <input
                    type="radio"
                    name="entry_mode"
                    checked={newThemeMode === "minimal"}
                    onChange={() => setNewThemeMode("minimal")}
                  />
                  <span className="txt">
                    <b>{t.themes.modeMinimal}</b>
                    <span>{t.themes.modeMinimalDesc}</span>
                  </span>
                </label>
              </div>
              {hints.mode && (
                <HintNote
                  text={t.themes.hintMode}
                  closeLabel={t.themes.hintClose}
                  onClose={() => dismissHint("mode")}
                />
              )}
              <div className="theme-mode-acts">
                <button
                  type="button"
                  className="btn-ghost btn-sm"
                  onClick={() => setModePickerOpen(false)}
                  disabled={creatingTheme}
                >
                  {t.themes.cancel}
                </button>
                <button
                  type="button"
                  className="btn-sm"
                  onClick={submitTheme}
                  disabled={creatingTheme}
                >
                  {creatingTheme ? t.themes.creating : t.themes.create}
                </button>
              </div>
            </div>
          </div>
        )}

        {message && (
          <div className="toast" role="status">
            {message}
          </div>
        )}

        {/* 新建主题后的完整阅读地图：一次看全，可直接挑书落清单 */}
        {activeTheme &&
          themeMode === "map" &&
          activeTheme.id === freshMapThemeId && (
          <section className="map-board" ref={mapBoardRef}>
            <div className="map-board-head">
              <h2>
                <Icon name="path" size={18} />
                {t.themes.mapBoardTitle(activeTheme.name)}
              </h2>
            </div>
            {renderMapBoard(false)}
          </section>
        )}

        {/* 移动端：把「我的主题」收成一行入口，点开用底部抽屉选择 */}
        {themesLoaded && themes.length > 0 && (
          <>
            <button
              type="button"
              className="theme-select-bar"
              onClick={() => setPickerOpen(true)}
              aria-haspopup="dialog"
              aria-expanded={pickerOpen}
            >
              <span className="ls">
                <span className="kicker">
                  {t.themes.myThemes(themes.length)}
                </span>
                <span className="name">
                  {activeTheme?.name ?? t.themes.myThemes(themes.length)}
                </span>
                {activeTheme && (
                  <span className="budget">
                    {t.themes.railMetaShort(
                      activeTheme.daily_budget_minutes,
                    )}
                    {activeTheme.status === "priority"
                      ? ` · ${t.themes.priority}`
                      : ""}
                    {activeTheme.status === "shelved"
                      ? ` · ${t.themes.shelved}`
                      : ""}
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
            {activeTheme && trackedTotal > 0 && (
              <span className="theme-select-track" aria-hidden="true">
                <i style={{ width: `${listPct}%` }} />
              </span>
            )}

            {pickerOpen && (
              <div
                className="theme-picker"
                role="dialog"
                aria-modal="true"
                aria-label={t.themes.myThemes(themes.length)}
                onClick={() => setPickerOpen(false)}
              >
                <div
                  className="theme-sheet"
                  onClick={(e) => e.stopPropagation()}
                >
                  <div className="theme-sheet-grab" aria-hidden="true" />
                  <div className="theme-sheet-head">
                    <b>{t.themes.myThemes(themes.length)}</b>
                  </div>
                  {themes.map((theme) => {
                    const isActive = activeTheme?.id === theme.id;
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
                            selectTheme(theme);
                            setPickerOpen(false);
                          }}
                        >
                          <span className="txt">
                            <span className="nm">
                              {theme.name}
                              {theme.status === "priority" && (
                                <span className="chip solid">
                                  {t.themes.priority}
                                </span>
                              )}
                              {theme.status === "shelved" && (
                                <span className="chip">
                                  {t.themes.shelved}
                                </span>
                              )}
                            </span>
                            <span className="sub">
                              {t.themes.railMetaShort(
                                theme.daily_budget_minutes,
                              )}
                              {isActive && trackedTotal > 0
                                ? ` · ${listPct}%`
                                : ""}
                            </span>
                          </span>
                          <span className="check" aria-hidden="true">
                            {isActive ? "✓" : ""}
                          </span>
                        </button>
                        {isActive && renderThemeActions(theme)}
                      </div>
                    );
                  })}
                  <div className="theme-sheet-foot">
                    <span>{t.themes.railNewHint}</span>
                    <button
                      type="button"
                      className="btn-quiet btn-xs"
                      onClick={() => setPickerOpen(false)}
                    >
                      {t.themes.manageClose}
                    </button>
                  </div>
                </div>
              </div>
            )}
          </>
        )}

        {!themesLoaded && (
          <div className="page-loading">{t.themes.loadingThemes}</div>
        )}
        {themesLoaded && themes.length === 0 && (
          <div className="theme-empty">
            <span className="kicker">{t.themes.emptyKicker}</span>
            <h2>{t.themes.emptyTitle}</h2>
            <p>{t.themes.emptyBody}</p>
          </div>
        )}

        <div
          className="themes"
          style={{
            display: !themesLoaded || themes.length === 0 ? "none" : undefined,
          }}
        >
          {/* 左：主题轨 */}
          <aside className="rail">
            <div className="rail-head">
              <span className="kicker">
                {t.themes.myThemes(themes.length)}
              </span>
            </div>
            {themes.map((theme) => {
              const isActive = activeTheme?.id === theme.id;
              const stat = isActive
                ? { total: items.length, done: completedCount }
                : themeStats[theme.id];
              const railPct =
                stat && stat.total > 0
                  ? Math.round((stat.done / stat.total) * 100)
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
                    onClick={() => selectTheme(theme)}
                  >
                    <span className="t">
                      {theme.name}
                      {theme.status === "priority" && (
                        <span className="chip solid">{t.themes.priority}</span>
                      )}
                      {theme.status === "shelved" && (
                        <span className="chip">{t.themes.shelved}</span>
                      )}
                    </span>
                    <span className="meta">
                      {stat && stat.total > 0
                        ? t.themes.railMeta(
                            stat.total,
                            stat.done,
                            theme.daily_budget_minutes,
                          )
                        : t.themes.railMetaShort(
                            theme.daily_budget_minutes,
                          )}
                      {theme.status === "shelved"
                        ? ` · ${t.themes.shelved}`
                        : ""}
                    </span>
                    {stat && stat.total > 0 && (
                      <span className="rail-track">
                        <i style={{ width: `${railPct}%` }} />
                      </span>
                    )}
                  </button>
                  {isActive && renderThemeActions(theme)}
                </div>
              );
            })}
            <div className="rail-new">
              <button
                type="button"
                onClick={() => {
                  nameInputRef.current?.focus();
                  nameInputRef.current?.scrollIntoView({
                    behavior: "smooth",
                    block: "center",
                  });
                }}
              >
                ＋ {t.themes.railNew}
              </button>
              <span>· {t.themes.railNewHint}</span>
            </div>
          </aside>

          {/* 右：当前清单 */}
          {activeTheme && (
            <section className="sheet" ref={listSectionRef}>
              <div className="sheet-head">
                <div style={{ minWidth: 0 }}>
                  <span className="kicker">{t.themes.currentList}</span>
                  <h2>{activeTheme.name}</h2>
                  {activeTheme.description && (
                    <p className="sub">{activeTheme.description}</p>
                  )}
                </div>
                <div className="sheet-acts">
                  <span
                    className={`chip ${
                      listStatus === "active" ? "solid" : ""
                    }`}
                  >
                    {listStatus === "active"
                      ? t.themes.confirmed
                      : t.themes.draft}
                  </span>
                  {listStatus !== "active" && items.length > 0 && (
                    <button className="btn-sm" onClick={confirmList}>
                      {t.themes.confirmList}
                    </button>
                  )}
                  {items.length > 0 && (
                    <button
                      className="btn-line btn-sm"
                      onClick={() => setAdjustOpen((v) => !v)}
                      aria-expanded={adjustOpen}
                    >
                      {t.themes.adjust}
                    </button>
                  )}
                </div>
              </div>

              {/* 阅读地图（精简）：书单建好后才会出现，作为回看与拓展入口 */}
              {themeMode === "map" &&
                items.length > 0 &&
                renderMapBoard(true)}

              {themeMode === "minimal" && (
                <div className="map-upsell">
                  <span>{t.themes.mapUpsell}</span>
                  <button
                    className="btn-line btn-xs"
                    onClick={() => switchThemeMode("map")}
                    disabled={mapGenerating}
                  >
                    {t.themes.toMap}
                  </button>
                </div>
              )}
              {adjustOpen && items.length > 0 && (
                <div className="sheet-adjust">
                  <div className="sheet-adjust-row">
                    <input
                      type="text"
                      value={regenHint}
                      onChange={(e) => setRegenHint(e.target.value)}
                      placeholder={t.themes.adjustPlaceholder}
                    />
                    <button
                      className="btn-sm"
                      onClick={regenerate}
                      disabled={regenning}
                    >
                      {regenning
                        ? t.themes.regenerating
                        : t.themes.regenerate}
                    </button>
                  </div>

                  {regenMessage && (
                    <p className="muted sheet-adjust-msg">{regenMessage}</p>
                  )}

                  {regenPreview && (
                    <div className="sheet-adjust-preview">
                      <p className="muted">
                        {t.themes.regenPreview(
                          items.length - regenPreview.removed.length,
                          regenPreview.removed.length,
                        )}
                      </p>
                      <div className="preview-list">
                        {regenPreview.proposed.map((p, i) => (
                          <div key={i}>
                            《{p.title}》{p.author ? ` · ${p.author}` : ""}
                            {p.availability === "readable"
                              ? ""
                              : `（${t.themes.statePending}）`}
                            —— {p.reason}
                          </div>
                        ))}
                      </div>
                      <div className="sheet-adjust-acts">
                        <button className="btn-sm" onClick={applyRegenerate}>
                          {t.themes.apply}
                        </button>
                        <button
                          className="btn-ghost btn-sm"
                          onClick={cancelRegenerate}
                        >
                          {t.themes.discard}
                        </button>
                      </div>
                    </div>
                  )}

                  {undoInfo && !regenPreview && (
                    <button
                      className="btn-ghost btn-sm sheet-adjust-undo"
                      onClick={undoRegenerate}
                    >
                      {t.themes.undoRegen}
                    </button>
                  )}
                </div>
              )}

              <div className="sheet-stats">
                <div className="cell">
                  <div className="k">{t.themes.statList}</div>
                  <div className="v">
                    {t.themes.bookCount(items.length)}
                  </div>
                </div>
                <div className="cell">
                  <div className="k">{t.themes.statRead}</div>
                  <div className="v">
                    {t.themes.bookCount(completedCount)}
                  </div>
                </div>
                <div className="cell">
                  <div className="k">{t.themes.statPending}</div>
                  <div className="v">
                    {t.themes.bookCount(pendingCount)}
                  </div>
                </div>
                <div className="cell cell-budget">
                  <div className="k">{t.themes.statBudget}</div>
                  <div className="v budget">
                    <input
                      type="number"
                      value={themeBudget}
                      onChange={(e) => setThemeBudget(e.target.value)}
                      min={5}
                      max={180}
                      aria-label={t.themes.statBudget}
                    />
                    <small>{t.themes.unitMinutes}</small>
                    <button
                      className="btn-quiet btn-xs"
                      onClick={saveThemeBudget}
                    >
                      {t.themes.save}
                    </button>
                  </div>
                </div>
              </div>

              {/* 今日包的挑选规则放在预算旁边，替代原来跳转页面的按钮 */}
              <p className="sheet-rule muted">{t.themes.todayPackRule}</p>
              {wereadConfigured === false && (
                <p className="weread-key-tip">{t.themes.wereadKeyNeeded}</p>
              )}

              {items.length > 0 && (
                <div className="sheet-progress">
                  <div className="progress">
                    <span
                      className={`progress-fill${listFinished ? " done" : ""}`}
                      style={{ width: `${listPct}%` }}
                    />
                  </div>
                  <div className="progress-meta">
                    <span>{t.themes.readingProgress}</span>
                    <span>
                      {t.themes.progressMeta(
                        completedCount,
                        trackedTotal,
                        listPct,
                      )}
                      {items.length !== trackedTotal
                        ? ` · ${t.themes.progressExtra(
                            items.length - trackedTotal,
                          )}`
                        : ""}
                    </span>
                  </div>
                </div>
              )}

              {listFinished && (
                <div className="completion-banner">
                  {t.themes.completionBanner(activeTheme.name)}
                  <span className="sub">
                    {t.themes.completionSub(completedCount)}
                  </span>
                </div>
              )}

              {!listLoading && listError && (
                <div className="list-empty">
                  <p className="muted">{t.themes.listLoadFailed(listError)}</p>
                  <p className="muted">{t.themes.listLoadFailedHint}</p>
                  <button
                    className="btn-sm"
                    onClick={() => activeTheme && loadList(activeTheme.id)}
                  >
                    {t.themes.retry}
                  </button>
                </div>
              )}

              {!listLoading && !listError && items.length === 0 && (
                <div className="list-empty">
                  <p className="muted">
                    {themeMode === "map"
                      ? t.themes.emptyListMap
                      : t.themes.emptyList}
                  </p>
                  {themeMode === "map" ? (
                    <button
                      className="btn-sm"
                      onClick={openMapBoard}
                      disabled={mapGenerating}
                    >
                      {mapGenerating ? t.themes.mapGenerating : t.themes.openMap}
                    </button>
                  ) : (
                    <button
                      className="btn-sm"
                      onClick={generateList}
                      disabled={generating}
                    >
                      {generating ? t.themes.recommending : t.themes.recommend}
                    </button>
                  )}
                </div>
              )}

              {!listLoading &&
                items.length > 0 &&
                !items.some(
                  (it) =>
                    it.availability === "readable" ||
                    Boolean(it.candidate_metadata?.weread?.bookId),
                ) && (
                  <div className="list-empty">
                    <p className="muted">{t.themes.listNoBooks}</p>
                    <div className="list-empty-acts">
                      <Link href="/library" className="btn-sm">
                        {t.themes.goUpload}
                      </Link>
                      <button className="btn-ghost btn-sm" onClick={refreshList}>
                        {t.themes.refresh}
                      </button>
                    </div>
                  </div>
                )}

              {items.length > 0 && (
                <div className="toolbar">
                  <span className="hint">
                    {view === "path"
                      ? t.themes.readingPath
                      : t.themes.readingList}
                  </span>
                  <button
                    className="btn-quiet btn-sm"
                    onClick={refreshList}
                  >
                    {t.themes.refresh}
                  </button>
                  {hasMissingPoints && (
                    <button
                      className="btn-quiet btn-sm"
                      onClick={() => generateKeyPoints()}
                      disabled={genPoints}
                    >
                      {genPoints
                        ? t.themes.genPointsBusy
                        : t.themes.genPoints}
                    </button>
                  )}
                  <span className="grow" />
                  <div className="seg" role="group" aria-label={t.themes.viewLabel}>
                    <button
                      type="button"
                      className={view === "path" ? "on" : ""}
                      aria-pressed={view === "path"}
                      onClick={() => setView("path")}
                    >
                      {t.themes.path}
                    </button>
                    <button
                      type="button"
                      className={view === "list" ? "on" : ""}
                      aria-pressed={view === "list"}
                      onClick={() => setView("list")}
                    >
                      {t.themes.list}
                    </button>
                  </div>
                </div>
              )}

              {/* 路径视图：编号、节点、知识点、进度在一列里读完 */}
              {items.length > 0 && view === "path" && (
                <div className="path">
                  {items.map((it, idx) => {
                    const isPending =
                      it.availability === "pending_supplement";
                    const title =
                      it.documents?.title ??
                      it.candidate_metadata?.title ??
                      t.themes.unknownBook;
                    const author =
                      it.documents?.author ??
                      it.candidate_metadata?.author ??
                      "";
                    const weread = it.candidate_metadata?.weread;
                    const keyPoints = it.candidate_metadata?.key_points ?? [];
                    const progress = it.document_id
                      ? bookProgress[it.document_id]
                      : null;
                    const pct = progress
                      ? Math.round((progress.done / progress.total) * 100)
                      : 0;
                    const state =
                      it.status === "completed"
                        ? "done"
                        : it.status === "skipped" || it.status === "shelved"
                          ? "muted"
                          : it.id === nowItemId
                            ? "now"
                            : "";
                    const stateChip =
                      it.status === "completed"
                        ? t.themes.stateDone
                        : it.status === "skipped"
                          ? t.themes.stateSkipped
                          : it.status === "shelved"
                            ? t.themes.stateShelved
                            : isPending
                              ? it.candidate_metadata?.weread_checked &&
                                !weread
                                ? t.themes.wereadUnavailable
                                : t.themes.statePending
                              : it.id === nowItemId
                                ? t.themes.stateReading
                                : "";
                    return (
                      <div
                        className={`node${state ? ` ${state}` : ""}${
                          isPending ? " pending" : ""
                        }`}
                        key={it.id}
                      >
                        <span className="dot" aria-hidden="true" />
                        <div className="node-head">
                          <span className="node-idx">
                            {String(idx + 1).padStart(2, "0")}
                          </span>
                          <h3 className="node-title">
                            {it.document_id && !isPending ? (
                              <Link href={`/books/${it.document_id}`}>
                                {title}
                              </Link>
                            ) : (
                              title
                            )}
                          </h3>
                          <span className="node-end">
                            {!isPending && it.document_id && (
                              <span className="chip ok">
                                {t.themes.uploaded}
                              </span>
                            )}
                            {stateChip && (
                              <span
                                className={`chip${
                                  it.id === nowItemId ? " solid" : ""
                                }`}
                              >
                                {stateChip}
                              </span>
                            )}
                          </span>
                        </div>
                        <p className="node-meta">
                          {[
                            author ||
                              (isPending ? t.themes.notInLibrary : ""),
                            stateChip ? "" : itemStateLabel(it),
                            it.locked ? t.themes.locked : "",
                          ]
                            .filter(Boolean)
                            .join(" · ")}
                        </p>
                        <div className="node-chips">
                          {keyPoints.length > 0 ? (
                            keyPoints.map((p) => (
                              <span className="chip" key={p}>
                                {p}
                              </span>
                            ))
                          ) : (
                            <span className="chip dash">
                              {t.themes.pointsPending}
                            </span>
                          )}
                        </div>
                        {progress && progress.total > 0 && (
                          <div className="node-prog">
                            <span className="track">
                              <span
                                className="bar"
                                style={{ width: `${pct}%` }}
                              />
                            </span>
                            <span className="label">
                              {t.themes.chapterProgress(
                                progress.current,
                                progress.total,
                                pct,
                              )}
                            </span>
                          </div>
                        )}
                        <div className="node-foot">
                          {isPending && weread ? (
                            <a
                              className="link"
                              href={weread.readerLink}
                              target="_blank"
                              rel="noreferrer"
                            >
                              {t.themes.readOnWeread}
                            </a>
                          ) : isPending ? (
                            <Link className="link quiet" href="/library">
                              {t.themes.goUpload}
                            </Link>
                          ) : it.document_id ? (
                            <Link
                              className={
                                it.status === "in_progress" ? "link" : "link quiet"
                              }
                              href={`/books/${it.document_id}`}
                            >
                              {it.status === "completed"
                                ? t.themes.reread
                                : it.status === "in_progress"
                                  ? t.themes.continueReading
                                  : t.themes.startReading}{" "}
                              →
                            </Link>
                          ) : null}
                        </div>

                        <div className="manage-row">
                          <button
                            className="item-act"
                            title={t.themes.moveUp}
                            aria-label={t.themes.moveUp}
                            onClick={() => moveItem(it.id, "up")}
                            disabled={idx === 0}
                          >
                            <ActIcon name="up" />
                          </button>
                          <button
                            className="item-act"
                            title={t.themes.moveDown}
                            aria-label={t.themes.moveDown}
                            onClick={() => moveItem(it.id, "down")}
                            disabled={idx === items.length - 1}
                          >
                            <ActIcon name="down" />
                          </button>
                          <button
                            className="item-act"
                            title={
                              replacingId === it.id
                                ? t.themes.replacing
                                : t.themes.replace
                            }
                            aria-label={t.themes.replace}
                            onClick={() =>
                              setConfirmAction({
                                kind: "replace",
                                itemId: it.id,
                              })
                            }
                            disabled={replacingId !== null}
                          >
                            <ActIcon name="swap" />
                          </button>
                          <button
                            className="item-act"
                            title={it.locked ? t.themes.unlock : t.themes.lock}
                            aria-label={it.locked ? t.themes.unlock : t.themes.lock}
                            onClick={() => toggleLock(it.id)}
                          >
                            <ActIcon name={it.locked ? "unlock" : "lock"} />
                          </button>
                          {it.status === "skipped" ||
                          it.status === "shelved" ? (
                            <button
                              className="item-act"
                              title={t.themes.restore}
                              aria-label={t.themes.restore}
                              onClick={() => setItemStatus(it.id, "unread")}
                            >
                              <ActIcon name="restore" />
                            </button>
                          ) : (
                            <button
                              className="item-act"
                              title={t.themes.shelve}
                              aria-label={t.themes.shelve}
                              onClick={() => setItemStatus(it.id, "shelved")}
                            >
                              <ActIcon name="shelve" />
                            </button>
                          )}
                          <button
                            className="item-act danger"
                            title={t.themes.remove}
                            aria-label={t.themes.remove}
                            onClick={() =>
                              setConfirmAction({
                                kind: "delete",
                                itemId: it.id,
                              })
                            }
                          >
                            <ActIcon name="delete" />
                          </button>
                        </div>

                        {confirmAction?.itemId === it.id && (
                          <div className="confirm-inline" role="alertdialog">
                            <span className="confirm-inline-text">
                              {confirmAction.kind === "replace"
                                ? t.themes.confirmReplace(title)
                                : t.themes.confirmDelete(title)}
                            </span>
                            <span className="confirm-inline-actions">
                              <button
                                className="btn-ghost btn-xs"
                                onClick={() => setConfirmAction(null)}
                              >
                                {t.themes.cancel}
                              </button>
                              <button
                                className={
                                  confirmAction.kind === "delete"
                                    ? "btn-danger btn-xs"
                                    : "btn-ghost btn-xs"
                                }
                                onClick={() => {
                                  const action = confirmAction;
                                  setConfirmAction(null);
                                  if (action.kind === "replace")
                                    replaceItem(action.itemId);
                                  else deleteItem(action.itemId);
                                }}
                              >
                                {confirmAction.kind === "replace"
                                  ? t.themes.confirmReplaceOk
                                  : t.themes.confirmDeleteOk}
                              </button>
                            </span>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}

              {items.length > 0 && view === "list" && (
                <div className="list">
                  {items.map((it, idx) => {
                    const isPending =
                      it.availability === "pending_supplement";
                    const title =
                      it.documents?.title ??
                      it.candidate_metadata?.title ??
                      t.themes.unknownBook;
                    const author =
                      it.documents?.author ??
                      it.candidate_metadata?.author ??
                      "";
                    return (
                      <div
                        className={`list-item${
                          it.status === "skipped" || it.status === "shelved"
                            ? " muted"
                            : ""
                        }`}
                        key={it.id}
                      >
                        <div className="idx">
                          {String(idx + 1).padStart(2, "0")}
                        </div>
                        <div className="mid">
                          <p className="t">
                            {it.document_id && !isPending ? (
                              <Link href={`/books/${it.document_id}`}>
                                {title}
                              </Link>
                            ) : (
                              title
                            )}
                          </p>
                          {(author || isPending) && (
                            <p className="a">
                              {author || t.themes.notInLibrary}
                            </p>
                          )}
                          <div className="bind-row">
                            <span className="bind-label">
                              {t.themes.bindBook}
                            </span>
                            <select
                              className="bind-select"
                              value={it.document_id ?? ""}
                              onChange={(e) =>
                                bindDocument(it.id, e.target.value || null)
                              }
                              disabled={bindingId === it.id}
                            >
                              <option value="">{t.themes.bindNone}</option>
                              {libraryDocs.map((d) => (
                                <option key={d.id} value={d.id}>
                                  {d.title}
                                </option>
                              ))}
                            </select>
                          </div>
                          {it.reason && (
                            <p
                              className={`r${
                                expandedId === it.id ? "" : " clamp"
                              }`}
                              onClick={() =>
                                setExpandedId(
                                  expandedId === it.id ? null : it.id,
                                )
                              }
                            >
                              {it.reason}
                            </p>
                          )}
                          {it.reason && it.lang && it.lang !== locale && (
                            <p className="reason-lang">
                              <span>{t.themes.reasonOtherLanguage}</span>
                              <button
                                className="reason-rewrite"
                                onClick={() => rewriteReason(it.id)}
                                disabled={rewritingId !== null}
                              >
                                {rewritingId === it.id
                                  ? t.themes.rewritingReason
                                  : t.themes.rewriteReason}
                              </button>
                            </p>
                          )}
                          <div className="manage">
                            <button
                              className="item-act"
                              title={t.themes.moveUp}
                              aria-label={t.themes.moveUp}
                              onClick={() => moveItem(it.id, "up")}
                              disabled={idx === 0}
                            >
                              <ActIcon name="up" />
                            </button>
                            <button
                              className="item-act"
                              title={t.themes.moveDown}
                              aria-label={t.themes.moveDown}
                              onClick={() => moveItem(it.id, "down")}
                              disabled={idx === items.length - 1}
                            >
                              <ActIcon name="down" />
                            </button>
                            <button
                              className="item-act"
                              title={
                                replacingId === it.id
                                  ? t.themes.replacing
                                  : t.themes.replace
                              }
                              aria-label={t.themes.replace}
                              onClick={() =>
                                setConfirmAction({
                                  kind: "replace",
                                  itemId: it.id,
                                })
                              }
                              disabled={replacingId !== null}
                            >
                              <ActIcon name="swap" />
                            </button>
                            <button
                              className="item-act"
                              title={it.locked ? t.themes.unlock : t.themes.lock}
                              aria-label={
                                it.locked ? t.themes.unlock : t.themes.lock
                              }
                              onClick={() => toggleLock(it.id)}
                            >
                              <ActIcon name={it.locked ? "unlock" : "lock"} />
                            </button>
                            {it.status === "skipped" ||
                            it.status === "shelved" ? (
                              <button
                                className="item-act"
                                title={t.themes.restore}
                                aria-label={t.themes.restore}
                                onClick={() => setItemStatus(it.id, "unread")}
                              >
                                <ActIcon name="restore" />
                              </button>
                            ) : (
                              <button
                                className="item-act"
                                title={t.themes.shelve}
                                aria-label={t.themes.shelve}
                                onClick={() => setItemStatus(it.id, "shelved")}
                              >
                                <ActIcon name="shelve" />
                              </button>
                            )}
                            <button
                              className="item-act danger"
                              title={t.themes.remove}
                              aria-label={t.themes.remove}
                              onClick={() =>
                                setConfirmAction({
                                  kind: "delete",
                                  itemId: it.id,
                                })
                              }
                            >
                              <ActIcon name="delete" />
                            </button>
                          </div>
                          {confirmAction?.itemId === it.id && (
                            <div className="confirm-inline" role="alertdialog">
                              <span className="confirm-inline-text">
                                {confirmAction.kind === "replace"
                                  ? t.themes.confirmReplace(title)
                                  : t.themes.confirmDelete(title)}
                              </span>
                              <span className="confirm-inline-actions">
                                <button
                                  className="btn-ghost btn-xs"
                                  onClick={() => setConfirmAction(null)}
                                >
                                  {t.themes.cancel}
                                </button>
                                <button
                                  className={
                                    confirmAction.kind === "delete"
                                      ? "btn-danger btn-xs"
                                      : "btn-ghost btn-xs"
                                  }
                                  onClick={() => {
                                    const action = confirmAction;
                                    setConfirmAction(null);
                                    if (action.kind === "replace")
                                      replaceItem(action.itemId);
                                    else deleteItem(action.itemId);
                                  }}
                                >
                                  {confirmAction.kind === "replace"
                                    ? t.themes.confirmReplaceOk
                                    : t.themes.confirmDeleteOk}
                                </button>
                              </span>
                            </div>
                          )}
                        </div>
                        <div className="side">
                          {isPending && it.candidate_metadata?.weread ? (
                            <a
                              className="chip"
                              href={it.candidate_metadata.weread.readerLink}
                              target="_blank"
                              rel="noreferrer"
                              style={{ textDecoration: "none" }}
                            >
                              {it.candidate_metadata.weread.progress
                                ? `${t.themes.wereadChip} ${it.candidate_metadata.weread.progress}%`
                                : t.themes.wereadChip}
                            </a>
                          ) : isPending &&
                            it.candidate_metadata?.weread_checked ? (
                            <span className="chip ghost">
                              {t.themes.wereadUnavailable}
                            </span>
                          ) : (
                            isPending && (
                              <span className="chip">
                                {t.themes.statePending}
                              </span>
                            )
                          )}
                          {it.locked && (
                            <span className="chip ghost">{t.themes.locked}</span>
                          )}
                          {it.status === "completed" && (
                            <span className="chip solid">
                              {t.themes.stateDone}
                            </span>
                          )}
                          {it.status === "skipped" && (
                            <span className="chip">{t.themes.stateSkipped}</span>
                          )}
                          {it.status === "shelved" && (
                            <span className="chip">
                              {t.themes.stateShelved}
                            </span>
                          )}
                          {isPending && it.candidate_metadata?.weread ? (
                            <a
                              className="link-btn"
                              href={it.candidate_metadata.weread.readerLink}
                              target="_blank"
                              rel="noreferrer"
                            >
                              {t.themes.readOnWeread}
                            </a>
                          ) : isPending ? (
                            <Link className="link-btn" href="/library">
                              {t.themes.goUpload}
                            </Link>
                          ) : it.document_id ? (
                            <Link
                              className="link-btn"
                              href={`/books/${it.document_id}`}
                            >
                              {it.status === "completed"
                                ? t.themes.reread
                                : it.status === "in_progress"
                                  ? t.themes.continueReading
                                  : t.themes.startReading}{" "}
                              →
                            </Link>
                          ) : null}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}

              {/* 书单延伸：读完或想加书时，从这里回到地图继续挑 */}
              {items.length > 0 && themeMode === "map" && activeMap && (
                <div className="list-extend">
                  <div className="list-extend-text">
                    <b>{t.themes.listExtendTitle}</b>
                    <p className="muted">
                      {unlistedMapBooks > 0
                        ? t.themes.listExtendHint(unlistedMapBooks)
                        : t.themes.listExtendDoneHint}
                    </p>
                  </div>
                  {unlistedMapBooks > 0 ? (
                    <button className="btn-line btn-sm" onClick={openMapBoard}>
                      {t.themes.listExtendCta}
                    </button>
                  ) : (
                    <button
                      className="btn-line btn-sm"
                      onClick={generateMap}
                      disabled={mapGenerating}
                    >
                      {mapGenerating
                        ? t.themes.mapGenerating
                        : t.themes.listExtendRegen}
                    </button>
                  )}
                </div>
              )}

              {items.length > 0 && (
                <details className="plain list-help">
                  <summary>{t.themes.helpSummary}</summary>
                  <ul>
                    <li>{t.themes.helpMove}</li>
                    <li>{t.themes.helpReplace}</li>
                    <li>{t.themes.helpLock}</li>
                    <li>{t.themes.helpShelve}</li>
                    <li>{t.themes.helpPending}</li>
                    <li>{t.themes.helpBind}</li>
                    <li>{t.themes.helpDelete}</li>
                  </ul>
                </details>
              )}
            </section>
          )}
        </div>
      </div>
    </>
  );
}
