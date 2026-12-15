import { DEFAULT_ADJUSTMENTS } from './imageEditor';

export const originalEdit = { ...DEFAULT_ADJUSTMENTS, flipX: false, flipY: false, stages: [] };
export const initialHistory = { past: [], current: originalEdit, future: [] };
export const hasEdits = edit => edit.stages.length > 0 || edit.flipX || edit.flipY ||
  Object.keys(DEFAULT_ADJUSTMENTS).some(key => edit[key] !== DEFAULT_ADJUSTMENTS[key]);

export function editHistory(history, action) {
  const { past, current, future } = history;
  switch (action.type) {
    case 'undo': return past.length
      ? { past: past.slice(0, -1), current: past.at(-1), future: [current, ...future] }
      : history;
    case 'redo': return future.length
      ? { past: [...past, current], current: future[0], future: future.slice(1) }
      : history;
    case 'change': return {
      past: action.continuing ? past : [...past.slice(-39), current],
      current: action.value, future: [],
    };
    default: throw new Error('Unknown edit action.');
  }
}

export function rotateEdit(edit, direction) {
  // Flips are in screen coordinates, so a quarter turn swaps the axes.
  return { ...edit, rotation: (edit.rotation + 360 + direction * 90) % 360, flipX: edit.flipY, flipY: edit.flipX };
}

export function cropEdit(edit, crop) {
  // Keep the frame's coordinate system, while leaving all sliders editable.
  const { rotation, flipX, flipY, stages } = edit;
  return { ...edit, rotation: 0, flipX: false, flipY: false, stages: [...stages, { rotation, flipX, flipY, crop }] };
}
