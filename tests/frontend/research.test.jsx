import { afterEach, expect, it, vi } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { researchDefaults, researchReply, researchRequest, runChatResearch } from '../../src/research';
import { ResearchActivity, ResearchReceipt, ResearchSettings } from '../../src/components/ResearchControls';
import ChatResearch from '../../src/components/ChatResearch';

afterEach(() => vi.useRealTimers());
const id = 'a'.repeat(32);
const run = { id, harness_id: 'research', status: 'running', phase: 'Waiting for you',
  progress: { round: 2, searches: 3, pages: 2 },
  activity: [{ at: 123, stage: 'Reading', detail: '<img onerror="bad()">', round: 1 }],
  pending: { kind: 'page', id: 'b'.repeat(32), value: 'https://example.org/query' } };

it('shares explicit permissions and sends only the current task', () => {
  const draft = { ...researchDefaults, sites: 'EXAMPLE.org, example.org\nrecords.org', urls: ' https://example.org/\n',
    pages: 'ask', files: 'off', searches: 'off', followLinks: false, selected: 'private', chat: 'other conversation' };
  const body = researchRequest('  Verify a claim ', 'text-model', draft);
  expect(body).toEqual({ harness_id: 'research', goal: 'Verify a claim', model: 'text-model', urls: ['https://example.org/'],
    max_pages: 4, policy: { searches: 'off', pages: 'ask', files: 'off', follow_links: false,
      allowed_hosts: ['example.org', 'records.org'], max_rounds: 3, minutes: 15 } });
  expect(() => researchRequest('test', 'model', { ...draft, urls: '' })).toThrow('starting URL');
  expect(() => researchRequest('test', 'model', { ...draft, sites: '*.org' })).toThrow('exact hostnames');
  expect(renderToStaticMarkup(<ResearchSettings draft={draft} update={() => {}}/>)).not.toContain('Search provider settings');
  const html = renderToStaticMarkup(<ChatResearch paneId="secondary" initialGoal="Find a manual" model="small"/>);
  expect(html).toContain('Start research');
  expect(html).toContain('Find a manual');
  expect(html).toContain('Ask each time');
});

it('renders untrusted activity as text, distinguishes clarification from permission, and removes actions after Stop', () => {
  const live = renderToStaticMarkup(<ResearchActivity run={run} onStop={() => {}}/>);
  expect(live).toContain('Stop research');
  expect(live).toContain('Allow once');
  expect(live).toContain('Round 2');
  expect(live).not.toContain('<img');
  const question = renderToStaticMarkup(<ResearchActivity run={{...run, pending: { kind: 'clarify', value: 'Which version?' }}}/>);
  expect(question).toContain('Continue research');
  expect(question).not.toContain('Allow once');
  const closed = renderToStaticMarkup(<ResearchActivity run={{...run, status: 'cancelled'}}/>);
  expect(closed).toContain('Research activity');
  expect(closed).not.toContain('Allow once');
  expect(researchReply({ ...run, status: 'cancelled' }).content).toBe('Research stopped.');
});

it('stores citations and activity without page bodies, credentials or executable links', () => {
  const { content, research } = researchReply({ ...run, status: 'needs_review',
    result: { answer: [{ text: 'It works.', citations: ['S1'] }], failures: [{ reason: 'retrieval_failed' }],
      sources: [{ id: 'S1', title: 'Check', url: 'javascript:alert(1)', text: 'secret body', etag: 'secret etag' }],
      files: [{ key: 'c'.repeat(64), url: 'https://example.org/manual.pdf' }] } });
  expect(content).toContain('It works. [S1]');
  expect(content).toContain('partial');
  expect(JSON.stringify(research)).not.toContain('secret');
  expect(research).not.toHaveProperty('pending');
  const html = renderToStaticMarkup(<ResearchReceipt research={research}/>);
  expect(html).not.toContain('href="javascript:');
  expect(html).toContain('Review download');
});

it('can stop while the POST is outstanding without losing the server task ID', async () => {
  const abort = new AbortController();
  const stopped = { ...run, status: 'cancelled' };
  let resolve;
  const request = vi.fn().mockImplementationOnce(() => new Promise(r => { resolve = r; })).mockResolvedValueOnce(stopped);
  const pending = runChatResearch({}, abort.signal, vi.fn(), request);
  abort.abort();
  resolve(run);
  expect(await pending).toBe(stopped);
  expect(request).toHaveBeenCalledTimes(2);
  expect(request.mock.calls[1][0]).toBe('/coordinator/runs/' + id + '/stop');
});

it('recovers a transient read failure without submitting another task', async () => {
  vi.useFakeTimers();
  const finished = { ...run, status: 'completed' };
  const request = vi.fn().mockResolvedValueOnce(run).mockRejectedValueOnce(Error('network')).mockResolvedValueOnce(finished);
  const promise = runChatResearch({}, new AbortController().signal, vi.fn(), request);
  await vi.advanceTimersByTimeAsync(1600);
  expect(await promise).toBe(finished);
  expect(request.mock.calls.filter(([path]) => path === '/coordinator/runs')).toHaveLength(1);
});
