import { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import {
  createReferenceEntry, deleteReferenceEntry, getReferenceDesk,
  previewReferenceDiscovery, previewReferenceRequest, setReferenceDeskEnabled, updateReferenceEntry,
} from '../api.js';
import { confirmAction } from '../confirmAction';
import ScrollToolbar from './ScrollToolbar';
import './ReferenceDesk.css';

const kinds = ['context', 'decision', 'preference', 'resource', 'procedure'];
const blank = {
  kind: 'context', scope: 'General', title: '', body: '', tags: '', source: '',
  when_to_use: '', approved: false, discoverable: true,
};
const exampleQuestion = 'Which image file formats work best for a screenshot with a transparent background?';
const example = {
  ...blank, kind: 'resource', title: 'Image file formats',
  when_to_use: 'Choosing an image file format for screenshots, photos or illustrations.',
  body: 'For image file formats, choose PNG for transparency or sharp interface screenshots, JPEG for photographs and SVG for scalable line art.',
  tags: 'file formats, images, PNG, JPEG, SVG',
};
// Only the owner sees these templates. Each opens as an unsaved private draft.
const starters = [
  example,
  {
    ...blank, kind: 'procedure', title: 'Limit Chat to selected documents', tags: 'selected documents, knowledge, retrieval',
    when_to_use: 'Answering questions from just a few chosen files in Knowledge.',
    body: '1. Add the files in Knowledge and let indexing finish.\n2. Choose selected Knowledge in Chat and pick only the documents for this task.\n3. After the reply, open Response influences to see which excerpts were included.',
    source: 'docs/workspace/KNOWLEDGE_VAULT.md',
  },
  {
    ...blank, kind: 'context', title: 'What fills the context window?', tags: 'context window, model, limits, tokens',
    when_to_use: 'Explaining why a long chat runs out of room or a model loses earlier details.',
    body: 'The context window must fit the current question, instructions, chat history, attachments, retrieved excerpts and space for the reply. Thinking and visible answer tokens share the output allowance.',
    source: 'docs/chat/CHAT_GUIDE.md',
  },
  {
    ...blank, kind: 'resource', title: 'Workstation source map', tags: 'source map, code, repository, architecture',
    when_to_use: 'Finding the source files that handle Chat, model requests or workspace navigation.',
    body: 'The source map traces Chat from the desktop composer through the backend, model request and saved session. It also lists the main files for workspace navigation and tools.',
    source: 'docs/development/SOURCE_NAVIGATION.md',
  },
  {
    ...blank, kind: 'procedure', title: 'Research from specific sources', tags: 'research sources, citations, web, pages',
    when_to_use: 'Restricting research to specific pages without sending search queries.',
    body: '1. Start a Research turn and enter the public page URLs.\n2. Set Send search queries to Never and disable link following.\n3. Check the allowed sources before starting. Review the cited reply and activity log.',
    source: 'docs/chat/CHAT_GUIDE.md',
  },
];
const all = { search: '', kind: '', scope: '', status: '' };
const pageSize = 20;
const label = kind => kind[0].toUpperCase() + kind.slice(1);

function requestFor(entry) {
  const keywords = entry.tags?.split(',')[0].trim() || entry.title;
  return { kind: entry.kind, scope: entry.scope, keywords: keywords.slice(0, 160) };
}

function KindSelect({ value, change, filter = false }) {
  return <label>Type<select value={value} onChange={e => change(e.target.value)}>
    {filter && <option value="">All types</option>}
    {kinds.map(kind => <option key={kind} value={kind}>{label(kind)}</option>)}
  </select></label>;
}

function MatchBadge({ match }) {
  const reason = match === 'both' ? 'Keywords and meaning' :
    match === 'meaning' ? 'Meaning match' : match === 'keywords' ? 'Keyword match' : '';
  return reason && <span className="rd-match">{reason}</span>;
}

function DiscoveryPreview({ question, setQuestion, enabled, blocked }) {
  const [result, setResult] = useState(null);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');
  const [copied, setCopied] = useState(false);
  const prompt = question.trim();
  const invalid = !prompt || question.length > 2000;
  async function preview(event) {
    event.preventDefault();
    if (invalid || pending || blocked) return;
    setPending(true); setResult(null); setError('');
    try { setResult(await previewReferenceDiscovery(prompt)); }
    catch (failure) { setError(failure.message || 'Could not preview suggestions.'); }
    finally { setPending(false); }
  }
  async function copy() {
    try { await navigator.clipboard.writeText(prompt); setCopied(true); }
    catch { setError('Select the question and press Ctrl+C to copy it.'); }
  }
  return <section className="rd-panel rd-discovery" aria-label="Discovery preview">
    <div className="rd-row"><h2>Discovery preview</h2><span className="rd-caption">Owner only</span></div>
    <p>Preview works with Chat access off. It checks keywords and can use a local embedding model to compare meaning. No chat model runs.</p>
    <form onSubmit={preview} aria-busy={pending}>
      <fieldset disabled={pending || blocked}>
        <label>Chat question<textarea required rows={3} maxLength={2000} value={question}
          placeholder={exampleQuestion} onChange={event => {
            setQuestion(event.target.value); setResult(null); setCopied(false); setError('');
          }} /></label>
        <div className="rd-row">
          <div className="rd-buttons">
            <button type="submit" className="rd-primary" disabled={invalid}>{pending ? 'Finding matches…' : 'Preview suggestions'}</button>
            <button type="button" disabled={invalid} onClick={copy}>{copied ? 'Question copied' : 'Copy question'}</button>
          </div>
          <span>{question.length} / 2,000</span>
        </div>
      </fieldset>
    </form>
    {error && <p className="rd-error" role="alert">{error}</p>}
    <div className="rd-guide">
      <h3>What the chat model sees first</h3>
      <p>Up to four approved suggestions show a short title, type, scope and usage hint. Reference text, sources and tags stay out of this list. Small context windows may show fewer suggestions.</p>
    </div>
    {pending && <p role="status">Checking approved entries for matches…</p>}
    {result && <div className="rd-suggestions" role="status">
      <div className="rd-row">
        <strong>{result.suggestions.length} suggested</strong>
        {result.characters > 0 && <span>{result.characters.toLocaleString()} characters including instructions</span>}
      </div>
      {result.matching === 'hybrid' && <p className="rd-method">Checked keywords and meaning. Only you see why each entry matched.</p>}
      {result.matching === 'keywords' && <p className="rd-method">Keywords only. Local meaning search was unavailable for this preview.</p>}
      {result.matching === 'skipped' && <p className="rd-method">Skipped meaning search for this question.</p>}
      {result.suggestions.length ? <>
        <ol>{result.suggestions.map(item => <li key={item.code}>
          <span className="rd-code">{item.code}</span>
          <div>
            <strong>{item.title}</strong>
            <div className="rd-row"><small>{label(item.kind)} · {item.scope}</small><MatchBadge match={item.match} /></div>
            {item.when_to_use && <p>{item.when_to_use}</p>}
          </div>
        </li>)}</ol>
        <p>Only the model sends a request, for example <samp>REQUEST {result.suggestions.slice(0, 2).map(item => item.code).join(', ')}</samp>. Just paste your question into Chat.</p>
      </> : <p>No suggestions. Check that a relevant entry is approved and included in suggestions. Try adding a clearer usage hint.</p>}
    </div>}
    <div className="rd-guide">
      <h3>What requires a request</h3>
      <p>One request per reply can return up to 3 excerpts within 1,200 characters. A model can also answer without requesting anything.</p>
      {!enabled && <p>Turn on Chat access when you’re ready to use this in Chat.</p>}
    </div>
  </section>;
}

function RequestPreview({ request, setRequest, enabled, scopes, blocked }) {
  const [result, setResult] = useState(null);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');
  const [copied, setCopied] = useState(false);
  const line = `ASK ${request.kind} | ${request.scope.trim()} | ${request.keywords.trim()}`;
  const prompt = `Use Reference Desk. Request type ${request.kind}, keywords ${request.keywords.trim()}, scope ${request.scope.trim()}. Send only the request line and wait for the result.`;
  const incomplete = !request.scope.trim() || !request.keywords.trim();
  function change(fields) {
    setRequest({ ...request, ...fields });
    setResult(null); setError(''); setCopied(false);
  }
  async function preview(event) {
    event.preventDefault();
    if (incomplete || pending || blocked) return;
    setPending(true); setResult(null); setError('');
    try { setResult(await previewReferenceRequest(line)); }
    catch (failure) { setError(failure.message); }
    finally { setPending(false); }
  }
  async function copy() {
    try { await navigator.clipboard.writeText(prompt); setCopied(true); }
    catch { setError('Select the example prompt below and press Ctrl+C to copy it.'); }
  }
  return <section className="rd-panel rd-preview" aria-label="Request preview">
    <div className="rd-row"><h2>Request preview</h2><span className="rd-caption">Owner only</span></div>
    <p>Test a direct keyword lookup, including approved entries hidden from suggestions. This lookup works without embeddings.</p>
    <form onSubmit={preview}>
      <fieldset disabled={pending || blocked}>
        <div className="rd-pair">
          <KindSelect value={request.kind} change={kind => change({ kind })} />
          <label>Scope<input required list={scopes} maxLength={64} value={request.scope} onChange={e => change({ scope: e.target.value })} /></label>
        </div>
        <label>Keywords<input required maxLength={160} placeholder="file formats" value={request.keywords} onChange={e => change({ keywords: e.target.value })} /></label>
        <p>Match one type and one exact scope. All keywords must match. The model requests them in one line, without wildcards.</p>
        <code>{line}</code>
        <div className="rd-row">
          <button type="submit" className="rd-primary" disabled={incomplete}>{pending ? 'Looking up…' : 'Preview request'}</button>
          <span>Up to 3 excerpts · 1,200 characters</span>
        </div>
      </fieldset>
    </form>
    {error && <p className="rd-error" role="alert">{error}</p>}
    {result && <div className="rd-result" role="status">
      <div className="rd-row"><strong>{result.count} {result.count === 1 ? 'match' : 'matches'}</strong><span>{Array.from(result.reply).length} / 1,200 characters</span></div>
      <pre>{result.reply}</pre>
    </div>}
    <div className="rd-guide">
      <div className="rd-row"><h3>Try it in Chat</h3><button type="button" disabled={incomplete || pending} onClick={copy}>{copied ? 'Prompt copied' : 'Copy chat prompt'}</button></div>
      <p>{!enabled && 'Turn on Chat access first. '}The model can ask once per regular reply, even without native tools. Small context windows may fit fewer excerpts.</p>
      <blockquote>{prompt}</blockquote>
    </div>
  </section>;
}

function EntryEditor({ original, draft, setDraft, dirty, blocked, close, save, remove, scopes }) {
  const field = key => ({ value: draft[key], onChange: e => setDraft({ ...draft, [key]: e.target.value }) });
  return <form className="rd-panel rd-editor" onSubmit={save} aria-label="Entry editor">
    <div className="rd-row"><h2>{original.id ? 'Edit entry' : 'New entry'}</h2><span>{dirty ? 'Unsaved changes' : original.id ? 'Saved' : 'Private draft'}</span></div>
    <fieldset disabled={blocked}>
      <label>Title<input required maxLength={120} {...field('title')} placeholder="A short, searchable name" /></label>
      <div className="rd-pair">
        <KindSelect value={draft.kind} change={kind => setDraft({ ...draft, kind })} />
        <label>Scope<input required maxLength={64} list={scopes} {...field('scope')} /></label>
      </div>
      <p>General can match any question. For a project entry, include its scope name in the question. Either Chat pane can ask.</p>
      <label>When to use this (optional)<input name="when_to_use" maxLength={240} {...field('when_to_use')} placeholder="Choosing a file format for a screenshot" /></label>
      <p>Describe a question this helps answer. This helps match similar wording. Chat models may see the hint before requesting the text.</p>
      <label>Reference text<textarea required rows={5} maxLength={4000} {...field('body')} placeholder="Keep one fact, decision or resource per entry." /></label>
      <div className="rd-row"><span>Leave out passwords and private keys.</span><span>{draft.body.length} / 4,000</span></div>
      <label>Tags (optional)<input maxLength={200} {...field('tags')} placeholder="Comma-separated search terms" /></label>
      <label>Source (optional)<input maxLength={300} {...field('source')} placeholder="A document name, path or link" /></label>
      <div className="rd-approval">
        <label><input name="approved" type="checkbox" checked={draft.approved} onChange={e => setDraft({ ...draft, approved: e.target.checked })} />Approve for model requests</label>
        <p>{draft.approved ? 'With Chat access on, a matching request can return the title, an excerpt and the source.' : 'Private drafts stay out of suggestions, requests and previews.'}</p>
        <label><input name="discoverable" type="checkbox" checked={draft.discoverable} onChange={e => setDraft({ ...draft, discoverable: e.target.checked })} />Include in suggestions when approved</label>
        <p>{draft.discoverable ? 'Matching questions can show the title, type, scope and usage hint before a model asks.' : 'An approved entry stays available through a direct ASK request.'}</p>
      </div>
      <div className="rd-buttons">
        <button className="rd-primary" type="submit" disabled={!dirty || !draft.title.trim() || !draft.scope.trim() || !draft.body.trim()}>{draft.approved ? 'Save approved entry' : 'Save private draft'}</button>
        <button type="button" onClick={close}>Cancel</button>
        {original.id && <button type="button" className="rd-danger" onClick={remove}>Delete entry</button>}
      </div>
    </fieldset>
  </form>;
}

export default function ReferenceDesk({ active = true }) {
  const [desk, setDesk] = useState(null);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');
  const [filters, setFilters] = useState(all);
  const [page, setPage] = useState(0);
  const [original, setOriginal] = useState(null);
  const [draft, setDraft] = useState(blank);
  const [request, setRequest] = useState(() => requestFor(example));
  const [question, setQuestion] = useState(exampleQuestion);
  const [discovery, setDiscovery] = useState(true);
  const [previewKey, setPreviewKey] = useState(0);
  const lock = useRef(false), details = useRef(null), addButton = useRef(null);
  const scopes = useId();
  const entries = desk?.entries ?? [];
  const dirty = original && Object.keys(blank).some(key => original[key] !== draft[key]);
  const blocked = busy || !desk;
  const scopeNames = useMemo(() => [...new Set(['General', ...entries.map(e => e.scope)])].sort(), [entries]);
  const visible = useMemo(() => {
    const terms = filters.search.toLowerCase().trim().split(/\s+/);
    return entries.filter(entry => {
      if (filters.kind && filters.kind !== entry.kind || filters.scope && filters.scope !== entry.scope ||
          filters.status && entry.approved !== (filters.status === 'approved')) return false;
      const text = [entry.title, entry.when_to_use, entry.tags, entry.scope, entry.source, entry.body].join(' ').toLowerCase();
      return terms.every(term => text.includes(term));
    });
  }, [entries, filters]);
  const pages = Math.ceil(visible.length / pageSize);
  const current = Math.min(page, Math.max(0, pages - 1));
  const approved = entries.filter(e => e.approved).length;
  function filter(fields) { setFilters({ ...filters, ...fields }); setPage(0); }

  const perform = useCallback(async action => {
    if (lock.current) return;
    lock.current = true; setBusy(true); setError(''); setNotice('');
    try { await action(); setPreviewKey(key => key + 1); }
    catch (failure) { setError(failure.message || 'Could not update Reference Desk.'); }
    finally { lock.current = false; setBusy(false); }
  }, []);
  const refresh = useCallback(() => perform(async () => {
    const data = await getReferenceDesk();
    // Older approved entries never gain suggestion access just by opening the editor.
    const entries = data.entries.map(entry => ({ ...entry, when_to_use: entry.when_to_use ?? '', discoverable: entry.discoverable === true }));
    setDesk({ ...data, entries });
  }), [perform]);
  useEffect(() => { if (active) void refresh(); }, [active, refresh]);

  async function toggleAccess() {
    if (blocked) return;
    await perform(async () => {
      const { enabled } = await setReferenceDeskEnabled(!desk.enabled);
      setDesk({ ...desk, enabled });
      setNotice(enabled ? 'Chat can now request approved entries.' : 'Chat access is off for future requests.');
    });
  }
  function preparePreview(entry) {
    setRequest(requestFor(entry));
    setDiscovery(!!entry.discoverable);
    const subject = entry.title === example.title ? exampleQuestion :
      entry.title.endsWith('?') ? entry.title : `What should I know about ${entry.title}?`;
    setQuestion(entry.discoverable
      ? (entry.scope.toLowerCase() === 'general' ? subject : `I’m working on ${entry.scope}. ${subject}`)
      : exampleQuestion);
    setPreviewKey(key => key + 1);
  }
  async function open(entry, mode) {
    if (blocked || (dirty && !await confirmAction('Discard the unsaved changes to this entry?'))) return;
    setError(''); setNotice('');
    if (mode === 'preview') {
      preparePreview(entry); setOriginal(null);
    } else {
      setOriginal(entry.id ? entry : blank); setDraft(entry);
    }
    requestAnimationFrame(() => {
      if (!details.current?.closest('[hidden], [inert]')) details.current?.querySelector('input, textarea')?.focus();
    });
  }
  function finish() {
    setOriginal(null); setDraft(blank);
    requestAnimationFrame(() => {
      if (!addButton.current?.closest('[hidden], [inert]')) addButton.current?.focus({ preventScroll: true });
    });
  }
  async function close() {
    if (dirty && !await confirmAction('Discard the unsaved changes to this entry?')) return;
    setError(''); finish();
  }
  async function save(event) {
    event.preventDefault();
    if (blocked || !dirty) return;
    const visibility = draft.discoverable
      ? 'Models may first see the title, type, scope and usage hint in suggestions.'
      : 'The entry will stay out of suggestions. Models can still ask for it directly.';
    if (draft.approved && !await confirmAction(`Approve this entry in Chat? ${visibility} A matching request can return the title, an excerpt and the source.`)) return;
    const fields = Object.fromEntries(Object.keys(blank).map(key => [key, draft[key]]));
    await perform(async () => {
      const { entry } = original.id
        ? await updateReferenceEntry(original.id, { ...fields, revision: original.revision })
        : await createReferenceEntry(fields);
      setDesk({ ...desk, entries: [entry, ...entries.filter(e => e.id !== entry.id)] });
      filter(all); finish();
      if (entry.approved) preparePreview(entry);
      else if (original.approved) preparePreview(example);
      setNotice(entry.approved ? 'Approved entry saved. Try the preview below.' : 'Private draft saved. Open it to approve it for requests.');
    });
  }
  async function remove() {
    if (blocked || !original.id || !await confirmAction('Permanently delete this entry and discard any unsaved edits? Previous replies keep their copies.')) return;
    await perform(async () => {
      await deleteReferenceEntry(original.id, original.revision);
      setDesk({ ...desk, entries: entries.filter(e => e.id !== original.id) });
      if (original.approved) preparePreview(example);
      filter(all); finish(); setNotice('Entry deleted.');
    });
  }

  return <section className="reference-desk" aria-label="Reference Desk">
    <div className="rd-main">
      <header className="rd-row rd-header">
        <div>
          <span className="rd-caption">On-demand context</span>
          <h1>Reference Desk</h1>
          <p>Let models see matching hints and request approved excerpts. Chat access covers both panes, including roleplay.</p>
        </div>
        <button type="button" role="switch" aria-label="Chat access" aria-checked={!!desk?.enabled} disabled={blocked} onClick={toggleAccess}>
          <i aria-hidden="true" />Chat access · {!desk ? '—' : desk.enabled ? 'On' : 'Off'}
        </button>
      </header>
      <div className="rd-row rd-summary">
        <div className="rd-counts"><span><b>{desk ? approved : '—'}</b> approved</span><span><b>{desk ? entries.length - approved : '—'}</b> private</span></div>
        <div className="rd-buttons">
          <button type="button" disabled={busy} onClick={refresh}>Refresh</button>
          <button type="button" ref={addButton} className="rd-primary" disabled={blocked} onClick={() => open(blank)}>New entry</button>
        </div>
      </div>
      <datalist id={scopes}>{scopeNames.map(scope => <option key={scope} value={scope} />)}</datalist>
      {error && <p className="rd-error" role="alert">{error} {dirty && 'Your unsaved edits are still here.'}</p>}
      {(notice || busy) && <p className="rd-notice" role="status">{busy ? 'Updating Reference Desk…' : notice}</p>}
      <div className={`rd-columns${original || entries.length ? ' rd-preview-first' : ''}`}>
        <section className="rd-library" aria-label="Saved references">
          <ScrollToolbar label="Reference filters" className="rd-filters">
            <label className="rd-search">Search entries<input type="search" value={filters.search} placeholder="Search titles, text, tags or sources" onChange={e => filter({ search: e.target.value })} /></label>
            <KindSelect filter value={filters.kind} change={kind => filter({ kind })} />
            <label>Scope<select value={filters.scope} onChange={e => filter({ scope: e.target.value })}>
              <option value="">All scopes</option>{scopeNames.map(scope => <option key={scope}>{scope}</option>)}
            </select></label>
            <label>Status<select value={filters.status} onChange={e => filter({ status: e.target.value })}>
              <option value="">All entries</option><option value="approved">Approved</option><option value="private">Private</option>
            </select></label>
          </ScrollToolbar>
          {desk && !entries.length && <div className="rd-empty">
            <svg aria-hidden="true" viewBox="0 0 52 42" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round">
              <path d="M8 22V6h15l4 4h17v12M13 18v-4h26v4M4 20h44l-4 17H8zM20 26h12" />
            </svg>
            <h2>Start with one useful detail</h2>
            <p>Save a project decision, preference or guide. Start privately, then approve what Chat can request.</p>
            <button type="button" disabled={blocked} onClick={() => open(example)}>Try an example</button>
          </div>}
          {!!entries.length && <div className="rd-row rd-filter-summary">
            <span>{visible.length} of {entries.length} {entries.length === 1 ? 'entry' : 'entries'}</span>
            {Object.values(filters).some(Boolean) && <button type="button" onClick={() => filter(all)}>Clear filters</button>}
          </div>}
          {!!entries.length && !visible.length && <p>No entries match these filters.</p>}
          {visible.slice(current * pageSize, (current + 1) * pageSize).map(entry =>
            <article key={entry.id} className={`rd-entry${entry.id === original?.id ? ' rd-current' : ''}`}>
              <div className="rd-row"><span>{label(entry.kind)} · {entry.scope}</span>
                <span className={entry.approved ? 'rd-approved' : ''}>{!entry.approved ? 'Private draft' : entry.discoverable ? 'Approved · Suggestions on' : 'Approved · Direct only'}</span>
              </div>
              <h3>{entry.title}</h3>
              {entry.when_to_use && <p className="rd-hint">{entry.when_to_use}</p>}
              <p>{entry.body}</p>
              <div className="rd-buttons">
                <button type="button" disabled={blocked} aria-label={`Edit ${entry.title}`} onClick={() => open(entry)}>Edit</button>
                {entry.approved && <button type="button" disabled={blocked} onClick={() => open(entry, 'preview')}>Use in preview</button>}
              </div>
            </article>)}
          {pages > 1 && <nav className="rd-row" aria-label="Entry pages">
            <button type="button" disabled={!current} onClick={() => setPage(current - 1)}>Previous</button>
            <span>{current + 1} / {pages}</span>
            <button type="button" disabled={current + 1 >= pages} onClick={() => setPage(current + 1)}>Next</button>
          </nav>}
          {desk && <details className="rd-starters">
            <summary>Starter references</summary>
            <p>Choose a topic to open a private draft. Review the text before saving.</p>
            {starters.map(item => <button type="button" key={item.title} disabled={blocked} onClick={() => open(item)}>
              <span>{item.title}</span><small>{label(item.kind)}</small>
            </button>)}
          </details>}
        </section>
        <div ref={details} className="rd-details">
          {original ? <EntryEditor {...{ original, draft, setDraft, dirty, blocked, close, save, remove, scopes }} /> : <>
            <div className="rd-modes" role="group" aria-label="Preview mode">
              <button type="button" aria-pressed={discovery} onClick={() => setDiscovery(true)}>Discovery</button>
              <button type="button" aria-pressed={!discovery} onClick={() => setDiscovery(false)}>Manual ASK</button>
            </div>
            {discovery
              ? <DiscoveryPreview key={previewKey} {...{ question, setQuestion, blocked }} enabled={desk?.enabled} />
              : <RequestPreview key={previewKey} {...{ request, setRequest, scopes, blocked }} enabled={desk?.enabled} />}
          </>}
        </div>
      </div>
    </div>
  </section>;
}
