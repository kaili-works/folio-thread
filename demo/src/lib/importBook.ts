import { bytesToBlob } from "./blob";
import { saveBook, type BookMeta } from "./db";

export const MAX_EPUB_BYTES = 20 * 1024 * 1024;

export type ImportErrorCode = "too_large" | "not_epub" | "parse" | "storage";

export class ImportError extends Error {
  code: ImportErrorCode;
  constructor(code: ImportErrorCode, message = code) {
    super(message);
    this.code = code;
  }
}

/**
 * 浏览器内导入一本 EPUB：解析 → 写入 IndexedDB。
 * 页面只处理 ImportErrorCode，文案交给 i18n。
 */
export async function importEpub(
  file: File,
  source: "upload" | "sample",
  id: string = crypto.randomUUID(),
): Promise<BookMeta> {
  if (file.size > MAX_EPUB_BYTES) throw new ImportError("too_large");
  if (!file.name.toLowerCase().endsWith(".epub")) throw new ImportError("not_epub");

  let parsed;
  try {
    // 动态引入：jszip / fast-xml-parser 只在真正导入书时才下载，不拖慢首页
    const { parseEpub } = await import("@/lib/epub/parser");
    parsed = await parseEpub(await file.arrayBuffer());
  } catch {
    throw new ImportError("parse");
  }

  const meta: BookMeta = {
    id,
    title: parsed.title || file.name.replace(/\.epub$/i, ""),
    author: parsed.author,
    language: parsed.language,
    chapter_count: parsed.chapter_count,
    total_words: parsed.total_words,
    added_at: Date.now(),
    source,
    cover: parsed.cover
      ? {
          blob: bytesToBlob(parsed.cover.data, parsed.cover.mediaType),
          mediaType: parsed.cover.mediaType,
        }
      : null,
  };

  try {
    await saveBook(meta, parsed);
  } catch {
    throw new ImportError("storage");
  }

  return meta;
}
