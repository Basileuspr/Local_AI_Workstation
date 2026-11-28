import {filterRecords, timelineGroups} from './library.js';

export function browseDirection(event) {
  if (event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey || event.target.closest('input, textarea, select, video, [contenteditable]:not([contenteditable=false])')) return 0;
  return event.key === 'ArrowLeft' ? -1 : event.key === 'ArrowRight' ? 1 : 0;
}

export function videoGroup(data, filters, grouping) {
  return {runId: data.uiRunId, trash:filters.status === 'trash', ids: timelineGroups(filterRecords(data.records, filters), grouping, filters.order)
    .flatMap(group => group.rows.map(row => row.RecordId))};
}

export function currentVideoGroup(data, group, currentId) {
  if (!data || !group || data.uiRunId !== group.runId) return [];
  const records = new Map(data.records.map(row => [row.RecordId, row]));
  return group.ids.map(id => records.get(id)).filter(row => row && (row.RecordId === currentId || (row.Available !== false && Boolean(row.Trashed) === group.trash)));
}

export function releaseVideo(video) {
  if (!video) return;
  video.clipPreviewCleanup?.(); video.pause(); video.removeAttribute('src'); video.load();
}
