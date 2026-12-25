import ScrollToolbar from './ScrollToolbar';
import {confirmAction} from '../confirmAction';
import { useEffect, useRef, useState } from "react";
import * as api from "../imageWorkflowApi";
import * as faces from "../faceApi";
import { runIsActive } from "../imageWorkflow";
import { scenePrompt, SCENE_FIELDS, newSceneObject, DENOISE_PRESETS } from "../sceneState";
import ProtectedImage from "../ImagePrivacy";
import ImageThumbnail from "./ImageThumbnail";
import FreshFileInput from "./FreshFileInput";
import { MAX_IMAGE_STEPS, MAX_IMAGE_GUIDANCE, imageSizeLimits } from "../imageGenerationLimits";
import ImageGenerationSizing from "./ImageGenerationSizing";
import {useImageRemoval} from './ImageRemovalControls';
import ScenePlanner from './ScenePlanner';
import SceneContinuity, {ContinuityResult} from './SceneContinuity';
import {bodyShots, generateSequence, shotFrom} from '../sceneSequence';
import ActionMenu from './ActionMenu';
import ModelGuidance from './ModelGuidance';
import GenerationReceipt,{WorkflowReceipts} from './GenerationReceipt';
import SettingHint from './SettingHint';
import {guidanceFor,workflowGuidance} from '../modelGuidance';

const LAST_SCENE = "law-last-iterative-scene-v1";
const Field = ({label, children}) => <label className="workflow-field"><span>{label}</span>{children}<SettingHint setting={label}/></label>;

export default function SceneStudio({ active, sceneToOpen, onSceneOpened }) {
  // UI draft -> imageWorkflowApi -> routes/image_workflows -> store/Runner.
  // Saving edits, choosing a historical frame and starting inference are separate
  // actions; contracts.Draft.compile_scene derives stages from saved scene state.
  const [catalog, setCatalog] = useState(null), [library, setLibrary] = useState([]), [characters, setCharacters] = useState([]);
  const [draft, setDraft] = useState(null), [dirty, setDirty] = useState(false), [saving, setSaving] = useState(false);
  const [busy, setBusy] = useState(false), [error, setError] = useState(""), [notice, setNotice] = useState("");
  const [frames, setFrames] = useState([]), [runs, setRuns] = useState([]), [execution, setExecution] = useState(null);
  const [advanced, setAdvanced] = useState(""), [characterId, setCharacterId] = useState("");
  const current = useRef(null), version = useRef(0), savedVersion = useRef(0), savingTask = useRef(null), actionLock = useRef(false);
  const openingScene = useRef(null);
  const sequence = useRef(null);
  const [progress, setProgress] = useState('');
  const scene = draft?.scene, state = scene?.state;
  const following = scene?.identity_conditioning === 'follow';
  const referenceConditioned = following || scene?.identity_conditioning === 'ip_adapter';
  const locked = busy || (following && runIsActive(execution));
  const [removedFrames,setRemovedFrames] = useState([]);
  const frameKey = item => `${draft?.id}:${item.frame.job_id}:${item.frame.output_id}`;
  const visibleFrames = frames.map((item,index) => ({...item,number:frames.length-index})).filter(item => !removedFrames.includes(frameKey(item)));
  const frameRemoval = useImageRemoval(visibleFrames, chosen => setRemovedFrames(ids => [...ids,...chosen.map(frameKey)]), {label:'scene frames',scope:draft?.id,key:frameKey,disabled:busy});
  const identityImages=(draft?.scene?.identity_asset_ids || []).map(id=>({id}));
  const identityRemoval=useImageRemoval(identityImages, removed=>{
    const ids=new Set(removed.map(item=>item.id));
    const remaining=current.current.scene.identity_asset_ids.filter(id=>!ids.has(id));
    changeScene({identity_asset_ids:remaining,...(!remaining.length ? {identity_conditioning:'off',portrait_motion:null,body_motion:null} : {})});
  },{label:'scene identity references',scope:draft?.id,disabled:busy||runIsActive(execution)});

  function accept(value) {
    current.current = value; version.current = 0; savedVersion.current = 0;
    setDraft(value); setDirty(false); setAdvanced(JSON.stringify(value.scene.state, null, 2));
    setLibrary(items => [{id:value.id,name:value.name,mode:value.mode,revision:value.revision}, ...items.filter(item => item.id !== value.id)]);
    localStorage.setItem(LAST_SCENE, value.id);
  }
  function change(update) {
    const next = {...current.current, ...update};
    current.current = next; version.current++; setDraft(next); setDirty(true); setError("");
  }
  const changeScene = update => change({scene:{...current.current.scene, ...update}});
  const changeState = update => changeScene({state:{...current.current.scene.state, ...update}});

  async function persist() {
    while (savedVersion.current < version.current) {
      if (!savingTask.current) {
        const value = current.current, editingVersion = version.current;
        setSaving(true);
        savingTask.current = api.save(value).then(saved => {
          // A keystroke during this request must survive its response.
          current.current = version.current === editingVersion ? saved : {...current.current, revision:saved.revision, assets:saved.assets};
          savedVersion.current = editingVersion;
          setDraft(current.current); setDirty(version.current !== editingVersion);
          setLibrary(items => items.map(item => item.id === saved.id ? {...item,name:saved.name,revision:saved.revision} : item));
          return saved;
        }).finally(() => { savingTask.current = null; setSaving(false); });
      }
      await savingTask.current;
    }
    return current.current;
  }
  async function history(id) {
    const [results, jobs] = await Promise.all([api.sceneFrames(id), api.jobs(id)]);
    if (current.current?.id !== id) return;
    setFrames(results.frames); setRuns(jobs.jobs.filter(item => item.execution));
    if (results.warnings.length) setNotice(results.warnings.join(" "));
  }
  async function refreshLibrary() { const data = await api.list(); setLibrary(data.workflows.filter(item => item.mode === "scene")); }
  async function load(id, cancelled = () => false) {
    const value = await api.get(id);
    if (cancelled()) return;
    accept(value); await history(id);
    const jobs = await api.jobs(id), latest = jobs.jobs.find(item => item.execution);
    setExecution(latest ? await api.runState(id, latest.id) : null);
  }
  async function run(action, save = true) {
    if (actionLock.current) return;
    actionLock.current = true; setBusy(true); setError(""); setNotice("");
    try { if (save) await persist(); await action(); }
    catch (err) { setError(err.message); }
    finally { actionLock.current = false; setBusy(false); }
  }

  function generate(shots, advanced = () => {}) {
    return run(async () => {
      const control = {stopped:false, record:null};
      sequence.current = control;
      try {
        await generateSequence(current.current, shots || [shotFrom(current.current.scene)], control, {
          saved:accept, run:setExecution, advanced,
          progress:(number, total) => setProgress(`Generating shot ${number} of ${total}`),
        });
      } finally {
        sequence.current = null;
        setProgress('');
        await history(current.current.id);
      }
    });
  }

  async function stop() {
    const control = sequence.current;
    if (control) control.stopped = true;
    const record = control ? control.record : execution;
    if (!runIsActive(record)) return;
    try { setExecution(await api.stop(record.workflow_id, record.id)); }
    catch (err) { setError(err.message); }
  }

  useEffect(() => () => { if (sequence.current) sequence.current.detached = true; }, []);

  useEffect(() => {
    if (!active || catalog) return;
    let ignore = false;
    Promise.all([api.catalog(), api.list(), faces.listCharacters()]).then(async ([metadata, listed, bank]) => {
      if (ignore) return;
      if (!current.current) setLibrary(listed.workflows.filter(item => item.mode === "scene")); setCharacters(bank.characters);
      const last = localStorage.getItem(LAST_SCENE);
      if (!sceneToOpen && !current.current && listed.workflows.some(item => item.id === last && item.mode === "scene")) await load(last, () => ignore);
      if (!ignore) setCatalog(metadata);
    }).catch(err => { if (!ignore) setError(err.message); });
    return () => { ignore = true; };
  }, [active, catalog, sceneToOpen]);

  async function openRequestedScene() {
    await load(sceneToOpen);
    setNotice(current.current?.scene.identity_conditioning === 'follow'
      ? "Character reference loaded. Choose an image model and describe the next action."
      : "Source image and observed scene details loaded. Review the fields and analysis notes, then describe your next frame.");
    onSceneOpened?.(sceneToOpen);
  }
  useEffect(() => {
    if (!active || !catalog || !sceneToOpen || locked || openingScene.current === sceneToOpen) return;
    openingScene.current = sceneToOpen;
    void run(openRequestedScene);
  }, [active, catalog, sceneToOpen, locked]);

  useEffect(() => {
    if (!dirty || busy || error) return;
    const timer = setTimeout(() => { void persist().catch(err => setError(`Save failed: ${err.message}`)); }, 900);
    return () => clearTimeout(timer);
  }, [draft, dirty, busy, error]);
  useEffect(() => {
    if (!dirty) return;
    const warn = event => { event.preventDefault(); event.returnValue = ""; };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);
  useEffect(() => {
    if (sequence.current || !runIsActive(execution)) return;
    let ignore = false, timer;
    const poll = async () => {
      try {
        const record = await api.runState(execution.workflow_id, execution.id);
        if (ignore) return;
        if (record.continuity?.revision && current.current?.id === record.workflow_id && !dirty) {
          const saved = await api.get(record.workflow_id);
          if (ignore) return;
          if (current.current?.revision < saved.revision && version.current === savedVersion.current) accept(saved);
        }
        setExecution(record);
        if (!runIsActive(record)) { await history(record.workflow_id); return; }
      } catch (err) { if (!ignore) setError(`Run status unavailable: ${err.message}. It may still be running.`); }
      if (!ignore) timer = setTimeout(poll, 1000);
    };
    void poll();
    return () => { ignore = true; clearTimeout(timer); };
  }, [execution?.id, execution?.status, !!progress]);

  async function chooseFrame(frame, action) {
    const value = await api.sceneFrame(current.current, frame, action);
    accept(value); await history(value.id); await refreshLibrary();
    setNotice(action === "follow" ? "Following the character in this frame. Describe the next action or add a sequence." :
      action === "restore" ? "Original state, source and seed restored. Generate creates a new result." : "Selected frame is now the source. Edit only the details that change, then generate.");
    setExecution(null);
  }
  async function proposeScene(input, signal) {
    if (actionLock.current) throw new Error('Another scene action is running. Try again when it finishes.');
    actionLock.current=true; setBusy(true);
    try {
      await persist();
      if (signal.aborted) throw new Error('Planning stopped.');
      return await api.planScene(current.current,input,signal);
    } finally {actionLock.current=false; setBusy(false);}
  }
  async function uploadAsset(file) {
    const hash = Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', await file.arrayBuffer())))
      .map(value => value.toString(16).padStart(2,'0')).join('');
    accept(await api.upload(current.current, file));
    return hash;
  }
  function uploadMotion(files, plate, enqueue) {
    return run(async () => {
      const ids = [];
      for (const file of files.sort((a,b) => a.name.localeCompare(b.name, undefined, {numeric:true}))) {
        ids.push(await uploadAsset(file));
      }
      const {assets, scene} = current.current;
      if (plate) {
        const {width, height} = assets.find(item => item.id === ids[0]);
        const {min, max} = imageSizeLimits(scene.allow_long_wait, models?.resolution_limits);
        if ([width, height].some(n => n % 8 || n < min || n > max)) {
          throw new Error(`Background dimensions must be multiples of 8 from ${min} to ${max} pixels.`);
        }
        changeScene({width, height, body_motion:{plate_asset_id:ids[0], guide_asset_id:null, face_visible:true}});
      } else {
        const shots = bodyShots(scene, ids);
        changeScene({body_motion:shots[0].body});
        if (ids.length > 1) enqueue(shots);
      }
      await persist();
    });
  }
  async function uploadReferences(files) {
    if (current.current.scene.identity_asset_ids.length + files.length > 8) throw new Error('Choose at most eight reference images.');
    for (const file of files) {
      const hash = await uploadAsset(file);
      changeScene({identity_asset_ids:[...new Set([...current.current.scene.identity_asset_ids,hash])],identity_conditioning:following?'follow':'ip_adapter'});
      await persist();
    }
    setNotice('Reference images saved and enabled for generation. They stay attached as you continue from reviewed frames.');
  }
  const models = catalog?.providers.find(item => item.id === (referenceConditioned ? 'local-sdxl-ip-adapter' : 'local-sdxl'));
  const ready = !!scene?.model_id && models?.available && !runIsActive(execution);
  const shotReady = ready && (!scene.body_motion || (scene.body_motion.plate_asset_id && scene.body_motion.guide_asset_id));
  return <section className="image-workflows scene-studio" aria-label="Iterative scenes">
    <header className="workflow-heading"><div><p className="workflow-eyebrow">IMAGE WORKFLOWS</p><h1>Iterative scenes</h1></div><span className="workflow-badge">{following ? 'Following one character' : 'Review each result before continuing'}</span></header>
    {error && <p className="workflow-error" role="alert">{error}</p>}{notice && <p className="workflow-notice" role="status">{notice}</p>}
    {following && !progress && <ContinuityResult check={execution?.continuity}/>}
    {progress && <div className="workflow-actions"><span role="status">{progress}</span>
      <button onClick={stop} disabled={execution?.status === 'cancelling'}>Stop sequence</button></div>}
    {error && sceneToOpen && <button disabled={busy} onClick={() => run(openRequestedScene)}>Retry opening analyzed scene</button>}
    <ScrollToolbar as="fieldset" label="Scene controls" className="workflow-toolbar" disabled={locked}>
      <select aria-label="Saved iterative scene" value={draft?.id || ""} onChange={e => run(() => load(e.target.value))}><option value="" disabled>Choose a scene</option>{library.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}</select>
      <button onClick={() => run(async () => { accept(await api.create("scene")); setFrames([]); setRuns([]); setExecution(null); await refreshLibrary(); })}>+ New iterative scene</button>
      {draft && <button onClick={() => run(async () => { await refreshLibrary(); setNotice("Scene saved."); })}>{saving ? "Saving…" : dirty ? "Save scene" : "Saved"}</button>}
      {draft && <button className="scene-generate" disabled={!shotReady || locked} onClick={() => following ? generate() : run(async () => { setExecution(await api.execute(current.current)); await history(current.current.id); })}>{scene.source_asset_id ? "Generate next frame" : "Generate first frame"}</button>}
<ActionMenu label="Scene options" actions={[
        draft && {label:'Reload saved', disabled:busy, onClick:() => run(async () => { if (!dirty || await confirmAction("Discard unsaved edits and reload the saved scene?")) { if (savingTask.current) await savingTask.current; await load(draft.id); } }, false)},
        {label:'Refresh models and characters', disabled:busy, onClick:() => run(async () => { setCatalog(await api.catalog()); setCharacters((await faces.listCharacters()).characters); await refreshLibrary(); })},
      ]}/>
    </ScrollToolbar>
    {!draft ? <div className="workflow-empty"><h2>Keep the scene between frames</h2></div> : <div className="workflow-layout">
      <fieldset className="workflow-editor" disabled={locked}>
        <section className="workflow-card"><Field label="Scene name"><input maxLength={120} value={draft.name} onChange={e => change({name:e.target.value})} /></Field>
          <details><summary>Source analysis and notes</summary><textarea aria-label="Scene analysis notes" rows={8} maxLength={8000} value={draft.scene_notes} onChange={e => change({scene_notes:e.target.value})} /></details>
          <Field label="Visible action"><textarea maxLength={400} rows={3} value={state.current_action} onChange={e => changeState({current_action:e.target.value})} /></Field>
          <Field label="Scene continuity"><select value={scene.identity_conditioning || 'off'} onChange={e=>changeScene({identity_conditioning:e.target.value,portrait_motion:null,body_motion:null})}>
            <option value="off">Previous frame and scene description</option>
            <option value="ip_adapter">Reference images and previous frame</option>
            <option value="follow">Follow this character automatically</option>
          </select></Field>
          {following && <SceneContinuity key={draft.id} scene={scene} assets={draft.assets} uploadMotion={uploadMotion}
            changeScene={changeScene} generate={generate} ready={ready}/>}
          <Field label="Visual style"><input maxLength={400} value={state.visual_style} onChange={e => changeState({visual_style:e.target.value})} /></Field>

        </section>
        {SCENE_FIELDS.map(([group, label, fields]) => <details className="workflow-card" key={group} open={group === "character" || group === "body"}><summary><strong>{label}</strong></summary>
          {group === "character" && <>
            <Field label="Upload reference photos"><FreshFileInput type="file" accept="image/png,image/jpeg,image/webp" multiple disabled={busy||runIsActive(execution)} onChange={e=>{const files=[...e.target.files];e.target.value='';if(files.length)void run(()=>uploadReferences(files));}}/></Field>
            <Field label="Add a saved scene image as reference"><select value="" disabled={identityImages.length>=8} onChange={e=>{if(e.target.value)changeScene({identity_asset_ids:[...scene.identity_asset_ids,e.target.value],identity_conditioning:following?'follow':'ip_adapter'});}}><option value="">Choose a scene image</option>{draft.assets.filter(item=>!scene.identity_asset_ids.includes(item.id)).map(item=><option key={item.id} value={item.id}>{item.name}</option>)}</select></Field>
            <Field label="Character Face Bank"><select value={characterId} onChange={e => setCharacterId(e.target.value)}><option value="">Choose a saved character</option>{characters.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}</select></Field><button disabled={!characterId} onClick={() => run(async () => { accept(await api.sceneIdentity(current.current, characterId)); setNotice('Selected identity references copied into this scene and enabled for generation.'); })}>Attach approved identity references</button>
            {identityRemoval.toolbar}<div className="scene-reference-strip">{identityImages.map((image,index) => <div key={image.id}><ImageThumbnail src={api.assetUrl(draft.id, image.id)} alt="Saved character reference" />{identityRemoval.controls(image, `scene reference ${index+1}`)}</div>)}</div>
            {referenceConditioned ? <><Field label="Reference influence"><input type="number" min={0} max={1.5} step={.05} value={scene.reference_scale ?? .6} onChange={e=>changeScene({reference_scale:Number(e.target.value)})}/></Field><p className="workflow-muted">Each frame uses all selected references. Without a starting image, the first reference is also the initial source. Influence guides appearance; likeness and exact continuity still need review.</p></> : <p className="workflow-muted">Saved reference photos are not applied until reference continuity is enabled.</p>}
          </>}
          {fields.map(([key, title]) => <Field key={key} label={title}><input maxLength={400} value={state[group][key]} onChange={e => changeState({[group]:{...state[group], [key]:e.target.value}})} /></Field>)}
        </details>)}
        <section className="workflow-card"><h2>Objects and contact</h2>
          {state.objects.map((obj, index) => <details className="scene-object" key={obj.id} open><summary>{obj.name || `Object ${index + 1}`}</summary>{["name", "appearance", "position", "orientation", "contact", "progression"].map(key => <Field key={key} label={key === "progression" ? "Progression (for example: 70% inserted)" : key[0].toUpperCase() + key.slice(1)}><input maxLength={400} value={obj[key]} onChange={e => changeState({objects:state.objects.map(item => item.id === obj.id ? {...item, [key]:e.target.value} : item)})} /></Field>)}<button onClick={() => changeState({objects:state.objects.filter(item => item.id !== obj.id)})}>Remove object</button></details>)}
          <button disabled={state.objects.length >= 24} onClick={() => changeState({objects:[...state.objects, newSceneObject()]})}>+ Add object</button>
        </section>
        <details className="workflow-card"><summary>Advanced scene state</summary><button onClick={() => setAdvanced(JSON.stringify(state, null, 2))}>Read current fields</button><textarea aria-label="Scene state JSON" className="scene-json" rows={16} value={advanced} onChange={e => setAdvanced(e.target.value)} /><button onClick={() => run(async () => { const saved = await api.save({...current.current, scene:{...current.current.scene, state:JSON.parse(advanced)}}); accept(saved); })}>Apply JSON state</button></details>
      </fieldset>
      <aside className="workflow-inspector">
        <ScenePlanner key={draft.id} workflow={draft} active={active} busy={busy || dirty || saving || runIsActive(execution)} onPropose={proposeScene}
          onApply={(planId,selected) => run(async () => {
            accept(await api.applyScenePlan(current.current,planId,selected));
            setNotice('Reviewed visual actions applied. Check the scene fields, then generate when ready.');
          })} />
        <fieldset className="workflow-card" disabled={locked}><h2>{scene.source_asset_id ? "Continue from a source" : "Create the first frame"}</h2>
          {scene.source_asset_id && <><ProtectedImage className="scene-source" src={api.assetUrl(draft.id, scene.source_asset_id)} alt="Source for next frame" /><button type="button" onClick={()=>changeScene({source_asset_id:null,parent_frame:null})}>Remove source image</button></>}
          <Field label="Starting image"><FreshFileInput type="file" accept="image/png,image/jpeg,image/webp" onChange={e => { const file = e.target.files?.[0]; e.target.value = ""; if (file) run(async () => { const hash = await uploadAsset(file); changeScene({source_asset_id:hash, parent_frame:null}); await persist(); }); }} /></Field>
          <Field label="Owned source image"><select value={scene.source_asset_id || ""} onChange={e => changeScene({source_asset_id:e.target.value || null, parent_frame:null})}><option value="">{referenceConditioned ? 'Use first reference as starting image' : 'Text to image (no source)'}</option>{draft.assets.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}</select></Field>
          {scene.parent_frame && <p className="workflow-muted">Parent frame: {scene.parent_frame.output_id.slice(0, 8)}. Original references are retained; edit only the scene details that change.</p>}
          <Field label="Installed SDXL model"><select value={scene.model_id} onChange={e => changeScene({model_id:e.target.value})}><option value="">Choose a model</option>{scene.model_id && !models?.models.some(item => item.id === scene.model_id) && <option value={scene.model_id}>Unavailable: {scene.model_id}</option>}{models?.models.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}</select></Field>
          <ModelGuidance kind="workflow" model={{id:scene.model_id}} current={scene} resolutionLimits={models?.resolution_limits}
            entry={referenceConditioned?workflowGuidance({provider_slot:'local-sdxl-ip-adapter'}):guidanceFor(scene.model_id,'image')}
            disabled={busy||runIsActive(execution)} onApply={values=>{
              const {steps,guidance_scale,seed,strength,negative_prompt,...sceneChanges}=values;
              change({scene:{...current.current.scene,...sceneChanges,...(strength!==undefined?{denoise:strength}:{})},
                prompt_settings:{...current.current.prompt_settings,...(steps!==undefined?{steps}:{}),...(guidance_scale!==undefined?{guidance:guidance_scale}:{}),...(seed!==undefined?{seed}:{}),...(negative_prompt!==undefined?{negative_prompt}:{})}});
            }}/>
          <ImageGenerationSizing width={scene.width} height={scene.height} allowLongWait={scene.allow_long_wait} waitKey="allow_long_wait" limits={catalog?.providers?.find(provider=>provider.id==='local-sdxl')?.resolution_limits} onChange={changeScene} prefix="Scene " />
          <Field label="Denoising strength"><input type="number" min={0} max={1} step={.01} value={scene.denoise} onChange={e => changeScene({denoise:Number(e.target.value)})} /></Field>
          <div className="workflow-actions">{DENOISE_PRESETS.map(item => <button key={item.value} onClick={() => changeScene({denoise:item.value})}>{item.label}</button>)}</div>

          <div className="workflow-numbers">{[["seed", "Seed (−1 = random)",-1,4294967295,1],["steps","Steps",1,MAX_IMAGE_STEPS,1],["guidance","Guidance",0,MAX_IMAGE_GUIDANCE,.1]].map(([key,label,min,max,step]) => <Field label={label} key={key}><input type="number" min={min} max={max} step={step} value={draft.prompt_settings[key]} onChange={e => change({prompt_settings:{...draft.prompt_settings,[key]:Number(e.target.value)}})} /></Field>)}</div>
          <Field label="Seed when continuing"><select value={scene.continuation_seed || 'advance'} onChange={e=>changeScene({continuation_seed:e.target.value})}><option value="advance">Advance seed for each new frame</option><option value="fixed">Keep the same seed</option></select></Field>
          <p className="workflow-muted">Advancing helps avoid repeating texture artifacts. Restore inputs always restores the recorded seed. Neither choice guarantees exact continuity.</p>
          <Field label="Negative prompt"><textarea maxLength={12000} rows={2} value={draft.prompt_settings.negative_prompt} onChange={e => change({prompt_settings:{...draft.prompt_settings,negative_prompt:e.target.value}})} /></Field>
          <details><summary>Complete prompt for the next frame</summary><p className="workflow-result-text">{scenePrompt(state) || (scene.body_motion ? "Single full-body character, fixed camera" : following && scene.portrait_motion ? "Single character portrait, fixed camera" : "Enter visible scene details above.")}</p></details>

          {models && !models.available && <p className="workflow-muted" role="status">{models.unavailable_reason || 'The local SDXL runtime is not ready.'} You can still edit and save scenes.</p>}
        </fieldset>
        {execution && <section className="workflow-card">
          <h2>Run · {execution.status}</h2>
          {!following && <ContinuityResult check={execution.continuity}/>}
          <WorkflowReceipts record={execution}/>
          <p role="status">{execution.phase}</p>
          {execution.total_steps > 0 && <progress value={execution.step} max={execution.total_steps} aria-label="Scene generation progress" />}
          {execution.error && <p className="workflow-error">{execution.error}</p>}
          {!progress && runIsActive(execution) && <button disabled={execution.status === "cancelling"} onClick={stop}>{execution.status === "cancelling" ? "Stopping safely…" : "Stop generation"}</button>}
        </section>}
        <section className="workflow-card"><h2>Frame history</h2><button disabled={busy} onClick={() => run(() => history(draft.id))}>Refresh history</button>
          {frameRemoval.toolbar}
          {visibleFrames.length < frames.length && <button onClick={() => setRemovedFrames([])}>Restore removed frames</button>}
          {visibleFrames.map(item => <article className="scene-frame" key={item.frame.output_id}>
            <ImageThumbnail src={api.outputUrl(draft.id,item.frame.job_id,item.frame.output_id)} alt={`Scene frame ${item.number}`} />
            {frameRemoval.controls(item, `scene frame ${item.number}`)}
            <p>Frame {item.number} · {item.operation} · seed {item.seed}{item.operation === "img2img" ? ` · denoise ${item.scene.denoise}` : ""}</p>
            <ContinuityResult check={item.continuity}/>
            <div className="workflow-actions">
              <button disabled={locked} onClick={() => run(() => chooseFrame(item.frame,"follow"))}>Follow this character</button>
              <button disabled={locked} onClick={() => run(() => chooseFrame(item.frame,"continue"))}>Use as next source</button>
              <button disabled={locked} onClick={() => run(() => chooseFrame(item.frame,"restore"))}>Restore inputs</button>
              <button disabled={locked} onClick={() => run(() => chooseFrame(item.frame,"branch"))}>Branch from frame</button>
            </div>
            <GenerationReceipt value={{...item.scene,...item.prompt_settings,strength:item.scene.denoise,seed:item.seed}}/>
            <details><summary>State, prompt and generation record</summary><pre>{JSON.stringify(item,null,2)}</pre></details>
          </article>)}
          {!frames.length && <p>No frames yet. Your scene can be saved before a model is available.</p>}
          <details><summary>Analysis and generation attempts</summary>{runs.map(item => <button className="scene-attempt" key={item.id} disabled={locked} onClick={() => run(async () => setExecution(await api.runState(draft.id,item.id)))}>{new Date(item.created_at).toLocaleString()} · {item.status}</button>)}</details>
        </section>
      </aside>
    </div>}
  </section>;
}
