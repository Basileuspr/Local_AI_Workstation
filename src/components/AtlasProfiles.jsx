import { useState, useEffect } from 'react';
import { useStore, useDispatch } from '../useStore';
import { readProfiles, saveProfile, profileAppearance, profileKey } from '../atlasProfiles';
import { layouts } from '../atlasLive';
import './AtlasProfiles.css';

function load() {
  try {
    return readProfiles(localStorage);
  } catch {
    return [];
  }
}
export default function AtlasProfiles({ draft, onLoad }) {
  const [profiles, setProfiles] = useState(load),
    [name, setName] = useState(''),
    [notice, setNotice] = useState('');
  const { appearance, previousLook } = useStore();
  const dispatch = useDispatch();
  useEffect(() => {
    function refresh(e) {
      if (!e.key || e.key === profileKey) setProfiles(load());
    }
    window.addEventListener('storage', refresh);
    window.addEventListener('atlas-profiles', refresh);
    return () => {
      window.removeEventListener('storage', refresh);
      window.removeEventListener('atlas-profiles', refresh);
    };
  }, []);
  const active = profiles.find((p) => JSON.stringify(profileAppearance(p)) === JSON.stringify(appearance));
  const current = appearance?.atlas;
  if (!draft && !profiles.length && !current && !previousLook) return null;
  function apply(profile) {
    dispatch({ type: 'APPLY_LOOK', payload: profileAppearance(profile) });
    setNotice(profile.name ? 'Applied ' + profile.name : 'Applied to Workstation');
  }
  function save() {
    try {
      const next = saveProfile({ ...draft, name }, localStorage);
      setProfiles(next);
      window.dispatchEvent(new Event('atlas-profiles'));
      setNotice('Saved ' + next[0].name);
    } catch {
      setNotice('Unable to save this combination. Existing saves were left intact.');
    }
  }
  return (
    <section className="atlas-profiles" aria-label="Application looks">
      {draft && (
        <>
          <button type="button" className="atlas-apply" onClick={() => apply(draft)}>
            Apply mix to app
          </button>
          <label>
            Look name
            <input
              maxLength={60}
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="My workspace"
            />
          </label>
          <button type="button" disabled={!name.trim()} onClick={save}>
            {profiles.some((p) => p.name === name.trim()) ? 'Replace saved look' : 'Save look'}
          </button>
        </>
      )}
      {profiles.length > 0 && (
        <label>
          Switch look
          <select
            value={active?.name || ''}
            onChange={(e) => {
              const selected = profiles.find((p) => p.name === e.target.value);
              if (selected) {
                apply(selected);
                onLoad?.(selected);
                setName(selected.name);
              }
            }}
          >
            <option value="" disabled>
              Choose a saved look
            </option>
            {profiles.map((p) => (
              <option key={p.name} value={p.name}>
                {p.name}
              </option>
            ))}
          </select>
        </label>
      )}
      {draft && active && (
        <button
          type="button"
          onClick={() => {
            onLoad(active);
            setName(active.name);
            setNotice('Loaded ' + active.name + ' in Atlas');
          }}
        >
          Edit active look
        </button>
      )}
      {previousLook && (
        <button
          type="button"
          onClick={() => {
            dispatch({ type: 'UNDO_LOOK' });
            setNotice('Previous look restored');
          }}
        >
          Undo look
        </button>
      )}
      {current && (
        <button
          type="button"
          onClick={() => {
            dispatch({ type: 'APPLY_LOOK', payload: { ...appearance, atlas: null } });
            setNotice('Native appearance restored');
          }}
        >
          Clear live Atlas styles
        </button>
      )}
      <p role="status">
        {notice}{' '}
        {current &&
          'Active · ' +
            [current.ink, current.Buttons, current.Surfaces, current.Motion, layouts[current.layout]?.[0]]
              .filter(Boolean)
              .join(' / ')}
      </p>
    </section>
  );
}
