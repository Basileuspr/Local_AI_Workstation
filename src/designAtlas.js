import { defaults, treatments, normalizeAtlas } from './atlasLive';
import { normalizeAppearance } from './appearance';
import { designCSS, designHTML, designExampleCSS, normalizeDesign } from './designPlayground';
import { previewDocument } from './codePreview';
import { stylingExamples } from './stylingLibrary';
import { presets } from './atlasPresets';
import { pages } from './atlasPages';
import { base, inks, sets } from './atlasStyles';
import * as actions from './atlasActions';
import actionSource from './atlasActions.js?raw';

export const collections = {
  Presets: presets,
  Pages: pages,
  Effects: Object.entries(sets).flatMap(([category, group]) =>
    Object.keys(group).map((name) => ({ name, category })),
  ),
  Palettes: Object.keys(inks)
    .slice(1)
    .map((name) => ({ name, colors: inks[name] })),
  Library: stylingExamples.map((e) => ({ ...e, name: e.title, tip: e.description })),
};
export { defaults };
export function restoreMix(value) {
  const design = normalizeDesign(value?.design ?? presets[0].design);
  const style = treatments({ ...design.appearance.atlas, ...value });
  delete design.appearance.atlas;
  return { ...style, design };
}
export function liveAppearance(mix, layout = '') {
  return normalizeAppearance({ ...mix.design.appearance, atlas: normalizeAtlas({ ...mix, layout }) });
}
export function selectItem(mix, group, item) {
  if (group === 'Presets') return restoreMix({ design: item.design });
  if (group === 'Palettes') return { ...mix, ink: item.name };
  if (group === 'Effects') return { ...mix, [item.category]: item.name };
  return mix;
}
function treatment(mix) {
  const { Buttons, Motion, Surfaces } = mix;
  const reduced = mix.design.appearance.motion === 'reduced';
  return [
    Buttons && `button:not(:disabled):not([aria-pressed=true]){${sets.Buttons[Buttons]}}`,
    Surfaces && `:is(article,section.card,.card,.sample-panel,form,details){${sets.Surfaces[Surfaces]}}`,
    Motion &&
      !reduced &&
      `@media(prefers-reduced-motion:no-preference){
 button:not(:disabled){transition:transform .32s,box-shadow .32s,letter-spacing .32s,border-radius .32s,background-color .32s}
 button:not(:disabled):is(:hover,:focus-visible){${sets.Motion[Motion]}}}`,
    'button:focus-visible{outline:3px solid var(--text);outline-offset:5px}',
  ].join('\n');
}
// Only built-in samples reach this renderer. User code stays in the existing script-free viewers.
export function buildPreview(mix, item) {
  const design = { ...mix.design, appearance: liveAppearance(mix) };
  const page = pages.includes(item),
    library = stylingExamples.find((e) => e.id === item?.id);
  const effect = collections.Effects.includes(item);
  const css =
    (library ? designExampleCSS(library, design) : designCSS(design)) +
    (page || effect ? base : '') +
    (page ? item.css : '') +
    treatment(mix);
  let body = library?.html ?? designHTML(design),
    action = '';
  if (page) {
    body = `<main><small>WORKSTATION / ${item.category.toUpperCase()} · DEMO</small><h1>${item.name}</h1>${item.body}</main>`;
    action = item.name.replaceAll(' ', '');
  } else if (effect) {
    body =
      '<main><small>CONTROL SAMPLE</small><article><h2>New composition</h2><p>1024 × 1024 · Draft</p><button class="sample" aria-pressed="false">✦ Favorite</button></article><small>CSS RECIPE</small><pre>' +
      sets[item.category][item.name].split(';').join(';\n') +
      '</pre></main>';
    action = 'Favorite';
  }
  const doc = action
    ? `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${item.name}</title><style>${css}</style><body>${body}<script type="module">${actionSource}\n${action}(document.body)</script></body></html>`
    : previewDocument(body, css);
  return { css, body, doc, init: actions[action], width: design.width, name: item?.name || design.layout };
}
