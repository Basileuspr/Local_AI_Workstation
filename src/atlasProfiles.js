import { layouts, treatments } from './atlasLive';
import { normalizeDesign } from './designPlayground';
import { normalizeAppearance } from './appearance';

export const profileKey = 'local-ai-workstation-atlas-profiles-v1';
export function profileFrom(value) {
  const design = normalizeDesign(value?.design);
  delete design.appearance.atlas;
  const layout = typeof value?.layout === 'string' && Object.hasOwn(layouts, value.layout) ? value.layout : '';
  return {
    name: typeof value?.name === 'string' ? value.name.trim().slice(0, 60) : '',
    ...treatments(value),
    layout,
    design,
  };
}
export function profileAppearance(value) {
  const profile = profileFrom(value);
  return normalizeAppearance({ ...profile.design.appearance, atlas: profile });
}
// Reject lossy rewrites of damaged records or fields from an unfamiliar version.
function matches(value, normalized) {
  if (value === normalized) return true;
  if (!value || !normalized || typeof value !== 'object' || typeof normalized !== 'object') return false;
  return Array.isArray(value) === Array.isArray(normalized) &&
    Object.keys(value).length === Object.keys(normalized).length &&
    Object.keys(normalized).every(k => Object.hasOwn(value, k) && matches(value[k], normalized[k]));
}

export function readProfiles(storage, strict = false) {
  const list = JSON.parse(storage.getItem(profileKey) ?? '[]');
  if (!Array.isArray(list)) throw Error('Invalid profile list');
  const names = new Set();
  const profiles = [];
  for (const entry of list) {
    const profile = profileFrom(entry);
    if (!profile.name || names.has(profile.name) || !matches(entry, profile)) {
      if (strict) throw Error('Invalid saved look');
      continue;
    }
    names.add(profile.name);
    profiles.push(profile);
  }
  return profiles;
}
export function saveProfile(value, storage) {
  const next = profileFrom(value);
  if (!next.name) throw Error('Name required');
  const profiles = [next, ...readProfiles(storage, true).filter((p) => p.name !== next.name)];
  storage.setItem(profileKey, JSON.stringify(profiles));
  return profiles;
}
