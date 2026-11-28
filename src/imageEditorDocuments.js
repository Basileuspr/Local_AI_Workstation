export function editorImageGroup(images, selected) {
  const entries = new Map();
  for (const image of [...images, selected]) {
    if (!image?.url) continue;
    const id = `image:${image.id || image.url}`;
    entries.set(id, {id, image, name: image.name || image.filename || 'Image'});
  }
  return [...entries.values()];
}

export function editorFileGroup(files) {
  return Array.from(files, file => ({id: crypto.randomUUID(), file, name: file.name}));
}
