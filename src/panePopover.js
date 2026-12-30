import {dialogPane} from './paneDialog';

// Top-layer popovers escape overflow clipping. Constrain them to the visible
// part of their pane, including while dragging a divider or scrolling a stack.
export function placePopover(anchor, node, {align = 'right', gap = 4} = {}) {
  if (!node || !anchor) return;
  const rect = anchor.getBoundingClientRect(), pane = dialogPane(anchor)?.getBoundingClientRect();
  const left = Math.max(0, pane?.left ?? 0) + 8, top = Math.max(0, pane?.top ?? 0) + 8;
  const right = Math.min(innerWidth, pane?.right ?? innerWidth) - 8;
  const bottom = Math.min(innerHeight, pane?.bottom ?? innerHeight) - 8;
  node.style.maxHeight = `${Math.max(0, bottom - top)}px`;
  node.style.maxWidth = `${Math.max(0, right - left)}px`;
  const {width, height} = node.getBoundingClientRect();
  const x = align === 'right' ? rect.right - width : rect.left;
  const y = rect.bottom + gap + height <= bottom ? rect.bottom + gap : rect.top - height - gap;
  node.style.left = `${Math.max(left, Math.min(x, right - width))}px`;
  node.style.top = `${Math.max(top, Math.min(y, bottom - height))}px`;
}

export function trackPopover(anchor, position) {
  const observer = new ResizeObserver(position);
  const pane = dialogPane(anchor);
  if (pane) observer.observe(pane);
  window.addEventListener('resize', position);
  window.addEventListener('scroll', position, true);
  return () => {
    observer.disconnect();
    window.removeEventListener('resize', position);
    window.removeEventListener('scroll', position, true);
  };
}
