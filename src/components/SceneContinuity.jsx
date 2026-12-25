import {useState} from 'react';
import {shotFrom} from '../sceneSequence';

const neutral = {x:0, y:0, tilt:0, scale:1};
const axes = [
  ['x', 'Right (+) / left (−) in px', -512, 512, 1],
  ['y', 'Down (+) / up (−) in px', -512, 512, 1],
  ['tilt', 'Clockwise tilt (°)', -25, 25, 1],
  ['scale', 'Size multiplier', .8, 1.3, .01],
];

function describe({action, motion}) {
  return [action, motion && `(${motion.x}, ${motion.y}) px · ${motion.tilt}° · ${motion.scale}×`].filter(Boolean).join(' · ');
}

export function ContinuityResult({check}) {
  if (!check) return null;
  return <p role="status" className={check.status === 'held' ? 'workflow-error' : 'workflow-muted'}>
    <strong>{check.status === 'held' ? 'Review needed' : check.status === 'anchored' ? 'Reference saved' : 'Source updated'}</strong>
    {' · '}{check.message}{check.similarity != null && ` Face similarity ${check.similarity.toFixed(3)} (cosine).`}
  </p>;
}

export default function SceneContinuity({scene, changeScene, generate, ready}) {
  const [shots, setShots] = useState([]);
  const motion = scene.portrait_motion;
  const canMove = Boolean(scene.source_asset_id || scene.identity_asset_ids.length);
  return <section className="scene-tracking">
    <p className="workflow-muted">{canMove
      ? 'The first reference stays fixed. Each matching result becomes the next source.'
      : 'Generate once to set the first clear face as your reference.'} One visible face is required. A weak match pauses the sequence.</p>
    <label><input type="checkbox" checked={!!motion} disabled={!canMove}
      onChange={e => changeScene({portrait_motion:e.target.checked ? neutral : null})}/> Guide portrait movement</label>
    {motion && <>
      <p className="workflow-muted">Use a front-facing portrait with room to move. Position the eyes relative to the first reference. The camera stays fixed. Requires U²-Net.</p>
      <div className="workflow-numbers">{axes.map(([key, label, min, max, step]) =>
        <label key={key} className="workflow-field"><span>{label}</span><input type="number" min={min} max={max} step={step}
          value={motion[key]} onChange={event => changeScene({portrait_motion:{...motion, [key]:Number(event.target.value)}})}/></label>)}</div>
      <button type="button" onClick={() => changeScene({portrait_motion:neutral})}>Return to original position</button>
    </>}
    <details open={shots.length > 0 || undefined}>
      <summary>Generate a sequence{shots.length > 0 && ` (${shots.length})`}</summary>
      <p className="workflow-muted">Set the visible action and optional movement for each shot, then add it here. Shots share the current scene settings. Unsent shots stay here until you leave this scene or turn off following.</p>
      <ol>{shots.map((shot, i) => <li key={i}>{describe(shot)}{' '}
        <button type="button" aria-label={`Remove shot ${i+1}`} onClick={() => setShots(shots.filter((_, n) => n !== i))}>Remove</button></li>)}</ol>
      <div className="workflow-actions">
        <button type="button" disabled={!motion && !scene.state.current_action.trim()} onClick={() => setShots([...shots, shotFrom(scene)])}>Add current shot</button>
        <button type="button" disabled={!shots.length || !ready} onClick={() => generate(shots, () => setShots(list => list.slice(1)))}>Generate sequence</button>
      </div>
    </details>
  </section>;
}
