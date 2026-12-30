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
export function readProfiles(storage) {
  const list = JSON.parse(storage.getItem(profileKey) || '[]');
  if (!Array.isArray(list)) throw Error('Invalid profile list');
  return list.map(profileFrom).filter((x) => x.name);
}
export function saveProfile(value, storage) {
  const next = profileFrom(value);
  if (!next.name) throw Error('Name required');
  const profiles = [next, ...readProfiles(storage).filter((p) => p.name !== next.name)];
  storage.setItem(profileKey, JSON.stringify(profiles));
  return profiles;
}
