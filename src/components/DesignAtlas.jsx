import { useState, useMemo, useRef, useLayoutEffect, useEffect } from 'react';
import {
  appearanceVariables,
  appearanceThemes,
  accentColors,
  interfaceFonts,
  codeFonts,
  cornerOptions,
  densityOptions,
  surfaceOptions,
  buttonOptions,
  motionOptions,
} from '../appearance';
import { designLayouts, designWidths, serializeDesign } from '../designPlayground';
import { collections, defaults, restoreMix, selectItem, buildPreview } from '../designAtlas';
import { inks, sets } from '../atlasStyles';
import { downloadBlob } from '../downloadBlob';
import './DesignAtlas.css';
import AtlasProfiles from './AtlasProfiles';
import { layouts } from '../atlasLive';

const key = 'local-ai-workstation-atlas-v1';
const appearanceFields = {
  theme: appearanceThemes,
  accent: accentColors,
  font: interfaceFonts,
  codeFont: codeFonts,
  corners: cornerOptions,
  density: densityOptions,
  surface: surfaceOptions,
  buttons: buttonOptions,
  motion: motionOptions,
  contrast: Object.fromEntries(Array.from({ length: 16 }, (_, i) => [75 + i * 5, 75 + i * 5 + '%'])),
};
function choices(values) {
  return Object.fromEntries(Object.keys(values).map((k) => [k, k]));
}
function Field({ label, value, options, change }) {
  return (
    <label className="dp-field">
      {label}
      <select value={value} onChange={(e) => change(e.target.value)}>
        {Object.entries(options).map(([k, v]) => (
          <option key={k} value={k}>
            {v.label || v}
          </option>
        ))}
      </select>
    </label>
  );
}
function Sample({ preview }) {
  const ref = useRef(null);
  useLayoutEffect(() => {
    if (!preview.init) return;
    const node = ref.current,
      root = node.shadowRoot || node.attachShadow({ mode: 'open' });
    // Scope bundled demo handlers and CSS to this sample, including when comparing two copies.
    const style = document.createElement('style'),
      body = document.createElement('div');
    style.textContent = preview.css.replaceAll(':root', ':host').replace(/\bbody\s*\{/g, '.sample-body{');
    body.className = 'sample-body';
    body.innerHTML = preview.body;
    root.replaceChildren(style, body);
    preview.init(body);
  }, [preview]);
  return (
    <div className="da-frame" style={{ maxWidth: { phone: 390, tablet: 768 }[preview.width] }}>
      {preview.init ? (
        <div className="da-demo" ref={ref} />
      ) : (
        <iframe sandbox="" referrerPolicy="no-referrer" title={'Atlas · ' + preview.name} srcDoc={preview.doc} />
      )}
    </div>
  );
}
function swatches(item) {
  if (!item.design) return item.colors;
  const tokens = appearanceVariables(item.design.appearance);
  return ['--bg-primary', '--bg-card', '--text', '--accent'].map((k) => tokens[k]);
}
function save(text, name, type) {
  downloadBlob(new Blob([text], { type: type + ';charset=utf-8' }), name);
}
function load() {
  try {
    return JSON.parse(localStorage.getItem(key));
  } catch {
    return null;
  }
}
export default function DesignAtlas({ active, draft, onUse, onEdit }) {
  const [saved] = useState(load);
  const [layout, setLayout] = useState(() =>
    saved?.layout === '' || Object.hasOwn(layouts, saved?.layout) ? saved.layout : null,
  );
  const [mix, setMix] = useState(() => restoreMix(saved)),
    [group, setGroup] = useState(() => (Object.hasOwn(collections, saved?.group) ? saved.group : 'Presets')),
    [query, setQuery] = useState(''),
    [filter, setFilter] = useState('');
  const [item, setItem] = useState(
      () =>
        Object.values(collections)
          .flat()
          .find((x) => x.name === saved?.item) ?? null,
    ),
    [pinned, setPinned] = useState(null),
    [message, setMessage] = useState('');
  const { design } = mix;
  const preview = useMemo(() => buildPreview(mix, item), [mix, item]);
  const category = (x) => x.category || x.design?.appearance.theme;
  const categories = [...new Set(collections[group].map(category).filter(Boolean))];
  const results = collections[group].filter(
    (x) =>
      (!filter || filter === category(x)) &&
      [x.name, x.tip, category(x), x.design?.layout, x.design?.appearance.accent]
        .join(' ')
        .toLowerCase()
        .includes(query.toLowerCase().trim()),
  );
  useEffect(() => {
    try {
      localStorage.setItem(key, JSON.stringify({ ...mix, group, item: item?.name, layout }));
    } catch {
      setMessage('Cannot save this mix locally. Export HTML to keep it.');
    }
  }, [mix, group, item, layout]);
  function update(patch) {
    setMessage('');
    setMix({ ...mix, ...patch });
  }
  function choose(x) {
    setMix(selectItem(mix, group, x));
    if (group === 'Pages' || group === 'Presets') setLayout(null);
    else if (group === 'Effects' || group === 'Library') setLayout(liveLayout);
    setMessage('');
    if (group !== 'Palettes') setItem(x);
  }
  const layoutOptions = {
    ...designLayouts,
    ...Object.fromEntries(collections.Pages.map((p) => [p.name, p.name])),
  };
  const selectedPage = collections.Pages.includes(item);
  const liveLayout = layout ?? (selectedPage ? item.name : design.layout);
  function loadLook(profile) {
    setMix(restoreMix(profile));
    setLayout(profile.layout);
    setItem(collections.Pages.find((p) => p.name === profile.layout) ?? null);
    setMessage('');
  }
  return (
    <section className="da-shell" aria-label="Design Atlas">
      <div className="da-bar">
        {Object.entries(collections).map(([name, items]) => (
          <button
            key={name}
            aria-pressed={name === group}
            onClick={() => {
              setGroup(name);
              setQuery('');
              setFilter('');
            }}
          >
            {name} · {items.length}
          </button>
        ))}
      </div>
      <div className="da-grid">
        <aside>
          <label className="dp-field">
            Search {group.toLowerCase()}
            <input
              type="search"
              placeholder="Find a design…"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
          </label>
          {categories.length > 0 && (
            <Field
              label="Filter"
              options={{ '': 'All', ...Object.fromEntries(categories.map((c) => [c, c])) }}
              value={filter}
              change={setFilter}
            />
          )}
          <div className="da-list">
            {results.map((x) => (
              <button
                key={x.name}
                aria-pressed={group === 'Palettes' ? mix.ink === x.name : x === item}
                onClick={() => choose(x)}
              >
                {swatches(x) && (
                  <span className="da-colors">
                    {swatches(x).map((color, i) => (
                      <i key={i} style={{ background: color }} />
                    ))}
                  </span>
                )}
                <strong>{x.name}</strong>
                <small>
                  {category(x)}
                  {x.design && ' · ' + x.design.layout}
                </small>
              </button>
            ))}
            {!results.length && <p>No matches. Try a shorter search.</p>}
          </div>
        </aside>
        <div className="da-main">
          <div className="da-bar">
            <h3>{item?.name || designLayouts[design.layout]}</h3>
            <button onClick={() => setPinned(pinned ? null : preview)}>
              {pinned ? 'Unpin ' + pinned.name : 'Pin comparison'}
            </button>
            <button
              onClick={() => {
                loadLook({
                  design: draft,
                  ...draft.appearance.atlas,
                  layout: draft.appearance.atlas?.layout ?? draft.layout,
                });
              }}
            >
              Load Playground draft
            </button>
            <button
              onClick={() => {
                update(defaults);
                if (collections.Effects.includes(item)) setItem(null);
              }}
            >
              Clear effects & palette
            </button>
          </div>
          <div className="da-fields">
            <Field
              label="Page"
              value={
                selectedPage
                  ? item.name
                  : collections.Library.includes(item) || collections.Effects.includes(item)
                    ? 'sample'
                    : design.layout
              }
              options={{
                ...(collections.Library.includes(item) || collections.Effects.includes(item)
                  ? { sample: 'Component sample' }
                  : {}),
                ...layoutOptions,
              }}
              change={(name) => {
                setLayout(null);
                setItem(collections.Pages.find((p) => p.name === name) || null);
                if (Object.hasOwn(designLayouts, name)) update({ design: { ...design, layout: name } });
              }}
            />
            <Field label="Palette" options={choices(inks)} value={mix.ink} change={(ink) => update({ ink })} />
            {Object.entries(sets).map(([k, values]) => (
              <Field
                key={k}
                label={k + ' effect'}
                options={{ '': 'None', ...choices(values) }}
                value={mix[k]}
                change={(value) => {
                  update({ [k]: value });
                  if (collections.Effects.includes(item) && item.category === k)
                    setItem(collections.Effects.find((x) => x.name === value) || null);
                }}
              />
            ))}
            <Field
              label="Width"
              value={design.width}
              options={designWidths}
              change={(width) => update({ design: { ...design, width } })}
            />
          </div>
          <Field
            label="Live workspace layout"
            options={{
              '': 'Original layout',
              ...Object.fromEntries(
                Object.entries(layouts).map(([key, [name, place]]) => [key, name + ' · ' + place]),
              ),
            }}
            value={liveLayout}
            change={setLayout}
          />
          <AtlasProfiles draft={{ ...mix, layout: liveLayout }} onLoad={loadLook} />
          <p>
            Apply uses real workspace shortcuts and panel placement. The sample data, preview width and library
            board stay here. Saved looks switch immediately.
          </p>
          <details>
            <summary>Fine-tune appearance & library pieces · {design.pieces.length} selected</summary>
            <div className="da-fields">
              {Object.entries(appearanceFields).map(([k, opts]) => (
                <Field
                  key={k}
                  label={k === 'codeFont' ? 'Code font' : k[0].toUpperCase() + k.slice(1)}
                  options={opts}
                  value={design.appearance[k]}
                  change={(v) =>
                    update({
                      design: {
                        ...design,
                        appearance: { ...design.appearance, [k]: k === 'contrast' ? Number(v) : v },
                      },
                    })
                  }
                />
              ))}
            </div>
            <div className="da-bar">
              {collections.Library.map((x) => (
                <label key={x.id}>
                  <input
                    type="checkbox"
                    checked={design.pieces.includes(x.id)}
                    onChange={(e) =>
                      update({
                        design: {
                          ...design,
                          pieces: e.target.checked
                            ? [...design.pieces, x.id]
                            : design.pieces.filter((id) => id !== x.id),
                        },
                      })
                    }
                  />{' '}
                  {x.name}
                </label>
              ))}
            </div>
          </details>
          <p>
            {item?.tip ||
              'Try the controls with sample data. Changes here stay separate from your Playground draft.'}
          </p>
          {active && (
            <div className="da-stage">
              {pinned && <Sample key="pinned" preview={pinned} />}
              <Sample key="current" preview={preview} />
            </div>
          )}
          <div className="da-bar">
            <button onClick={() => save(preview.doc, preview.name + '.html', 'text/html')}>Save HTML</button>
            <button onClick={() => save(preview.css, preview.name + '.css', 'text/css')}>Save CSS</button>
            <button
              onClick={() =>
                onEdit?.({
                  kind: 'css',
                  text: preview.css,
                  html: preview.body,
                  url: 'Design Atlas · ' + preview.name,
                })
              }
            >
              Edit CSS ↗
            </button>
            <button onClick={() => save(serializeDesign(design), 'atlas-design.json', 'application/json')}>
              Base JSON
            </button>
            <button
              onClick={() => {
                onUse(design);
                setMessage('Base design loaded in the Playground below. App appearance unchanged.');
              }}
            >
              Use base in Playground
            </button>
          </div>
          <p>
            HTML keeps the full preview. Base JSON and Playground use {designLayouts[design.layout]}, native
            appearance and selected pieces. Using the base replaces the autosaved draft.
          </p>
          <p role="status">{message}</p>
        </div>
      </div>
    </section>
  );
}
