import {useState} from 'react';

// The Gallery is portaled from the sidebar. Use the actual pane that received
// the interaction, including when opening a second dialog over a preview.
export function dialogPane(node = globalThis.document?.activeElement) {
  return node?.closest?.('.workspace-panes.split-chat > [data-capture-tab], .workspace-panes > [data-capture-tab][hidden]') || null;
}

// A delayed save or file read must not take the caret back from another pane.
export function canRestorePaneFocus(node) {
  if (!node?.isConnected || node.closest('[hidden],[inert]')) return false;
  const owner = dialogPane(node);
  if (!owner) return true;
  const active = node.ownerDocument.activeElement;
  return node.ownerDocument.hasFocus() && (active === node.ownerDocument.body || owner.contains(active));
}

// Sidebar panels can act on either member of the current pair.
export function actionPane(node = document.activeElement) {
  const tab = node?.closest?.('[data-capture-sidebar]')?.dataset.captureSidebar;
  return tab ? document.querySelector(`.workspace-panes.split-chat > [data-capture-tab="${tab}"]:not([hidden])`) : dialogPane(node);
}

// Providers above AppLayout may receive requests from both panes. Keep drafts
// separate, including while the originating pane is hidden.
export function usePaneRequests() {
  const [requests, setRequests] = useState([]);
  function open(request, owner = dialogPane()) {
    setRequests(current => [...current.filter(item => item.owner !== owner), {...request, owner}]);
  }
  function close(request) {
    setRequests(current => current.filter(item => item !== request));
  }
  return [requests, open, close];
}

export function openPaneLayer(pane, layer, dialog) {
  const frame = pane.querySelector(':scope > .pane-frame');
  const previous = document.activeElement;
  const focusedPane = dialogPane(previous);
  const keepFocus = pane.hidden || (focusedPane && focusedPane !== pane);
  let backdrop = false;
  function cancel(event) {
    if (event.defaultPrevented || event.key !== 'Escape' || dialog.querySelector(':popover-open')) return;
    event.preventDefault();
    event.stopPropagation();
    dialog.requestClose();
  }
  function start(event) { backdrop = event.target === layer; }
  function click(event) {
    if (backdrop && event.target === layer) dialog.requestClose();
    backdrop = false;
  }
  function updateStack() {
    for (const child of frame.children) child.inert = child !== frame.lastElementChild;
  }
  function closed() { if (!dialog.open) release(); }
  function release() {
    if (layer.parentNode !== frame) return;
    const restore = layer.contains(document.activeElement) || document.activeElement === document.body;
    layer.removeEventListener('keydown', cancel);
    layer.removeEventListener('pointerdown', start);
    layer.removeEventListener('click', click);
    dialog.removeEventListener('close', closed);
    layer.remove();
    updateStack();
    if (!keepFocus && restore && document.hasFocus() && previous?.isConnected && !previous.closest('[hidden],[inert]')) {
      previous.focus({preventScroll: true});
    }
  }
  layer.className = 'pane-dialog-layer';
  layer.addEventListener('keydown', cancel);
  layer.addEventListener('pointerdown', start);
  layer.addEventListener('click', click);
  dialog.addEventListener('close', closed);
  frame.append(layer);
  updateStack();
  // show() would move the caret even if a slow request finished after the
  // user resumed typing in another pane. Open passively in that case.
  if (keepFocus) dialog.open = true;
  else dialog.show();
  return release;
}
