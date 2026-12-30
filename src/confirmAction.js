import './confirmAction.css';
import {actionPane, openPaneLayer} from './paneDialog';

const pending = new WeakMap();

// Native synchronous JS dialogs can leave the Windows renderer unable to type.
// Serialize requests within their owner. A confirmation in another pane can
// proceed independently, even when this one is waiting for a decision.
export function confirmAction(message, {notice = false} = {}) {
  const pane = actionPane();
  const owner = pane || document;
  const show = () => new Promise(resolve => {
    if (pane && (!pane.isConnected || pane.hidden)) { resolve(false); return; }
    const previous = document.activeElement;
    const dialog = document.createElement('dialog');
    dialog.className = 'action-confirmation';
    dialog.setAttribute('aria-label', notice ? 'Notice' : 'Confirm action');
    const text = document.createElement('p');
    text.textContent = message;
    const actions = document.createElement('div');
    const cancel = document.createElement('button');
    cancel.type = 'button'; cancel.textContent = notice ? 'Close' : 'Cancel';
    const accept = document.createElement('button');
    accept.type = 'button'; accept.textContent = 'Confirm';
    cancel.onclick = () => dialog.close('cancel');
    accept.onclick = () => dialog.close('confirm');
    actions.append(cancel);
    if (!notice) actions.append(accept);
    dialog.append(text, actions);
    dialog.addEventListener('close', () => {
      const confirmed = dialog.returnValue === 'confirm';
      dialog.remove();
      if (!pane && document.hasFocus() && previous?.isConnected && !previous.closest('[hidden], [inert]') && previous.getClientRects().length) previous.focus({preventScroll: true});
      resolve(confirmed);
    }, {once: true});
    if (pane) {
      const layer = document.createElement('div');
      layer.append(dialog);
      openPaneLayer(pane, layer, dialog);
    } else {
      document.body.append(dialog);
      dialog.showModal();
    }
  });
  const result = (pending.get(owner) || Promise.resolve()).then(show);
  pending.set(owner, result.catch(() => {}));
  return result;
}
