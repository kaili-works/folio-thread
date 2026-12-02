import { useEffect, useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Icon } from "@/components/Icon";
import { useDemoI18n } from "../i18n";
import { deleteBook, getBookMeta, listBooks, type BookMeta } from "../lib/db";
import { ImportError, importEpub } from "../lib/importBook";
import { matchLibraryToItems } from "../lib/match";

const SAMPLE_ID = "sample-poe";
const SAMPLE_PATH = "sample-epub/the-man-of-the-crowd.epub";
const SAMPLE_FILE = "the-man-of-the-crowd.epub";

export default function LibraryPage() {
  const { d } = useDemoI18n();
  const navigate = useNavigate();
  const inputRef = useRef<HTMLInputElement>(null);
  const [books, setBooks] = useState<BookMeta[]>([]);
  const [covers, setCovers] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [confirmId, setConfirmId] = useState<string | null>(null);

  const errorMessage = (err: unknown): string => {
    if (err instanceof ImportError) {
      if (err.code === "too_large") return d.errTooLarge;
      if (err.code === "not_epub") return d.errNotEpub;
      if (err.code === "storage") return d.errStorage;
      return d.errParse;
    }
    return d.errGeneric;
  };

  const refresh = async () => {
    try {
      setBooks(await listBooks());
    } catch (err) {
      setError(errorMessage(err));
    }
  };

  useEffect(() => {
    void refresh();
  }, []);

  useEffect(() => {
    const urls: Record<string, string> = {};
    for (const book of books) {
      if (book.cover) urls[book.id] = URL.createObjectURL(book.cover.blob);
    }
    setCovers(urls);
    return () => {
      Object.values(urls).forEach((url) => URL.revokeObjectURL(url));
    };
  }, [books]);

  const handleFile = async (file: File | undefined) => {
    if (!file || busy) return;
    setError(null);
    setBusy(true);
    try {
      await importEpub(file, "upload");
      // 上传后只刷新书库，不自动跳转；同时尝试匹配清单里的待补充书籍
      await matchLibraryToItems();
      await refresh();
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const handleSample = async () => {
    if (busy) return;
    setError(null);
    setBusy(true);

    try {
      const existing = await getBookMeta(SAMPLE_ID);
      if (existing) {
        navigate(`/read/${SAMPLE_ID}`);
        return;
      }

      const res = await fetch(`${import.meta.env.BASE_URL}${SAMPLE_PATH}`);
      if (!res.ok) throw new ImportError("parse");
      const blob = await res.blob();
      const file = new File([blob], SAMPLE_FILE, { type: "application/epub+zip" });
      const meta = await importEpub(file, "sample", SAMPLE_ID);
      await matchLibraryToItems();
      navigate(`/read/${meta.id}`);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const handleDelete = async (id: string) => {
    if (confirmId !== id) {
      setConfirmId(id);
      return;
    }
    setConfirmId(null);
    await deleteBook(id);
    await refresh();
  };

  return (
    <div className="container app-main">
      <div className="page-head page-head-row lib-head">
        <div>
          <span className="kicker">{d.libraryKicker}</span>
          <h1>{d.libraryTitle}</h1>
          <p className="sub lib-meta">{d.libraryBody}</p>
        </div>
        <div className="page-head-actions">
          <button
            type="button"
            className="btn-line btn-sm"
            onClick={() => void handleSample()}
            disabled={busy}
          >
            {d.sampleCta}
          </button>
          <button
            type="button"
            className="icon-btn primary"
            aria-label={d.uploadCta}
            title={d.uploadCta}
            onClick={() => inputRef.current?.click()}
            disabled={busy}
          >
            <Icon name="plus" />
          </button>
        </div>
      </div>

      <form
        className="drop lib-upload"
        onSubmit={(event) => {
          event.preventDefault();
          inputRef.current?.click();
        }}
      >
        <div className="ico">EPUB</div>
        <div className="txt">
          <p>{busy ? d.importing : d.uploadHint}</p>
          <small className="picked">{d.uploadLimit}</small>
        </div>
        <label className="btn-line" htmlFor="demo-epub-file">
          {d.uploadCta}
        </label>
        <input
          id="demo-epub-file"
          ref={inputRef}
          type="file"
          accept=".epub,application/epub+zip"
          hidden
          onChange={(event) => {
            void handleFile(event.target.files?.[0]);
            event.target.value = "";
          }}
        />
      </form>

      {error && <p className="demo-error">{error}</p>}

      <div className="lib-cols">
        <section className="lib-section lib-shelf">
          <div className="card-head">
            <span className="kicker">
              {d.libraryTitle} · {books.length}
            </span>
          </div>
          <p className="sub">{d.libraryBody}</p>

          {books.length === 0 ? (
            <div className="lib-empty">
              <h2>{d.emptyTitle}</h2>
              <p>{d.emptyBody}</p>
              <button type="button" className="btn-line btn-sm" onClick={() => void handleSample()}>
                {d.sampleCta}
              </button>
            </div>
          ) : (
            <div className="lib-sheet">
              {books.map((book) => (
                <div className="book-row" key={book.id}>
                  <Link to={`/read/${book.id}`} className="cover">
                    {covers[book.id] ? (
                      <img src={covers[book.id]} alt={book.title} loading="lazy" />
                    ) : (
                      book.title.trim().slice(0, 1) || "?"
                    )}
                  </Link>
                  <div className="m">
                    <Link to={`/read/${book.id}`} className="t">
                      {book.title}
                    </Link>
                    <div className="s">
                      {book.author || "—"} · {d.chapters(book.chapter_count)} ·{" "}
                      {d.words(book.total_words)}
                    </div>
                  </div>
                  <button
                    type="button"
                    className="btn-danger btn-xs"
                    onClick={() => void handleDelete(book.id)}
                  >
                    {confirmId === book.id ? d.confirmDelete : d.deleteBook}
                  </button>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
