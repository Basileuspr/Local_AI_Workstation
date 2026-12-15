import { useEffect, useReducer, useRef, useState } from 'react';
import { confirmAction } from '../confirmAction';
import { ADJUSTMENT_CONTROLS } from '../imageEditor';
import { cropPixelRect, editorOutputSize, setCropPixel } from '../imageEditorCrop';
import { openEditorImage } from '../imageEditorSession';
import { openEdit, saveEdit } from '../imageManagerApi';
import { cropEdit, editHistory, hasEdits, initialHistory, originalEdit, rotateEdit } from '../imageManagerEdit';
import ImageCropOverlay from './ImageCropOverlay';
import './ImageEditor.css';
import './ImageManagerEditor.css';

function Adjustments({ edit, onChange }) {
  const drag = useRef(null);
  return ['Light', 'Color', 'White balance', 'Texture', 'Effects'].map(group =>
    <details key={group} open={group === 'Light' || undefined}>
      <summary>{group}</summary>
      {ADJUSTMENT_CONTROLS.filter(control => control.group === group).map(({ key, label, min, max, step, unit }) =>
        <label key={key}>
          <span>{label} <output>{edit[key]}{unit}</output></span>
          <input type="range" aria-label={label} min={min} max={max} step={step} value={edit[key]}
            onPointerDown={() => { drag.current = { key, moved: false }; }}
            onLostPointerCapture={() => { drag.current = null; }}
            onPointerUp={() => { drag.current = null; }} onPointerCancel={() => { drag.current = null; }}
            onChange={event => {
              const slider = drag.current?.key === key && drag.current;
              onChange({ ...edit, [key]: Number(event.target.value) }, slider?.moved);
              if (slider) slider.moved = true;
            }} />
        </label>)}
    </details>);
}

export default function ImageManagerEditor({ image, Dialog, onCancel, onSaved }) {
  const [{ past, current: edit, future }, dispatch] = useReducer(editHistory, initialHistory);
  const [source, setSource] = useState(null), [preview, setPreview] = useState(null);
  const [crop, setCrop] = useState(null), [compare, setCompare] = useState(false);
  const [saving, setSaving] = useState(false), [error, setError] = useState('');
  const imageRef = useRef(null), writing = useRef(false);
  const changed = hasEdits(edit);
  const size = source && editorOutputSize(source.width, source.height, edit);
  const rect = crop && cropPixelRect(crop, size.width, size.height);
  const cropped = rect && (rect.width !== size.width || rect.height !== size.height);
  const updating = changed && preview?.edit !== edit;
  const canSave = source && !saving && (!crop || rect) && (changed || cropped);

  useEffect(() => {
    const controller = new AbortController();
    let session;
    async function load() {
      const { file, version } = await openEdit(image, controller.signal);
      if (controller.signal.aborted) return;
      session = await openEditorImage(file);
      if (controller.signal.aborted) { session.close(); return; }
      setSource({ ...session, version, url: URL.createObjectURL(session.blob) });
    }
    load().catch(failure => { if (!controller.signal.aborted) setError(failure.message); });
    return () => { controller.abort(); session?.close(); };
  }, [image]);
  useEffect(() => () => { if (source) URL.revokeObjectURL(source.url); }, [source]);
  useEffect(() => () => { if (preview) URL.revokeObjectURL(preview.url); }, [preview]);
  useEffect(() => {
    if (!source || !changed) return;
    let cancelled = false;
    const timer = setTimeout(async () => {
      try {
        const { blob } = await source.request('preview', edit);
        if (!cancelled) setPreview({ edit, url: URL.createObjectURL(blob) });
      } catch (failure) { if (!cancelled) setError(failure.message); }
    }, 90);
    return () => { cancelled = true; clearTimeout(timer); };
  }, [source, edit, changed]);

  function apply(action) {
    if (!source || writing.current) return;
    setCrop(null); setCompare(false); setError('');
    dispatch(action);
  }
  function change(value, continuing = false) { apply({ type: 'change', value, continuing }); }
  async function cancel() {
    if (writing.current) return;
    if ((changed || cropped) && !await confirmAction(`Discard unsaved changes to ${image.relative}?`)) return;
    onCancel();
  }
  async function save(mode) {
    if (!canSave || writing.current) return;
    writing.current = true; setSaving(true); setCompare(false); setError('');
    try {
      const { blob } = await source.request('export', cropped ? cropEdit(edit, crop) : edit);
      const saved = await saveEdit(image, source.version, mode, blob);
      onSaved(saved, mode);
    } catch (failure) {
      setError(failure.message);
      writing.current = false; setSaving(false);
    }
  }
  function keyDown(event) {
    if (event.key === 'Escape' && crop) {
      event.preventDefault();
      if (!saving) setCrop(null);
      return;
    }
    if (!(event.ctrlKey || event.metaKey) || event.altKey) return;
    const key = event.key.toLowerCase();
    if (key === 's') {
      event.preventDefault(); event.stopPropagation();
      if (!event.repeat) void save(event.shiftKey ? 'copy' : 'replace');
    } else if ((key === 'z' || key === 'y') && !crop && !event.target.matches('input[type=number]')) {
      event.preventDefault(); event.stopPropagation();
      apply({ type: key === 'y' || event.shiftKey ? 'redo' : 'undo' });
    }
  }

  return <Dialog title={`Edit · ${image.relative}`} className="im-edit" onClose={cancel} onKeyDown={keyDown}>
    <div className="im-edit-tools">
      <button disabled={saving || !!crop || !past.length} onClick={() => apply({ type: 'undo' })}>Undo</button>
      <button disabled={saving || !!crop || !future.length} onClick={() => apply({ type: 'redo' })}>Redo</button>
      <button disabled={saving || !!crop || !changed} onClick={() => change(originalEdit)}>Reset</button>
      <button disabled={saving || !!crop || !changed} aria-pressed={compare} onClick={() => setCompare(!compare)}>{compare ? 'Show edited' : 'Show original'}</button>
      <button disabled={!source || saving || updating} aria-pressed={!!crop}
        onClick={() => { setCompare(false); setCrop(crop ? null : [.1, .1, .9, .9]); }}>Crop</button>
      <button disabled={!source || saving || !!crop} onClick={() => change(rotateEdit(edit, -1))}>Rotate left</button>
      <button disabled={!source || saving || !!crop} onClick={() => change(rotateEdit(edit, 1))}>Rotate right</button>
      <button disabled={!source || saving || !!crop} onClick={() => change({ ...edit, flipX: !edit.flipX })}>Flip horizontal</button>
      <button disabled={!source || saving || !!crop} onClick={() => change({ ...edit, flipY: !edit.flipY })}>Flip vertical</button>
    </div>
    <div className="im-edit-workspace">
      <div className="im-edit-canvas">
        {source ? <img ref={imageRef} src={compare || !changed || !preview ? source.url : preview.url}
          alt={`${compare ? 'Original' : 'Edited'} preview of ${image.relative}`} draggable={false} />
          : !error && <p role="status">Opening original…</p>}
        {crop && <ImageCropOverlay imageRef={imageRef} box={crop} onChange={setCrop} disabled={saving} />}
        {source && <small role="status">{compare ? 'Original' : updating ? 'Updating…' : 'Edited'} · {image.format} · {compare ? source.width : rect?.width || size.width} × {compare ? source.height : rect?.height || size.height}</small>}
      </div>
      <fieldset className="im-edit-panel" disabled={!source || saving} aria-label={crop ? 'Crop controls' : 'Image adjustments'}>
        {crop ? <>
          <h3>Crop</h3>
          <p>Drag the corners or enter pixel values. Save includes the selected crop.</p>
          <div className="im-edit-bounds">
            {[['x', 'Left'], ['y', 'Top'], ['width', 'Width'], ['height', 'Height']].map(([key, label]) =>
              <label key={key}>{label}<input type="number" aria-label={`Crop ${label.toLowerCase()}`} min={key === 'x' || key === 'y' ? 0 : 1}
                max={key === 'x' || key === 'width' ? size.width : size.height} value={rect?.[key] ?? ''}
                onChange={event => { if (event.target.value) setCrop(setCropPixel(crop, size, key, Number(event.target.value))); }} /></label>)}
          </div>
          <button disabled={!cropped} onClick={() => change(cropEdit(edit, crop))}>Apply crop</button>
          <button onClick={() => setCrop(null)}>Cancel crop</button>
        </> : <Adjustments edit={edit} onChange={change} />}
      </fieldset>
    </div>
    {error && <p role="alert" className="im-error">{error}</p>}
    <footer>
      <span>Save replaces the original {image.format} file with an 8-bit image. Some metadata may be lost.</span>
      <button disabled={saving} onClick={cancel}>Cancel</button>
      <button disabled={!canSave} title="Save beside the original (Ctrl+Shift+S)" onClick={() => save('copy')}>Save a copy</button>
      <button disabled={!canSave} className="im-edit-save" title="Save to the original file (Ctrl+S)" onClick={() => save('replace')}>{saving ? 'Saving…' : 'Save'}</button>
    </footer>
  </Dialog>;
}
