export function clampEmojiPosition(position,width,height,viewportWidth,viewportHeight) {
  return {x:Math.max(8,Math.min(viewportWidth-width-8,Number.isFinite(position?.x)?position.x:8)),
    y:Math.max(8,Math.min(viewportHeight-height-8,Number.isFinite(position?.y)?position.y:8))};
}
