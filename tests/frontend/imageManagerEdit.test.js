import { expect, it } from 'vitest';
import { cropPixelRect, editorOutputSize, setCropPixel } from '../../src/imageEditorCrop';
import { cropEdit, editHistory, hasEdits, initialHistory, originalEdit, rotateEdit } from '../../src/imageManagerEdit';

it('uses one undo step per slider drag and clears redo on a new change', () => {
  const first = editHistory(initialHistory, { type: 'change', value: { ...originalEdit, brightness: 1 } });
  const last = editHistory(first, { type: 'change', value: { ...originalEdit, brightness: 24 }, continuing: true });
  expect(last.past).toEqual([originalEdit]);
  const undone = editHistory(last, { type: 'undo' });
  expect(hasEdits(undone.current)).toBe(false);
  expect(editHistory(undone, { type: 'redo' })).toEqual(last);
  const other = editHistory(undone, { type: 'change', value: rotateEdit(originalEdit, -1) });
  expect(other.future).toEqual([]);
  expect(editHistory(other, { type: 'redo' })).toBe(other);
});

it('rotates the flip axes and keeps slider values adjustable after successive crops', () => {
  const flipped = { ...originalEdit, flipX: true, contrast: 20 };
  const rotated = rotateEdit(flipped, 1);
  expect(rotated).toMatchObject({ rotation: 90, flipY: true, flipX: false });
  expect(rotateEdit(rotated, -1)).toEqual(flipped);
  const cropped = cropEdit(rotated, [.25, 0, .75, 1]);
  expect(cropped).toMatchObject({ contrast: 20, rotation: 0, flipY: false, flipX: false });
  expect(cropped.stages[0]).toEqual({ rotation: 90, flipX: false, flipY: true, crop: [.25, 0, .75, 1] });
  const again = cropEdit(rotateEdit(cropped, -1), [0, .5, 1, 1]);
  expect(editorOutputSize(640, 400, again)).toEqual({ width: 640, height: 100 });
  expect(hasEdits({ ...again, contrast: 0 })).toBe(true);
  expect(hasEdits(rotateEdit(rotateEdit(originalEdit, -1), 1))).toBe(false);
});

it('keeps crop pixel fields inside the current frame, down to one pixel', () => {
  const size = { width: 320, height: 240 };
  let box = [0, 0, 1, 1];
  box = setCropPixel(box, size, 'x', 319);
  box = setCropPixel(box, size, 'y', 240);
  box = setCropPixel(box, size, 'width', 999);
  expect(cropPixelRect(box, 320, 240)).toEqual({x:319, y:239, width:1, height:1});
  expect(setCropPixel(box, size, 'height', NaN)).toBe(box);
});
