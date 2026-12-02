// 体验版的派生数据：段落译文与本地笔记。
// 独立成一个新库（ft_demo_ai v1），避免给 S1/S2 已有的库做版本升级。

export interface TranslationRecord {
  key: string;
  text: string;
  model: string;
  created_at: number;
}

export interface NoteRecord {
  key: string;
  document_id: string;
  chapter_index: number;
  paragraph_index: number;
  text: string;
  updated_at: number;
}

const DB_NAME = "ft_demo_ai";
const DB_VERSION = 1;
const TRANSLATION_STORE = "translations";
const NOTE_STORE = "notes";

let dbPromise: Promise<IDBDatabase> | null = null;

function openDb(): Promise<IDBDatabase> {
  if (!dbPromise) {
    dbPromise = new Promise((resolve, reject) => {
      const req = indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(TRANSLATION_STORE)) {
          db.createObjectStore(TRANSLATION_STORE, { keyPath: "key" });
        }
        if (!db.objectStoreNames.contains(NOTE_STORE)) {
          db.createObjectStore(NOTE_STORE, { keyPath: "key" });
        }
      };
      req.onsuccess = () => {
        const db = req.result;
        db.onversionchange = () => db.close();
        resolve(db);
      };
      req.onerror = () => reject(req.error ?? new Error("打开 AI 数据库失败"));
      req.onblocked = () =>
        reject(new Error("AI 数据库被其他标签页占用，请关闭后重试"));
    });
  }
  return dbPromise;
}

function read<T>(store: string, run: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  return openDb().then(
    (db) =>
      new Promise<T>((resolve, reject) => {
        const req = run(db.transaction(store, "readonly").objectStore(store));
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => reject(req.error ?? new Error("读取本地数据失败"));
      }),
  );
}

function write(store: string, run: (s: IDBObjectStore) => void): Promise<void> {
  return openDb().then(
    (db) =>
      new Promise<void>((resolve, reject) => {
        const tx = db.transaction(store, "readwrite");
        run(tx.objectStore(store));
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error ?? new Error("写入本地数据失败"));
      }),
  );
}

/* ---------- 段落译文 ---------- */

export function translationKey(
  documentId: string,
  chapterIndex: number,
  paragraphIndex: number,
  lang: "zh" | "en",
  model: string,
): string {
  return `${documentId}|${chapterIndex}|${paragraphIndex}|${lang}|${model}`;
}

// 缓存跟着模型走：换模型不会复用旧译文
export async function getChapterTranslations(
  documentId: string,
  chapterIndex: number,
  lang: "zh" | "en",
  model: string,
): Promise<Record<number, string>> {
  const all = await read<TranslationRecord[]>(TRANSLATION_STORE, (s) => s.getAll());
  const result: Record<number, string> = {};
  for (const record of all) {
    const [doc, chapter, paragraph, recordLang, recordModel] = record.key.split("|");
    if (
      doc === documentId &&
      Number(chapter) === chapterIndex &&
      recordLang === lang &&
      recordModel === model
    ) {
      result[Number(paragraph)] = record.text;
    }
  }
  return result;
}

export async function putTranslation(
  documentId: string,
  chapterIndex: number,
  paragraphIndex: number,
  lang: "zh" | "en",
  model: string,
  text: string,
): Promise<void> {
  const key = translationKey(documentId, chapterIndex, paragraphIndex, lang, model);
  await write(TRANSLATION_STORE, (store) =>
    store.put({ key, text, model, created_at: Date.now() } satisfies TranslationRecord),
  );
}

/* ---------- 笔记 ---------- */

export function noteKey(
  documentId: string,
  chapterIndex: number,
  paragraphIndex: number,
): string {
  return `${documentId}|${chapterIndex}|${paragraphIndex}`;
}

export async function listChapterNotes(
  documentId: string,
  chapterIndex: number,
): Promise<NoteRecord[]> {
  const all = await read<NoteRecord[]>(NOTE_STORE, (s) => s.getAll());
  return all
    .filter((note) => note.document_id === documentId && note.chapter_index === chapterIndex)
    .sort((a, b) => a.paragraph_index - b.paragraph_index);
}

// 统计页用：全部笔记（体验版数据量小，一次取出即可）
export async function listAllNotes(): Promise<NoteRecord[]> {
  return read<NoteRecord[]>(NOTE_STORE, (s) => s.getAll());
}

export async function saveNote(
  documentId: string,
  chapterIndex: number,
  paragraphIndex: number,
  text: string,
): Promise<void> {
  const key = noteKey(documentId, chapterIndex, paragraphIndex);
  if (!text.trim()) {
    await write(NOTE_STORE, (store) => store.delete(key));
    return;
  }
  await write(NOTE_STORE, (store) =>
    store.put({
      key,
      document_id: documentId,
      chapter_index: chapterIndex,
      paragraph_index: paragraphIndex,
      text: text.trim(),
      updated_at: Date.now(),
    } satisfies NoteRecord),
  );
}
