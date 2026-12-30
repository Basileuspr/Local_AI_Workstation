import { describe, it, expect } from 'vitest';
import { appTabs, appTabLabels } from '../../src/navigation';
import { layouts, liveCSS, normalizeAtlas } from '../../src/atlasLive';
import { sets, inks } from '../../src/atlasStyles';
import { profileAppearance, saveProfile, readProfiles } from '../../src/atlasProfiles';
import { appearanceVariables, defaultAppearance } from '../../src/appearance';
import { reducer } from '../../src/useStore';
import { pickPreferences } from '../../src/preferences';
import { pages } from '../../src/atlasPages';

describe('live Atlas looks', () => {
  it('preserves malformed storage, valid siblings and the prior value after rejected writes', () => {
    const storage = {
      text: null,
      getItem() { return this.text; },
      setItem(key, value) { this.text = value; },
    };
    const [good] = saveProfile({ name: 'Original', ink: 'Marine' }, storage);
    const original = storage.text;
    for (const bad of ['', '{', '{}', 'null', JSON.stringify([good, good]),
      JSON.stringify([good, null]), JSON.stringify([good, { ...good, name: 'Bad', ink: 'unknown' }])]) {
      storage.text = bad;
      if (bad.startsWith('[')) expect(readProfiles(storage)).toEqual([good]);
      expect(() => saveProfile({ name: 'New' }, storage)).toThrow();
      expect(storage.text).toBe(bad);
    }
    storage.text = original;
    storage.setItem = () => { throw Error('Quota exceeded'); };
    expect(() => saveProfile({ name: 'Original', ink: 'Celadon' }, storage)).toThrow('Quota exceeded');
    expect(storage.text).toBe(original);
    expect(readProfiles(storage)).toEqual([good]);
  });
  it('maps every sample page and standard layout to live routes', () => {
    expect(Object.keys(layouts).sort()).toEqual(
      ['chat', 'studio', 'dashboard', ...pages.map((p) => p.name)].sort(),
    );
    for (const [key, [, , routes]] of Object.entries(layouts)) {
      expect(liveCSS({ layout: key })).toContain('#app');
      for (const id of routes) {
        expect(appTabs).toContain(id);
        expect(appTabLabels[id]).toBeTruthy();
      }
    }
  });
  it('limits saved treatments to the built-in CSS and respects reduced motion', () => {
    for (const [group, rules] of Object.entries(sets))
      for (const [key, css] of Object.entries(rules)) {
        expect(liveCSS({ [group]: key })).toContain(css);
      }
    expect(liveCSS({ Motion: 'Lift' }, true)).not.toContain('translateY');
    expect(
      normalizeAtlas({
        Buttons: 'constructor',
        Surfaces: '__proto__',
        Motion: ['Lift'],
        ink: 'url(bad)',
        layout: 'toString',
      }),
    ).toBeNull();
  });
  it('uses the actual palette tokens on the root', () => {
    for (const [ink, colors] of Object.entries(inks))
      if (colors) {
        const v = appearanceVariables({ atlas: { ink } });
        expect([v['--bg-primary'], v['--bg-card'], v['--text']]).toEqual(colors.slice(0, 3));
      }
  });
  it('keeps saved profiles independent, updates a named look, persists appearance and restores the previous combination', () => {
    const storage = {
      getItem() {
        return this.text;
      },
      setItem(k, t) {
        this.text = t;
      },
    };
    const mix = {
      name: 'A',
      layout: 'Color grading',
      Buttons: 'Pill',
      Motion: 'Spring',
      Surfaces: 'Grid',
      ink: 'Marine',
      design: { appearance: { font: 'georgia' }, pieces: ['feature-card'] },
    };
    saveProfile({ ...mix, ink: 'Celadon' }, storage);
    saveProfile({ ...mix, name: 'B', layout: 'dashboard' }, storage);
    saveProfile(mix, storage);
    const profiles = readProfiles(storage);
    expect(profiles).toHaveLength(2);
    expect(profiles[0].design.pieces).toEqual(['feature-card']);
    const first = reducer(
      { appearance: defaultAppearance },
      { type: 'APPLY_LOOK', payload: profileAppearance(profiles[0]) },
    );
    expect(pickPreferences(first).appearance).toMatchObject({
      font: 'georgia',
      atlas: { layout: 'Color grading', Buttons: 'Pill', Motion: 'Spring', Surfaces: 'Grid', ink: 'Marine' },
    });
    const second = reducer(first, { type: 'APPLY_LOOK', payload: profileAppearance(profiles[1]) });
    expect(second.appearance.atlas.layout).toBe('dashboard');
    expect(reducer(second, { type: 'UNDO_LOOK' }).appearance).toEqual(first.appearance);
    expect(reducer(first, { type: 'RESET_APPEARANCE' }).appearance).toEqual(defaultAppearance);
  });
});
