import ImageZoom from './ImageZoom';
import ImageFileActions from './ImageFileActions';
import { useEffect, useRef, useState } from "react";
import { useRefs } from "../useStore";
import { useImageDestinations } from "../ImageDestinations";
import ImageItemActions from "./ImageItemActions";
import ImageSeedControls from "./ImageSeedControls";
import GenerationReceipt from './GenerationReceipt';
import {useImageRemoval} from "./ImageRemovalControls";
import { imagePreviewUrl } from "../imageSources";
import { StitchFrameButton } from './ImageStitcher';
import { ImageBrowseButton, imageBrowseDirection } from './ImageBrowseControls';

export function adjacentImageId(images, selectedId, direction) {
  const index = images.findIndex(image => image.id === selectedId);
  if (index < 0 || !images.length) return null;
  return images[(index + direction + images.length) % images.length].id;
}

export default function ImageViewer({ images, selectedId, onSelect, onClose, onOpenSource, onAnalyze, active = true, actions, renderImage, onRemove, previewOnly = false, stitcher }) {
  const dialog = useRef(null);
  const refs = useRefs();
  const destinations = useImageDestinations();
  const [sending, setSending] = useState(false), [actionError, setActionError] = useState("");
  const [failedSource, setFailedSource] = useState(null), [retry, setRetry] = useState(0);
  const index = images.findIndex(image => image.id === selectedId);
  const image = images[index];
  const source = image ? `${image.id}:${image.url}` : null;
  const open = active && !!image;
  const removal = useImageRemoval(onRemove ? images : [], chosen => {
    onRemove(chosen);
    if (chosen.some(item => item.id === selectedId)) {
      const ids = new Set(chosen.map(item => item.id));
      const next = images.find(item => !ids.has(item.id));
      if (next) onSelect(next.id); else onClose();
    }
  }, {label:'viewer images', disabled:sending});
  useEffect(() => setActionError(""), [selectedId]);

  useEffect(() => {
    if (!open) { dialog.current?.close(); return; }
    const node = dialog.current;
    node.showModal();
    if (refs) refs.imageViewerOpen = true;
    return () => {
      if (refs) refs.imageViewerOpen = false;
      node.close();
    };
  }, [open, refs]);

  function step(direction) { onSelect(adjacentImageId(images, selectedId, direction)); }
  async function take(destination) {
    setSending(true); setActionError("");
    try { await destinations.take(image, destination, images); onClose(); }
    catch (error) { setActionError(error.message); }
    finally { setSending(false); }
  }

  return <dialog ref={dialog} className="image-viewer" aria-label={previewOnly ? "Image preview" : "Image viewer"} onClose={onClose}
    onClick={event => { if (event.target === event.currentTarget) onClose(); }}
    onKeyDown={event => {
      const direction = imageBrowseDirection(event);
      if (!previewOnly && direction) {
        event.preventDefault(); step(direction);
      }
    }}>
    {image && <>
      <header className="image-viewer-header">
        <div><h2>{image.name}</h2><p aria-live="polite">{!previewOnly && `${index + 1} of ${images.length}`}{image.caption ? `${previewOnly ? "" : " · "}${image.caption}` : ""}</p></div>
        <button type="button" autoFocus onClick={onClose} aria-label="Close image viewer">Close ×</button>
      </header>
      <div className="image-viewer-stage">
        {!previewOnly && <ImageBrowseButton direction={-1} disabled={images.length < 2} onStep={step} />}
        {renderImage ? renderImage(image) : failedSource === source ? <div role="alert"><p>This image could not be loaded. You can still browse the other images.</p><button type="button" onClick={() => { setFailedSource(null); setRetry(value => value + 1); }}>Reload image</button></div>
          : <ImageZoom key={`${source}:${retry}`} src={imagePreviewUrl(image.url, {retry})} previewSrc={image.preview_url && imagePreviewUrl(image.preview_url, {retry})} width={image.width} height={image.height} alt={image.name} rotateView={!previewOnly} onError={() => setFailedSource(source)} />}
        {!previewOnly && <ImageBrowseButton direction={1} disabled={images.length < 2} onStep={step} />}
      </div>
      {!previewOnly && <>
        {stitcher && <div className="image-destination-bar" aria-label="Stitch this scene">
          <StitchFrameButton stitcher={stitcher} image={image} always />
          <span aria-live="polite">{stitcher.frames.length} frames chosen · Browse past unwanted attempts</span>
          <button type="button" disabled={stitcher.busy || stitcher.frames.length < 2} onClick={() => { onClose(); stitcher.setOpen(true); }}>Preview stitch</button>
          {stitcher.error && <span role="alert">{stitcher.error}</span>}
        </div>}
        {destinations && <div className="image-destination-bar" aria-label="Use this image"><button disabled={sending} onClick={() => take("workflow")}>Start Workflow</button><button disabled={sending} onClick={() => take("editor")}>Edit Image</button><button disabled={sending} onClick={() => take("gif")}>GIF Maker</button>{sending && <span role="status">Opening image…</span>}</div>}
        <ImageItemActions image={image} chat={!!image.chat_session_id} onChatEdit={onClose} onGenerate={onClose} />
        <ImageSeedControls key={image.id} seed={image.seed} onReuse={onClose} />
        {(image.generation_recipe||image.generationRecipe||image.request||image.submitted_settings)&&<GenerationReceipt value={image}/>}
      </>}
      {actionError && <p className="image-destination-error" role="alert">{actionError}</p>}
      <footer className="image-viewer-footer">
        {!renderImage && <ImageFileActions key={source} image={image} />}
        {onRemove && <div>{removal.toolbar}{removal.controls(image, image.name)}</div>}
        <span>{previewOnly ? "Esc to close" : "← → Browse images · Esc to close"}</span>
        {onAnalyze && <button type="button" className="analyze-iterate-button" onClick={() => { onClose(); onAnalyze(image); }}>Analyze &amp; Iterate</button>}
        {onOpenSource && image.session_id && <button type="button" onClick={() => { onClose(); onOpenSource(image.session_id, image.message_id); }}>Go to source chat</button>}
        {actions?.(image)}
      </footer>
    </>}
  </dialog>;
}
