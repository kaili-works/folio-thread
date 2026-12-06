"use client";

import { Fragment, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import AppNav from "@/components/AppNav";
import { useI18n } from "@/i18n";
import { EXAMPLE_MAPS, type ExampleMap } from "@/lib/reading-map/examples";

type Message = { text: string; ok: boolean };

type MarketTemplate = {
  id: string;
  name: string;
  tagline: string;
  description: string;
  daily_budget_minutes: number;
  books: { title: string; author: string; reason: string }[];
};

export default function MarketPage() {
  const { t, locale } = useI18n();
  const router = useRouter();
  const [mode, setMode] = useState<"maps" | "lists">("maps");
  const [openedId, setOpenedId] = useState<string | null>(null);
  const [activeRouteId, setActiveRouteId] = useState<string | null>(null);
  const [selected, setSelected] = useState<string[]>([]);
  const [creating, setCreating] = useState(false);
  const [message, setMessage] = useState<Message | null>(null);
  const [templates, setTemplates] = useState<MarketTemplate[]>([]);
  const [loadingLists, setLoadingLists] = useState(true);
  const [cloningId, setCloningId] = useState<string | null>(null);

  const opened = openedId
    ? (EXAMPLE_MAPS.find((map) => map.id === openedId) ?? null)
    : null;
  const activeRoute = opened
    ? (opened.routes.find((route) => route.id === activeRouteId) ??
      opened.routes[0] ??
      null)
    : null;

  useEffect(() => {
    if (mode !== "lists" || templates.length > 0) return;
    setLoadingLists(true);
    fetch("/api/market")
      .then((r) => r.json())
      .then((json) => {
        if (json.error) setMessage({ text: json.error, ok: false });
        else setTemplates(json.templates ?? []);
      })
      .catch(() => setMessage({ text: t.market.loadFailed, ok: false }))
      .finally(() => setLoadingLists(false));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mode]);

  function switchMode(next: "maps" | "lists") {
    setMode(next);
    setMessage(null);
  }

  function openMap(map: ExampleMap) {
    setOpenedId(map.id);
    setActiveRouteId(map.routes[0]?.id ?? null);
    setSelected([]);
    setMessage(null);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function closeMap() {
    setOpenedId(null);
    setActiveRouteId(null);
    setSelected([]);
    setMessage(null);
  }

  function toggleBook(key: string) {
    setSelected((prev) =>
      prev.includes(key) ? prev.filter((item) => item !== key) : [...prev, key],
    );
  }

  async function createList() {
    if (!opened) return;
    if (selected.length === 0) {
      setMessage({ text: t.market.emptySelection, ok: false });
      return;
    }

    const picks = selected.flatMap((key) => {
      const [routeId, indexRaw] = key.split("::");
      const route = opened.routes.find((item) => item.id === routeId);
      const book = route?.books[Number(indexRaw)];
      if (!route || !book) return [];
      return [
        {
          title: book.title[locale],
          titleOriginal: book.title[locale === "zh" ? "en" : "zh"],
          author: book.author[locale],
          reason: book.reason[locale],
          routeKey: route.id,
        },
      ];
    });

    if (picks.length === 0) {
      setMessage({ text: t.market.emptySelection, ok: false });
      return;
    }

    setCreating(true);
    setMessage(null);
    const res = await fetch("/api/lists/from-picks", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ example_map_id: opened.id, picks }),
    });
    const json = await res.json().catch(() => ({}));
    setCreating(false);
    if (res.ok) {
      const themeId = json.list?.theme_id ?? json.theme?.id;
      router.push(themeId ? `/themes?theme=${themeId}` : "/themes");
    } else {
      setMessage({
        text: t.market.createFailed(json.error ?? res.status),
        ok: false,
      });
    }
  }

  async function useTemplate(tpl: MarketTemplate) {
    setCloningId(tpl.id);
    setMessage(null);
    const res = await fetch("/api/market", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ template_id: tpl.id }),
    });
    const json = await res.json().catch(() => ({}));
    setCloningId(null);
    if (res.ok) {
      const themeId = json.theme?.id;
      if (themeId) router.push(`/themes?theme=${themeId}`);
      else setMessage({ text: t.market.applied(tpl.name), ok: true });
    } else {
      setMessage({
        text: t.market.applyFailed(json.error ?? res.status),
        ok: false,
      });
    }
  }

  return (
    <>
      <AppNav />
      <div className="container app-main market-page">
        {opened ? (
          <section className="market-detail">
            <div className="page-head page-head-row">
              <div>
                <span className="kicker">{t.market.kicker}</span>
                <h1>{t.market.title}</h1>
                <p className="sub">{t.market.intro}</p>
              </div>
              <button className="em-change" onClick={closeMap}>
                {t.market.changeMap}
              </button>
            </div>

            {message && (
              <p className={`message ${message.ok ? "ok" : "err"}`}>
                {message.text}
              </p>
            )}

            <section className="em-map" aria-label={opened.title[locale]}>
              <div className="em-map-head">
                <div>
                  <span className="chip">{t.market.kinds[opened.kind]}</span>
                  <h2>{opened.title[locale]}</h2>
                  <p className="em-map-kicker">{opened.kicker[locale]}</p>
                </div>
              </div>
              <p className="em-overview">{opened.overview[locale]}</p>
              <div className="em-tensions">
                <span className="em-side-label">{t.market.hotLabel}</span>
                <ul>
                  {opened.hotQuestions.map((question) => (
                    <li key={question.id}>{question.label[locale]}</li>
                  ))}
                </ul>
              </div>
            </section>

            <section className="em-routes" aria-label={t.market.routesLabel}>
              <div className="em-section-head">
                <div>
                  <span className="kicker">{t.market.routesLabel}</span>
                </div>
              </div>
              <div className="em-route-grid">
                {opened.routes.map((route) => (
                  <Fragment key={route.id}>
                    <button
                      type="button"
                      className={`em-route${route.id === activeRoute?.id ? " active" : ""}`}
                      aria-pressed={route.id === activeRoute?.id}
                      onClick={() => setActiveRouteId(route.id)}
                    >
                      <span className="em-route-name">{route.label[locale]}</span>
                      <span className="em-route-q">{route.question[locale]}</span>
                    </button>
                    {/* 详情紧跟被选中的路线，手机端不必滑到全部路线之后 */}
                    {route.id === activeRoute?.id && activeRoute && (
                      <section className="em-detail" aria-live="polite">
                        <div className="em-detail-head">
                          <span className="em-route-badge">
                            {activeRoute.label[locale]}
                          </span>
                          <div>
                            <span className="em-side-label">
                              {t.market.answering}
                            </span>
                            <h3>{activeRoute.question[locale]}</h3>
                          </div>
                        </div>
                        <dl className="em-facts">
                          <div>
                            <dt>{t.market.audience}</dt>
                            <dd>{activeRoute.audience[locale]}</dd>
                          </div>
                        </dl>
                        <div className="em-books">
                          <span className="em-side-label">
                            {t.market.routeBooks}
                          </span>
                          <ol>
                            {activeRoute.books.map((book, bookIndex) => {
                              const key = `${activeRoute.id}::${bookIndex}`;
                              const checked = selected.includes(key);
                              return (
                                <li
                                  className={`em-book${checked ? " picked" : ""}`}
                                  key={key}
                                >
                                  <label className="em-book-check">
                                    <input
                                      type="checkbox"
                                      checked={checked}
                                      onChange={() => toggleBook(key)}
                                    />
                                  </label>
                                  <span className="em-book-num">
                                    {String(bookIndex + 1).padStart(2, "0")}
                                  </span>
                                  <div>
                                    <p className="em-book-title">
                                      {locale === "zh"
                                        ? `《${book.title[locale]}》`
                                        : book.title[locale]}
                                    </p>
                                    <p className="em-book-author">
                                      {book.author[locale]}
                                    </p>
                                    <p className="em-book-reason">
                                      {book.reason[locale]}
                                    </p>
                                  </div>
                                </li>
                              );
                            })}
                          </ol>
                        </div>
                        <div className="em-actions">
                          <button
                            className="em-primary"
                            onClick={createList}
                            disabled={creating || selected.length === 0}
                          >
                            {creating
                              ? t.market.saving
                              : t.market.savePicked(selected.length)}
                          </button>
                        </div>
                        <p className="em-note">{t.market.pickHelp}</p>
                      </section>
                    )}
                  </Fragment>
                ))}
              </div>
            </section>
          </section>
        ) : (
          <>
            <div className="page-head">
              <span className="kicker">{t.market.kicker}</span>
              <h1>{t.market.title}</h1>
              <p className="sub">
                {mode === "maps" ? t.market.intro : t.market.listsIntro}
              </p>
              <div
                className="market-mode"
                role="tablist"
                aria-label={t.market.modeLabel}
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={mode === "maps"}
                  className={mode === "maps" ? "on" : ""}
                  onClick={() => switchMode("maps")}
                >
                  {t.market.modeMaps}
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={mode === "lists"}
                  className={mode === "lists" ? "on" : ""}
                  onClick={() => switchMode("lists")}
                >
                  {t.market.modeLists}
                </button>
              </div>
            </div>

            {message && (
              <p className={`message ${message.ok ? "ok" : "err"}`}>
                {message.text}
              </p>
            )}

            {mode === "maps" ? (
              <div className="inspiration-grid">
                {EXAMPLE_MAPS.map((map) => (
                  <button
                    type="button"
                    className="inspiration-card"
                    key={map.id}
                    onClick={() => openMap(map)}
                  >
                    <span className="inspiration-kind">
                      {t.market.kinds[map.kind]}
                    </span>
                    <span className="inspiration-card-title">
                      {map.title[locale]}
                    </span>
                    <span className="inspiration-overview">
                      {map.overview[locale]}
                    </span>
                    <span className="inspiration-card-foot">
                      <span className="inspiration-card-open">
                        {t.market.openMap} →
                      </span>
                    </span>
                  </button>
                ))}
              </div>
            ) : (
              <>
                {loadingLists ? (
                  <p className="muted market-loading">{t.market.loading}</p>
                ) : (
                  <div className="market-cards">
                    {templates.map((tpl) => (
                      <div className="listcard" key={tpl.id}>
                        <div className="top">
                          <h2 className="n">{tpl.name}</h2>
                          <span className="chip">
                            {t.market.booksCount(tpl.books.length)}
                          </span>
                        </div>
                        <p className="d">{tpl.tagline || tpl.description}</p>
                        <details className="plain">
                          <summary>{t.market.expand}</summary>
                          <ol>
                            {tpl.books.map((book, index) => (
                              <li key={index}>
                                {book.title}
                                {book.author ? ` · ${book.author}` : ""}
                              </li>
                            ))}
                          </ol>
                        </details>
                        <div className="foot">
                          <span className="chip">
                            {t.market.perDay(tpl.daily_budget_minutes)}
                          </span>
                          <button
                            className="btn-line btn-sm"
                            onClick={() => useTemplate(tpl)}
                            disabled={cloningId === tpl.id}
                          >
                            {cloningId === tpl.id
                              ? t.market.using
                              : t.market.useList}
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}

                {templates.length > 0 && (
                  <p className="muted market-pending-tip">
                    {t.market.pendingTip}{" "}
                    <Link href="/themes">{t.market.goThemes}</Link>
                  </p>
                )}
              </>
            )}
          </>
        )}
      </div>
    </>
  );
}
