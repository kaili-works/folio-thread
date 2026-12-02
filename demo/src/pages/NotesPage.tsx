import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { useDemoI18n } from "../i18n";
import { listAllNotes, saveNote, type NoteRecord } from "../lib/aiDb";
import { getBookMeta, type BookMeta } from "../lib/db";

interface NoteGroup {
  documentId: string;
  title: string;
  notes: NoteRecord[];
}

export default function NotesPage() {
  const { d } = useDemoI18n();
  const [notes, setNotes] = useState<NoteRecord[]>([]);
  const [books, setBooks] = useState<Record<string, BookMeta>>({});
  const [loading, setLoading] = useState(true);

  const load = async () => {
    const all = await listAllNotes();
    const ids = [...new Set(all.map((note) => note.document_id))];
    const metas = await Promise.all(ids.map((id) => getBookMeta(id)));
    const map: Record<string, BookMeta> = {};
    metas.forEach((meta, index) => {
      if (meta) map[ids[index]] = meta;
    });
    setNotes(all);
    setBooks(map);
    setLoading(false);
  };

  useEffect(() => {
    void load();
  }, []);

  const groups = useMemo<NoteGroup[]>(() => {
    const byDoc = new Map<string, NoteRecord[]>();
    for (const note of notes) {
      const list = byDoc.get(note.document_id) ?? [];
      list.push(note);
      byDoc.set(note.document_id, list);
    }
    return [...byDoc.entries()]
      .map(([documentId, list]) => ({
        documentId,
        title: books[documentId]?.title ?? documentId,
        notes: [...list].sort((a, b) => b.updated_at - a.updated_at),
      }))
      .sort(
        (a, b) => (b.notes[0]?.updated_at ?? 0) - (a.notes[0]?.updated_at ?? 0),
      );
  }, [notes, books]);

  const remove = async (note: NoteRecord) => {
    await saveNote(note.document_id, note.chapter_index, note.paragraph_index, "");
    await load();
  };

  return (
    <div className="container app-main">
      <div className="page-head page-head-row">
        <div>
          <span className="kicker">{d.notesPageKicker}</span>
          <h1>{d.notesPageTitle}</h1>
          <p className="sub">{d.notesPageBody}</p>
        </div>
      </div>

      {loading ? (
        <p className="muted">…</p>
      ) : groups.length === 0 ? (
        <div className="empty-guide">
          <span className="kicker">{d.notesPageKicker}</span>
          <h2>{d.notesEmptyTitle}</h2>
          <p className="muted">{d.notesEmptyBody}</p>
          <div className="empty-actions">
            <Link to="/library" className="empty-primary">
              {d.goLibrary}
            </Link>
          </div>
        </div>
      ) : (
        groups.map((group) => (
          <section className="note-group" key={group.documentId}>
            <div className="note-group-head">
              <Link to={`/read/${group.documentId}`} className="note-book">
                {group.title}
              </Link>
              <span className="note-count">{d.notesCount(group.notes.length)}</span>
            </div>
            {group.notes.map((note) => (
              <div className="note-row" key={note.key}>
                <Link
                  to={`/read/${group.documentId}?chapter=${note.chapter_index}`}
                  className="note-text"
                >
                  {note.text}
                </Link>
                <span className="note-time">
                  {d.notesMeta(
                    note.chapter_index + 1,
                    new Date(note.updated_at).toLocaleDateString(),
                  )}
                </span>
                <button
                  type="button"
                  className="btn-ghost btn-xs"
                  onClick={() => void remove(note)}
                >
                  {d.deleteNote}
                </button>
              </div>
            ))}
          </section>
        ))
      )}
    </div>
  );
}
