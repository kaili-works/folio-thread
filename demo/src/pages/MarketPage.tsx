import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import type { Locale } from "@/i18n/locale";
import { useDemoI18n } from "../i18n";
import { SAMPLE_ENTRY_MAPS } from "../data/entryMaps";
import { MAP_TEMPLATE_KINDS } from "../lib/mapTemplates";
import { saveDirection, type EntryBook, type EntryMap } from "../lib/entryMap";

function pick(value: { zh: string; en: string }, locale: Locale): string {
  return value[locale] || value.zh;
}

const bookKey = (book: EntryBook) => `${book.title.zh}\u0000${book.title.en}`;

// 灵感地图：只放地图，不再单独推荐书单。
// 六张示例地图分别套用六类模板，展示路线结构；
// 点开一条路线，可以用它直接新建一份序列书单。
const samples = [...SAMPLE_ENTRY_MAPS].sort(
  (a, b) => kindOrder(a.kind) - kindOrder(b.kind),
);

function kindOrder(kind: EntryMap["kind"]): number {
  return kind === "custom" ? MAP_TEMPLATE_KINDS.length : MAP_TEMPLATE_KINDS.indexOf(kind);
}
export default function MarketPage() {
  const { locale, d } = useDemoI18n();
  const navigate = useNavigate();

  const [map, setMap] = useState<EntryMap | null>(null);
  const [routeId, setRouteId] = useState<string | null>(null);
  const [starting, setStarting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [picked, setPicked] = useState<Set<string>>(new Set());

  const route = map?.routes.find((item) => item.id === routeId) ?? null;
  const selectedBooks = route
    ? route.books.filter((book) => picked.has(bookKey(book)))
    : [];

  useEffect(() => {
    const current = map?.routes.find((item) => item.id === routeId);
    setPicked(new Set(current ? current.books.map(bookKey) : []));
  }, [map, routeId]);
  const kindLabel = (kind: EntryMap["kind"]) => {
    switch (kind) {
      case "field":
        return d.emKindField;
      case "skill":
        return d.emKindSkill;
      case "question":
        return d.emKindQuestion;
      case "history":
        return d.emKindHistory;
      case "resonance":
        return d.emKindResonance;
      case "genre":
        return d.emKindGenre;
      case "custom":
        return d.emKindCustom;
    }
  };

  const openMap = (next: EntryMap) => {
    setMap(next);
    setRouteId(null);
    setError(null);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const toggleBook = (book: EntryBook) => {
    const key = bookKey(book);
    setPicked((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  };

  const startList = async () => {
    if (!map || !route || starting || selectedBooks.length === 0) return;
    setStarting(true);
    setError(null);
    try {
      const id = await saveDirection(map, route, selectedBooks, locale);
      if (id) navigate(`/themes/${id}`);
    } catch {
      setError(d.errGeneric);
    } finally {
      setStarting(false);
    }
  };

  return (
    <div className="container app-main">
      <div className="page-head page-head-row">
        <div>
          <span className="kicker">{d.marketKicker}</span>
          <h1>{d.marketTitle}</h1>
          <p className="sub">{d.marketBody}</p>
        </div>
        {map && (
          <button type="button" className="btn-line btn-sm" onClick={() => setMap(null)}>
            {d.emChangeMap}
          </button>
        )}
      </div>

      {error && <p className="demo-error">{error}</p>}

      {!map ? (
        <section className="em-samples" aria-label={d.marketTitle}>
          <div className="em-sample-grid">
            {samples.map((item) => (
              <button
                key={item.id}
                type="button"
                className="em-sample"
                onClick={() => openMap(item)}
              >
                <span className="chip">
                  {kindLabel(item.kind)}
                </span>
                <span className="em-sample-title">{pick(item.title, locale)}</span>
                <span className="em-sample-overview">{pick(item.overview, locale)}</span>
                <span className="em-sample-foot">
                  <span className="em-sample-meta">
                    {d.emRouteCount(item.routes.length)} ·{" "}
                    {d.emTensionCount(item.hotQuestions.length)}
                  </span>
                  <span className="em-sample-open">{d.emOpenMap} →</span>
                </span>
              </button>
            ))}
          </div>
        </section>
      ) : (
        <>
          <section className="em-map" aria-label={pick(map.title, locale)}>
            <div className="em-map-head">
              <div>
                <span className="chip">
                  {kindLabel(map.kind)}
                </span>
                <h2>{pick(map.title, locale)}</h2>
                <p className="em-map-kicker">{pick(map.kicker, locale)}</p>
              </div>
            </div>

            <p className="em-overview">{pick(map.overview, locale)}</p>

            <div className="em-tensions">
              <span className="em-side-label">{d.emTensionsLabel}</span>
              <ul>
                {map.hotQuestions.map((question) => (
                  <li key={question.id}>{pick(question.label, locale)}</li>
                ))}
              </ul>
            </div>
          </section>

          <section className="em-routes" aria-label={d.emRoutesLabel}>
            <div className="em-section-head">
              <div>
                <span className="kicker">{d.emRoutesLabel}</span>
              </div>
            </div>
            <div className="em-route-grid">
              {map.routes.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  className={`em-route${item.id === routeId ? " active" : ""}`}
                  aria-pressed={item.id === routeId}
                  onClick={() => setRouteId(item.id)}
                >
                  <span className="em-route-name">{pick(item.label, locale)}</span>
                  <span className="em-route-q">{pick(item.question, locale)}</span>
                </button>
              ))}
            </div>
          </section>

          {route && (
            <section className="em-detail" aria-live="polite">
              <div className="em-detail-head">
                <span className="em-route-badge">{pick(route.label, locale)}</span>
                <div>
                  <span className="em-side-label">{d.emAnswering}</span>
                  <h3>{pick(route.question, locale)}</h3>
                </div>
              </div>

              <dl className="em-facts">
                <div>
                  <dt>{d.emAudience}</dt>
                  <dd>{pick(route.audience, locale)}</dd>
                </div>
              </dl>

              <div className="em-books">
                <span className="em-side-label">{d.emRouteBooks}</span>
                <ol>
                  {route.books.map((book, index) => {
                    const key = bookKey(book);
                    return (
                      <li
                        key={`${route.id}-${index}`}
                        className={`em-book${picked.has(key) ? " picked" : ""}`}
                      >
                        <label className="em-book-check">
                          <input
                            type="checkbox"
                            checked={picked.has(key)}
                            onChange={() => toggleBook(book)}
                          />
                        </label>
                        <span className="em-book-num">
                          {String(index + 1).padStart(2, "0")}
                        </span>
                        <div>
                          <p className="em-book-title">《{pick(book.title, locale)}》</p>
                          <p className="em-book-author">{pick(book.author, locale)}</p>
                          <p className="em-book-reason">{pick(book.reason, locale)}</p>
                        </div>
                      </li>
                    );
                  })}
                </ol>
              </div>

              <div className="em-actions">
                <button
                  type="button"
                  className="em-primary"
                  disabled={starting || selectedBooks.length === 0}
                  onClick={() => void startList()}
                >
                  {starting ? d.emSaving : d.emSavePicked(selectedBooks.length)}
                </button>
              </div>
              <p className="em-note">{d.emPickHelp}</p>
            </section>
          )}
        </>
      )}
    </div>
  );
}
