import { useEffect, useRef, useState } from 'react';
import { apiUrl } from '../api';
import { activeCoordinatorRun, coordinatorRequest, sourceUrl } from '../coordinator';
import { confirmAction } from '../confirmAction';
import { downloadBlob } from '../downloadBlob';
import { webSystem } from '../webSystem';
import SearchProviderSettings, { providerName } from './SearchProviderSettings';
import './ResearchControls.css';

export function ResearchSettings({ draft, update, disabled, active }) {
  const [provider, setProvider] = useState(null), [error, setError] = useState('');
  useEffect(() => {
    if (!active) return;
    let alive = true;
    webSystem('/search').then(value => {
      if (alive) { setProvider(value); setError(''); }
    }, failure => { if (alive) setError(failure.message); });
    return () => { alive = false; };
  }, [active]);
  function budget(key, label, values) {
    return <label>{label}<select value={draft[key]} onChange={e => update({ [key]: Number(e.target.value) })}>
      {values.map(n => <option key={n} value={n}>{n}</option>)}
    </select></label>;
  }
  return <fieldset disabled={disabled} className="research-settings">
    <legend>Research limits</legend>
    <div className="research-budgets">
      {budget('rounds', 'Rounds', [1, 2, 3, 4, 5])}
      {budget('maxPages', 'Maximum pages', [1, 2, 3, 4, 5, 6])}
      {budget('minutes', 'Minutes', [1, 5, 10, 15, 20, 30])}
    </div>
    <p className="research-note">Up to two queries per round. Time includes waiting for your decisions.</p>
    <h4>Permissions</h4>
    <div className="research-access">
      <label>Send search queries<select value={draft.searches} onChange={e => update({ searches: e.target.value })}>
        <option value="auto">Automatically</option><option value="ask">Ask each time</option><option value="off">Never</option>
      </select></label>
      <label>Read public pages<select value={draft.pages} onChange={e => update({ pages: e.target.value })}>
        <option value="auto">Automatically</option><option value="ask">Ask each time</option>
      </select></label>
    </div>
    {draft.searches !== 'off' && <>
      <p className="research-note">Queries go to {provider ? providerName(provider.provider) : 'the configured search provider'}.
        {provider?.provider === 'wikipedia' && ' Choose Brave or SearXNG for general web results.'}
        {provider?.provider === 'local_searxng' && ' It forwards queries to external search engines.'}
        {provider?.provider === 'brave' && !provider.key_configured && ' Add a Brave key before searching.'}</p>
      {error && <p role="alert">{error}</p>}
      <SearchProviderSettings config={provider} onSaved={setProvider} disabled={disabled}/>
    </>}
    <label>Allowed sites for pages and files<input value={draft.sites} placeholder="All public sites" maxLength={5100}
      onChange={e => update({ sites: e.target.value })}/></label>
    <p className="research-note">Optional exact hostnames, separated by commas. This filter does not restrict the search provider.</p>
    <label>Starting URLs {draft.searches === 'off' ? '(required)' : '(optional)'}<textarea rows={2} maxLength={12006}
      value={draft.urls} placeholder="One public address per line" onChange={e => update({ urls: e.target.value })}/></label>
    <label className="research-check"><input type="checkbox" checked={draft.followLinks} onChange={e => update({ followLinks: e.target.checked })}/>Follow relevant links on permitted sites</label>
    <label className="research-check"><input type="checkbox" checked={draft.files === 'review'} onChange={e => update({ files: e.target.checked ? 'review' : 'off' })}/>Offer file links for individual download approval</label>
    <p className="research-note">Coordinator saves this task, its activity and captured sources locally. Knowledge saves are separate.</p>
  </fieldset>;
}

function Decision({ id, pending }) {
  const [reply, setReply] = useState(''), [sent, setSent] = useState(false), [error, setError] = useState('');
  const lock = useRef(false);
  async function decide(approved) {
    if (lock.current) return;
    lock.current = true;
    setSent(true); setError('');
    try {
      await coordinatorRequest('/coordinator/runs/' + id + '/decision',
        { token: pending.id, approved, reply: approved ? reply.trim() : '' }, AbortSignal.timeout(15000));
    } catch (failure) { lock.current = false; setSent(false); setError(failure.message); }
  }
  const clarify = pending.kind === 'clarify';
  return <div className="research-decision">
    <strong>{clarify ? 'Clarification requested' : pending.kind === 'search' ? 'Send this query?' : 'Read this page?'}</strong>
    <p dir="auto">{pending.value}</p>
    {clarify && <label>Reply for this task only. It may inform public queries.<textarea rows={2} maxLength={500} disabled={sent}
      value={reply} onChange={e => setReply(e.target.value)}/></label>}
    <div className="research-buttons">
      <button type="button" disabled={sent || (clarify && !reply.trim())} onClick={() => decide(true)}>{clarify ? 'Continue research' : 'Allow once'}</button>
      <button type="button" disabled={sent} onClick={() => decide(false)}>{clarify ? 'Use existing evidence' : 'Skip'}</button>
    </div>
    {error && <p role="alert">{error}</p>}
  </div>;
}

export function ResearchActivity({ run, onStop, busy = false }) {
  const running = activeCoordinatorRun(run);
  const entries = Array.isArray(run.activity) ? run.activity : [];
  const latest = entries.at(-1), progress = run.progress;
  if (!running && !entries.length) return null;
  return <section className="research-activity" aria-label="Research progress">
    <div className="research-status">
      <div role="status"><strong>{running ? run.phase : 'Research ' + run.status.replaceAll('_', ' ')}</strong>
        {progress && <small>Round {progress.round} · {progress.searches} {progress.searches === 1 ? 'search' : 'searches'} · {progress.pages} {progress.pages === 1 ? 'page' : 'pages'}
          {running && progress.deadline ? ' · Ends by ' + new Date(progress.deadline * 1000).toLocaleTimeString() : ''}</small>}</div>
      {running && onStop && <button type="button" disabled={busy} onClick={onStop}>Stop research</button>}
    </div>
    {running && run.pending && <Decision key={run.pending.id} id={run.id} pending={run.pending}/>}
    {running && !run.pending && latest && <div className="research-latest" title={latest.detail}>{latest.detail}</div>}
    {!!entries.length && <details><summary>Research activity ({entries.length})</summary>
      <ol>{[...entries].reverse().map((item, i) => <li key={entries.length - i}>
        <small>{new Date(item.at * 1000).toLocaleTimeString()} · {item.round ? 'Round ' + item.round : 'Setup'}</small>
        <strong>{item.stage}</strong><span>{item.detail}</span></li>)}</ol>
    </details>}
  </section>;
}

export function ResearchFiles({ id, files }) {
  const controller = useRef(null);
  const [busy, setBusy] = useState(false), [message, setMessage] = useState('');
  useEffect(() => () => controller.current?.abort(), []);
  if (!Array.isArray(files) || !files.length || !/^[a-f0-9]{32}$/.test(id)) return null;
  async function retrieve(item) {
    if (controller.current || !sourceUrl(item.url)) return;
    const request = new AbortController();
    controller.current = request;
    setBusy(true); setMessage('');
    try {
      const confirmed = await confirmAction('Download this file only if you trust the source and have permission to use it. The app will not open or extract it.\n\n' + item.url);
      if (!confirmed || request.signal.aborted) return;
      const response = await fetch(apiUrl('/coordinator/runs/' + id + '/download'), {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ confirmed: true, key: item.key, expected_url: item.url }), signal: request.signal,
      });
      if (!response.ok) throw Error((await response.json()).detail || 'File retrieval failed.');
      const blob = await response.blob();
      if (request.signal.aborted) return;
      const extension = decodeURIComponent(new URL(item.url).pathname).match(/\.(pdf|zip|swf|json|csv)$/i)?.[1];
      if (!extension) throw Error('Unsupported file type.');
      downloadBlob(blob, 'research-' + item.key.slice(0, 10) + '.' + extension.toLowerCase());
      setMessage('Sent to the download manager.');
    } catch (failure) { setMessage(request.signal.aborted ? 'Download stopped.' : failure.message); }
    finally { controller.current = null; setBusy(false); }
  }
  return <details className="research-files"><summary>Review file links ({files.length})</summary>
    <p>Unverified files · 20 MiB maximum each. No automatic downloads.</p>
    {busy && <button type="button" onClick={() => controller.current?.abort()}>Stop download</button>}
    {message && <p role="status">{message}</p>}
    {files.map(item => <div key={item.key}><p>{item.source} · {item.url}</p>
      <button type="button" disabled={busy} aria-label={'Review download from ' + item.url} onClick={() => retrieve(item)}>Review download</button></div>)}
  </details>;
}

export function ResearchReceipt({ research }) {
  return <div className="research-receipt">
    {research.clarification && <p>Clarification · {research.clarification}</p>}
    {Array.isArray(research.sources) && research.sources.map(source => <div className="research-reference" key={source.id}>
      <a href={sourceUrl(source.url)} target="_blank" rel="noreferrer">[{source.id}] {source.title || source.url}</a>
      <small>{source.url} · {new Date(source.retrieved_at * 1000).toLocaleString()}</small>
    </div>)}
    <ResearchFiles key={research.id} id={research.id} files={research.files}/>
    <ResearchActivity run={research}/>
  </div>;
}
