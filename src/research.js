import { activeCoordinatorRun, coordinatorRequest } from './coordinator';

export const researchDefaults = {
  urls: '', maxPages: 4, rounds: 3, minutes: 15, searches: 'auto', pages: 'auto',
  followLinks: true, sites: '', files: 'review',
};

export function researchRequest(goal, model, draft) {
  const urls = draft.urls.trim().split(/\s+/).filter(Boolean);
  const hosts = [...new Set(draft.sites.toLowerCase().split(/[,\s]+/).filter(Boolean))];
  if (!model) throw Error('Choose a local text model first.');
  if (goal.trim().length < 3 || goal.trim().length > 2000) throw Error('Use a research question of 3 to 2,000 characters.');
  if (urls.length > draft.maxPages) throw Error('Remove a URL or increase the page budget.');
  if (!urls.length && draft.searches === 'off') throw Error('Add a starting URL or enable provider searches.');
  if (hosts.length > 20 || hosts.some(host => /[\/:@?#*]/.test(host))) throw Error('Use up to 20 exact hostnames without paths or wildcards.');
  return {
    harness_id: 'research', goal: goal.trim(), model, urls, max_pages: draft.maxPages,
    policy: { searches: draft.searches, pages: draft.pages, follow_links: draft.followLinks,
      allowed_hosts: hosts, files: draft.files, max_rounds: draft.rounds, minutes: draft.minutes },
  };
}

export function researchReply(run) {
  const result = run.result || {};
  const parts = (result.answer || []).map(part => part.text + ' ' + part.citations.map(id => '[' + id + ']').join(' '));
  if (run.status === 'cancelled') parts.push('Research stopped.');
  else if (run.status === 'failed' || run.status === 'interrupted') parts.push(run.error || run.phase);
  else if (!parts.length) parts.push('File links are available for review. No page text supported a cited answer.');
  if (result.failures?.length) parts.push('Coverage was partial. See the research activity for details.');
  return {
    content: parts.join('\n\n'),
    research: { id: run.id, activity: run.activity || [], progress: run.progress, status: run.status,
      sources: (result.sources || []).map(({ id, url, title, retrieved_at, published_at }) => ({ id, url, title, retrieved_at, published_at })),
      files: result.files || [], clarification: result.clarification },
  };
}

function waitForPoll(signal) {
  return new Promise(resolve => {
    const done = () => { clearTimeout(timer); signal.removeEventListener('abort', done); resolve(); };
    const timer = setTimeout(done, 750);
    signal.addEventListener('abort', done, { once: true });
  });
}

// A submitted run belongs to Coordinator even if the pane changes. Resolve the
// start request before stopping so cancellation during POST cannot orphan a run.
export async function runChatResearch(body, signal, observe, request = coordinatorRequest) {
  if (signal.aborted) throw new DOMException('Stopped', 'AbortError');
  let run = await request('/coordinator/runs', body, AbortSignal.timeout(30000));
  const path = '/coordinator/runs/' + run.id;
  let errors = 0;
  while (activeCoordinatorRun(run)) {
    observe(run);
    if (!signal.aborted) await waitForPoll(signal);
    if (signal.aborted) {
      try { return await request(path + '/stop', {}, AbortSignal.timeout(30000)); }
      catch { throw Error('Stop could not be confirmed. Check the saved task in Coordinator.'); }
    }
    try {
      const value = await request(path, undefined, AbortSignal.any([signal, AbortSignal.timeout(10000)]));
      if (value.id !== run.id || value.harness_id !== 'research') throw Error('Unexpected research task.');
      run = value;
      errors = 0;
    } catch {
      if (!signal.aborted && ++errors >= 3) throw Error('Lost contact with the research task. Check its progress in Coordinator.');
    }
  }
  return run;
}
