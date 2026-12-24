import { useState } from 'react';
import { loadCoordinatorDraft, saveCoordinatorDraft } from '../coordinator';
import { researchDefaults, researchRequest } from '../research';
import { ResearchSettings } from './ResearchControls';

export default function ChatResearch({ paneId, model, initialGoal, onEdit, onStart, onClose }) {
  const key = 'chat-research-' + paneId;
  const [goal, setGoal] = useState(initialGoal);
  const [draft, setDraft] = useState(() => ({ ...loadCoordinatorDraft(key, researchDefaults), urls: '' }));
  const [error, setError] = useState('');
  function update(patch) {
    const next = { ...draft, ...patch };
    setDraft(next);
    // A new research question never inherits source URLs from another session.
    if (!saveCoordinatorDraft(key, { ...next, urls: '' })) setError('Permissions will only apply to this task. Browser storage is unavailable.');
  }
  function start() {
    try { onStart(researchRequest(goal, model, draft)); }
    catch (failure) { setError(failure.message); }
  }
  return <section className="chat-tool-panel chat-research" aria-label="Research with the selected model">
    <header><strong>Research · {model || 'Choose a model'}</strong><button type="button" onClick={onClose}>Close</button></header>
    <label>Research question<textarea rows={3} maxLength={2000} placeholder="Compare products, verify a claim, find a manual…"
      value={goal} onChange={event => { setGoal(event.target.value); onEdit(event.target.value); }}/></label>
    <p className="research-note">Only this question and your research inputs are used. Chat history, memory and attachments stay out of searches.</p>
    <ResearchSettings active draft={draft} update={update}/>
    <footer>
      <button type="button" className="research-submit" disabled={!model || goal.trim().length < 3} onClick={start}>Start research</button>
      {error && <span role="alert">{error}</span>}
    </footer>
  </section>;
}
