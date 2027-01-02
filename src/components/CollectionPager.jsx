import { useRef, useState } from "react";
import "./CollectionPager.css";

// A compact view can have a different default from the full gallery.
export function usePageSize(list, fallback, maximum = 100, extra = []) {
  const key = `items-per-page:${list}`;
  const options = [...new Set([5, 10, 20, 25, 50, 100, fallback, maximum, ...extra])]
    .filter(value => value <= maximum).sort((a, b) => a - b);
  const [choice, setChoice] = useState(() => {
    try { return Number(localStorage.getItem(key)); } catch { return null; }
  });
  function change(value) {
    if (!options.includes(value)) return;
    setChoice(value);
    try { localStorage.setItem(key, String(value)); } catch { /* Session only. */ }
  }
  return { size: options.includes(choice) ? choice : fallback, options, change };
}

// Callers use zero-based indexes. The page field and spoken labels start at one.
// A read-only query can defer its expensive count until Last is requested.
export default function CollectionPager({ page, pages, onChange, label, disabled = false,
  className = "", children, onLast, maxPage, hasNext, position, navRef, sizing }) {
  const input = useRef(null);
  const single = pages != null && pages <= 1 && !page;
  if (single && (!sizing || pages === 0)) return null;
  const last = pages == null ? !hasNext : page + 1 >= pages;
  const limit = pages ?? maxPage;
  function jump() {
    const field = input.current;
    if (!disabled && field.reportValidity()) onChange(field.valueAsNumber - 1);
  }
  function step(text, target, unavailable, action) {
    return <button type="button" aria-label={`${text} ${label} page`}
      disabled={disabled || unavailable} onClick={action ?? (() => onChange(target))}>{text}</button>;
  }
  return <nav ref={navRef} className={`collection-pager ${single ? 'single-page' : className}`}
    aria-label={`${label} pages${position ? ' · ' + position : ''}`}>
    {sizing && <label className="pager-size">Items per page
      <select aria-label="Items per page" value={sizing.size} disabled={disabled}
        onChange={event => sizing.change(Number(event.target.value))}>
        {sizing.options.map(value => <option key={value} value={value}>{value}</option>)}
      </select>
    </label>}
    {!single && <>
    {children && <span aria-live="polite">{children}</span>}
    <span className="pager-pair">
      {step("First", 0, !page)}
      {step("Previous", page - 1, !page)}
    </span>
    <span className="pager-pair">
      Page <input ref={input} key={`${page}-${limit}`} type="number" inputMode="numeric"
        aria-label={`${label} page number`} required min={1} max={limit} step={1}
        defaultValue={page + 1} disabled={disabled} onFocus={event => event.target.select()}
        onKeyDown={event => {
          if (event.key === "Enter") { event.preventDefault(); event.stopPropagation(); jump(); }
          if (event.key === "Escape") { event.stopPropagation(); event.target.value = page + 1; }
        }} />
      {pages != null && <span>of {pages}</span>}
      <button type="button" disabled={disabled} onClick={jump}>Go</button>
    </span>
    <span className="pager-pair">
      {step("Next", page + 1, last || page + 1 >= limit)}
      {step("Last", pages - 1, last, onLast)}
    </span>
    </>}
  </nav>;
}
// Both bars share the parent's page state. A render function lets existing
// sticky toolbars keep the upper controls alongside selection actions.
export function PagedResults({ children, summary, onChange, onLast, sizing, onResize, ...props }) {
  const top = useRef(null);
  function navigate(change) {
    const bar = top.current;
    if (bar) {
      const sticky = bar.closest?.('.scroll-toolbar');
      const results = (sticky || bar).nextElementSibling;
      if (results) results.scrollTop = 0;
      const anchor = sticky ? results : bar;
      anchor?.scrollIntoView?.({ block: 'start' });
    }
    change();
  }
  const shared = {
    ...props,
    sizing: sizing && { ...sizing, change: value => navigate(() => {
      sizing.change(value);
      if (onResize) onResize(value);
      else onChange(0);
    }) },
    onChange: value => navigate(() => onChange(value)),
    onLast: onLast && (() => navigate(onLast)),
  };
  const above = <CollectionPager {...shared} position="above" navRef={top}>{summary}</CollectionPager>;
  const below = <CollectionPager {...shared} position="below">{summary}</CollectionPager>;
  return typeof children === 'function' ? children(above, below) : <>{above}{children}{below}</>;
}
