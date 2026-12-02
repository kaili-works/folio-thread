import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { useDemoI18n } from "../i18n";
import { buildStats, type StatsSummary } from "../lib/stats";

export default function StatsPage() {
  const { locale, d } = useDemoI18n();
  const [data, setData] = useState<StatsSummary | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let alive = true;
    void buildStats(locale).then((result) => {
      if (!alive) return;
      setData(result);
      setLoading(false);
    });
    return () => {
      alive = false;
    };
  }, [locale]);

  return (
    <div className="container app-main">
      <div className="page-head page-head-row">
        <div>
          <span className="kicker">{d.statsKicker}</span>
          <h1>{d.statsTitle}</h1>
        </div>
      </div>

      {loading ? (
        <p className="muted">…</p>
      ) : !data || data.themes.length === 0 ? (
        <div className="empty-guide">
          <span className="kicker">{d.statsKicker}</span>
          <h2>{d.statsEmptyTitle}</h2>
          <p className="muted">{d.statsEmptyBody}</p>
          <div className="empty-actions">
            <Link to="/themes" className="empty-primary">
              {d.ctaBrowse}
            </Link>
            <Link to="/library" className="empty-secondary">
              {d.goLibrary}
            </Link>
          </div>
        </div>
      ) : (
        <>
          <div className="hero-row">
            <div className="hero-main">
              <div className="stat-hero">{data.totals.pct}%</div>
              <div className="progress">
                <span className="progress-fill" style={{ width: `${data.totals.pct}%` }} />
              </div>
              <div className="progress-meta">
                <span>{d.statsRead(data.totals.chaptersRead, data.totals.chaptersTotal)}</span>
                <span>{d.statsWords(data.totals.wordsRead)}</span>
              </div>
            </div>
          </div>

          <div className="stat-strip">
            <div className="cell">
              <div className="k">{d.statThemes}</div>
              <div className="v">{data.totals.themes}</div>
            </div>
            <div className="cell">
              <div className="k">{d.statItems}</div>
              <div className="v">{data.totals.items}</div>
            </div>
            <div className="cell">
              <div className="k">{d.statBound}</div>
              <div className="v">{data.totals.bound}</div>
            </div>
            <div className="cell">
              <div className="k">{d.statNotes}</div>
              <div className="v">{data.totals.notes}</div>
            </div>
          </div>

          <section className="cl-card">
            <div className="rt-head">
              <span className="kicker">{d.statsListKicker}</span>
              <span className="hint">{d.statsListHint}</span>
            </div>
            <div className="cl-rows">
              {data.themes.map((theme) => (
                <div className="cl-row" key={theme.id}>
                  <span className="cl-name" title={theme.name}>
                    {theme.name}
                  </span>
                  <span className="cl-bar">
                    <span className="cl-fill" style={{ width: `${theme.pct}%` }} />
                  </span>
                  <span className="cl-meta">
                    {theme.chaptersRead}/{theme.chaptersTotal}
                  </span>
                </div>
              ))}
            </div>
          </section>
        </>
      )}
    </div>
  );
}
