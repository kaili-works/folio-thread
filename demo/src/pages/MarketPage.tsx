import { useState } from "react";
import { Link } from "react-router-dom";
import type { Locale } from "@/i18n/locale";
import { useDemoI18n } from "../i18n";
import { cloneMarketTheme, listMarket, type MarketEntry } from "../lib/market";

function pick(value: { zh: string; en: string }, locale: Locale): string {
  return value[locale] || value.zh;
}

export default function MarketPage() {
  const { locale, d } = useDemoI18n();
  const [entries] = useState<MarketEntry[]>(() => listMarket());
  const [busyId, setBusyId] = useState<string | null>(null);
  const [added, setAdded] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);

  const copy = async (entry: MarketEntry) => {
    if (busyId) return;
    setError(null);
    setBusyId(entry.id);
    try {
      const id = await cloneMarketTheme(entry);
      setAdded((prev) => ({ ...prev, [entry.id]: id }));
    } catch {
      setError(d.errGeneric);
    } finally {
      setBusyId(null);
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
      </div>

      <p className="sub market-note">{d.marketNote}</p>

      {error && <p className="demo-error">{error}</p>}

      <div className="market-cards">
        {entries.map((entry) => {
          const themeId = added[entry.id];
          return (
            <div className="listcard" key={entry.id}>
              <div className="top">
                <h2 className="n">{pick(entry.name, locale)}</h2>
                <span className="chip">{d.marketBooks(entry.books.length)}</span>
                {entry.books.some((book) => book.sample) ? (
                  <span className="chip ok">{d.marketSample}</span>
                ) : (
                  <span className="chip">{d.marketListOnly}</span>
                )}
              </div>
              <p className="d">{pick(entry.description, locale)}</p>

              <details className="plain">
                <summary>{d.marketPreview}</summary>
                <ol className="market-books">
                  {entry.books.map((book) => (
                    <li key={`${entry.id}-${book.id}`}>
                      <span className="market-book-title">
                        《{pick(book.title, locale)}》
                      </span>
                      <span className="market-book-author">{pick(book.author, locale)}</span>
                      <p className="market-book-reason">{pick(book.reason, locale)}</p>
                    </li>
                  ))}
                </ol>
              </details>

              <div className="foot">
                <span className="chip">{d.budget(entry.budget)}</span>
                {themeId ? (
                  <Link to={`/themes/${themeId}`} className="btn-line btn-sm">
                    {d.viewList} →
                  </Link>
                ) : (
                  <button
                    type="button"
                    className="btn-line btn-sm"
                    disabled={busyId !== null}
                    onClick={() => void copy(entry)}
                  >
                    {busyId === entry.id ? d.aiWorking : d.marketCopy}
                  </button>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
