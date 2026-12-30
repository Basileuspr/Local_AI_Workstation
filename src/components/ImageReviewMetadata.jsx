import { forwardRef, useLayoutEffect, useImperativeHandle, useRef, useState } from "react";
import * as api from "../imageLibraryApi";
import ImageTagButtons from "./ImageTagButtons";
import ReviewRecordDetails from './ReviewRecordDetails';
import {createReviewEdits} from '../reviewEdits';

const attachEditor = createReviewEdits(api.edit);
const ImageReviewMetadata = forwardRef(function ImageReviewMetadata({ image, tags, onSaved, onTagsChanged, disabled }, ref) {
  const initial = image.annotations?.caption || "";
  const [{caption, saved, error, saving, tags:selected}, setState] = useState({
    caption:initial, saved:initial, error:'', saving:false, tags:image.tag_ids || [],
  });
  const editor = useRef(null), onSavedRef = useRef(onSaved);
  onSavedRef.current = onSaved;
  useLayoutEffect(() => {
    const client = attachEditor(image, (state, update) => {
      setState(state);
      if (update) onSavedRef.current(update);
    });
    editor.current = client;
    return () => { client.detach(); editor.current = null; };
  }, [image.id]);
  // Catalog deletions in either pane must not be resubmitted by the next toggle.
  const previousTags = useRef(tags);
  useLayoutEffect(() => {
    const available = new Set(tags.map(tag => tag.id));
    const removed = new Set(previousTags.current.map(tag => tag.id).filter(id => !available.has(id)));
    previousTags.current = tags;
    if (removed.size) editor.current.removeDeletedTags(removed);
  }, [tags]);
  useImperativeHandle(ref, () => ({ save: () => editor.current.save() }));
  return <div className="review-metadata">
    <ReviewRecordDetails image={image} />
    <label>Caption / identity notes<textarea className="review-caption" aria-label="Image caption" rows={2} maxLength={10000} value={caption} disabled={disabled} onChange={event => editor.current.change(event.target.value)} placeholder="Add a caption or identity notes…" /></label>
    <div className="review-caption-status"><span role="status">{saving ? "Saving caption…" : caption === saved ? "Caption saved" : "Unsaved caption"}</span><button type="button" disabled={disabled || saving || caption === saved} onClick={() => editor.current.save().catch(() => {})}>Save caption</button></div>
    {error && <p role="alert">{error}</p>}
    <ImageTagButtons tags={tags} selected={selected} onToggle={id => editor.current.tag(id, !selected.includes(id))} onCreated={tag => editor.current.tag(tag.id, true)} onChanged={onTagsChanged} disabled={disabled} />
  </div>;
});
export default ImageReviewMetadata;
