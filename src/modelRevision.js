import { useSyncExternalStore } from 'react';

// Specialized pickers keep their capability filters and refresh after catalog changes.
const listeners = new Set();
let revision = 0;
function subscribe(listener) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}
export function notifyModelChange() {
  revision++;
  listeners.forEach(listener => listener());
}
export function useModelRevision() {
  return useSyncExternalStore(subscribe, () => revision, () => 0);
}
