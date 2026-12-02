import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Icon } from "@/components/Icon";
import { useDemoI18n } from "../i18n";
import { buildTodayPack, type TodayPack } from "../lib/dailyPack";
import { setChapterComplete } from "../lib/db";

export default function TodayPage() {
  const { locale, d } = useDemoI18n();
  const [pack, setPack] = useState<TodayPack | null>(null);
  const [loading, setLoading] = useState(true);

  const reload = useCallback(async () => {
    setPack(await buildTodayPack(locale));
  }, [locale]);

  useEffect(() => {
    let alive = true;
    void buildTodayPack(locale).then((result) => {
      if (!alive) return;
      setPack(result);
      setLoading(false);
    });
    return () => {
      alive = false;
    };
  }, [locale]);

  const markDone = async (documentId: string, chapterIndex: number) => {
    await setChapterComplete(documentId, chapterIndex, true);
    await reload();
  };

  return (
    <div className="container app-main">
      <div className="page-head page-head-row">
        <div>
          <span className="kicker">{d.todayKicker}</span>
          <h1>{d.todayTitle}</h1>
        </div>
        <div className="page-head-actions">
          {pack && pack.books.length > 0 && (
            <span className="page-meta">{d.todayTotal(pack.total_minutes)}</span>
          )}
        </div>
      </div>
      <p className="muted" style={{ margin: "0 0 16px" }}>
        {d.todayBody}
      </p>

      {loading ? (
        <p className="muted">…</p>
      ) : !pack || pack.books.length === 0 ? (
        <div className="pack-empty">
          <h2>{d.todayEmptyTitle}</h2>
          <p className="sub" style={{ margin: "0 0 12px" }}>
            {d.todayEmptyBody}
          </p>
          <div className="pack-empty-acts">
            <Link to="/themes" className="btn-sm btn-ghost">
              {d.ctaBrowse}
            </Link>
            <Link to="/library" className="btn-sm btn-ghost">
              {d.goLibrary}
            </Link>
          </div>
        </div>
      ) : (
        <div className="pack-cards">
          {pack.books.map((book) => {
            const minutes = book.chapters.reduce((sum, chapter) => sum + chapter.minutes, 0);
            const first = book.chapters[0];
            const href = `/read/${book.document_id}?chapter=${first.index}&from=today`;
            return (
              <article className="pack-card" key={book.document_id}>
                <span className="chip">{d.todayEstimated(minutes)}</span>
                <h3 className="pack-card-title">
                  <Link to={href}>{book.title}</Link>
                </h3>
                <p className="pack-card-by">
                  {book.theme_name} · {d.todayBudget(book.budget_minutes)}
                </p>

                <ul className="demo-pack-chapters">
                  {book.chapters.map((chapter) => {
                    const chapterHref = `/read/${book.document_id}?chapter=${chapter.index}&from=today`;
                    return (
                      <li className="demo-pack-chapter" key={chapter.index}>
                        <button
                          type="button"
                          className="demo-check"
                          aria-label={d.markDone}
                          title={d.markDone}
                          onClick={() => void markDone(book.document_id, chapter.index)}
                        >
                          <Icon name="check" size={13} />
                        </button>
                        <Link to={chapterHref} className="demo-chapter-title">
                          {chapter.title}
                        </Link>
                        <span className="demo-chapter-meta">
                          {d.todayEstimated(chapter.minutes)}
                        </span>
                      </li>
                    );
                  })}
                </ul>

                <div className="pack-card-foot">
                  <Link className="pack-card-go" to={href}>
                    {d.readChapter} →
                  </Link>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
