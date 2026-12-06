"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { createClient } from "@/lib/supabase/client";
import AppNav from "@/components/AppNav";
import { Icon } from "@/components/Icon";
import { useT } from "@/i18n";

type Doc = {
  id: string;
  title: string;
  author: string;
  language: string;
  total_words_original: number;
  cover_url: string | null;
};

type PendingBook = {
  title: string;
  author: string;
  themes: string[];
  reason: string;
};

// 提示只存类型与参数，切换语言后会按当前语言重新渲染
type Message =
  | { kind: "pickFile" }
  | { kind: "duplicate"; title: string }
  | {
      kind: "uploaded";
      title: string;
      chapters: number | string;
      paragraphs: number | string;
    }
  | {
      kind: "batch";
      uploaded: number;
      duplicate: number;
      failed: { name: string; error: string | number }[];
    }
  | { kind: "uploadFailed"; error: string | number }
  | { kind: "deleteFailed"; error: string | number };

function formatSize(bytes: number): string {
  return bytes >= 1024 * 1024
    ? `${(bytes / 1024 / 1024).toFixed(1)} MB`
    : `${Math.max(1, Math.round(bytes / 1024))} KB`;
}

// 我的书库：所有登录用户共用同一套界面（上传 + 书库列表）。
// v2 私有书库：每位用户只看到、只能操作自己的书。
export default function LibraryPage() {
  const supabase = createClient();
  const t = useT();
  const [userId, setUserId] = useState<string | null>(null);
  const [documents, setDocuments] = useState<Doc[]>([]);
  const [message, setMessage] = useState<Message | null>(null);
  const [uploading, setUploading] = useState(false);
  const [selectedFiles, setSelectedFiles] = useState<File[]>([]);
  const [queue, setQueue] = useState<{
    total: number;
    done: number;
    current: string;
  } | null>(null);
  const [dragOver, setDragOver] = useState(false);
  const [coverUrls, setCoverUrls] = useState<Record<string, string>>({});
  const [pendingBooks, setPendingBooks] = useState<PendingBook[]>([]);
  // 首屏数据到齐前不渲染空状态，避免“先空后满”的闪烁
  const [loaded, setLoaded] = useState(false);
  // 上传面板与搜索默认收起，由页头图标唤起
  const [showUpload, setShowUpload] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [query, setQuery] = useState("");
  const searchRef = useRef<HTMLInputElement>(null);
  // 两个列表默认只展示前 10 本，其余折叠
  const [showAllPending, setShowAllPending] = useState(false);
  const [showAllDocs, setShowAllDocs] = useState(false);
  // 手机端「待补充」整块折叠，默认收起
  const [pendingOpen, setPendingOpen] = useState(false);
  const LIST_LIMIT = 10;

  const q = query.trim().toLowerCase();
  const docsFiltered = q
    ? documents.filter((d) =>
        `${d.title} ${d.author}`.toLowerCase().includes(q),
      )
    : documents;
  const pendingFiltered = q
    ? pendingBooks.filter((b) =>
        `${b.title} ${b.author} ${b.themes.join(" ")}`
          .toLowerCase()
          .includes(q),
      )
    : pendingBooks;
  const docsShown = showAllDocs ? docsFiltered : docsFiltered.slice(0, LIST_LIMIT);
  const pendingShown = showAllPending
    ? pendingFiltered
    : pendingFiltered.slice(0, LIST_LIMIT);

  useEffect(() => {
    if (searchOpen) searchRef.current?.focus();
  }, [searchOpen]);

  // 待补充清单：清单里存在、但书库还没有的书
  async function loadPending() {
    const res = await fetch("/api/library/pending");
    const json = await res.json().catch(() => ({}));
    if (res.ok) setPendingBooks(json.pending ?? []);
  }

  async function loadDocuments(uid: string) {
    const { data } = await supabase
      .from("documents")
      .select("id, title, author, language, total_words_original, cover_url")
      .eq("owner_id", uid)
      .order("created_at", { ascending: false });
    const list = (data as Doc[]) ?? [];
    setDocuments(list);

    // 封面存于私有 bucket：一次性批量签名，避免逐本请求
    const paths = list
      .map((d) => d.cover_url)
      .filter((p): p is string => !!p);
    if (paths.length === 0) {
      setCoverUrls({});
      return list;
    }
    const res = await fetch("/api/storage/sign", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ paths }),
    });
    const json = await res.json().catch(() => ({}));
    setCoverUrls(json.urls ?? {});
    return list;
  }

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => {
      const u = data.session?.user;
      if (!u) {
        setShowUpload(true);
        setLoaded(true);
        return;
      }
      setUserId(u.id);
      Promise.all([loadDocuments(u.id), loadPending()])
        .then(([list]) => {
          // 空书库时直接把上传面板展开，省一次点击
          if (!list || list.length === 0) setShowUpload(true);
        })
        // 任一请求失败也要放开门控，否则页面会永久停在加载态
        .catch(() => {})
        .then(() => setLoaded(true));
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function uploadFiles(files: File[]) {
    const epubs = files.filter((file) =>
      file.name.toLowerCase().endsWith(".epub"),
    );
    if (epubs.length === 0) {
      setMessage({ kind: "pickFile" });
      return;
    }

    setMessage(null);
    setUploading(true);
    let uploaded = 0;
    let duplicate = 0;
    let lastSuccess: {
      title: string;
      chapters: number | string;
      paragraphs: number | string;
    } | null = null;
    const failed: { name: string; error: string | number }[] = [];

    // 顺序上传：避免同时解析多本大书把浏览器与 Supabase 打满
    for (let i = 0; i < epubs.length; i += 1) {
      const file = epubs[i];
      setQueue({ total: epubs.length, done: i + 1, current: file.name });
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 120_000);
      try {
        const fd = new FormData();
        fd.append("file", file);
        const res = await fetch("/api/documents", {
          method: "POST",
          body: fd,
          signal: controller.signal,
        });
        const json = await res.json().catch(() => ({}));
        if (!res.ok) {
          failed.push({ name: file.name, error: json.error ?? res.status });
          continue;
        }
        if (json.duplicate) {
          duplicate += 1;
        } else {
          uploaded += 1;
          lastSuccess = {
            title: json.document?.title ?? file.name,
            chapters: json.chapter_count ?? "?",
            paragraphs: json.paragraph_count ?? "?",
          };
        }
      } catch (e) {
        failed.push({ name: file.name, error: (e as Error).message });
      } finally {
        clearTimeout(timer);
      }
    }

    setQueue(null);
    setUploading(false);
    setSelectedFiles([]);

    if (
      epubs.length === 1 &&
      failed.length === 0 &&
      duplicate === 0 &&
      lastSuccess
    ) {
      setMessage({ kind: "uploaded", ...lastSuccess });
    } else {
      setMessage({ kind: "batch", uploaded, duplicate, failed });
    }
    if (userId) {
      loadDocuments(userId);
      loadPending();
    }
  }

  async function handleUpload(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const fileInput = e.currentTarget.elements.namedItem(
      "file",
    ) as HTMLInputElement;
    const fromInput = fileInput?.files ? Array.from(fileInput.files) : [];
    await uploadFiles(fromInput.length > 0 ? fromInput : selectedFiles);
  }

  function handleDrop(e: React.DragEvent<HTMLFormElement>) {
    e.preventDefault();
    setDragOver(false);
    if (uploading) return;
    const files = Array.from(e.dataTransfer.files ?? []);
    setSelectedFiles(files);
    void uploadFiles(files);
  }

  async function handleDelete(docId: string) {
    if (!window.confirm(t.library.deleteConfirm)) return;
    const res = await fetch(`/api/documents/${docId}`, { method: "DELETE" });
    if (res.ok) {
      setMessage(null);
      if (userId) {
        loadDocuments(userId);
        loadPending();
      }
    } else {
      const json = await res.json().catch(() => ({}));
      setMessage({ kind: "deleteFailed", error: json.error ?? res.status });
    }
  }

  const totalWords = documents.reduce(
    (sum, doc) => sum + (doc.total_words_original || 0),
    0,
  );

  const messageText = !message
    ? null
    : message.kind === "pickFile"
      ? t.library.pickFile
      : message.kind === "duplicate"
        ? t.library.duplicate(message.title)
        : message.kind === "uploaded"
          ? t.library.uploadSuccess(
              message.title,
              message.chapters,
              message.paragraphs,
            )
          : message.kind === "batch"
            ? t.library.batchResult(
                message.uploaded,
                message.duplicate,
                message.failed.length,
              ) +
              (message.failed.length > 0
                ? " " +
                  message.failed
                    .slice(0, 3)
                    .map((item) =>
                      t.library.batchFailedName(item.name, item.error),
                    )
                    .join(" · ")
                : "")
            : message.kind === "uploadFailed"
              ? t.library.uploadFailed(message.error)
              : t.library.deleteFailed(message.error);
  const messageOk =
    message?.kind === "duplicate" ||
    message?.kind === "uploaded" ||
    (message?.kind === "batch" && message.failed.length === 0);

  return (
    <>
      <AppNav />
      <div className="container app-main">
        <div className="page-head page-head-row lib-head">
          <div>
            <span className="kicker">{t.library.kicker}</span>
            <h1>{t.library.title}</h1>
            <p className="sub lib-meta">
              {t.library.shelfMeta(
                documents.length,
                pendingBooks.length,
                t.library.wordCount(totalWords),
              )}
            </p>
          </div>
          <div className="page-head-actions">
            <button
              className="icon-btn"
              onClick={() => {
                if (searchOpen) setQuery("");
                setSearchOpen((v) => !v);
              }}
              title={searchOpen ? t.library.closeSearch : t.library.search}
              aria-label={searchOpen ? t.library.closeSearch : t.library.search}
              aria-expanded={searchOpen}
            >
              <Icon name="search" />
            </button>
            <button
              className="icon-btn primary"
              onClick={() => setShowUpload((v) => !v)}
              title={t.library.upload}
              aria-label={t.library.upload}
              aria-expanded={showUpload}
            >
              <Icon name="upload" />
            </button>
          </div>
        </div>

        {searchOpen && (
          <div className="lib-search">
            <Icon name="search" />
            <input
              ref={searchRef}
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={t.library.searchPlaceholder}
              aria-label={t.library.searchPlaceholder}
            />
          </div>
        )}

        {showUpload && (
          <form
            onSubmit={handleUpload}
            className={`drop lib-upload${dragOver ? " drag" : ""}`}
            onDragOver={(e) => {
              e.preventDefault();
              if (!uploading) setDragOver(true);
            }}
            onDragLeave={() => setDragOver(false)}
            onDrop={handleDrop}
          >
            <div className="ico">EPUB</div>
            <div className="txt">
              <p>
                {queue
                  ? t.library.uploadingProgress(
                      queue.done,
                      queue.total,
                      queue.current,
                    )
                  : uploading
                    ? t.library.uploading
                    : t.library.uploadTitle}
              </p>
              <small>{t.library.uploadLead}</small>
              <small>{t.library.dropHint}</small>
              {selectedFiles.length === 1 && (
                <small className="picked">
                  {t.library.picked(
                    selectedFiles[0].name,
                    formatSize(selectedFiles[0].size),
                  )}
                </small>
              )}
              {selectedFiles.length > 1 && (
                <small className="picked">
                  {t.library.pickedMany(
                    selectedFiles.length,
                    formatSize(
                      selectedFiles.reduce((sum, file) => sum + file.size, 0),
                    ),
                  )}
                </small>
              )}
              <small>{t.library.uploadPrivacy}</small>
            </div>
            <input
              type="file"
              name="file"
              id="epub-file"
              accept=".epub"
              multiple
              onChange={(e) =>
                setSelectedFiles(Array.from(e.target.files ?? []))
              }
            />
            <label className="btn-line" htmlFor="epub-file">
              {selectedFiles.length > 0
                ? t.library.reselect
                : t.library.chooseFile}
            </label>
            <button type="submit" disabled={uploading}>
              {uploading ? t.library.submitting : t.library.submit}
            </button>
          </form>
        )}

        {messageText && (
          <p className={`message lib-message ${messageOk ? "ok" : "err"}`}>
            {messageText}
          </p>
        )}

        {!loaded && <div className="page-loading">{t.library.loading}</div>}

        {/* 有待补充时两列：桌面左侧待补充、右侧书库；≤900 单列，书库在前（与原手机端一致） */}
        <div className={`lib-cols${pendingBooks.length > 0 ? " two" : ""}`}>
          <section className="lib-section lib-shelf">
            <div className="card-head">
              <span className="kicker">
                {t.library.shelfKicker} · {documents.length}
              </span>
            </div>
            <p className="sub">{t.library.shelfHelp}</p>
            {!loaded ? null : documents.length === 0 ? (
              <div className="lib-empty">
                <h2>{t.library.emptyTitle}</h2>
                <p>{t.library.empty}</p>
                <Link href="/themes" className="btn-line btn-sm">
                  {t.library.emptyLink}
                </Link>
              </div>
            ) : docsFiltered.length === 0 ? (
              <p className="lib-noresult">{t.library.noResults}</p>
            ) : (
              <>
                <div className={`lib-sheet${showAllDocs ? " scroll" : ""}`}>
                  {docsShown.map((d) => (
                    <div className="book-row" key={d.id}>
                      <Link href={`/books/${d.id}`} className="cover">
                        {d.cover_url && coverUrls[d.cover_url] ? (
                          <img
                            src={coverUrls[d.cover_url]}
                            alt={d.title}
                            loading="lazy"
                          />
                        ) : (
                          d.title.trim().slice(0, 1) || "?"
                        )}
                      </Link>
                      <div className="m">
                        <Link href={`/books/${d.id}`} className="t">
                          {d.title}
                        </Link>
                        <div className="s">
                          {d.author || t.library.unknownAuthor} ·{" "}
                          {d.language || t.library.unknownLanguage} ·{" "}
                          {t.library.wordCount(d.total_words_original ?? 0)}
                        </div>
                      </div>
                      <button
                        className="btn-danger btn-xs"
                        onClick={() => handleDelete(d.id)}
                      >
                        {t.library.delete}
                      </button>
                    </div>
                  ))}
                </div>
                {docsFiltered.length > LIST_LIMIT && (
                  <button
                    type="button"
                    className="lib-more"
                    onClick={() => setShowAllDocs((v) => !v)}
                  >
                    {showAllDocs
                      ? t.library.collapse
                      : t.library.expandAll(docsFiltered.length)}
                  </button>
                )}
              </>
            )}
          </section>

          {pendingBooks.length > 0 && (
            <section
              className={`lib-section lib-pending${pendingOpen ? " open" : ""}`}
            >
              {/* 手机端：整块折叠成一行，点开才显示清单；桌面端隐藏这个按钮 */}
              <button
                type="button"
                className="lib-pending-toggle"
                aria-expanded={pendingOpen}
                onClick={() => setPendingOpen((v) => !v)}
              >
                <span className="kicker">
                  {t.library.pendingKicker} · {pendingBooks.length}
                </span>
                <span className="lib-pending-caret" aria-hidden="true">
                  {pendingOpen ? "▾" : "▸"}
                </span>
              </button>
              <div className="lib-pending-body">
                <div className="card-head">
                  <span className="kicker">
                    {t.library.pendingKicker} · {pendingBooks.length}
                  </span>
                </div>
                <p className="sub">{t.library.pendingHelp}</p>
                {pendingFiltered.length === 0 ? (
                  <p className="lib-noresult">{t.library.noResults}</p>
                ) : (
                  <>
                    <div
                      className={`lib-sheet${showAllPending ? " scroll" : ""}`}
                    >
                      {pendingShown.map((b) => (
                        <div
                          className="book-row"
                          key={`${b.title}|${b.author}`}
                        >
                          <div className="cover pending">
                            {t.library.pendingBadge}
                          </div>
                          <div className="m">
                            <div className="t">{b.title}</div>
                            <div className="s">
                              {b.author}
                              {b.themes.length > 0
                                ? ` · ${t.library.pendingFrom(b.themes)}`
                                : ""}
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                    {pendingFiltered.length > LIST_LIMIT && (
                      <button
                        type="button"
                        className="lib-more"
                        onClick={() => setShowAllPending((v) => !v)}
                      >
                        {showAllPending
                          ? t.library.collapse
                          : t.library.expandAll(pendingFiltered.length)}
                      </button>
                    )}
                  </>
                )}
              </div>
            </section>
          )}
        </div>
      </div>
    </>
  );
}
