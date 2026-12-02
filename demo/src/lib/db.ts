import type { ParsedBook } from "@/lib/epub/parser";
import presets from "../data/presets.json";

// 体验版的本地存储：IndexedDB。
// 刻意拆成两个库，避免给已有用户触发版本升级：
// - ft_demo_books  v1：书库元数据与解析后的正文（S1 起就存在）
// - ft_demo_content v1：主题 / 清单项 / 阅读进度（S2 新增）
// 升级已有库需要旧标签页全部关闭，否则 open 会一直被 blocked，
// 新增功能用新库可以把这类冲突降到最低。

export type Localized = { zh: string; en: string };
export type LocalizedList = { zh: string[]; en: string[] };

export interface BookMeta {
  id: string;
  title: string;
  author: string;
  language: string;
  chapter_count: number;
  total_words: number;
  added_at: number;
  source: "upload" | "sample";
  cover: { blob: Blob; mediaType: string } | null;
}

export interface ThemeRecord {
  id: string;
  domain: string;
  daily_budget_minutes: number;
  status: string;
  name: Localized;
  description: Localized;
}

export interface ListItemRecord {
  id: string;
  theme_id: string;
  order_index: number;
  title: Localized;
  author: Localized;
  reason: Localized;
  lang: string;
  status: string;
  planned_minutes: number;
  // 绑定到书库里的一本书；为空表示还没有 EPUB
  document_id: string | null;
  // AI 生成的知识点标签（按语言分开存）
  key_points?: LocalizedList;
  // 锁定：重新生成清单时保留，且不可换书 / 删除
  locked?: boolean;
}

export interface ProgressRecord {
  document_id: string;
  completed: number[];
}

interface BookDataRecord {
  id: string;
  book: ParsedBook;
}

const BOOKS_DB = "ft_demo_books";
const CONTENT_DB = "ft_demo_content";

const META_STORE = "meta";
const DATA_STORE = "data";
const THEME_STORE = "themes";
const ITEM_STORE = "items";
const PROGRESS_STORE = "progress";

function openDb(
  name: string,
  version: number,
  upgrade: (db: IDBDatabase) => void,
): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(name, version);
    req.onupgradeneeded = () => upgrade(req.result);
    req.onsuccess = () => {
      const db = req.result;
      // 将来升级时主动让路：别的标签页要升版本，这个连接先关掉
      db.onversionchange = () => db.close();
      resolve(db);
    };
    req.onerror = () => reject(req.error ?? new Error("打开本地数据库失败"));
    req.onblocked = () =>
      reject(new Error("本地数据库被其他标签页占用，请关闭其他标签页后重试"));
  });
}

let booksDbPromise: Promise<IDBDatabase> | null = null;
function booksDb(): Promise<IDBDatabase> {
  if (!booksDbPromise) {
    booksDbPromise = openDb(BOOKS_DB, 1, (db) => {
      if (!db.objectStoreNames.contains(META_STORE)) {
        db.createObjectStore(META_STORE, { keyPath: "id" });
      }
      if (!db.objectStoreNames.contains(DATA_STORE)) {
        db.createObjectStore(DATA_STORE, { keyPath: "id" });
      }
    }).catch((err) => {
      booksDbPromise = null;
      throw err;
    });
  }
  return booksDbPromise;
}

let contentDbPromise: Promise<IDBDatabase> | null = null;
function contentDb(): Promise<IDBDatabase> {
  if (!contentDbPromise) {
    contentDbPromise = openDb(CONTENT_DB, 1, (db) => {
      if (!db.objectStoreNames.contains(THEME_STORE)) {
        db.createObjectStore(THEME_STORE, { keyPath: "id" });
      }
      if (!db.objectStoreNames.contains(ITEM_STORE)) {
        db.createObjectStore(ITEM_STORE, { keyPath: "id" });
      }
      if (!db.objectStoreNames.contains(PROGRESS_STORE)) {
        db.createObjectStore(PROGRESS_STORE, { keyPath: "document_id" });
      }
    }).catch((err) => {
      contentDbPromise = null;
      throw err;
    });
  }
  return contentDbPromise;
}

function read<T>(
  dbp: Promise<IDBDatabase>,
  store: string,
  run: (s: IDBObjectStore) => IDBRequest<T>,
): Promise<T> {
  return dbp.then(
    (db) =>
      new Promise<T>((resolve, reject) => {
        const req = run(db.transaction(store, "readonly").objectStore(store));
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => reject(req.error ?? new Error("读取本地数据失败"));
      }),
  );
}

function write(
  dbp: Promise<IDBDatabase>,
  store: string,
  run: (s: IDBObjectStore) => void,
): Promise<void> {
  return dbp.then(
    (db) =>
      new Promise<void>((resolve, reject) => {
        const tx = db.transaction(store, "readwrite");
        run(tx.objectStore(store));
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error ?? new Error("写入本地数据失败"));
        tx.onabort = () => reject(tx.error ?? new Error("写入本地数据被中止"));
      }),
  );
}

/* ---------- 首次播种：把 presets.json 写进 themes / items ---------- */

interface PresetBook {
  id: string;
  title: Localized;
  author: Localized;
  lang: string;
  status: string;
  planned_minutes: number;
  reason: Localized;
}

interface PresetTheme {
  id: string;
  domain: string;
  daily_budget_minutes: number;
  status: string;
  name: Localized;
  description: Localized;
  books: PresetBook[];
}

interface PresetFile {
  themes: PresetTheme[];
}

const seedData = presets as unknown as PresetFile;

let seedPromise: Promise<void> | null = null;

async function doSeed(): Promise<void> {
  const db = await contentDb();
  const count = await new Promise<number>((resolve, reject) => {
    const req = db.transaction(THEME_STORE, "readonly").objectStore(THEME_STORE).count();
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error("读取主题失败"));
  });
  if (count > 0) return;

  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction([THEME_STORE, ITEM_STORE], "readwrite");
    const themes = tx.objectStore(THEME_STORE);
    const items = tx.objectStore(ITEM_STORE);

    for (const theme of seedData.themes) {
      const record: ThemeRecord = {
        id: theme.id,
        domain: theme.domain,
        daily_budget_minutes: theme.daily_budget_minutes,
        status: theme.status,
        name: theme.name,
        description: theme.description,
      };
      themes.put(record);
      theme.books.forEach((book, index) => {
        const item: ListItemRecord = {
          id: `${theme.id}:${book.id}`,
          theme_id: theme.id,
          order_index: index,
          title: book.title,
          author: book.author,
          reason: book.reason,
          lang: book.lang,
          status: book.status,
          planned_minutes: book.planned_minutes,
          document_id: null,
        };
        items.put(item);
      });
    }

    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error ?? new Error("初始化主题失败"));
  });
}

export function ensureSeeded(): Promise<void> {
  if (!seedPromise) {
    seedPromise = doSeed().catch((err) => {
      seedPromise = null;
      throw err;
    });
  }
  return seedPromise;
}

/* ---------- 主题与清单项 ---------- */

export async function listThemes(): Promise<ThemeRecord[]> {
  await ensureSeeded();
  return read<ThemeRecord[]>(contentDb(), THEME_STORE, (s) => s.getAll());
}

export async function getTheme(id: string): Promise<ThemeRecord | undefined> {
  await ensureSeeded();
  return read<ThemeRecord | undefined>(contentDb(), THEME_STORE, (s) => s.get(id));
}

export async function listItems(themeId: string): Promise<ListItemRecord[]> {
  await ensureSeeded();
  const items = await read<ListItemRecord[]>(contentDb(), ITEM_STORE, (s) => s.getAll());
  return items
    .filter((item) => item.theme_id === themeId)
    .sort((a, b) => a.order_index - b.order_index);
}

export async function listAllItems(): Promise<ListItemRecord[]> {
  await ensureSeeded();
  return read<ListItemRecord[]>(contentDb(), ITEM_STORE, (s) => s.getAll());
}

export async function updateItem(
  id: string,
  patch: Partial<
    Pick<
      ListItemRecord,
      "document_id" | "status" | "title" | "author" | "reason" | "key_points" | "locked"
    >
  >,
): Promise<void> {
  const current = await read<ListItemRecord | undefined>(contentDb(), ITEM_STORE, (s) => s.get(id));
  if (!current) return;
  await write(contentDb(), ITEM_STORE, (store) => store.put({ ...current, ...patch }));
}

export async function deleteItem(id: string): Promise<void> {
  await write(contentDb(), ITEM_STORE, (store) => store.delete(id));
}

export async function setThemeStatus(id: string, status: string): Promise<void> {  const current = await read<ThemeRecord | undefined>(contentDb(), THEME_STORE, (s) => s.get(id));
  if (!current) return;
  await write(contentDb(), THEME_STORE, (store) => store.put({ ...current, status }));
}

export async function setThemeBudget(id: string, minutes: number): Promise<void> {
  const current = await read<ThemeRecord | undefined>(contentDb(), THEME_STORE, (s) => s.get(id));
  if (!current) return;
  await write(contentDb(), THEME_STORE, (store) =>
    store.put({ ...current, daily_budget_minutes: minutes }),
  );
}

// 新建主题 + 书单：一次事务写入，避免只写进一半
export async function createThemeWithItems(
  theme: ThemeRecord,
  items: ListItemRecord[],
): Promise<void> {
  const db = await contentDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction([THEME_STORE, ITEM_STORE], "readwrite");
    tx.objectStore(THEME_STORE).put(theme);
    for (const item of items) tx.objectStore(ITEM_STORE).put(item);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error ?? new Error("创建主题失败"));
    tx.onabort = () => reject(tx.error ?? new Error("创建主题被中止"));
  });
}

// 重新生成清单：保留主题本身，整组替换清单项
export async function replaceThemeItems(
  themeId: string,
  items: ListItemRecord[],
): Promise<void> {
  const db = await contentDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(ITEM_STORE, "readwrite");
    const store = tx.objectStore(ITEM_STORE);
    // 先取快照再删：用游标边删边加会让游标遍历到刚写入的新记录
    const allReq = store.getAll();
    allReq.onsuccess = () => {
      for (const record of allReq.result as ListItemRecord[]) {
        if (record.theme_id === themeId) store.delete(record.id);
      }
      for (const item of items) store.put(item);
    };
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error ?? new Error("重新生成清单失败"));
    tx.onabort = () => reject(tx.error ?? new Error("重新生成清单被中止"));
  });
}

export async function deleteTheme(id: string): Promise<void> {
  const db = await contentDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction([THEME_STORE, ITEM_STORE], "readwrite");
    tx.objectStore(THEME_STORE).delete(id);
    const store = tx.objectStore(ITEM_STORE);
    const cursorReq = store.openCursor();
    cursorReq.onsuccess = () => {
      const cursor = cursorReq.result;
      if (!cursor) return;
      if ((cursor.value as ListItemRecord).theme_id === id) cursor.delete();
      cursor.continue();
    };
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error ?? new Error("删除主题失败"));
  });
}

/* ---------- 书库 ---------- */

export async function listBooks(): Promise<BookMeta[]> {
  const books = await read<BookMeta[]>(booksDb(), META_STORE, (s) => s.getAll());
  return books.sort((a, b) => b.added_at - a.added_at);
}

export async function getBookMeta(id: string): Promise<BookMeta | undefined> {
  return read<BookMeta | undefined>(booksDb(), META_STORE, (s) => s.get(id));
}

export async function getBookData(id: string): Promise<ParsedBook | undefined> {
  const record = await read<BookDataRecord | undefined>(booksDb(), DATA_STORE, (s) => s.get(id));
  return record?.book;
}

export async function saveBook(meta: BookMeta, book: ParsedBook): Promise<void> {
  const db = await booksDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction([META_STORE, DATA_STORE], "readwrite");
    tx.objectStore(META_STORE).put(meta);
    tx.objectStore(DATA_STORE).put({ id: meta.id, book } satisfies BookDataRecord);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error ?? new Error("写入本地数据库失败"));
    tx.onabort = () => reject(tx.error ?? new Error("写入本地数据库被中止"));
  });
}

export async function deleteBook(id: string): Promise<void> {
  const db = await booksDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction([META_STORE, DATA_STORE], "readwrite");
    tx.objectStore(META_STORE).delete(id);
    tx.objectStore(DATA_STORE).delete(id);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error ?? new Error("删除失败"));
  });

  // 清掉进度，并解绑所有指向这本书的清单项
  await write(contentDb(), PROGRESS_STORE, (store) => store.delete(id));

  const items = await listAllItems();
  const bound = items.filter((item) => item.document_id === id);
  for (const item of bound) {
    await updateItem(item.id, { document_id: null });
  }
}

/* ---------- 阅读进度 ---------- */

export async function getProgress(documentId: string): Promise<number[]> {
  const record = await read<ProgressRecord | undefined>(contentDb(), PROGRESS_STORE, (s) =>
    s.get(documentId),
  );
  return record?.completed ?? [];
}

export async function listAllProgress(): Promise<Record<string, number[]>> {
  const records = await read<ProgressRecord[]>(contentDb(), PROGRESS_STORE, (s) => s.getAll());
  const map: Record<string, number[]> = {};
  for (const record of records) map[record.document_id] = record.completed;
  return map;
}

export async function setChapterComplete(
  documentId: string,
  chapterIndex: number,
  complete: boolean,
): Promise<void> {
  const current = await getProgress(documentId);
  const set = new Set(current);
  if (complete) set.add(chapterIndex);
  else set.delete(chapterIndex);
  await write(contentDb(), PROGRESS_STORE, (store) =>
    store.put({ document_id: documentId, completed: [...set] } satisfies ProgressRecord),
  );
}
