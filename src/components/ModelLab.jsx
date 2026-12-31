import { useEffect, useRef, useState } from 'react';
import { apiUrl } from '../api';
import { invalidatePolling } from '../polling';

const labels = { heretic: 'Heretic 2.1', obliteratus: 'OBLITERATUS 0.9' };
async function request(path = '', body, signal) {
  const response = await fetch(apiUrl('/model-lab' + path), {
    signal, ...(body && { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }),
  });
  const data = await response.json();
  if (!response.ok) throw Error(typeof data.detail === 'string' ? data.detail : 'Model Lab request failed. Check your selections.');
  return data;
}

export default function ModelLab({ active, models, onSelect }) {
  const [open, setOpen] = useState(false), [data, setData] = useState(null);
  const [engine, setEngine] = useState('obliteratus'), [choice, setChoice] = useState('');
  const [source, setSource] = useState(''), [name, setName] = useState(''), [register, setRegister] = useState(true);
  const [device, setDevice] = useState("cpu");
  const [selected, setSelected] = useState(''), [pending, setPending] = useState(false);
  const [connection, setConnection] = useState("");
  const [error, setError] = useState(''), [refresh, setRefresh] = useState(0);
  const last = useRef(null);
  useEffect(() => {
    if (!open || !active) return;
    let timer;
    const controller = new AbortController();
    async function poll() {
      try {
        const next = await request('', undefined, controller.signal);
        if (controller.signal.aborted) return;
        if (last.current && next.runs.some(run => run.id === last.current && run.registered)) invalidatePolling('status');
        last.current = next.active;
        setConnection(""); setData(next);
        timer = setTimeout(poll, next.active ? 1800 : 12000);
      } catch (e) {
        if (!controller.signal.aborted) { setConnection(e.message); timer = setTimeout(poll, 6000); }
      }
    }
    poll();
    return () => { clearTimeout(timer); controller.abort(); };
  }, [active, open, refresh]);
  const engines = data?.engines || {};
  const tool = engines[engine] ? engine : Object.keys(engines)[0];
  const presets = engines[tool] || [], preset = presets.includes(choice) ? choice : presets[0];
  const runs = data?.runs || [], run = runs.find(r => r.id === selected) || runs[0];
  const busy = pending || !!data?.active;
  async function act(path, body = {}) {
    setPending(true); setError('');
    try {
      const { id } = await request(path, body);
      setSelected(id); last.current = id;
      setData(prev => ({ ...prev, active: id }));
      setRefresh(n => n + 1);
    } catch (e) { setError(e.message); }
    finally { setPending(false); }
  }
  async function browse() {
    try {
      const result = await window.workstationDesktop.chooseFolderReviewFolder();
      if (result?.error) throw Error(result.error);
      if (result?.path) setSource(result.path);
    } catch (e) { setError(e.message); }
  }
  return <details className="tl-panel model-lab" onToggle={e => setOpen(e.currentTarget.open)}>
    <summary><strong>Model Lab</strong> · Create and register a model with Heretic or OBLITERATUS</summary>
    {open && <>
      <p className="tl-muted">Choose a trusted, unquantized SafeTensors folder or a public Hugging Face ID. Ollama tags and GGUF files cannot be edited here. Downloads and Heretic calibration datasets use the network. Keep Workstation open and allow space for input, output, temporary F16 GGUF and Ollama copies. Some architectures and tokenizers cannot be converted.</p>
      {(error || connection) && <p role="alert" className="tl-error">{connection || error}</p>}
      {data && !tool && <p>Install the isolated engines using the Model Lab setup guide.</p>}
      <fieldset className="tl-form" disabled={!tool || busy || !!connection}>
        <label>Engine<select value={tool || ''} onChange={e => { setEngine(e.target.value); setChoice(''); }}>
          {Object.keys(engines).map(k => <option value={k} key={k}>{labels[k]}</option>)}</select></label>
        <label>{tool === 'heretic' ? 'Optimization trials' : 'Edit method'}<select value={preset || ''} onChange={e => setChoice(e.target.value)}>
          {presets.map(p => <option key={p}>{p}</option>)}</select></label>
        {runs.some(item => item.ready) && <label className="tl-wide">Reuse saved checkpoint<select value={runs.find(item => item.ready && item.folder === source)?.id || ''} onChange={e => setSource(runs.find(item => item.id === e.target.value)?.folder || '')}>
          <option value="">Choose a previous result or enter a source below</option>
          {runs.filter(item => item.ready).map(item => <option key={item.id} value={item.id}>{item.tag}</option>)}</select></label>}
        <div><label>Source checkpoint<input value={source} maxLength={512} placeholder="publisher/model or local folder" onChange={e => setSource(e.target.value)} /></label>
          {window.workstationDesktop?.chooseFolderReviewFolder && <button onClick={browse}>Browse folders</button>}</div>
        <div><label>Output name<input value={name} maxLength={48} placeholder="my-model" onChange={e => setName(e.target.value.toLowerCase())} /></label>
          <small>Use letters, numbers, - or _. A unique suffix protects existing tags.</small></div>
        <label>Compute<select value={device} onChange={e => setDevice(e.target.value)}>
          <option value="cpu">CPU · leave GPU available</option><option value="auto">Allow GPU · may compete with image jobs</option></select></label>
        <label>After processing<select value={String(register)} onChange={e => setRegister(e.target.value === 'true')}>
          <option value="true">Save and add to Ollama (F16 GGUF)</option><option value="false">Save only</option></select></label>
        <div className="tl-row"><button className="tl-primary" disabled={!source.trim() || !/^[a-z0-9][a-z0-9_-]*$/.test(name)}
          onClick={() => act('/runs', { source: source.trim(), name, engine: tool, preset, device, register })}>Create model</button></div>
      </fieldset>
      {data?.active && <div className="tl-row"><span role="status">Running {runs.find(r => r.id === data.active)?.tag}</span>
        <button disabled={pending} onClick={() => act('/runs/' + data.active + '/stop')}>Stop job</button></div>}
      {run && <><label>Results and run history<select value={run.id} onChange={e => setSelected(e.target.value)}>
        {runs.map(r => <option key={r.id} value={r.id}>{r.tag} · {r.state}</option>)}</select></label>
        <p role="status">{labels[run.engine]} · {run.preset} · {run.device === 'auto' ? 'GPU allowed' : 'CPU'} · {run.source} · {run.state}</p>
        {run.ready && <p className="tl-muted">{run.folder}</p>}
        {run.error && <p className="tl-error">{run.error}</p>}
        {run.log && <pre>{run.log}</pre>}
        {run.ready && !run.registered && <button disabled={busy} onClick={() => act('/runs/' + run.id + '/register')}>Add to Ollama</button>}
        {run.registered && (models.some(m => m.name === run.tag)
          ? <button onClick={() => onSelect(run.tag)}>Use in comparison</button>
          : <button onClick={() => invalidatePolling('status')}>Refresh installed models</button>)}
      </>}
    </>}
  </details>;
}
