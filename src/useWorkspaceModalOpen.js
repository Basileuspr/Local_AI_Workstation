import {useEffect,useState} from 'react';
import {dialogPane} from './paneDialog';

// Native views sit above the renderer. Hide them for the same dialogs and
// menus in both the workspace layout and independent Browser windows.
export function useWorkspaceObstructions() {
  const [blocked, setBlocked] = useState(() => new Set());
  useEffect(()=>{
    const update = () => {
      const next = new Set();
      for (const node of document.querySelectorAll('dialog[open], .disclosure-panel:not([hidden]), [popover]:popover-open')) {
        if (!node.getClientRects().length) continue;
        const pane = node.matches('dialog:modal') ? null : dialogPane(node);
        next.add(pane?.dataset.captureTab || '*');
      }
      setBlocked(old => old.size === next.size && [...next].every(id => old.has(id)) ? old : next);
    };
    const observer=new MutationObserver(update);
    observer.observe(document.body,{subtree:true,childList:true,attributes:true,attributeFilter:['open','hidden']});
    document.addEventListener('toggle', update, true);
    update();return ()=>{observer.disconnect();document.removeEventListener('toggle',update,true);};
  },[]);
  return blocked;
}

export function useWorkspaceModalOpen() {
  return useWorkspaceObstructions().size > 0;
}
