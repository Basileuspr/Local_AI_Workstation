import {useEffect, useId, useRef, useState} from 'react';
import './ActionMenu.css';
import {placePopover, trackPopover} from '../panePopover';

// Action-only popovers: editors and their drafts stay in their own workspaces.
// The native top layer keeps menus reachable inside scrolling or pinned panes.
export default function ActionMenu({label = 'More actions', title, actions}) {
  const id = useId(), trigger = useRef(null), panel = useRef(null);
  const [open, setOpen] = useState(false);
  const available = actions.filter(Boolean);
  function position() { placePopover(trigger.current, panel.current); }
  function close() { panel.current?.hidePopover(); trigger.current?.focus({preventScroll:true}); }
  function focusAction(button) {
    if (!button) return;
    button.focus({preventScroll:true});
    // Only scroll this bounded menu, not the surrounding workspace.
    const menu = panel.current;
    const item = button.getBoundingClientRect(), bounds = menu.getBoundingClientRect();
    if (item.top < bounds.top + 4) menu.scrollTop += item.top - bounds.top - 4;
    else if (item.bottom > bounds.bottom - 4) menu.scrollTop += item.bottom - bounds.bottom + 4;
  }
  function show(edge) {
    panel.current.showPopover();
    position();
    if (edge) focusAction([...panel.current.querySelectorAll('button:not(:disabled)')].at(edge === 'last' ? -1 : 0));
  }
  function toggle(event) {
    if (panel.current?.matches(':popover-open')) close();
    else show(event.detail === 0 ? 'first' : null);
  }
  useEffect(() => {
    if (!open) return;
    return trackPopover(trigger.current, position);
  }, [open]);
  function keyboard(event) {
    const buttons = [...panel.current.querySelectorAll('button:not(:disabled)')];
    if (!buttons.length) return;
    const index = buttons.indexOf(document.activeElement);
    let next;
    if (event.key === 'ArrowDown') next = (index + 1) % buttons.length;
    if (event.key === 'ArrowUp') next = (index - 1 + buttons.length) % buttons.length;
    if (event.key === 'Home') next = 0;
    if (event.key === 'End') next = buttons.length - 1;
    if (next !== undefined) { event.preventDefault(); focusAction(buttons[next]); }
  }
  return <span className="action-menu">
    <button ref={trigger} type="button" className="action-menu-trigger" title={title || label}
      aria-expanded={open} aria-controls={id} disabled={!available.length} onClick={toggle}
      onKeyDown={event => {
        if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return;
        event.preventDefault();
        show(event.key === 'ArrowUp' ? 'last' : 'first');
      }}>
      {label} <span aria-hidden="true">⌄</span>
    </button>
    <div id={id} ref={panel} popover="auto" className="action-menu-panel" role="group" aria-label={label}
      onToggle={event => { const showing = event.currentTarget.matches(':popover-open'); setOpen(showing); if (showing) position(); }} onKeyDown={keyboard}>
      {available.map(action => <button type="button" key={action.label} disabled={action.disabled} title={action.title}
        className={action.danger ? 'action-menu-danger' : undefined} onClick={event => { close(); action.onClick(event); }}>{action.label}</button>)}
    </div>
  </span>;
}
