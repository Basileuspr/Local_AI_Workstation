import { describe, expect, it } from 'vitest';
import { parseHTML } from 'linkedom';
import { collections, buildPreview, restoreMix, selectItem } from '../../src/designAtlas';
import { serializeDesign, parseDesign } from '../../src/designPlayground';

describe('Design Atlas', () => {
  it('keeps all presets compatible with the native draft format', () => {
    expect(Object.values(collections).map((items) => items.length)).toEqual([36, 10, 32, 12, 20]);
    for (const { design } of collections.Presets) expect(parseDesign(serializeDesign(design))).toEqual(design);
  });
  it('mounts each bundled demo and exports its handler without enabling scripts in native previews', () => {
    for (const group of Object.keys(collections))
      for (const item of collections[group]) {
        const mix = selectItem(restoreMix(), group, item);
        const preview = buildPreview(mix, item);
        if (['Effects', 'Pages'].includes(group)) {
          const { document } = parseHTML('<html><body>' + preview.body + '</body></html>');
          expect(preview.init).toBeTypeOf('function');
          preview.init(document.body);
          expect(preview.doc).toContain(
            'function ' + (group === 'Pages' ? item.name.replaceAll(' ', '') : 'Favorite') + '(',
          );
        } else expect(preview.doc).not.toContain('<script');
      }
  });
  it('combines treatments, respects reduced motion and rejects foreign styles', () => {
    const mix = restoreMix({ ink: 'Marine', Buttons: 'Pill', Surfaces: 'Grid', Motion: 'Lift' });
    const css = buildPreview(mix, collections.Pages[0]).css;
    for (const text of ['#03242f', '99px', '22px 22px', 'translateY(-7px)']) expect(css).toContain(text);
    mix.design.appearance.motion = 'reduced';
    expect(buildPreview(mix, null).css).not.toContain('translateY(-7px)');
    expect(restoreMix({ Buttons: 'constructor', ink: 'url(bad)' })).toMatchObject({
      Buttons: '',
      ink: 'Workstation colors',
    });
  });
});
