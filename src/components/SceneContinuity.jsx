import {useState} from 'react';
import {shotFrom} from '../sceneSequence';
import FreshFileInput from './FreshFileInput';

const neutral = {x:0, y:0, tilt:0, scale:1};
const axes = [
  ['x', 'Right (+) / left (−) in px', -512, 512, 1],
  ['y', 'Down (+) / up (−) in px', -512, 512, 1],
  ['tilt', 'Clockwise tilt (°)', -25, 25, 1],
  ['scale', 'Size multiplier', .8, 1.3, .01],
];

function describe({action, motion, body}, name) {
  return [action, motion && `(${motion.x}, ${motion.y}) px · ${motion.tilt}° · ${motion.scale}×`,
    body && name(body.guide_asset_id), body && (body.face_visible ? 'Face required' : 'Turns allowed')].filter(Boolean).join(' · ');
}

export function ContinuityResult({check}) {
  if (!check) return null;
  return <p role="status" className={check.status === 'held' ? 'workflow-error' : 'workflow-muted'}>
    <strong>{check.status === 'held' ? 'Review needed' : check.status === 'anchored' ? 'Reference saved' : 'Source updated'}</strong>
    {' · '}{check.message}{check.similarity != null && ` Face similarity ${check.similarity.toFixed(3)} (cosine).`}
    {check.appearance_similarity != null && ` Appearance similarity ${check.appearance_similarity.toFixed(3)}.`}
  </p>;
}

export default function SceneContinuity({scene, changeScene, generate, ready, assets = [], uploadMotion}) {
  const [shots, setShots] = useState([]);
  const motion = scene.portrait_motion;
  const body = scene.body_motion;
  const name = id => assets.find(item => item.id === id)?.name || '';
  function upload(event, plate) {
    const files = [...event.target.files];
    event.target.value = '';
    if (files.length) uploadMotion(files, plate, batch => setShots(list => [...list, ...batch]));
  }
  const canMove = Boolean(scene.source_asset_id || scene.identity_asset_ids.length);
  return <section className="scene-tracking">
    <p className="workflow-muted">{canMove
      ? 'The first reference stays fixed. Each matching result becomes the next source.'
      : 'Generate once to set the first clear face as your reference.'} {body ? 'Begin with a clear face.' : 'One visible face is required.'} A weak match pauses the sequence.</p>
    <label><input type="checkbox" checked={!!motion} disabled={!canMove}
      onChange={e => changeScene({portrait_motion:e.target.checked ? neutral : null, body_motion:null})}/> Guide portrait movement</label>
    <label><input type="checkbox" checked={!!body} disabled={!canMove}
      onChange={e => changeScene({portrait_motion:null, body_motion:e.target.checked ? {face_visible:true} : null})}/> Guide full-body movement</label>
    {body && <>
      <p className="workflow-muted">Upload an empty background, then a transparent PNG of the posed character for each shot. Keep the whole body inside the frame. The background sets the scene size.</p>
      <label className="workflow-field"><span>Empty background</span>
        <FreshFileInput accept="image/png,image/jpeg,image/webp" onChange={e => upload(e, true)}/></label>
      {body.plate_asset_id && <p className="workflow-muted">{name(body.plate_asset_id)} · {scene.width} × {scene.height} px</p>}
      <label className="workflow-field"><span>Pose guides</span>
        <FreshFileInput accept="image/png" multiple disabled={!body.plate_asset_id} onChange={e => upload(e, false)}/></label>
      {body.guide_asset_id && <p className="workflow-muted">Current guide · {name(body.guide_asset_id)}</p>}
      <label><input type="checkbox" checked={!body.face_visible}
        onChange={e => changeScene({body_motion:{...body, face_visible:!e.target.checked}})}/> Allow profile and back views</label>
      <p className="workflow-muted">Multiple files queue in filename order, allowing turns after the first shot. When a face turns away, the app checks colors against the first full-body shot. Review identity and motion yourself.</p>
    </>}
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
      <ol>{shots.map((shot, i) => <li key={i}>{describe(shot, name)}{' '}
        <button type="button" aria-label={`Remove shot ${i+1}`} onClick={() => setShots(shots.filter((_, n) => n !== i))}>Remove</button></li>)}</ol>
      <div className="workflow-actions">
        <button type="button" disabled={body ? !body.guide_asset_id : !motion && !scene.state.current_action.trim()} onClick={() => setShots([...shots, shotFrom(scene)])}>Add current shot</button>
        <button type="button" disabled={!shots.length || !ready} onClick={() => generate(shots, () => setShots(list => list.slice(1)))}>Generate sequence</button>
      </div>
    </details>
  </section>;
}
