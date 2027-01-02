import { PagedResults, usePageSize } from "./CollectionPager";
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import useEmojiPosition from './useEmojiPosition';
import PaneDialog from './PaneDialog';
import {dialogPane} from '../paneDialog';
import './EmojiPicker.css';

export function insertEmoji(target, emoji, start, end) {
  if (!target?.isConnected || target.disabled || target.readOnly) return false;
  const value = target.value.slice(0, start) + emoji + target.value.slice(end);
  if (target.maxLength >= 0 && value.length > target.maxLength) return false;
  const prototype = target.tagName === "TEXTAREA" ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
  Object.getOwnPropertyDescriptor(prototype, "value").set.call(target, value);
  target.dispatchEvent(new Event("input", { bubbles: true }));
  target.focus(); target.setSelectionRange(start + emoji.length, start + emoji.length);
  return true;
}

export default function EmojiPicker() {
  const [target, setTarget] = useState(null);
  const [open, setOpen] = useState(false);
  const [data, setData] = useState([]);
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState("");
  const [page, setPage] = useState(0);
  const paging = usePageSize("EmojiPicker-limit", 120, 120);
  const [limit, setLimit] = useState(paging.size);
  const [error, setError] = useState("");
  const [collapsed,setCollapsed]=useState(()=>{try{return localStorage.getItem('law-emoji-collapsed-v1')==='true';}catch{return false;}});
  const selection = useRef({ start: 0, end: 0 });
  const dialog = useRef(null);
  const dock=useRef(null);
  const visibleTarget = target?.isConnected && !target.disabled && !target.readOnly && target.getClientRects().length > 0;
  const pane = dialogPane(target);
  const chatSlot = target?.closest(".chat-input-row")?.querySelector(".chat-emoji-slot");
  const launcher=useEmojiPosition('law-emoji-launch-position-v1',dock,visibleTarget&&!chatSlot);
  const panel=useEmojiPosition('law-emoji-panel-position-v1',dialog,open);
  function collapse(value){setCollapsed(value);try{localStorage.setItem('law-emoji-collapsed-v1',String(value));}catch{}}
  function restoreFocus(){
    if (selection.current.target !== target) return;
    if (document.activeElement !== document.body && document.activeElement !== target && !dialog.current?.contains(document.activeElement)) return;
    if(target?.isConnected&&!target.disabled&&!target.readOnly){target.focus();if(target.value===selection.current.value)target.setSelectionRange(selection.current.start,selection.current.end);}
  }
  useEffect(() => {
    const focus = event => {
      const node = event.target;
      if (node.closest?.(".emoji-dialog, .emoji-launch, .emoji-dock")) return;
      if ((node.tagName === "TEXTAREA" || (node.tagName === "INPUT" && ["text", ""].includes(node.type))) && !node.disabled && !node.readOnly && !node.dataset.noEmoji) {
        const nextPane = dialogPane(node);
        if (dialog.current?.open && selection.current.owner && nextPane && nextPane !== selection.current.owner) return;
        if (dialog.current?.open) setOpen(false);
        setTarget(node);
      }
    };
    document.addEventListener("focusin", focus);
    return () => document.removeEventListener("focusin", focus);
  }, []);
  useEffect(() => {
    if (!open) return;
    const owner = selection.current.owner;
    const observer = new MutationObserver(() => { if (owner.hidden) setOpen(false); });
    if (owner) observer.observe(owner, {attributes: true, attributeFilter: ['hidden']});
    panel.reposition();
    import("../emojiCatalog.json").then(module => setData(module.default)).catch(() => setError("Could not load the emoji list."));
    return () => observer.disconnect();
  }, [open]);
  function launch() {
    if(!visibleTarget)return;
    selection.current = { target, start: target.selectionStart ?? target.value.length, end: target.selectionEnd ?? target.value.length,value:target.value, owner:pane };
    setError(""); setOpen(true);
  }
  const matches = data.filter(item => (!category || item.group === category) && `${item.name} ${item.keywords}`.toLowerCase().includes(query.toLowerCase()));
  return <>
    {visibleTarget && createPortal(chatSlot?<button className="emoji-launch" type="button" aria-label="Open emoji picker" onMouseDown={event=>event.preventDefault()} onClick={launch}>😀</button>:
      <div ref={dock} className={`emoji-dock ${collapsed?'is-collapsed':''}`} style={launcher.style}>
        <button className="emoji-launch" type="button" aria-label="Open emoji picker" title="Open emoji · drag to move, or focus and use arrow keys" {...launcher.handlers}
          onClick={event=>{const dragged=launcher.consumeDrag();if(event.detail===0||!dragged)launch();}}>{collapsed?'😀':'😀 Emoji'}</button>
        {!collapsed&&<button type="button" aria-label="Collapse emoji launcher" title="Collapse emoji launcher" onMouseDown={event=>event.preventDefault()} onClick={()=>collapse(true)}>−</button>}
      </div>, chatSlot || target.closest("dialog") || pane?.querySelector('.pane-content') || document.body)}
    <PaneDialog open={open} owner={selection.current.owner} ref={dialog} style={panel.style} className="emoji-dialog" aria-label="Emoji picker" onClose={() => {setOpen(false);restoreFocus();}}>
      <header><h2>Emoji</h2><button type="button" className="emoji-move" aria-label="Move emoji picker" title="Drag to move, or use arrow keys; Shift moves in smaller steps" {...panel.handlers}>↕ Move</button><button type="button" onClick={()=>{collapse(true);setOpen(false);}}>Collapse picker</button><button type="button" onClick={() => setOpen(false)}>Close emoji picker</button></header>
      {collapsed&&!chatSlot&&<button type="button" onClick={()=>collapse(false)}>Expand launcher</button>}
      <input type="search" autoFocus aria-label="Search emoji" placeholder="Search faces, animals, hearts…" value={query} onChange={event => { setQuery(event.target.value); setPage(0); setLimit(paging.size); }} />
      <select aria-label="Emoji category" value={category} onChange={event => { setCategory(event.target.value); setPage(0); setLimit(paging.size); }}><option value="">All categories</option>{[...new Set(data.map(item => item.group))].map(group => <option key={group}>{group}</option>)}</select>
      {error && <p role="alert">{error}</p>}
      <PagedResults sizing={paging} onResize={value => { setPage(0); setLimit(value); }} label="emoji" page={page} pages={Math.ceil(matches.length / paging.size)}
        onChange={value => { setPage(value); setLimit(paging.size); }}>
        <div className="emoji-grid">{matches.slice(page * paging.size, page * paging.size + limit).map(item => <button type="button" key={item.emoji} title={item.name} aria-label={item.name} onClick={() => {
          if (!target?.isConnected || target.disabled || target.readOnly || target.value!==selection.current.value || (target.maxLength >= 0 && target.value.length - (selection.current.end - selection.current.start) + item.emoji.length > target.maxLength)) {
            setError("This field changed, is unavailable, or has reached its length limit. Reopen the picker from the intended field."); return;
          }
          dialog.current.close();
          insertEmoji(target, item.emoji, selection.current.start, selection.current.end);
          setOpen(false);
        }}>{item.emoji}</button>)}</div>
        {!matches.length && <p>No matching emoji.</p>}
      </PagedResults>
      {matches.length > page * paging.size + limit && <button type="button" onClick={() => setLimit(value => value + paging.size)}>Show more emoji</button>}

    </PaneDialog>
  </>;
}
