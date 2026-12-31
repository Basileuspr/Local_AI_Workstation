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
  previewReferenceDiscovery: vi.fn(),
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
  expect(api.previewReferenceDiscovery).not.toHaveBeenCalled();
  await click('Manual ASK');
  expect(find('.rd-preview').textContent).toContain('works without embeddings');
  api.previewReferenceRequest.mockResolvedValue({ reply: '<b>Match</b>', count: 1 });
  await submit();
  expect(api.previewReferenceRequest).toHaveBeenCalledWith(line);
  expect(api.previewReferenceDiscovery).not.toHaveBeenCalled();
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
  expect(find('[name=discoverable]').checked).toBe(true);
  expect(find('[name=when_to_use]').getAttribute('maxLength')).toBe('240');
  await submit();
  expect(api.createReferenceEntry).toHaveBeenCalledWith(expect.objectContaining({ approved: false, kind: 'resource' }));
  expect(button('Use in preview')).toBeUndefined();
  await click('Edit');
  await change(find('input[type=checkbox]'), true);
  confirmAction.mockResolvedValueOnce(false);
  await submit();
  expect(api.updateReferenceEntry).not.toHaveBeenCalled();
  await submit();
  expect(api.updateReferenceEntry).toHaveBeenCalledWith('new', expect.objectContaining({ approved: true, discoverable: true, revision: 1 }));
  expect(api.updateReferenceEntry.mock.calls[0][1]).not.toHaveProperty('id');
  expect(find('.rd-discovery')).not.toBeNull();
  await click('Manual ASK');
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
    discoverable: true, when_to_use: expect.stringContaining('Restricting research'),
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
  expect(find('.rd-editor')).toBeNull();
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

it('previews only suggestion labels and copies the natural question without commands or answers', async () => {
  const question = 'Which export format preserves vectors in a map?';
  const suggested = { ...entry, discoverable: true, when_to_use: 'Choosing vector export settings.' };
  api.getReferenceDesk.mockResolvedValue({ enabled: false, entries: [suggested] });
  api.previewReferenceDiscovery.mockResolvedValue({
    matching: 'hybrid',
    suggestions: [
      { ...suggested, code: 'R1', match: 'both' },
      { code: 'R2', title: 'Printing maps', scope: 'Atlas', kind: 'procedure', when_to_use: '', match: 'meaning' },
    ], characters: 192,
  });
  await render();
  expect(find('.rd-discovery textarea').getAttribute('maxLength')).toBe('2000');
  expect(find('.rd-discovery').textContent).toContain('local embedding model');
  expect(find('.rd-discovery').textContent).toContain('No chat model runs');
  await change(find('.rd-discovery textarea'), question);
  expect(api.previewReferenceDiscovery).not.toHaveBeenCalled();
  await submit();
  expect(api.previewReferenceDiscovery).toHaveBeenCalledWith(question);
  const text = find('.rd-suggestions').textContent;
  expect(find('.rd-method').textContent).toContain('Checked keywords and meaning');
  expect([...document.querySelectorAll('.rd-match')].map(node => node.textContent)).toEqual(['Keywords and meaning', 'Meaning match']);
  for (const visible of ['2 suggested', '192 characters', 'Map exports', 'Choosing vector export settings.', 'Resource · Atlas', 'REQUEST R1, R2']) expect(text).toContain(visible);
  for (const hidden of [entry.body, entry.source, entry.tags]) expect(text).not.toContain(hidden);
  await click('Copy question');
  expect(navigator.clipboard.writeText).toHaveBeenCalledWith(question);
  expect(api.setReferenceDeskEnabled).not.toHaveBeenCalled();
  expect(api.previewReferenceRequest).not.toHaveBeenCalled();
  await change(find('.rd-discovery textarea'), '   ');
  expect(find('.rd-suggestions')).toBeNull();
  expect(button('Preview suggestions').disabled).toBe(true);
  await submit();
  expect(api.previewReferenceDiscovery).toHaveBeenCalledOnce();
});

it('announces the pending preview and explains keyword fallback without changing Chat access', async () => {
  let finish;
  api.previewReferenceDiscovery.mockReturnValueOnce(new Promise(resolve => { finish = resolve; }));
  await render();
  await submit();
  expect(find('.rd-discovery form').getAttribute('aria-busy')).toBe('true');
  expect(find('.rd-discovery [role=status]').textContent).toContain('Checking approved entries');
  await submit();
  expect(api.previewReferenceDiscovery).toHaveBeenCalledOnce();
  await act(async () => finish({
    matching: 'keywords', characters: 125, suggestions: [{ ...entry, code: 'R1', match: 'keywords' }],
  }));
  expect(find('.rd-discovery form').getAttribute('aria-busy')).toBe('false');
  expect(find('.rd-method').textContent).toMatch(/Keywords only.*unavailable/);
  expect(find('.rd-match').textContent).toBe('Keyword match');
  expect(api.setReferenceDeskEnabled).not.toHaveBeenCalled();
  expect(api.previewReferenceRequest).not.toHaveBeenCalled();
});

it('distinguishes skipped matching from fallback and supports older responses without match reasons', async () => {
  api.previewReferenceDiscovery.mockResolvedValueOnce({ matching: 'skipped', suggestions: [], characters: 0 })
    .mockResolvedValueOnce({ suggestions: [{ ...entry, code: 'R1' }], characters: 150 });
  await render();
  await submit();
  expect(find('.rd-method').textContent).toContain('Skipped meaning search');
  expect(find('.rd-suggestions').textContent).not.toMatch(/unavailable|Keywords only/);
  await submit();
  expect(find('.rd-suggestions').textContent).toContain(entry.title);
  expect(find('.rd-method')).toBeNull();
  expect(find('.rd-match')).toBeNull();
});

it('keeps old references direct-only and lets owners explicitly opt in or out', async () => {
  api.getReferenceDesk.mockResolvedValue({ enabled: true, entries: [entry] });
  await render();
  await click('Edit');
  expect(find('[name=discoverable]').checked).toBe(false);
  expect(find('[name=when_to_use]').value).toBe('');
  await change(find('[name=when_to_use]'), 'Selecting a vector export.');
  await change(find('[name=discoverable]'), true);
  await submit();
  expect(api.updateReferenceEntry).toHaveBeenCalledWith(entry.id, expect.objectContaining({
    when_to_use: 'Selecting a vector export.', discoverable: true, approved: true,
  }));
  api.previewReferenceDiscovery.mockResolvedValueOnce({ suggestions: [], characters: 0 });
  await submit();
  expect(api.previewReferenceDiscovery).toHaveBeenCalledWith(expect.stringMatching(/Atlas.*Map exports/));
  await click('Edit');
  await change(find('[name=discoverable]'), false);
  await submit();
  expect(api.updateReferenceEntry).toHaveBeenLastCalledWith(entry.id, expect.objectContaining({ discoverable: false, approved: true }));
  expect(find('code').textContent).toBe('ASK resource | Atlas | vector export');
  expect(find('article').textContent).toContain('Direct only');
  await click('New entry');
  expect(find('[name=discoverable]').checked).toBe(true);
  expect(find('[name=approved]').checked).toBe(false);
});

it('clears stale suggestions when there are no matches or the check fails', async () => {
  api.previewReferenceDiscovery.mockResolvedValueOnce({ suggestions: [], characters: 0 })
    .mockRejectedValueOnce(new Error('Preview unavailable'));
  await render();
  await submit();
  expect(find('.rd-suggestions').textContent).toContain('No suggestions');
  expect(find('.rd-suggestions samp')).toBeNull();
  await submit();
  expect(find('[role=alert]').textContent).toContain('Preview unavailable');
  expect(find('.rd-suggestions')).toBeNull();
});
