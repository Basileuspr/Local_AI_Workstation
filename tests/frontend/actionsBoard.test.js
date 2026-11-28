import { beforeEach, describe, expect, it, vi } from 'vitest';

describe('Actions board persistence and nesting', () => {
  let board, values, storage;
  beforeEach(async () => {
    vi.resetModules(); values = new Map();
    storage = { getItem: key => values.get(key) ?? null, setItem: (key, value) => values.set(key, value) };
    vi.stubGlobal('localStorage', storage); board = await import('../../src/actionsBoard');
  });
  const draft = (title, parentId = null) => ({ title, text: 'A routine to remember.', parentId });
  function add(title, parentId = null) { board.saveNote(draft(title, parentId)); return board.getBoard().notes.at(-1); }
  it('saves nested notes, moves the parent, lifts children on deletion and undoes it', () => {
    const root = add('Routine'), child = add('Steps', root.id), grandchild = add('Details', child.id);
    board.moveNote(root.id, 120, 300);
    expect(board.getBoard().notes.find(note => note.id === root.id).x).toBe(120);
    board.deleteNote(child.id);
    expect(board.getBoard().notes.find(note => note.id === grandchild.id).parentId).toBe(root.id);
    board.undoBoard(); expect(board.getBoard().notes).toHaveLength(3);
    board.redoBoard(); expect(board.getBoard().notes).toHaveLength(2);
    expect(board.parseBoard(values.get(board.ACTIONS_KEY)).notes).toHaveLength(2);
  });
  it('rejects cycles, orphaned notes, excessive depth and duplicate IDs atomically', () => {
    const root = add('Root'); let last = root;
    for (let i = 0; i < 8; i++) last = add(`Child ${i}`, last.id);
    expect(() => add('Too deep', last.id)).toThrow('eight');
    expect(() => board.saveNote({ ...draft('Root'), parentId: last.id }, root)).toThrow('itself');
    expect(() => add('Missing', 'absent')).toThrow('missing');
    const exported = JSON.parse(board.exportBoard()); exported.notes.push(exported.notes[0]);
    expect(() => board.importBoard(exported)).toThrow('duplicate');
    expect(board.getBoard().notes).toHaveLength(9);
  });
  it('preserves state and undo history on a failed storage write', () => {
    const root = add('Original'); const saved = board.exportBoard();
    storage.setItem = () => { throw Error('Disk full'); };
    expect(() => board.saveNote(draft('Changed'), root)).toThrow('Disk full');
    expect(board.exportBoard()).toBe(saved);
    storage.setItem = (key, value) => values.set(key, value);
    board.undoBoard(); expect(board.getBoard().notes).toHaveLength(0);
  });
  it('does not overwrite damaged or newer saved data', async () => {
    const raw = '{damaged'; values.set(board.ACTIONS_KEY, raw);
    expect(board.getBoard().error).toContain('JSON');
    expect(() => add('Replacement')).toThrow();
    expect(board.exportSavedBoard()).toBe(raw);
    values.set(board.ACTIONS_KEY, JSON.stringify({ format: 'law-actions-board', version: 99, notes: [] }));
    board.reloadBoard(); expect(board.getBoard().error).toContain('supported');
    expect(() => add('Replacement')).toThrow();
    expect(JSON.parse(board.exportSavedBoard()).version).toBe(99);
  });
  it('preserves concurrent changes, rejects stale text, and permits layout-only changes while editing', () => {
    const root = add('Original'); board.moveNote(root.id, 200, 240);
    board.saveNote(draft('Edited'), root);
    expect(board.getBoard().notes[0].x).toBe(200);
    const original = board.getBoard().notes[0], external = JSON.parse(board.exportBoard());
    external.notes[0].text = 'Edited by another window'; external.revision = 'external';
    values.set(board.ACTIONS_KEY, JSON.stringify(external));
    expect(() => board.saveNote(draft('Stale'), original)).toThrow('changed elsewhere');
    expect(board.getBoard().notes[0].text).toBe('Edited by another window');
    board.undoBoard(); expect(board.getBoard().notes[0].text).toBe('Edited by another window');
  });
  it('imports a copy with new IDs without changing existing notes or running embedded text', () => {
    const root = add('<script>do not execute</script>'), child = add('Nested', root.id);
    const original = JSON.parse(board.exportBoard()); board.importBoard(original);
    const notes = board.getBoard().notes;
    expect(notes).toHaveLength(4); expect(new Set(notes.map(note => note.id)).size).toBe(4);
    expect(notes.slice(0, 2)).toEqual([root, child]);
    expect(notes[3].parentId).toBe(notes[2].id);
    expect(notes[2].title).toBe(root.title);
  });
  it('supports the advertised top-level count and bounds edge deletion positions', () => {
    for (let i = 0; i < 199; i++) add(`Note ${i}`);
    const root = board.getBoard().notes[0]; const child = add('Child', root.id);
    expect(() => add('Too many')).toThrow('200');
    board.moveNote(root.id, 10000, 10000); board.deleteNote(root.id);
    const lifted = board.getBoard().notes.find(note => note.id === child.id);
    expect(lifted.x).toBe(6000); expect(lifted.y).toBe(4200);
  });
  it('rejects nonfinite coordinates and overlarge note text or imported JSON', () => {
    add('First'); const saved = JSON.parse(board.exportBoard());
    saved.notes[0].x = Infinity; expect(() => board.validateBoard(saved)).toThrow('position');
    expect(() => board.saveNote({ ...draft('Large'), text: 'x'.repeat(100001) })).toThrow('100,000');
    expect(() => board.parseBoard(' '.repeat(2000001))).toThrow('too large');
  });
});
