import {useImperativeHandle, useLayoutEffect, useRef, useState} from 'react';
import {createPortal} from 'react-dom';
import {dialogPane, openPaneLayer} from '../paneDialog';
import './PaneDialog.css';

// Keep the same React tree and dialog element across resizes. Only the portal
// container moves, so a scrolled editor or transformed ancestor can't clip it.
export default function PaneDialog({ref, open = true, owner, portal = false, onClose, ...props}) {
  const anchor = useRef(null), dialog = useRef(null);
  const [layer] = useState(() => globalThis.document?.createElement('div'));
  useImperativeHandle(ref, () => dialog.current, []);
  useLayoutEffect(() => {
    const node = dialog.current;
    const pane = open && (owner || dialogPane(anchor.current));
    if (pane) {
      const release = openPaneLayer(pane, layer, node);
      return () => { release(); node.close(); };
    }
    layer.className = 'dialog-inline';
    (portal ? document.body : anchor.current).append(layer);
    if (open) node.showModal();
    return () => { if (node.open) node.close(); layer.remove(); };
  }, [!!open, owner, portal, layer]);

  // A close event is queued and can arrive after the same dialog reopens.
  const content = <dialog {...props} ref={dialog} onClose={event => {
    if (!event.currentTarget.open) onClose?.(event);
  }} />;
  if (!layer) return content;
  return <><div className="dialog-inline" ref={anchor} />{createPortal(content, layer)}</>;
}
