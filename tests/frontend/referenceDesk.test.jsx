import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { parseHTML } from 'linkedom';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import ReferenceDesk from '../../src/components/ReferenceDesk';
import * as api from '../../src/api';
import { confirmAction } from '../../src/confirmAction';

vi.mock('../../src/api', () => ({
  getReferenceDesk: vi.fn(), createReferenceEntry: vi.fn(), updateReferenceEntry: vi.fn(),
  deleteReferenceEntry: vi.fn(), setReferenceDeskEnabled: vi.fn(), previewReferenceRequest: vi.fn(),
}));
vi.mock('../../src/confirmAction', () => ({ confirmAction: vi.fn() }));
const entry = {
  id: 'test', revision: 4, title: 'Map exports', scope: 'Atlas', kind: 'resource',
  body: 'Preserve vector graphics.', source: 'Map guide', tags: 'vector export, SVG', approved: true,
};
const line = 'ASK resource | General | file formats';
let root;
const find = selector => document.querySelector(selector);
const button = text => [...document.querySelectorAll('button')].find(node => node.textContent === text);
const render = (active = true) => act(async () => root.render(<ReferenceDesk active={active} />));
const click = text => act(async () => button(text).click());
const submit = () => act(async () => find('form').dispatchEvent(new window.Event('submit', { bubbles: true, cancelable: true })));
function change(node, value) {
  // linkedom lacks the native browser value tracker for controlled React inputs.
  const props = node[Object.keys(node).find(key => key.startsWith('__reactProps$'))];
  return act(async () => props.onChange({ target: { value, checked: value } }));
}
beforeEach(() => {
  vi.resetAllMocks();
  const dom = parseHTML('<html><body><main></main></body></html>');
  vi.stubGlobal('window', dom.window);
  vi.stubGlobal('document', dom.document);
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  vi.stubGlobal('requestAnimationFrame', fn => queueMicrotask(fn));
  vi.stubGlobal('navigator', { clipboard: { writeText: vi.fn() } });
  root = createRoot(find('main'));
  api.getReferenceDesk.mockResolvedValue({ entries: [], enabled: false });
  api.setReferenceDeskEnabled.mockImplementation(async enabled => ({ enabled }));
  api.createReferenceEntry.mockImplementation(async fields => ({ entry: { ...fields, id: 'new', revision: 1 } }));
  api.updateReferenceEntry.mockImplementation(async (id, fields) => ({ entry: { ...fields, id, revision: fields.revision + 1 } }));
  api.deleteReferenceEntry.mockResolvedValue({ deleted: true });
  confirmAction.mockResolvedValue(true);
});
afterEach(async () => { await act(async () => root.unmount()); vi.unstubAllGlobals(); });

it('waits for a visit and a deliberate preview, even when Chat access is off', async () => {
  await render(false);
  expect(api.getReferenceDesk).not.toHaveBeenCalled();
  await render();
  expect(api.getReferenceDesk).toHaveBeenCalledOnce();
  expect(find('[role=switch]').getAttribute('aria-checked')).toBe('false');
  expect(api.previewReferenceRequest).not.toHaveBeenCalled();
  api.previewReferenceRequest.mockResolvedValue({ reply: '<b>Match</b>', count: 1 });
  await submit();
  expect(api.previewReferenceRequest).toHaveBeenCalledWith(line);
  expect(find('pre').textContent).toBe('<b>Match</b>');
  expect(find('pre b')).toBeNull();
  expect(find('[role=status]').textContent).toContain('12 / 1,200');
  await click('Copy chat prompt');
  const prompt = navigator.clipboard.writeText.mock.calls[0][0];
  expect(prompt).toMatch(/resource.*file formats.*General/);
  expect(prompt).not.toMatch(/ASK|Match/);
  expect(api.setReferenceDeskEnabled).not.toHaveBeenCalled();
  await click('Chat access · Off');
  expect(api.setReferenceDeskEnabled).toHaveBeenCalledWith(true);
  expect(find('[role=switch]').getAttribute('aria-checked')).toBe('true');
  await click('Chat access · On');
  expect(api.setReferenceDeskEnabled).toHaveBeenCalledWith(false);
});

it('keeps examples unsaved and private, requiring a confirmed edit to approve one', async () => {
  await render();
  await click('Try an example');
  expect(api.createReferenceEntry).not.toHaveBeenCalled();
  expect(find('input[type=checkbox]').checked).toBe(false);
  await submit();
  expect(api.createReferenceEntry).toHaveBeenCalledWith(expect.objectContaining({ approved: false, kind: 'resource' }));
  expect(button('Use in preview')).toBeUndefined();
  await click('Edit');
  await change(find('input[type=checkbox]'), true);
  confirmAction.mockResolvedValueOnce(false);
  await submit();
  expect(api.updateReferenceEntry).not.toHaveBeenCalled();
  await submit();
  expect(api.updateReferenceEntry).toHaveBeenCalledWith('new', expect.objectContaining({ approved: true, revision: 1 }));
  expect(api.updateReferenceEntry.mock.calls[0][1]).not.toHaveProperty('id');
  expect(find('code').textContent).toBe(line);
  expect(api.previewReferenceRequest).not.toHaveBeenCalled();
  await click('Edit');
  confirmAction.mockResolvedValueOnce(false);
  await click('Delete entry');
  expect(api.deleteReferenceEntry).not.toHaveBeenCalled();
  await click('Delete entry');
  expect(api.deleteReferenceEntry).toHaveBeenCalledWith('new', 2);
  expect(find('article')).toBeNull();
});

it('keeps the built-in Workstation guides separate from the saved collection', async () => {
  await render();
  expect(find('.rd-starters').querySelectorAll('button')).toHaveLength(5);
  const starter = [...document.querySelectorAll('.rd-starters button')].find(node => node.querySelector('span').textContent === 'Research from specific sources');
  await act(async () => starter.click());
  expect(find('input[type=checkbox]').checked).toBe(false);
  expect(api.createReferenceEntry).not.toHaveBeenCalled();
  expect(api.previewReferenceRequest).not.toHaveBeenCalled();
  await submit();
  expect(api.createReferenceEntry).toHaveBeenCalledWith(expect.objectContaining({
    approved: false, kind: 'procedure', body: expect.stringContaining('Send search queries'),
  }));
});

it('preserves edits through navigation, revision conflicts and cancelled discards', async () => {
  api.getReferenceDesk.mockResolvedValue({ entries: [entry], enabled: true });
  await render();
  await click('Edit');
  await change(find('textarea'), 'Revised text');
  await render(false);
  await render(true);
  api.updateReferenceEntry.mockRejectedValue(new Error('Changed elsewhere'));
  await submit();
  expect(api.updateReferenceEntry).toHaveBeenCalledWith(entry.id, expect.objectContaining({ revision: 4, body: 'Revised text' }));
  expect(find('[role=alert]').textContent).toContain('Changed elsewhere');
  confirmAction.mockResolvedValueOnce(false);
  await click('New entry');
  expect(find('textarea').value).toBe('Revised text');
  await click('Cancel');
  expect(find('textarea')).toBeNull();
  expect(find('article').textContent).toContain(entry.body);
});

it('combines owner filters and builds a scoped request from a selected approved entry', async () => {
  api.getReferenceDesk.mockResolvedValue({ enabled: false, entries: [
    entry, { ...entry, id: '2', approved: false }, { ...entry, id: '3', kind: 'decision' },
    { ...entry, id: '4', scope: 'General' }, { ...entry, id: '5', source: 'Other' },
  ] });
  await render();
  const [type, scope, status] = document.querySelectorAll('.rd-filters select');
  await change(type, 'resource'); await change(scope, 'Atlas'); await change(status, 'approved');
  await change(find('input[type=search]'), 'guide vector');
  expect(document.querySelectorAll('article')).toHaveLength(1);
  await click('Use in preview');
  expect(find('code').textContent).toBe('ASK resource | Atlas | vector export');
  expect(api.previewReferenceRequest).not.toHaveBeenCalled();
  api.previewReferenceRequest.mockRejectedValue(new Error('Invalid keywords'));
  await submit();
  expect(find('[role=alert]').textContent).toContain('Invalid keywords');
  await click('Clear filters');
  expect(document.querySelectorAll('article')).toHaveLength(5);
});
