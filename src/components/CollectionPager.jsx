import { useRef } from "react";
import "./CollectionPager.css";

// Callers use zero-based indexes. The page field and spoken labels start at one.
// A read-only query can defer its expensive count until Last is requested.
export default function CollectionPager({ page, pages, onChange, label, disabled = false,
  className = "", children, onLast, maxPage, hasNext }) {
  const input = useRef(null);
  if (pages != null && pages <= 1 && !page) return null;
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
  return <nav className={`collection-pager ${className}`} aria-label={`${label} pages`}>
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
  </nav>;
}
