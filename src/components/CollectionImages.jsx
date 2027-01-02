import ScrollToolbar from './ScrollToolbar';
import {preventSelectionText} from '../fileSelection';
import ImageThumbnail from "./ImageThumbnail";
import { useEffect, useState } from "react";
import ProtectedImage from "../ImagePrivacy";
import ImageViewer from "./ImageViewer";
import ImageItemActions from "./ImageItemActions";
import { useAnalyzeIterate } from "../AnalyzeIterateContext";
import { PagedResults, usePageSize } from "./CollectionPager";
import BulkActions, { SelectionCheckbox } from "./BulkActions";
import { useSelection, useBatchAction } from "../useSelection";
import * as api from "../imageLibraryApi";
import FileImagesDialog from "./ImageFolderTools";
import { useImageDestinations } from "../ImageDestinations";
import { StitchFrameButton } from './ImageStitcher';
import { selectionInPickOrder } from '../imageStitcher';

export default function CollectionImages({ images, folders = [], tags = [], title = "Saved Images", active = true, onOpenSource, onLock, extraActions = [], folderId, searchQuery, compactView, workspace = false, stitcher }) {
  const iterate = useAnalyzeIterate();
  const destinations = useImageDestinations();
  const [localQuery, setQuery] = useState("");
  const [localCompact, setCompact] = useState(true);
  const query = searchQuery ?? localQuery;
  const compact = compactView ?? localCompact;
  const paging = usePageSize("CollectionImages", workspace ? (compact ? 36 : 18) : (compact ? 12 : 6), 100, [36, 18, 12, 6]);
  const [page, setPage] = useState(0);
  const [view, setView] = useState(null);
  const [filing, setFiling] = useState(null);
  const batch = useBatchAction();
  const filtered = images.filter(image => `${image.name} ${image.origin?.title || ""}`.toLowerCase().includes(query.toLowerCase()));
  const size = paging.size, pages = Math.max(1, Math.ceil(filtered.length / size)), current = Math.min(page, pages - 1);
  useEffect(() => { setPage(0); }, [query, compact]);
  const selection = useSelection(images, item => item.id, title, filtered.slice(current * size, (current + 1) * size));
  const apply = (items, action, verb, confirm) => batch.run({ items, action, verb, confirm, selection, after: api.changed });
  return <section aria-label={title}>
    <PagedResults sizing={paging} label="images" page={current} pages={pages} onChange={setPage}>
      {(above, below) => <>
    <ScrollToolbar as="div" label="Collection controls" className={`collection-toolbar ${workspace ? "image-library-results" : ""}`}>
      {workspace ? <span className="image-library-result-count">{filtered.length} {query ? "matching " : ""}image{filtered.length === 1 ? "" : "s"}</span> : <><h3>{title} ({images.length})</h3><button type="button" onClick={() => setCompact(value => !value)}>{compact ? "Larger thumbnails" : "Compact view"}</button>
      <input type="search" aria-label={`Search ${title}`} value={query} onChange={event => { setQuery(event.target.value); setPage(0); }} placeholder="Search names…" /></>}
      <BulkActions selection={selection} items={filtered} label="images" batch={batch} actions={[
        ...extraActions,
        ...(stitcher ? [{ label: 'Add selected to stitcher', onClick: () => stitcher.add(selectionInPickOrder(selection)) }] : []),
        ...(destinations ? [{ label: "Make GIF from selected", onClick: images => destinations.openGifMaker({ images }) }] : []),
        { label: "Add selected to folder", onClick: setFiling },
        ...(folderId ? [{ label: "Remove selected from folder", onClick: items => apply(items, item => api.edit(item.id, { folder_ids: item.folder_ids.filter(id => id !== folderId) }), "Removed from folder:") }] : []),
        ...(onLock ? [{ label: "Lock selected images", onClick: onLock }] : []),
        { label: "Delete selected copies", danger: true, onClick: items => apply(items, item => api.remove(item.id), "Deleted copies:", `Delete ${items.length} library image copy/copies and their ratings? Source chats, workflows and original uploaded files are unchanged.`) },
      ]} />
      {above}
    </ScrollToolbar>
    {!filtered.length && <p className="gallery-empty">{query ? "No matching images. Try another name." : "No images here yet."}</p>}
    <div className={`image-gallery ${compact ? "image-gallery-compact" : ""}`}>{filtered.slice(current * size, (current + 1) * size).map(image => <div className="gallery-item-row" key={image.id}>
      <SelectionCheckbox selection={selection} item={image} label={`image ${image.name}`} disabled={batch.busy} />
      <button className={`gallery-item ${selection.has(image) ? "is-selected" : ""}`} type="button" disabled={batch.busy} aria-pressed={selection.enabled ? selection.has(image) : undefined} onMouseDown={preventSelectionText} onClick={event => selection.activate(image,event,()=>setView(image.id))}>
        <span className="gallery-thumbnail"><ImageThumbnail src={image.url} alt={image.name} loading="lazy" /></span><span className="gallery-details"><span className="gallery-name">{image.name}</span></span>
      </button>
      <StitchFrameButton stitcher={stitcher} image={image} />
      {selection.has(image) && <ImageItemActions image={image} />}
    </div>)}</div>
      {below}
      </>}
    </PagedResults>
    <ImageViewer active={active && !selection.enabled} selectedId={view} images={filtered.map(image => ({ ...image, session_id: image.origin?.session_id, message_id: image.origin?.message_id, caption: image.rating ? `Preference: ${image.rating}` : "Not rated" }))} onClose={() => setView(null)} onSelect={setView} onOpenSource={onOpenSource} onAnalyze={iterate?.image}
      stitcher={stitcher}
      actions={image => <><div className="collection-annotations"><p>{image.annotations?.caption || "No caption yet."}</p><p>{tags.filter(tag => image.tag_ids?.includes(tag.id)).map(tag => tag.name).join(" · ") || "No image tags yet."}</p></div><button type="button" onClick={() => { setView(null); setFiling([image]); }}>Add to folder</button>{onLock && <button type="button" onClick={() => { setView(null); onLock([image], () => setView(image.id)); }}>Lock image</button>}</>} />
    {filing && <FileImagesDialog images={filing} folders={folders} onClose={() => setFiling(null)} />}
  </section>;
}
