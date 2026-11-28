import {useEffect, useRef, useState} from 'react';
import {imageBrowseDirection} from './ImageBrowseControls';

export default function VideoViewer({videos, selectedId, onSelect, onClose, active = true}) {
  const dialog = useRef(null), player = useRef(null), preferences = useRef(null);
  const [failed, setFailed] = useState(null);
  const index = videos.findIndex(item => item.id === selectedId), video = videos[index];
  const open = active && !!video;
  useEffect(() => {
    if (!open) return;
    const node = dialog.current;
    node.showModal();
    return () => {player.current?.pause(); node.close();};
  }, [open]);
  useEffect(() => {
    const node = player.current;
    if (!node || !open) return;
    node.src = video.url;
    const saved = preferences.current;
    if (saved) {node.volume = saved.volume; node.muted = saved.muted; node.playbackRate = saved.rate;}
    return () => {node.pause(); node.removeAttribute('src'); node.load();};
  }, [selectedId, video?.url, open]);
  function step(direction) {
    if (videos.length < 2) return;
    const node = player.current;
    if (node) preferences.current = {volume: node.volume, muted: node.muted, rate: node.playbackRate};
    onSelect(videos[(index + direction + videos.length) % videos.length].id);
  }
  return <dialog ref={dialog} className="image-viewer video-viewer" aria-label="Video viewer" onClose={onClose}
    onClick={event => {if (event.target === event.currentTarget) onClose();}}
    onKeyDown={event => {const direction = imageBrowseDirection(event); if (direction) {event.preventDefault(); step(direction);}}}>
    {video && <>
      <header className="image-viewer-header"><div><h2>{video.name}</h2><p aria-live="polite">{index + 1} of {videos.length} videos</p></div><button autoFocus onClick={onClose}>Close ×</button></header>
      <div className="image-viewer-stage">
        <button className="image-viewer-arrow previous" aria-label="Previous video" disabled={videos.length < 2} onClick={() => step(-1)}>‹</button>
        <video key={video.id} ref={player} controls playsInline preload="metadata" src={video.url} aria-label={video.name} onError={() => setFailed(video.id)} />
        <button className="image-viewer-arrow next" aria-label="Next video" disabled={videos.length < 2} onClick={() => step(1)}>›</button>
      </div>
      {failed === video.id && <p role="alert">This video could not be loaded. You can still browse the other videos.</p>}
      <footer className="image-viewer-footer"><span>← → Browse videos · Esc to close</span><a href={video.downloadUrl || video.url} download>Save video</a></footer>
    </>}
  </dialog>;
}
