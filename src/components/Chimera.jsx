import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { audioOutput } from '../audioOutput';

const origin = 'app://chimera';
const errors = {
  missing: 'CHIMERA needs its local build in Documents/Chimera/app/dist. Restore or rebuild it, then try again.',
  failed: 'The CHIMERA voice engine could not load. Check the local build and try again.',
  'audio-error': 'CHIMERA could not control its audio output. Reload the instrument to try again.',
};

function Instrument({ visible }) {
  const frame = useRef(null), panel = useRef(null);
  const [status, setStatus] = useState('loading');
  const [paused, setPaused] = useState(false);
  const [full, setFull] = useState(false);
  const [screenError, setScreenError] = useState('');
  const started = status === 'started';
  const ready = started || status === 'ready';

  useLayoutEffect(() => {
    function receive(event) {
      if (event.origin !== origin || event.source !== frame.current?.contentWindow) return;
      if (typeof event.data !== 'string' || !event.data.startsWith('chimera:')) return;
      const next = event.data.slice(8);
      if (next === 'ready' || next === 'started' || Object.hasOwn(errors, next)) setStatus(next);
    }
    const resize = () => {
      setFull(document.fullscreenElement === panel.current);
      setScreenError('');
    };
    window.addEventListener('message', receive);
    document.addEventListener('fullscreenchange', resize);
    return () => {
      window.removeEventListener('message', receive);
      document.removeEventListener('fullscreenchange', resize);
    };
  }, []);

  useEffect(() => {
    if (status !== 'loading') return;
    const timer = setTimeout(() => setStatus('failed'), 15000);
    return () => clearTimeout(timer);
  }, [status]);

  useEffect(() => {
    if (!started) return;
    if (!visible) setPaused(true);
    const hide = () => { if (document.hidden) setPaused(true); };
    document.addEventListener('visibilitychange', hide);
    return () => document.removeEventListener('visibilitychange', hide);
  }, [visible, started]);

  useEffect(() => {
    if (!ready) return;
    const send = () => frame.current?.contentWindow?.postMessage({
      type: 'chimera:mix', active: visible && !paused, volume: audioOutput.mixer.effectiveVolume('audio'),
    }, origin);
    send();
    const output = audioOutput.subscribe(send), mixer = audioOutput.mixer.subscribe(send);
    return () => { output(); mixer(); };
  }, [visible, paused, ready]);

  async function toggleScreen() {
    try {
      if (full) await document.exitFullscreen();
      else await panel.current.requestFullscreen();
    } catch {
      setScreenError('Full screen is unavailable. You can keep playing in this panel.');
    }
  }

  if (errors[status]) return <div className="chimera-tools">
    <p role="alert">{errors[status]}</p>
    <button type="button" onClick={() => { setPaused(false); setStatus('loading'); }}>Try again</button>
  </div>;

  return <div className="chimera-panel" ref={panel}>
    <div className="chimera-tools">
      <p role="status">{!ready ? 'Loading CHIMERA…' : paused ? 'Sound paused. Your settings are still here.' :
        'Select Play → Breathe to shape a voice, or Speak to read text aloud.'}</p>
      {started && <button type="button" onClick={() => setPaused(value => !value)}>{paused ? 'Resume sound' : 'Pause sound'}</button>}
      {ready && document.fullscreenEnabled && <button type="button" onClick={toggleScreen}>
        {full ? 'Exit full screen' : 'Full screen'}
      </button>}
      {screenError && <p role="alert">{screenError}</p>}
    </div>
    <iframe ref={frame} title="CHIMERA voice synthesizer" src={origin + '/index.html'}
      sandbox="allow-scripts allow-same-origin allow-downloads" referrerPolicy="no-referrer" hidden={!ready} />
  </div>;
}

export default function Chimera({ active }) {
  const [open, setOpen] = useState(false), [visited, setVisited] = useState(false);
  return <details className="break-room-chimera" onToggle={event => {
    setOpen(event.currentTarget.open);
    if (event.currentTarget.open) setVisited(true);
  }}>
    <summary>CHIMERA voice synthesizer</summary>
    {visited && (location.protocol === 'app:' || window.workstationDesktop
      ? <Instrument visible={active && open} />
      : <p>Open Break Room in the Workstation desktop app to play the local CHIMERA instrument.</p>)}
  </details>;
}
