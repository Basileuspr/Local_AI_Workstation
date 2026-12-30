// Gallery and Review can show the same library record. Share only that record's
// pending metadata, never the active slide, filters, or selection.
export function createReviewEdits(edit) {
  const records = new Map();
  return function attach(image, notify) {
    const {id} = image;
    let row = records.get(id);
    if (!row) {
      const caption = image.annotations?.caption || '';
      row = {caption, saved:caption, tags:image.tag_ids || [], listeners:new Set(),
        saving:false, error:'', chain:Promise.resolve()};
      records.set(id, row);
    }
    row.listeners.add(notify);
    function publish(update) {
      const {caption, saved, saving, error, tags} = row;
      for (const listener of row.listeners) listener({caption, saved, saving, error, tags}, update);
    }
    function enqueue(work) {
      row.chain = row.chain.catch(() => {}).then(work);
      return row.chain;
    }
    function save() {
      clearTimeout(row.timer);
      return enqueue(async () => {
        const value = row.caption;
        if (value === row.saved) return;
        row.saving = true;
        row.error = '';
        publish();
        try {
          const result = await edit(id, {caption:value});
          row.saved = value;
          publish({id, annotations:result.annotations});
        } catch (error) {
          row.error = error.message;
          throw error;
        } finally {
          row.saving = false;
          publish();
        }
      });
    }
    publish();
    return {
      save,
      change(value) {
        row.caption = value;
        row.error = '';
        publish();
        clearTimeout(row.timer);
        row.timer = setTimeout(() => save().catch(() => {}), 600);
      },
      removeDeletedTags(removed) {
        if (!row.tags.some(id => removed.has(id))) return;
        row.tags = row.tags.filter(id => !removed.has(id));
        publish({id, tag_ids:row.tags});
      },
      tag(tag, selected) {
        return enqueue(async () => {
          const ids = new Set(row.tags);
          if (selected) ids.add(tag);
          else ids.delete(tag);
          const result = await edit(id, {tag_ids:[...ids]});
          row.tags = result.tag_ids;
          publish({id, tag_ids:row.tags});
        });
      },
      detach() {
        row.listeners.delete(notify);
        if (row.listeners.size) return;
        const last = save();
        last.catch(() => {}).then(() => {
          if (!row.listeners.size && row.chain === last) records.delete(id);
        });
      },
    };
  };
}
