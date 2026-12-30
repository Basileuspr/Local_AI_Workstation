import {canRestorePaneFocus} from '../paneDialog';
import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { getBoard, subscribeBoard, saveNote, toggleNote, moveNote, deleteNote, importBoard, parseBoard, undoBoard, redoBoard, exportBoard, exportSavedBoard, descendantIds, MAX_NOTE_TEXT } from '../actionsBoard';
import { apiUrl } from '../api';
import { downloadBlob } from '../downloadBlob';
import { confirmAction } from '../confirmAction';
import ScrollToolbar from './ScrollToolbar';
import './ActionsWorkspace.css';

const blank = parentId => ({ title: '', text: '', parentId: parentId || null });
const fields = note => ({ title: note.title, text: note.text, parentId: note.parentId });

export default function ActionsWorkspace({ active = true }) {
  const board = useSyncExternalStore(subscribeBoard, getBoard);
  const [draft, setDraft] = useState(null), [original, setOriginal] = useState(null);
  const [error, setError] = useState(''), [notice, setNotice] = useState(''), [busy, setBusy] = useState(false);
  const [zoom, setZoom] = useState(1), [moving, setMoving] = useState(null), [query, setQuery] = useState('');
  const [importPreview, setImportPreview] = useState(null);
  const upload = useRef(null), title = useRef(null), viewport = useRef(null), gesture = useRef(null), importAbort = useRef(null);
  const dirty = draft && JSON.stringify(draft) !== JSON.stringify(original ? fields(original) : blank(draft.parentId));
  useEffect(() => () => importAbort.current?.abort(), []);
  useEffect(() => { if (!active) { gesture.current = null; setMoving(null); } }, [active]);
  function guard(action, message = '') {
    try { action(); setError(''); if (message) setNotice(message); return true; }
    catch (failure) { setError(failure.message); return false; }
  }
  async function openEditor(note = null, parentId = null, imported = null) {
    if (busy) return;
    if (dirty && !await confirmAction('Discard the unsaved note draft?')) return;
    setOriginal(note); setDraft(imported || (note ? fields(note) : blank(parentId)));
    setNotice(imported ? 'Review the imported text, then Save note.' : ''); setError('');
    requestAnimationFrame(() => canRestorePaneFocus(title.current) && title.current.focus());
  }
  async function closeEditor() {
    if (dirty && !await confirmAction('Discard the unsaved note draft?')) return;
    setDraft(null); setOriginal(null);
  }
  function save(event) {
    event.preventDefault();
    if (guard(() => saveNote(draft, original), 'Note saved on this device.')) { setDraft(null); setOriginal(null); }
  }
  async function remove(note) {
    if (!await confirmAction(`Delete “${note.title}”? Its child notes move up one level. Undo can restore it.`)) return;
    if (guard(() => deleteNote(note.id), 'Note deleted; child notes were kept.')) {
      if (original?.id === note.id) { setOriginal(null); setDraft(null); }
    }
  }
  function startMove(event, note) {
    if (event.button !== 0 || busy) return;
    event.preventDefault(); event.currentTarget.setPointerCapture(event.pointerId);
    gesture.current = { id: note.id, x: note.x, y: note.y, clientX: event.clientX, clientY: event.clientY };
    setMoving({ id: note.id, x: note.x, y: note.y });
  }
  function move(event) {
    const g = gesture.current; if (!g) return;
    const next = { id: g.id, x: Math.max(0, Math.min(6000, g.x + (event.clientX - g.clientX) / zoom)), y: Math.max(0, Math.min(4200, g.y + (event.clientY - g.clientY) / zoom)) };
    g.preview = next; setMoving(next);
  }
  function endMove() {
    const g = gesture.current; gesture.current = null; setMoving(null);
    if (g?.preview) guard(() => moveNote(g.id, g.preview.x, g.preview.y));
  }
  function keyboardMove(event, note) {
    const offset = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[event.key];
    if (!offset) return;
    event.preventDefault(); const amount = event.shiftKey ? 50 : 10;
    guard(() => moveNote(note.id, note.x + offset[0] * amount, note.y + offset[1] * amount));
  }
  async function readImport(file) {
    if (!file || busy) return;
    if (dirty && !await confirmAction('Discard the unsaved note draft before importing?')) return;
    const controller = new AbortController(); importAbort.current = controller;
    setBusy(true); setError(''); setNotice('');
    try {
      if (/\.json$/i.test(file.name)) {
        if (file.size > 4000000) throw Error('The board file is too large.');
        setImportPreview(parseBoard(await file.text()));
        setDraft(null); setOriginal(null);
      } else {
        if (!/\.(txt|docx)$/i.test(file.name) || file.size > 10 * 1024 * 1024) throw Error('Choose a TXT or DOCX file of up to 10 MB, or an exported Actions JSON board.');
        const form = new FormData(); form.append('file', file);
        const response = await fetch(apiUrl('/workspaces/actions/import'), { method: 'POST', body: form, signal: controller.signal, cache: 'no-store' });
        const value = await response.json();
        if (!response.ok) throw Error(typeof value.detail === 'string' ? value.detail : 'The note could not be imported.');
        if (typeof value.title !== 'string' || typeof value.text !== 'string' || value.text.length > MAX_NOTE_TEXT) throw Error('The imported note is too large or invalid.');
        setOriginal(null); setDraft({ title: value.title, text: value.text, parentId: null }); setNotice(value.notice);
        requestAnimationFrame(() => canRestorePaneFocus(title.current) && title.current.focus());
      }
    } catch (failure) { if (failure.name !== 'AbortError') setError(failure.message); }
    finally { if (importAbort.current === controller) { importAbort.current = null; setBusy(false); } }
  }
  const blockedParents = original ? descendantIds(board.notes, original.id) : new Set();
  const matches = query.trim() ? board.notes.filter(note => `${note.title} ${note.text}`.toLocaleLowerCase().includes(query.trim().toLocaleLowerCase())) : [];
  function focusNote(note) {
    let root = note;
    while (root.parentId) { root = board.notes.find(item => item.id === root.parentId); if (!root.expanded) guard(() => toggleNote(root.id)); }
    viewport.current?.scrollTo({ left: Math.max(0, root.x * zoom - 20), top: Math.max(0, root.y * zoom - 20), behavior: 'auto' });
    void openEditor(note);
  }
  function card(note, nested = false) {
    const position = moving?.id === note.id ? moving : note;
    const children = board.notes.filter(item => item.parentId === note.id);
    return <article key={note.id} className={`actions-card${nested ? ' nested' : ''}`} data-note-id={note.id}
      style={nested ? undefined : { left: position.x, top: position.y }} aria-label={note.title}>
      <header>
        {!nested && <button type="button" className="actions-grip" aria-label={`Move ${note.title}`} title="Drag to move. Arrow keys move 10 pixels; Shift moves 50."
          onPointerDown={event => startMove(event, note)} onPointerMove={move} onPointerUp={endMove} onPointerCancel={() => { gesture.current = null; setMoving(null); }}
          onKeyDown={event => keyboardMove(event, note)}>⠿</button>}
        <button type="button" className="actions-title" aria-expanded={note.expanded} onClick={() => guard(() => toggleNote(note.id))}><span aria-hidden="true">{note.expanded ? '▾' : '▸'}</span>{note.title}<small>{children.length ? ` · ${children.length}` : ''}</small></button>
      </header>
      {note.expanded && <div className="actions-card-body"><div className="actions-note-text">{note.text || 'Add a description or a document excerpt.'}</div>
        {children.map(child => card(child, true))}</div>}
      <footer><button type="button" aria-label={`Edit ${note.title}`} onClick={() => void openEditor(note)}>Edit</button>
        <button type="button" aria-label={`Add note inside ${note.title}`} onClick={() => void openEditor(null, note.id)}>+ Inside</button>
        <button type="button" aria-label={`Delete ${note.title}`} onClick={() => void remove(note)}>Delete</button></footer>
    </article>;
  }
  return <section className="actions-workspace" aria-labelledby="actions-heading">
    <header><h1 id="actions-heading">Actions</h1><p>Keep routines and documents as expandable notes. Arrange cards on the canvas and add notes inside them.</p></header>
    <ScrollToolbar label="Actions controls" className="actions-toolbar">
      <button type="button" disabled={busy || !!board.error} onClick={() => void openEditor()}>Add note</button>
      <button type="button" disabled={busy || !!board.error} onClick={() => upload.current?.click()}>Import TXT / DOCX / board</button>
      <input ref={upload} type="file" hidden accept=".txt,.docx,.json" onChange={event => { const file = event.target.files?.[0]; event.target.value = ''; void readImport(file); }} />
      <button type="button" onClick={() => guard(() => downloadBlob(new Blob([board.error ? exportSavedBoard() : exportBoard()], { type: 'application/json' }), 'Actions.actions.json'))}>Export board</button>
      <button type="button" disabled={!!board.error} onClick={() => guard(undoBoard)}>Undo</button><button type="button" disabled={!!board.error} onClick={() => guard(redoBoard)}>Redo</button>
      <label>Zoom<select value={zoom} onChange={event => setZoom(Number(event.target.value))}>{[.25,.5,.75,1,1.25,1.5].map(value => <option key={value} value={value}>{value * 100}%</option>)}</select></label>
      <button type="button" onClick={() => viewport.current?.scrollTo({ left: 0, top: 0 })}>Canvas origin</button>
    </ScrollToolbar>
    {(error || board.error) && <p className="actions-error" role="alert">{error || board.error}{board.error && ' Saved data was preserved. Export it before repairing or replacing it.'}</p>}
    <p className="actions-notice" role="status">{busy ? 'Reading the selected file…' : notice || `${board.notes.length} notes · Saved on this device · Export a board to keep a separate copy.`}</p>
    {importPreview && <div className="actions-import-review" aria-label="Board import review"><p>Add {importPreview.notes.length} notes from this board? Existing notes stay on the canvas.</p>
      <button type="button" onClick={() => { if (guard(() => importBoard(importPreview), 'Imported notes added to the board.')) setImportPreview(null); }}>Add imported notes</button><button type="button" onClick={() => setImportPreview(null)}>Cancel import</button></div>}
    <label className="actions-search">Find a note<input type="search" value={query} onChange={event => setQuery(event.target.value)} /></label>
    {!!query.trim() && <div className="actions-matches">{matches.map(note => <button key={note.id} type="button" onClick={() => focusNote(note)}>{note.title}</button>)}{!matches.length && <p>No notes match.</p>}</div>}
    <div className={`actions-layout${draft ? ' editing' : ''}`}>
      <div ref={viewport} className="actions-viewport" aria-label="Actions canvas" tabIndex={0}>
        <div style={{ width: 6400 * zoom, height: 4800 * zoom }}><div className="actions-surface" style={{ transform: `scale(${zoom})` }}>{board.notes.filter(note => note.parentId === null).map(note => card(note))}</div></div>
        {!board.notes.length && <div className="actions-empty">Add your first note, such as “Night Light — 12:15 AM”, and write the steps you want to remember.</div>}
      </div>
      {draft && <form className="actions-editor" onSubmit={save}>
        <h2>{original ? 'Edit note' : 'New note'}</h2>
        <label>Note title<input ref={title} required maxLength={120} value={draft.title} onChange={event => setDraft({ ...draft, title: event.target.value })} /></label>
        <label>Inside<select value={draft.parentId || ''} onChange={event => setDraft({ ...draft, parentId: event.target.value || null })}><option value="">Canvas (top level)</option>{board.notes.filter(note => !blockedParents.has(note.id)).map(note => <option key={note.id} value={note.id}>{note.title}</option>)}</select></label>
        <label>Note text<textarea rows={12} maxLength={MAX_NOTE_TEXT} value={draft.text} onChange={event => setDraft({ ...draft, text: event.target.value })} /></label>
        <div><button type="submit" disabled={busy || !!board.error}>Save note</button><button type="button" onClick={() => void closeEditor()}>Cancel editing</button></div>
        <small>Click Save note to keep these edits. Switching workspaces keeps the open draft.</small>
      </form>}
    </div>
  </section>;
}
