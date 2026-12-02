import {
  createElement,
  useEffect,
  useRef,
  useState,
  type CSSProperties,
  type MouseEvent,
} from "react";
import { Link, useNavigate, useParams, useSearchParams } from "react-router-dom";
import type { ParsedBook, ParsedParagraph } from "@/lib/epub/parser";
import { Icon } from "@/components/Icon";
import { useDemoI18n } from "../i18n";
import { chat, hasAiKey, loadAiSettings, translatePrompt } from "../lib/ai";
import {
  getChapterTranslations,
  listChapterNotes,
  putTranslation,
  saveNote,
  type NoteRecord,
} from "../lib/aiDb";
import { bytesToBlob } from "../lib/blob";
import {
  getBookData,
  getBookMeta,
  getProgress,
  setChapterComplete,
  type BookMeta,
} from "../lib/db";
import {
  applyTheme,
  clampFont,
  loadReaderPrefs,
  saveReaderPrefs,
  type ReaderPrefs,
} from "../lib/prefs";
import { createSpeaker, ttsSupported, type Speaker } from "../lib/tts";

type TtsState = "idle" | "playing" | "paused";

interface BlockOptions {
  showTranslation: boolean;
  translated?: string;
  selected: boolean;
  hasNote: boolean;
}

function renderBlock(
  paragraph: ParsedParagraph,
  index: number,
  imageUrls: Record<string, string>,
  options: BlockOptions,
) {
  const key = `p-${index}`;

  if (paragraph.block_type === "image") {
    const src = paragraph.image_key ? imageUrls[paragraph.image_key] : undefined;
    if (!src) return null;
    return (
      <figure key={key} className="reader-figure">
        <img src={src} alt="" loading="lazy" />
      </figure>
    );
  }

  if (paragraph.block_type === "hr") {
    return <hr key={key} className="reader-hr" />;
  }

  const bt = paragraph.block_type || "p";
  const tag =
    bt === "li"
      ? "div"
      : /^h[1-6]$/.test(bt)
        ? bt
        : bt === "blockquote"
          ? "blockquote"
          : bt === "pre"
            ? "pre"
            : "p";

  const display = options.showTranslation && options.translated ? options.translated : null;

  const props: Record<string, unknown> = {
    key,
    "data-para": index,
    className: `reader-block reader-${bt}${options.selected ? " selected" : ""}${
      options.hasNote ? " has-note" : ""
    }`,
  };
  if (!display && paragraph.html) props.dangerouslySetInnerHTML = { __html: paragraph.html };

  return createElement(tag, props, display ?? (paragraph.html ? undefined : paragraph.text));
}

export default function ReaderPage() {
  const { id } = useParams<{ id: string }>();
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const { locale, d } = useDemoI18n();

  const chapterParam = searchParams.get("chapter");
  const from = searchParams.get("from");

  const [meta, setMeta] = useState<BookMeta | null>(null);
  const [book, setBook] = useState<ParsedBook | null>(null);
  const [loading, setLoading] = useState(true);
  const [missing, setMissing] = useState(false);
  const [chapterIndex, setChapterIndex] = useState(0);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [prefs, setPrefs] = useState<ReaderPrefs>(() => loadReaderPrefs());
  const [imageUrls, setImageUrls] = useState<Record<string, string>>({});
  const [completedList, setCompletedList] = useState<number[]>([]);

  const [translations, setTranslations] = useState<Record<number, string>>({});
  const [showTranslation, setShowTranslation] = useState(false);
  const [translating, setTranslating] = useState<{ done: number; total: number } | null>(null);
  const [aiError, setAiError] = useState<string | null>(null);

  const [ttsState, setTtsState] = useState<TtsState>("idle");
  const [ttsError, setTtsError] = useState<string | null>(null);
  const speakerRef = useRef<Speaker | null>(null);

  const [notesOpen, setNotesOpen] = useState(false);
  const [notes, setNotes] = useState<NoteRecord[]>([]);
  const [notesVersion, setNotesVersion] = useState(0);
  const [selectedPara, setSelectedPara] = useState<number | null>(null);
  const [noteDraft, setNoteDraft] = useState("");

  useEffect(() => {
    let alive = true;
    if (!id) return;
    void (async () => {
      const [bookMeta, bookData] = await Promise.all([getBookMeta(id), getBookData(id)]);
      if (!alive) return;
      if (!bookMeta || !bookData) {
        setMissing(true);
        setLoading(false);
        return;
      }
      setMeta(bookMeta);
      setBook(bookData);
      // 没有指定章节时，跳过封面/版权页，从第一个有正文的章节开始
      const firstWithText = bookData.chapters.findIndex((item) =>
        item.paragraphs.some(
          (paragraph) =>
            paragraph.block_type !== "image" &&
            paragraph.block_type !== "hr" &&
            paragraph.text.trim(),
        ),
      );
      let start = firstWithText >= 0 ? firstWithText : 0;
      if (chapterParam !== null) {
        const requested = Number(chapterParam);
        if (Number.isFinite(requested)) {
          start = Math.max(0, Math.min(bookData.chapters.length - 1, requested));
        }
      }
      setChapterIndex(start);
      setLoading(false);
    })();
    return () => {
      alive = false;
    };
  }, [id, chapterParam]);

  useEffect(() => {
    if (!book) return;
    const urls: Record<string, string> = {};
    for (const image of book.images) {
      urls[image.key] = URL.createObjectURL(bytesToBlob(image.data, image.mediaType));
    }
    setImageUrls(urls);
    return () => {
      Object.values(urls).forEach((url) => URL.revokeObjectURL(url));
    };
  }, [book]);

  useEffect(() => {
    applyTheme(prefs.theme);
  }, [prefs.theme]);

  useEffect(() => {
    if (!meta) return;
    let alive = true;
    void getProgress(meta.id).then((list) => {
      if (alive) setCompletedList(list);
    });
    return () => {
      alive = false;
    };
  }, [meta]);

  const bookIsZh = (meta?.language ?? "").toLowerCase().startsWith("zh");
  const needsTranslation = Boolean(meta) && bookIsZh !== (locale === "zh");
  const targetLang: "zh" | "en" = locale;

  useEffect(() => {
    if (!meta || !needsTranslation) {
      setTranslations({});
      return;
    }
    let alive = true;
    const settings = loadAiSettings();
    void getChapterTranslations(meta.id, chapterIndex, targetLang, settings.model).then((map) => {
      if (alive) setTranslations(map);
    });
    return () => {
      alive = false;
    };
  }, [meta, chapterIndex, needsTranslation, targetLang]);

  useEffect(() => {
    if (!meta) return;
    let alive = true;
    void listChapterNotes(meta.id, chapterIndex).then((list) => {
      if (alive) setNotes(list);
    });
    return () => {
      alive = false;
    };
  }, [meta, chapterIndex, notesVersion]);

  useEffect(() => {
    speakerRef.current?.stop();
    setTtsState("idle");
    setSelectedPara(null);
    setNoteDraft("");
    setShowTranslation(false);
  }, [chapterIndex]);

  useEffect(() => {
    return () => {
      speakerRef.current?.stop();
    };
  }, []);

  const total = book?.chapters.length ?? 0;
  const completed = completedList.includes(chapterIndex);
  const readPct = total > 0 ? Math.round((completedList.length / total) * 100) : 0;

  const goChapter = (next: number) => {
    if (!book) return;
    const clamped = Math.max(0, Math.min(book.chapters.length - 1, next));
    setChapterIndex(clamped);
    setSidebarOpen(false);
    window.scrollTo({ top: 0 });
  };

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      const tag = target?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || target?.isContentEditable) return;
      if (event.key === "ArrowLeft") goChapter(chapterIndex - 1);
      if (event.key === "ArrowRight") goChapter(chapterIndex + 1);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [chapterIndex, book]);

  const updatePrefs = (next: ReaderPrefs) => {
    setPrefs(next);
    saveReaderPrefs(next);
  };

  const toggleDone = async () => {
    if (!meta) return;
    const next = !completed;
    await setChapterComplete(meta.id, chapterIndex, next);
    setCompletedList((list) => {
      const set = new Set(list);
      if (next) set.add(chapterIndex);
      else set.delete(chapterIndex);
      return [...set];
    });
    if (next && from === "today") navigate("/today");
  };

  const translateChapter = async () => {
    if (!meta || !book) return;
    if (showTranslation) {
      setShowTranslation(false);
      return;
    }
    const settings = loadAiSettings();
    if (!hasAiKey(settings)) {
      setAiError(d.translateNeedKey);
      return;
    }

    const chapter = book.chapters[chapterIndex];
    const targets = chapter.paragraphs
      .map((paragraph, index) => ({ paragraph, index }))
      .filter(
        ({ paragraph }) =>
          paragraph.text.trim() &&
          paragraph.block_type !== "image" &&
          paragraph.block_type !== "hr",
      );

    setAiError(null);
    setTranslating({ done: 0, total: targets.length });
    const map = { ...translations };
    let done = 0;

    for (const { paragraph, index } of targets) {
      if (!map[index]) {
        try {
          const raw = await chat(settings, translatePrompt(targetLang, paragraph.text));
          const text = raw.trim();
          await putTranslation(meta.id, chapterIndex, index, targetLang, settings.model, text);
          map[index] = text;
          setTranslations({ ...map });
        } catch {
          setAiError(d.aiError);
          break;
        }
      }
      done += 1;
      setTranslating({ done, total: targets.length });
    }

    setTranslating(null);
    setShowTranslation(true);
  };

  const toggleListen = () => {
    if (!book) return;
    if (!ttsSupported()) {
      setTtsError(d.ttsUnsupported);
      return;
    }
    setTtsError(null);

    if (ttsState === "playing") {
      speakerRef.current?.pause();
      setTtsState("paused");
      return;
    }
    if (ttsState === "paused") {
      speakerRef.current?.resume();
      setTtsState("playing");
      return;
    }

    const texts = book.chapters[chapterIndex].paragraphs
      .filter((paragraph) => paragraph.block_type !== "image" && paragraph.block_type !== "hr")
      .map((paragraph) => paragraph.text);
    const speaker = createSpeaker(texts, bookIsZh ? "zh" : "en", {
      onEnd: () => setTtsState("idle"),
      onError: () => {
        setTtsState("idle");
        setTtsError(d.ttsUnsupported);
      },
    });
    speakerRef.current = speaker;
    speaker.start();
    setTtsState("playing");
  };

  const selectPara = (index: number) => {
    setSelectedPara(index);
    setNoteDraft(notes.find((note) => note.paragraph_index === index)?.text ?? "");
    setNotesOpen(true);
  };

  const persistNote = async () => {
    if (!meta || selectedPara === null) return;
    await saveNote(meta.id, chapterIndex, selectedPara, noteDraft);
    setNotesVersion((value) => value + 1);
  };

  const removeNote = async () => {
    if (!meta || selectedPara === null) return;
    await saveNote(meta.id, chapterIndex, selectedPara, "");
    setNoteDraft("");
    setNotesVersion((value) => value + 1);
  };

  const handleContentClick = (event: MouseEvent<HTMLDivElement>) => {
    const target = event.target as HTMLElement;
    const anchor = target.closest("a");
    if (anchor) {
      event.preventDefault();
      const href = anchor.getAttribute("href") ?? "";
      if (/^https?:\/\//i.test(href)) {
        window.open(href, "_blank", "noopener,noreferrer");
      }
      return;
    }
    const block = target.closest(".reader-block") as HTMLElement | null;
    const index = Number(block?.dataset.para);
    if (Number.isFinite(index)) selectPara(index);
  };

  if (loading) {
    return <p className="muted container app-main">…</p>;
  }

  if (missing || !book || !meta) {
    return (
      <div className="container app-main">
        <p>{d.errMissing}</p>
        <Link to="/library" className="demo-text-link">
          {d.readerBack}
        </Link>
      </div>
    );
  }

  const chapter = book.chapters[chapterIndex];
  const chapterTitle = chapter.title || d.readerChapter(chapterIndex + 1, total);
  const noteParagraphs = new Set(notes.map((note) => note.paragraph_index));
  const otherLang = !bookIsZh;

  return (
    <div className="reader">
      <aside className={`reader-sidebar${sidebarOpen ? " open" : ""}`}>
        <Link to="/today" className="reader-back">
          {d.readerBackToday}
        </Link>
        <div className="reader-book-title">{meta.title}</div>
        <div className="reader-lang">
          {bookIsZh ? "中文" : "English"} · {completedList.length}/{total}
        </div>
        <div className="reader-progress">
          <div className="reader-track">
            <i style={{ width: `${readPct}%` }} />
          </div>
          <div className="reader-track-meta">
            <span>{readPct}%</span>
            <span>
              {completedList.length}/{total}
            </span>
          </div>
        </div>
        <nav>
          {book.chapters.map((item, index) => (
            <button
              key={item.order_index}
              type="button"
              className={`chapter-item${index === chapterIndex ? " active" : ""}`}
              onClick={() => goChapter(index)}
            >
              <span className="chapter-index">{String(index + 1).padStart(2, "0")}</span>
              <span>{item.title || d.readerChapter(index + 1, total)}</span>
              {completedList.includes(index) && (
                <Icon name="check" size={13} className="chapter-check" />
              )}
            </button>
          ))}
        </nav>
      </aside>

      <main className="reader-main">
        <div className="reader-toolbar">
          <span className="reader-bar-label">
            {d.readerChapter(chapterIndex + 1, total)}
          </span>
          <span className="reader-bar-grow" />

          {needsTranslation && (
            <button
              type="button"
              className="reader-mini"
              onClick={() => void translateChapter()}
              disabled={translating !== null}
            >
              {translating
                ? d.translating(translating.done, translating.total)
                : showTranslation
                  ? d.showOriginal
                  : d.translateChapter}
            </button>
          )}

          <button
            type="button"
            className="reader-mini reader-mini-icon"
            aria-label={d.listen}
            title={d.listen}
            onClick={toggleListen}
          >
            <Icon name={ttsState === "playing" ? "pause" : "head"} size={15} />
          </button>
          <button
            type="button"
            className="reader-mini"
            aria-label={d.readerFontSmaller}
            title={d.readerFontSmaller}
            onClick={() => updatePrefs({ ...prefs, fontSize: clampFont(prefs.fontSize - 1) })}
          >
            A−
          </button>
          <button
            type="button"
            className="reader-mini"
            aria-label={d.readerFontLarger}
            title={d.readerFontLarger}
            onClick={() => updatePrefs({ ...prefs, fontSize: clampFont(prefs.fontSize + 1) })}
          >
            A+
          </button>
          <button
            type="button"
            className="reader-mini reader-mini-icon"
            aria-label={d.readerTheme}
            title={d.readerTheme}
            onClick={() =>
              updatePrefs({ ...prefs, theme: prefs.theme === "dark" ? "light" : "dark" })
            }
          >
            <Icon name="sun" size={15} />
          </button>
          <button
            type="button"
            className={`reader-mini reader-mini-icon${notesOpen ? " active" : ""}`}
            aria-label={d.notesTitle}
            title={d.notesTitle}
            onClick={() => setNotesOpen((open) => !open)}
          >
            <Icon name="note" size={15} />
          </button>
        </div>

        {(aiError || ttsError) && (
          <p className="demo-error demo-reader-error">
            {aiError ?? ttsError}
            {aiError && (
              <>
                {" · "}
                <Link to="/settings" className="demo-text-link">
                  {d.aiSettings}
                </Link>
              </>
            )}
          </p>
        )}

        {notesOpen && (
          <section className="demo-notes">
            <div className="demo-notes-head">
              <h3>{d.notesTitle}</h3>
              <span className="demo-note">{d.notesHint}</span>
            </div>

            {selectedPara !== null && (
              <div className="demo-note-editor">
                <p className="demo-note-anchor">#{selectedPara + 1}</p>
                <textarea
                  value={noteDraft}
                  placeholder={d.notePlaceholder}
                  onChange={(event) => setNoteDraft(event.target.value)}
                />
                <div className="demo-note-actions">
                  <button type="button" className="demo-button" onClick={() => void persistNote()}>
                    {d.saveNote}
                  </button>
                  <button
                    type="button"
                    className="demo-link-button demo-danger"
                    onClick={() => void removeNote()}
                  >
                    {d.deleteNote}
                  </button>
                </div>
              </div>
            )}

            <ul className="demo-note-list">
              {notes.map((note) => (
                <li key={note.key}>
                  <button
                    type="button"
                    className="demo-note-jump"
                    onClick={() => selectPara(note.paragraph_index)}
                  >
                    #{note.paragraph_index + 1}
                  </button>
                  <span>{note.text}</span>
                </li>
              ))}
              {notes.length === 0 && <li className="demo-note">{d.noNotes}</li>}
            </ul>
          </section>
        )}

        <div
          className="reader-content"
          data-lang={otherLang ? "other" : "zh"}
          style={{ "--reader-font-size": `${prefs.fontSize}px` } as CSSProperties}
          onClick={handleContentClick}
        >
          <h1 className="reader-chapter-title">{chapterTitle}</h1>
          <div className="reader-hint">{d.readerHint}</div>
          {chapter.paragraphs.map((paragraph, index) =>
            renderBlock(paragraph, index, imageUrls, {
              showTranslation,
              translated: translations[index],
              selected: selectedPara === index,
              hasNote: noteParagraphs.has(index),
            }),
          )}

          <div className="reader-foot">
            <div className="reader-actions">
              <button
                type="button"
                className="reader-nav-btn btn-ghost btn-sm icon-only"
                aria-label={d.readerPrev}
                title={d.readerPrev}
                onClick={() => goChapter(chapterIndex - 1)}
                disabled={chapterIndex === 0}
              >
                <Icon name="back" size={16} />
              </button>
              <button
                type="button"
                className="reader-toc-btn btn-ghost btn-sm icon-only"
                aria-label={d.readerToc}
                title={d.readerToc}
                onClick={() => setSidebarOpen(true)}
              >
                <Icon name="toc" size={16} />
              </button>
              <button
                type="button"
                className="reader-nav-btn btn-ghost btn-sm icon-only"
                aria-label={d.readerNext}
                title={d.readerNext}
                onClick={() => goChapter(chapterIndex + 1)}
                disabled={chapterIndex >= total - 1}
              >
                <Icon name="next" size={16} />
              </button>
            </div>
            <button
              type="button"
              className={`btn-sm demo-reader-done${completed ? " is-done" : ""}`}
              onClick={() => void toggleDone()}
            >
              <Icon name="check" size={14} />
              {completed ? d.readerDoneUndo : d.readerDone}
            </button>
          </div>
        </div>
      </main>

      {sidebarOpen && (
        <div className="reader-backdrop" onClick={() => setSidebarOpen(false)} />
      )}
    </div>
  );
}
