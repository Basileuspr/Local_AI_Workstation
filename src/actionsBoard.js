import { createMessageId } from './messageIds';

export const ACTIONS_KEY = 'local-ai-workstation-actions-v1';
export const MAX_NOTES = 200;
export const MAX_NOTE_TEXT = 100000;
let current, savedRaw, past = [], future = [];
const listeners = new Set();
const empty = () => ({ format: 'law-actions-board', version: 1, revision: createMessageId(), notes: [] });
const notify = () => { for (const listener of listeners) listener(); };

export function validateBoard(value) {
  if (!value || value.format !== 'law-actions-board' || value.version !== 1 || !Array.isArray(value.notes)) throw Error('This is not a supported Actions board.');
  if (value.notes.length > MAX_NOTES) throw Error('An Actions board supports up to 200 notes.');
  const ids = new Map(); let characters = 0;
  const notes = value.notes.map(note => {
    if (!note || typeof note.id !== 'string' || !/^[a-zA-Z0-9_-]{1,80}$/.test(note.id) || ids.has(note.id)) throw Error('Invalid or duplicate note ID.');
    if (typeof note.title !== 'string' || !note.title.trim() || note.title.length > 120 || typeof note.text !== 'string' || note.text.length > MAX_NOTE_TEXT) throw Error('Notes need a title of 1–120 characters and text of up to 100,000 characters.');
    if (!(note.parentId === null || typeof note.parentId === 'string') || typeof note.expanded !== 'boolean') throw Error('Invalid note folder or expansion state.');
    if (!Number.isFinite(note.x) || !Number.isFinite(note.y) || note.x < 0 || note.x > 6000 || note.y < 0 || note.y > 4200) throw Error('The note position is outside the canvas.');
    characters += note.title.length + note.text.length;
    const item = { id: note.id, title: note.title.trim(), text: note.text, parentId: note.parentId, x: note.x, y: note.y, expanded: note.expanded };
    ids.set(item.id, item); return item;
  });
  if (characters > 600000) throw Error('The board is full. Export it and shorten notes before adding more text.');
  for (const note of notes) {
    let parent = note.parentId; const seen = new Set([note.id]); let depth = 0;
    while (parent !== null) {
      if (!ids.has(parent) || seen.has(parent)) throw Error('A note cannot contain itself or refer to a missing parent.');
      if (++depth > 8) throw Error('Notes support up to eight nested folder levels.');
      seen.add(parent); parent = ids.get(parent).parentId;
    }
  }
  return { format: 'law-actions-board', version: 1, revision: typeof value.revision === 'string' ? value.revision.slice(0, 100) : createMessageId(), notes };
}

export function parseBoard(raw) {
  if (typeof raw !== 'string' || raw.length > 2000000) throw Error('The Actions board file is too large.');
  try { return validateBoard(JSON.parse(raw)); }
  catch (error) { throw Error(error instanceof SyntaxError ? 'The Actions board file is not valid JSON.' : error.message); }
}
function loadLatest() {
  const raw = localStorage.getItem(ACTIONS_KEY);
  if (current && raw === savedRaw) return current;
  // A damaged or newer board stays untouched; never silently replace it with empty data.
  const next = raw === null ? empty() : parseBoard(raw);
  if (current) { past = []; future = []; }
  savedRaw = raw; current = { ...next, error: '' }; return current;
}
export function getBoard() {
  if (!current) {
    try { loadLatest(); }
    catch (error) { current = { ...empty(), error: error.message }; }
  }
  return current;
}
export function reloadBoard() {
  try { loadLatest(); }
  catch (error) { current = { ...getBoard(), error: error.message }; }
  notify();
}
export function subscribeBoard(listener) {
  listeners.add(listener);
  const changed = event => { if (event.key === ACTIONS_KEY || event.key === null) reloadBoard(); };
  globalThis.window?.addEventListener('storage', changed);
  return () => { listeners.delete(listener); globalThis.window?.removeEventListener('storage', changed); };
}
function persist(value) {
  const next = validateBoard({ ...value, revision: createMessageId() });
  const raw = JSON.stringify(next);
  localStorage.setItem(ACTIONS_KEY, raw); // Commit state and history only after durable browser storage succeeds.
  savedRaw = raw; current = { ...next, error: '' }; notify(); return current;
}
function change(recipe) {
  const previous = loadLatest();
  if (previous.error) throw Error(previous.error);
  const notes = recipe(previous.notes);
  const next = persist({ ...previous, notes });
  past = [...past.slice(-19), previous]; future = []; return next;
}
export function saveNote(draft, original = null) {
  return change(notes => {
    const existing = original && notes.find(note => note.id === original.id);
    if (original && (!existing || ['title', 'text', 'parentId'].some(key => existing[key] !== original[key]))) throw Error('This note changed elsewhere. Your draft is still open; copy it or reopen the current note before saving.');
    const item = existing ? { ...existing, title: draft.title, text: draft.text, parentId: draft.parentId } : {
      id: createMessageId(), title: draft.title, text: draft.text, parentId: draft.parentId || null,
      x: 32 + (notes.filter(note => !note.parentId).length % 16) * 360,
      y: 32 + Math.floor(notes.filter(note => !note.parentId).length / 16) * 340, expanded: true,
    };
    const result = existing ? notes.map(note => note.id === existing.id ? item : note) : [...notes, item];
    return result.map(note => note.id === item.parentId ? { ...note, expanded: true } : note);
  });
}
export function toggleNote(id) { return change(notes => notes.map(note => note.id === id ? { ...note, expanded: !note.expanded } : note)); }
export function moveNote(id, x, y) {
  return change(notes => notes.map(note => note.id === id ? { ...note, x: Math.round(Math.max(0, Math.min(6000, x))), y: Math.round(Math.max(0, Math.min(4200, y))) } : note));
}
export function deleteNote(id) {
  return change(notes => {
    const item = notes.find(note => note.id === id); if (!item) throw Error('This note is no longer on the board.');
    return notes.filter(note => note.id !== id).map(note => note.parentId === id ? { ...note, parentId: item.parentId, x: Math.min(6000, item.x + 24), y: Math.min(4200, item.y + 24) } : note);
  });
}
export function importBoard(value) {
  const incoming = validateBoard(value);
  const ids = new Map(incoming.notes.map(note => [note.id, createMessageId()]));
  return change(notes => [...notes, ...incoming.notes.map(note => ({ ...note, id: ids.get(note.id), parentId: note.parentId === null ? null : ids.get(note.parentId) }))]);
}
export function undoBoard() {
  loadLatest(); if (!past.length) return;
  const previous = current; persist(past.at(-1)); past.pop(); future.push(previous);
}
export function redoBoard() {
  loadLatest(); if (!future.length) return;
  const previous = current; persist(future.at(-1)); future.pop(); past.push(previous);
}
export function exportBoard() {
  const board = loadLatest(); if (board.error) throw Error(board.error);
  return JSON.stringify(validateBoard(board), null, 2);
}
export function exportSavedBoard() { return localStorage.getItem(ACTIONS_KEY) || JSON.stringify(empty(), null, 2); }
export function descendantIds(notes, id) {
  const ids = new Set([id]); let changed = true;
  while (changed) { changed = false; for (const note of notes) if (ids.has(note.parentId) && !ids.has(note.id)) { ids.add(note.id); changed = true; } }
  return ids;
}
