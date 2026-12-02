import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { Icon } from "@/components/Icon";
import { useDemoI18n } from "../i18n";
import {
  chat,
  generateThemePrompt,
  hasAiKey,
  keyPointsPrompt,
  loadAiSettings,
  parseJsonReply,
  replaceItemPrompt,
} from "../lib/ai";
import { getTheme, listThemes, type ListItemRow, type ThemeRow } from "../lib/demoApi";
import {
  createThemeWithItems,
  deleteItem,
  deleteTheme,
  listBooks,
  replaceThemeItems,
  setThemeBudget,
  setThemeStatus,
  updateItem,
  type BookMeta,
  type ListItemRecord,
  type ThemeRecord,
} from "../lib/db";

interface ActiveTheme {
  theme: ThemeRow;
  items: ListItemRow[];
}

export default function ThemesPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { locale, t, d } = useDemoI18n();
  const nameRef = useRef<HTMLInputElement>(null);

  const [themes, setThemes] = useState<ThemeRow[]>([]);
  const [active, setActive] = useState<ActiveTheme | null>(null);
  const [books, setBooks] = useState<BookMeta[]>([]);
  const [loading, setLoading] = useState(true);
  const [reloadKey, setReloadKey] = useState(0);
  const [error, setError] = useState<string | null>(null);

  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [creating, setCreating] = useState(false);

  const [budgetDraft, setBudgetDraft] = useState("30");
  const [aiBusy, setAiBusy] = useState<string | null>(null);
  const [manageOpen, setManageOpen] = useState(false);
  // 手机端主题选择抽屉
  const [pickerOpen, setPickerOpen] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [confirmItemId, setConfirmItemId] = useState<string | null>(null);
  const [regenerating, setRegenerating] = useState(false);

  // 主题轨与书库
  useEffect(() => {
    let alive = true;
    void Promise.all([listThemes(locale), listBooks()]).then(([result, library]) => {
      if (!alive) return;
      setThemes(result.themes);
      setBooks(library);
      if (!id && result.themes[0]) {
        navigate(`/themes/${result.themes[0].id}`, { replace: true });
      }
      if (result.themes.length === 0) setLoading(false);
    });
    return () => {
      alive = false;
    };
  }, [locale, id, reloadKey, navigate]);

  // 当前主题的清单
  useEffect(() => {
    if (!id) {
      setActive(null);
      return;
    }
    let alive = true;
    void getTheme(id, locale).then((result) => {
      if (!alive) return;
      setActive(result);
      setBudgetDraft(String(result?.theme.daily_budget_minutes ?? 30));
      setLoading(false);
    });
    return () => {
      alive = false;
    };
  }, [id, locale, reloadKey]);

  const refresh = useCallback(() => {
    setReloadKey((value) => value + 1);
  }, []);

  const createTheme = async (event: FormEvent) => {
    event.preventDefault();
    if (!name.trim()) return;
    const settings = loadAiSettings();
    if (!hasAiKey(settings)) {
      setError(d.aiNeedKey);
      return;
    }

    setError(null);
    setCreating(true);
    try {
      const raw = await chat(
        settings,
        generateThemePrompt(locale, {
          name: name.trim(),
          description: description.trim(),
        }),
      );
      const parsed = parseJsonReply<{
        books?: { title?: string; author?: string; reason?: string }[];
      }>(raw);
      const generated = (parsed.books ?? []).filter((book) => book.title && book.reason);
      if (generated.length === 0) throw new Error("empty");

      const themeId = crypto.randomUUID();
      const theme: ThemeRecord = {
        id: themeId,
        domain: "other",
        daily_budget_minutes: 30,
        status: "active",
        name: { zh: name.trim(), en: name.trim() },
        description: { zh: description.trim(), en: description.trim() },
      };
      const items: ListItemRecord[] = generated.slice(0, 7).map((book, index) => ({
        id: `${themeId}:${index}`,
        theme_id: themeId,
        order_index: index,
        title: { zh: book.title ?? "", en: book.title ?? "" },
        author: { zh: book.author ?? "", en: book.author ?? "" },
        reason: { zh: book.reason ?? "", en: book.reason ?? "" },
        lang: locale,
        status: "unread",
        planned_minutes: 20,
        document_id: null,
      }));

      await createThemeWithItems(theme, items);
      setName("");
      setDescription("");
      setError(null);
      setLoading(false);
      navigate(`/themes/${themeId}`);
      refresh();
    } catch {
      setError(d.aiError);
    } finally {
      setCreating(false);
    }
  };

  const bind = async (itemId: string, documentId: string) => {
    await updateItem(itemId, { document_id: documentId || null });
    refresh();
  };

  const saveBudget = async () => {
    if (!active) return;
    const minutes = Math.min(180, Math.max(5, Number(budgetDraft) || 30));
    await setThemeBudget(active.theme.id, minutes);
    refresh();
  };

  const togglePriority = async () => {
    if (!active) return;
    await setThemeStatus(
      active.theme.id,
      active.theme.status === "priority" ? "active" : "priority",
    );
    refresh();
  };

  const toggleShelve = async () => {
    if (!active) return;
    await setThemeStatus(
      active.theme.id,
      active.theme.status === "shelved" ? "active" : "shelved",
    );
    refresh();
  };

  const requestDelete = async () => {
    if (!active) return;
    if (confirmDeleteId !== active.theme.id) {
      setConfirmDeleteId(active.theme.id);
      return;
    }
    setConfirmDeleteId(null);
    await deleteTheme(active.theme.id);
    navigate("/themes");
    refresh();
  };

  const toggleLock = async (item: ListItemRow) => {
    await updateItem(item.id, { locked: !item.locked });
    refresh();
  };

  const requestDeleteItem = async (item: ListItemRow) => {
    if (item.locked) return;
    if (confirmItemId !== item.id) {
      setConfirmItemId(item.id);
      return;
    }
    setConfirmItemId(null);
    await deleteItem(item.id);
    refresh();
  };

  const regenerateList = async () => {
    if (!active) return;
    const settings = loadAiSettings();
    if (!hasAiKey(settings)) {
      setError(d.aiNeedKey);
      return;
    }
    setError(null);
    setRegenerating(true);
    try {
      const raw = await chat(
        settings,
        generateThemePrompt(locale, {
          name: active.theme.name,
          description: active.theme.description,
        }),
      );
      const parsed = parseJsonReply<{
        books?: { title?: string; author?: string; reason?: string }[];
      }>(raw);
      const generated = (parsed.books ?? []).filter((book) => book.title && book.reason);
      if (generated.length === 0) throw new Error("empty");

      // 同名书保留原来的 EPUB 绑定；锁定的书原位保留，不参与替换
      const bindings = new Map(
        active.items.map((item) => [item.title, item.document_id] as const),
      );
      const lockedItems = active.items.filter((item) => item.locked);
      const lockedTitles = new Set(lockedItems.map((item) => item.title));
      const pool = generated.filter((book) => !lockedTitles.has(book.title ?? ""));

      const makeItem = (book: (typeof pool)[number]): ListItemRecord => ({
        id: `${active.theme.id}:${crypto.randomUUID()}`,
        theme_id: active.theme.id,
        order_index: 0,
        title: { zh: book.title ?? "", en: book.title ?? "" },
        author: { zh: book.author ?? "", en: book.author ?? "" },
        reason: { zh: book.reason ?? "", en: book.reason ?? "" },
        lang: locale,
        status: "unread",
        planned_minutes: 20,
        document_id: bindings.get(book.title ?? "") ?? null,
      });

      const next: ListItemRecord[] = [];
      let poolIndex = 0;
      for (const old of active.items) {
        if (old.locked) {
          next.push({
            id: old.id,
            theme_id: old.theme_id,
            order_index: next.length,
            title: { zh: old.title, en: old.title },
            author: { zh: old.author, en: old.author },
            reason: { zh: old.reason, en: old.reason },
            lang: old.lang,
            status: old.status,
            planned_minutes: old.planned_minutes,
            document_id: old.document_id,
            key_points: old.key_points,
            locked: true,
          });
          continue;
        }
        if (poolIndex < pool.length) {
          next.push({ ...makeItem(pool[poolIndex]), order_index: next.length });
          poolIndex += 1;
        }
      }
      while (poolIndex < pool.length) {
        next.push({ ...makeItem(pool[poolIndex]), order_index: next.length });
        poolIndex += 1;
      }

      await replaceThemeItems(active.theme.id, next);
      refresh();
    } catch {
      setError(d.aiError);
    } finally {
      setRegenerating(false);
    }
  };

  const replaceBook = async (item: ListItemRow) => {
    if (!active) return;
    const settings = loadAiSettings();
    if (!hasAiKey(settings)) {
      setError(d.aiNeedKey);
      return;
    }
    setError(null);
    setAiBusy(item.id);
    try {
      const raw = await chat(
        settings,
        replaceItemPrompt(locale, {
          themeName: active.theme.name,
          themeDescription: active.theme.description,
          books: active.items.map((row) => ({ title: row.title, author: row.author })),
          index: item.order_index,
        }),
      );
      const result = parseJsonReply<{ title?: string; author?: string; reason?: string }>(raw);
      if (!result.title || !result.reason) throw new Error("bad-json");
      await updateItem(item.id, {
        title: { zh: result.title, en: result.title },
        author: { zh: result.author ?? "", en: result.author ?? "" },
        reason: { zh: result.reason, en: result.reason },
        document_id: null,
      });
      refresh();
    } catch {
      setError(d.aiError);
    } finally {
      setAiBusy(null);
    }
  };

  const generatePoints = async (item: ListItemRow) => {
    if (!active) return;
    const settings = loadAiSettings();
    if (!hasAiKey(settings)) {
      setError(d.aiNeedKey);
      return;
    }
    setError(null);
    setAiBusy(item.id);
    try {
      const raw = await chat(
        settings,
        keyPointsPrompt(locale, {
          themeName: active.theme.name,
          title: item.title,
          author: item.author,
          reason: item.reason,
        }),
      );
      const result = parseJsonReply<{ points?: string[] }>(raw);
      const points = (result.points ?? [])
        .map((point) => point.trim())
        .filter(Boolean)
        .slice(0, 3);
      if (points.length === 0) throw new Error("bad-json");

      const existing = item.key_points ?? { zh: [], en: [] };
      const nextPoints =
        locale === "zh" ? { ...existing, zh: points } : { ...existing, en: points };
      await updateItem(item.id, { key_points: nextPoints });
      refresh();
    } catch {
      setError(d.aiError);
    } finally {
      setAiBusy(null);
    }
  };

  return (
    <div className="container app-main themes-page">
      <div className="page-head">
        <span className="kicker">{t.themesKicker}</span>
        <h1>{t.themesTitle}</h1>
      </div>

      <form className="theme-create" onSubmit={(event) => void createTheme(event)}>
        <div className="theme-create-grid">
          <label className="theme-create-field">
            <span>{d.createNameLabel}</span>
            <input
              ref={nameRef}
              type="text"
              value={name}
              onChange={(event) => setName(event.target.value)}
              placeholder={d.createNamePlaceholder}
              required
            />
          </label>
          <label className="theme-create-field">
            <span>{d.createDescLabel}</span>
            <input
              type="text"
              value={description}
              onChange={(event) => setDescription(event.target.value)}
              placeholder={d.createDescPlaceholder}
            />
          </label>
        </div>
        <p className="theme-create-help">{d.createHelp}</p>
        <div className="theme-create-acts">
          <button type="submit" className="btn-sm" disabled={creating}>
            {creating ? d.aiWorking : d.create}
          </button>
          <Link to="/settings" className="btn-ghost btn-sm">
            {d.aiSettings}
          </Link>
        </div>
      </form>

      {error && (
        <p className="demo-error">
          {error} ·{" "}
          <Link to="/settings" className="demo-text-link">
            {d.aiSettings}
          </Link>
        </p>
      )}

      {/* 手机端：主题收成一行入口，点开用底部抽屉切换 */}
      {themes.length > 0 && (
        <>
          <button
            type="button"
            className="theme-select-bar"
            onClick={() => setPickerOpen(true)}
            aria-haspopup="dialog"
            aria-expanded={pickerOpen}
          >
            <span className="ls">
              <span className="kicker">{d.myThemes(themes.length)}</span>
              <span className="name">
                {active?.theme.name ?? d.myThemes(themes.length)}
              </span>
              {active && (
                <span className="budget">
                  {active.theme.daily_budget_minutes} {d.unitMinutes}
                </span>
              )}
            </span>
            <span className="chev" aria-hidden="true">
              <svg
                width="12"
                height="12"
                viewBox="0 0 10 10"
                fill="none"
                stroke="currentColor"
                strokeWidth={1.8}
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <path d="M2 4 L5 7 L8 4" />
              </svg>
            </span>
          </button>

          {pickerOpen && (
            <div
              className="theme-picker"
              role="dialog"
              aria-modal="true"
              aria-label={d.myThemes(themes.length)}
              onClick={() => setPickerOpen(false)}
            >
              <div className="theme-sheet" onClick={(event) => event.stopPropagation()}>
                <div className="theme-sheet-grab" aria-hidden="true" />
                <div className="theme-sheet-head">
                  <b>{d.myThemes(themes.length)}</b>
                </div>
                {themes.map((theme) => {
                  const isActive = theme.id === id;
                  return (
                    <div
                      key={theme.id}
                      className={`picker-item${isActive ? " on" : ""}${
                        theme.status === "shelved" ? " shelved" : ""
                      }`}
                    >
                      <button
                        type="button"
                        className="picker-main"
                        onClick={() => {
                          navigate(`/themes/${theme.id}`);
                          setPickerOpen(false);
                        }}
                      >
                        <span className="txt">
                          <span className="nm">
                            {theme.name}
                            {theme.status === "priority" && (
                              <span className="chip solid">{d.priority}</span>
                            )}
                            {theme.status === "shelved" && (
                              <span className="chip">{d.shelve}</span>
                            )}
                          </span>
                          <span className="sub">
                            {d.railMeta(
                              theme.book_count,
                              theme.done_count,
                              theme.daily_budget_minutes,
                            )}
                          </span>
                        </span>
                        <span className="check" aria-hidden="true">
                          {isActive ? "✓" : ""}
                        </span>
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </>
      )}

      {loading && themes.length === 0 ? (
        <div className="page-loading">{t.loadingThemes}</div>
      ) : themes.length === 0 ? (
        <div className="theme-empty">
          <span className="kicker">{d.themesEmptyTitle}</span>
          <p className="muted">{d.themesEmptyBody}</p>
        </div>
      ) : (
        <div className="themes">
          <aside className="rail">
            <div className="rail-head">
              <span className="kicker">{d.myThemes(themes.length)}</span>
              {active && (
                <button
                  type="button"
                  className="rail-manage"
                  onClick={() => setManageOpen((open) => !open)}
                >
                  {manageOpen ? d.manageClose : d.manage}
                </button>
              )}
            </div>
            {themes.map((theme) => {
              const isActive = theme.id === id;
              const pct =
                theme.book_count > 0
                  ? Math.round((theme.done_count / theme.book_count) * 100)
                  : 0;
              return (
                <div
                  key={theme.id}
                  className={`rail-item${isActive ? " active" : ""}${
                    theme.status === "shelved" ? " shelved" : ""
                  }`}
                >
                  <button
                    type="button"
                    className="pick"
                    onClick={() => navigate(`/themes/${theme.id}`)}
                  >
                    <span className="t">
                      {theme.name}
                      {theme.status === "priority" && (
                        <span className="chip solid">{d.priority}</span>
                      )}
                      {theme.status === "shelved" && (
                        <span className="chip">{d.shelve}</span>
                      )}
                    </span>
                    <span className="meta">
                      {d.railMeta(
                        theme.book_count,
                        theme.done_count,
                        theme.daily_budget_minutes,
                      )}
                    </span>
                    {theme.book_count > 0 && (
                      <span className="rail-track">
                        <i style={{ width: `${pct}%` }} />
                      </span>
                    )}
                  </button>
                  {isActive && manageOpen && (
                    <div className="acts">
                      <button
                        type="button"
                        className={`item-act${theme.status === "priority" ? " on" : ""}`}
                        title={
                          theme.status === "priority" ? d.unsetPriority : d.setPriority
                        }
                        aria-label={
                          theme.status === "priority" ? d.unsetPriority : d.setPriority
                        }
                        aria-pressed={theme.status === "priority"}
                        onClick={() => void togglePriority()}
                      >
                        <Icon name="pin" />
                      </button>
                      <button
                        type="button"
                        className="item-act"
                        title={theme.status === "shelved" ? d.restore : d.shelve}
                        aria-label={theme.status === "shelved" ? d.restore : d.shelve}
                        aria-pressed={theme.status === "shelved"}
                        onClick={() => void toggleShelve()}
                      >
                        <Icon name={theme.status === "shelved" ? "restore" : "shelve"} />
                      </button>
                      <button
                        type="button"
                        className={`item-act danger${
                          confirmDeleteId === theme.id ? " confirming" : ""
                        }`}
                        title={
                          confirmDeleteId === theme.id
                            ? d.confirmDeleteTheme
                            : d.deleteTheme
                        }
                        aria-label={
                          confirmDeleteId === theme.id
                            ? d.confirmDeleteTheme
                            : d.deleteTheme
                        }
                        onClick={() => void requestDelete()}
                      >
                        <Icon name="trash" />
                      </button>
                    </div>
                  )}
                </div>
              );
            })}
            <div className="rail-new">
              <button type="button" onClick={() => nameRef.current?.focus()}>
                ＋ {d.createNameLabel}
              </button>
            </div>
          </aside>

          {active ? (
            <section className="sheet">
              <div className="sheet-head">
                <div style={{ minWidth: 0 }}>
                  <span className="kicker">{d.currentList}</span>
                  <h2>{active.theme.name}</h2>
                  {active.theme.description && <p className="sub">{active.theme.description}</p>}
                </div>
                <div className="sheet-acts">
                  <button
                    type="button"
                    className="btn-line btn-sm"
                    onClick={() => void regenerateList()}
                    disabled={regenerating}
                  >
                    {regenerating ? d.regenerating : d.regenerate}
                  </button>
                </div>
              </div>

              <div className="sheet-stats">
                <div className="cell">
                  <div className="k">{d.statList}</div>
                  <div className="v">{d.bookCount(active.items.length)}</div>
                </div>
                <div className="cell">
                  <div className="k">{d.statUploaded}</div>
                  <div className="v">{d.bookCount(active.theme.done_count)}</div>
                </div>
                <div className="cell">
                  <div className="k">{d.statPending}</div>
                  <div className="v">
                    {d.bookCount(active.items.length - active.theme.done_count)}
                  </div>
                </div>
                <div className="cell cell-budget">
                  <div className="k">{d.statBudget}</div>
                  <div className="v budget">
                    <input
                      type="number"
                      min={5}
                      max={180}
                      value={budgetDraft}
                      aria-label={d.statBudget}
                      onChange={(event) => setBudgetDraft(event.target.value)}
                    />
                    <small>{d.unitMinutes}</small>
                    <button type="button" className="btn-quiet btn-xs" onClick={() => void saveBudget()}>
                      {d.save}
                    </button>
                  </div>
                </div>
              </div>

              <p className="sheet-rule muted">{d.todayPackRule}</p>

              <div className="toolbar">
                <span className="hint">{d.readingPath}</span>
              </div>

              <div className="path">
                {active.items.map((item, index) => (
                  <div
                    key={item.id}
                    className={`node${item.document_id ? "" : " pending"}`}
                  >
                    <span className="dot" aria-hidden="true" />
                    <div className="node-head">
                      <span className="node-idx">{String(index + 1).padStart(2, "0")}</span>
                      <h3 className="node-title">
                        {item.document_id ? (
                          <Link to={`/read/${item.document_id}?from=theme`}>{item.title}</Link>
                        ) : (
                          item.title
                        )}
                      </h3>
                      <span className="node-end">
                        {item.locked && <span className="chip">{d.locked}</span>}
                        {item.document_id ? (
                          <span className="chip ok">{d.uploaded}</span>
                        ) : (
                          <span className="chip">{d.needsEpub}</span>
                        )}
                      </span>
                    </div>
                    <p className="node-meta">{item.author}</p>
                    <p className="node-meta demo-node-reason">{item.reason}</p>
                    <div className="node-chips">
                      {(item.key_points?.[locale] ?? []).length > 0 ? (
                        (item.key_points?.[locale] ?? []).map((point) => (
                          <span className="chip" key={point}>
                            {point}
                          </span>
                        ))
                      ) : (
                        <span className="chip dash">{d.pointsPending}</span>
                      )}
                    </div>
                    <div className="node-foot">
                      <label className="demo-bind-inline">
                        <span>{d.bindLabel}</span>
                        <select
                          value={item.document_id ?? ""}
                          onChange={(event) => void bind(item.id, event.target.value)}
                        >
                          <option value="">{d.unbound}</option>
                          {books.map((book) => (
                            <option key={book.id} value={book.id}>
                              {book.title}
                            </option>
                          ))}
                        </select>
                      </label>
                      {item.document_id ? (
                        <Link className="link" to={`/read/${item.document_id}?from=theme`}>
                          {d.startReading} →
                        </Link>
                      ) : (
                        <Link className="link quiet" to="/library">
                          {d.goLibrary}
                        </Link>
                      )}
                    </div>
                    <div className="manage-row">
                      <button
                        type="button"
                        className="item-act"
                        title={d.replaceItem}
                        aria-label={d.replaceItem}
                        disabled={aiBusy !== null || item.locked}
                        onClick={() => void replaceBook(item)}
                      >
                        <Icon name="swap" />
                      </button>
                      <button
                        type="button"
                        className="item-act"
                        title={d.genPoints}
                        aria-label={d.genPoints}
                        disabled={aiBusy !== null}
                        onClick={() => void generatePoints(item)}
                      >
                        <Icon name="plus" />
                      </button>
                      <button
                        type="button"
                        className={`item-act${item.locked ? " on" : ""}`}
                        title={item.locked ? d.unlock : d.lock}
                        aria-label={item.locked ? d.unlock : d.lock}
                        aria-pressed={Boolean(item.locked)}
                        onClick={() => void toggleLock(item)}
                      >
                        <Icon name="lock" />
                      </button>
                      <button
                        type="button"
                        className={`item-act danger${
                          confirmItemId === item.id ? " confirming" : ""
                        }`}
                        title={
                          item.locked
                            ? d.locked
                            : confirmItemId === item.id
                              ? d.confirmDeleteItem
                              : d.deleteItem
                        }
                        aria-label={
                          confirmItemId === item.id ? d.confirmDeleteItem : d.deleteItem
                        }
                        disabled={item.locked}
                        onClick={() => void requestDeleteItem(item)}
                      >
                        <Icon name="trash" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </section>
          ) : (
            <section className="sheet">
              <div className="list-empty">
                <p className="muted">{d.createHelp}</p>
              </div>
            </section>
          )}
        </div>
      )}
    </div>
  );
}
