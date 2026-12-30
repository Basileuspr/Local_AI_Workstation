// Actual app renderer, synthetic API responses, a disposable build and profile.
const fs = require('node:fs'),
  path = require('node:path'),
  os = require('node:os'),
  assert = require('node:assert/strict');
if (!process.versions.electron) {
  const { spawn } = require('node:child_process'),
    env = { ...process.env };
  delete env.ELECTRON_RUN_AS_NODE;
  const child = spawn(require('electron'), [__filename], { env, windowsHide: true, stdio: 'inherit' });
  child.on('error', (error) => {
    console.error(error);
    process.exitCode = 1;
  });
  child.on('exit', (code) => {
    process.exitCode = code;
  });
} else {
  const { app, BrowserWindow, protocol } = require('electron');
  const { appAsset, APP_HEADERS } = require('../electron/security');
  const root = path.resolve(__dirname, '..'),
    work = fs.mkdtempSync(path.join(os.tmpdir(), 'law-atlas-pages-'));
  app.setPath('userData', path.join(work, 'profile'));
  app.disableHardwareAcceleration();
  protocol.registerSchemesAsPrivileged([
    { scheme: 'app', privileges: { standard: true, secure: true, supportFetchAPI: true, stream: true } },
  ]);
  let win;
  const checks = [],
    sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
  const timeout = setTimeout(() => {
    console.error('Design QA timed out', work);
    app.exit(1);
  }, 480000);
  app
    .whenReady()
    .then(async () => {
      const { build } = await import('vite'),
        react = (await import('@vitejs/plugin-react')).default;
      await build({
        configFile: false,
        root,
        base: './',
        plugins: [
          react(),
          {
            name: 'qa-atlas-actions',
            enforce: 'pre',
            transform(code, id) {
              if (!id.endsWith('/src/useStore.jsx')) return;
              // Instrument only this isolated fixture build. No test bridge ships with the app.
              return (
                "import {appTabs as routesQA} from './navigation'; import {layouts as layoutsQA} from './atlasLive'; import {inks as inksQA,sets as setsQA} from './atlasStyles';\n" +
                code.replace(
                  'const [state, dispatch] = useReducer(reducer, undefined, createInitialState);',
                  '$& window.atlasQA = {routes:routesQA,dispatch,layouts:layoutsQA,inks:inksQA,sets:setsQA};',
                )
              );
            },
          },
        ],
        logLevel: 'error',
        worker: { format: 'es' },
        assetsInclude: ['**/*.bin'],
        define: { __LAW_BUILD_INFO__: JSON.stringify({ build_id: 'design-programming-diagnostic' }) },
        build: {
          outDir: path.join(work, 'dist'),
          emptyOutDir: true,
          rollupOptions: { input: path.join(root, 'tests/fixtures/workspaceControls.html') },
        },
      });
      protocol.handle('app', (request) => {
        const file = appAsset(path.join(work, 'dist'), request.url);
        return new Response(fs.readFileSync(file), {
          headers: {
            ...APP_HEADERS,
            'Content-Type':
              { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.wasm': 'application/wasm' }[
                path.extname(file)
              ] || 'application/octet-stream',
          },
        });
      });
      win = new BrowserWindow({
        show: false,
        width: 1440,
        height: 1080,
        webPreferences: {
          sandbox: true,
          contextIsolation: true,
          nodeIntegration: false,
          backgroundThrottling: false,
        },
      });
      const js = (code) => win.webContents.executeJavaScript(code);
      const until = async (code, label) => {
        for (let i = 0; i < 240; i++) {
          if (await js(code)) return;
          await sleep(40);
        }
        throw Error(`Timed out: ${label}`);
      };
      console.log('Artifacts', work);
      await win.loadURL('app://local/tests/fixtures/workspaceControls.html');
      await until('!!window.atlasQA && !!document.querySelector(".workspace-panes")', 'app');
      const routes = await js('window.atlasQA.routes');
      function inspect(id) {
        const p = document.querySelector('[data-capture-tab="' + id + '"]:not([hidden])');
        if (!p) return { id, error: 'missing' };
        const visible = (e) => e.clientWidth && e.clientHeight && e.getClientRects().length;
        const cs = (e) => getComputedStyle(e);
        const label = (e) => e.localName + '.' + String(e.className).split(' ')[0];
        const color = (s) =>
          s
            .match(/^rgb\((\d+), (\d+), (\d+)\)$/)
            ?.slice(1)
            .map(Number);
        const lum = (rgb) =>
          rgb
            .map((v) => v / 255)
            .map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4))
            .reduce((a, v, i) => a + v * [0.2126, 0.7152, 0.0722][i], 0.05);
        const elements = [p, ...p.querySelectorAll('*')].filter(visible);
        const buttons = elements.filter((e) => e.matches('button:enabled'));
        const clipped = [],
          faint = [],
          over = [],
          scroll = [];
        for (const e of elements) {
          const c = cs(e);
          if (e.scrollHeight > e.clientHeight + 5 && ['auto', 'scroll'].includes(c.overflowY))
            scroll.push(label(e));
          if (e.scrollWidth > e.clientWidth + 4 && c.overflowX === 'hidden' && c.textOverflow !== 'ellipsis')
            over.push(label(e));
          if (e.matches('button') && e.scrollWidth > e.clientWidth + 3) clipped.push(label(e));
          if (
            ![...e.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim()) ||
            e.closest('svg,canvas,[contenteditable=true],:disabled, [aria-disabled=true]')
          )
            continue;
          let parent = e,
            bg;
          while (parent && !bg) {
            bg = color(cs(parent).backgroundColor);
            parent = parent.parentElement;
          }
          const fg = color(c.color);
          if (bg && fg && Math.max(lum(fg), lum(bg)) / Math.min(lum(fg), lum(bg)) < 3)
            faint.push(label(e.parentElement) + '>' + label(e) + ' ' + c.color + ' on ' + bg.join(','));
        }
        let scrolled = 0;
        for (const e of elements)
          if (e.scrollHeight > e.clientHeight + 5 && ['auto', 'scroll'].includes(cs(e).overflowY)) {
            const y = e.scrollTop;
            e.scrollTop = y > 0 ? 0 : 5;
            if (e.scrollTop !== y) scrolled++;
            e.scrollTop = y;
          }
        const focusable = buttons.find((e) => e.tabIndex >= 0);
        if (focusable) focusable.focus({ preventScroll: true });
        return {
          id,
          root: [...p.querySelector(':scope > .pane-frame > .pane-content').children].filter(visible).map(label),
          error:
            p.querySelector('.dashboard[role=alert]')?.innerText ||
            (!visible(p) || !elements.length ? 'empty' : null),
          buttons: buttons.length,
          pill: buttons.filter((e) => cs(e).borderRadius === '99px').length,
          grid: elements.filter(
            (e) => cs(e).backgroundImage.includes('22px') || cs(e).backgroundSize.includes('22px 22px'),
          ).length,
          motion: buttons.filter((e) => cs(e).transitionProperty.includes('letter-spacing')).length,
          color: cs(p).getPropertyValue('--bg-primary').trim(),
          scroll: scroll.length,
          scrolled,
          focus: !focusable || document.activeElement === focusable,
          overflow: Math.max(0, p.scrollWidth - p.clientWidth, document.documentElement.scrollWidth - innerWidth),
          clipped: [...new Set(clipped)],
          over: [...new Set(over)],
          faint: [...new Set(faint)].slice(0, 15),
        };
      }
      const looks = [
        null,
        { ink: 'Celadon', Buttons: 'Pill', Surfaces: 'Grid', Motion: 'Lift', layout: 'dashboard' },
        { ink: 'Marine', Buttons: 'Caps', Surfaces: 'Frost', Motion: 'Tracking', layout: 'Color grading' },
      ];
      for (const [width, index] of [
        [1360, 0],
        [1360, 1],
        [460, 0],
        [460, 2],
      ]) {
        win.setSize(width, 850);
        await js(
          'window.atlasQA.dispatch({type:"APPLY_LOOK",payload:{atlas:' + JSON.stringify(looks[index]) + '}})',
        );
        await sleep(200);
        const batch = [];
        for (const id of routes) {
          await js('window.atlasQA.dispatch({type:"SET_SIDEBAR_TAB",payload:' + JSON.stringify(id) + '})');
          await until(`!!document.querySelector('[data-capture-tab="${id}"]:not([hidden])')`, id);
          await until(
            `!document.querySelector('[data-capture-tab="${id}"]').innerText.trim().startsWith('Opening ') && !Array.from(document.querySelectorAll('[data-capture-tab="${id}"] p')).some(e=>e.clientWidth&&/^Opening .+…$/.test(e.textContent))`,
            id + ' ready',
          );
          await sleep(80);
          const result = await js('(' + inspect.toString() + ')(' + JSON.stringify(id) + ')');
          batch.push(result);
        }
        checks.push({ width, index, batch });
        fs.writeFileSync(path.join(work, 'report.json'), JSON.stringify(checks, null, 2));
        console.log(
          width,
          index,
          batch.length,
          'errors',
          batch.filter((x) => x.error).map((x) => x.id),
        );
      }
      const { layouts, inks, sets } = await js('({...window.atlasQA,dispatch:null})');
      const cases = [];
      const cycle = (group, i) => Object.keys(group)[i % Object.keys(group).length];
      const palettes = Object.keys(inks).filter((name) => inks[name]);
      for (const width of [1360, 460]) {
        win.setSize(width, 850);
        await sleep(200);
        for (const [i, layout] of Object.keys(layouts).entries()) {
          const [label, place, links] = layouts[layout];
          const ink = palettes[i % palettes.length];
          const atlas = {
            layout,
            ink,
            Buttons: cycle(sets.Buttons, i),
            Surfaces: cycle(sets.Surfaces, i),
            Motion: cycle(sets.Motion, i),
          };
          const id = layout === 'Research notebook' ? 'knowledge' : links[0];
          await js('window.atlasQA.dispatch({type:"APPLY_LOOK",payload:{atlas:' + JSON.stringify(atlas) + '}})');
          await until(
            `document.querySelector('.atlas-dock strong')?.textContent===${JSON.stringify(label)}`,
            label,
          );
          await js(`document.querySelectorAll('.atlas-dock button')[${links.indexOf(id)}].click()`);
          await until(`!!document.querySelector('[data-capture-tab="${id}"]:not([hidden])')`, id);
          await sleep(120);
          const sample = await js('(' + inspect.toString() + ')(' + JSON.stringify(id) + ')');
          const dock = await js(`(()=>{const d=document.querySelector('.atlas-dock'),r=d.getBoundingClientRect()
          const button=d.querySelector('button:not([aria-current])')
          return {place:d.dataset.place,right:document.getElementById('app').classList.contains('atlas-right'),visible:r.width>0&&r.height>0&&r.top>=0&&r.bottom<=innerHeight,motion:getComputedStyle(button).transitionProperty.includes('letter-spacing')}})()`);
          cases.push({ atlas, width, sample, dock });
          assert.equal(dock.place, place);
          assert.equal(dock.right, width > 900 && place === 'right');
          assert.equal(dock.visible, true, label);
          assert.equal(sample.color, inks[ink][0]);
          assert.equal(sample.error, null);
        }
      }
      fs.writeFileSync(path.join(work, 'layouts.json'), JSON.stringify(cases, null, 2));
      console.log(cases.length, 'layout checks');
      const errors = await js('window.workspaceControlsQA.errors');
      console.log('renderer errors', errors.slice(0, 5));
      // Do not count a suspended page or an error boundary as a successful visit.
      function checkPage(result, label) {
        assert(!result.error, label + ': ' + result.error);
        assert(result.root.length && !result.root.every((tag) => tag === 'p.'), label + ' not mounted');
        assert.equal(result.overflow, 0, label + ' horizontal overflow');
        assert.deepEqual(result.clipped, [], label + ' clipped actions');
        assert.equal(result.scroll, result.scrolled, label + ' scroll range');
        assert(result.focus, label + ' focus');
        // Heuristic for text on opaque solid ancestor backgrounds, not an accessibility certification.
        assert.deepEqual(result.faint, [], label + ' low contrast');
      }
      for (const { width, index, batch } of checks)
        for (const result of batch) {
          const label = result.id + ' ' + width + ' ' + index;
          checkPage(result, label);
          if (index) {
            assert.equal(result.color, inks[looks[index].ink][0], label);
            if (index === 1) assert(result.grid > 0, label + ' missing grid surface');
            if (result.buttons) {
              if (index === 1) assert(result.pill > 0, label + ' no styled actions');
              assert(result.motion > 0, label + ' missing transitions');
            }
          }
        }
      for (const { atlas, width, sample, dock } of cases) {
        checkPage(sample, atlas.layout + ' ' + width);
        assert(dock.motion, atlas.layout + ' dock transitions');
      }
      await js(
        'window.atlasQA.dispatch({type:"APPLY_LOOK",payload:{motion:"reduced",atlas:{layout:"studio",Motion:"Lift"}}})',
      );
      await until("document.documentElement.dataset.uiMotion==='reduced'", 'reduced motion');
      assert.equal(
        await js("getComputedStyle(document.querySelector('.atlas-dock button')).transitionDuration"),
        '0s',
      );
      await js('window.atlasQA.dispatch({type:"RESET_APPEARANCE"})');
      await until("!document.querySelector('#app[data-atlas],.atlas-dock')", 'native reset');
      console.log('Atlas controls, focus, scrolling, motion and reset passed');
      assert.deepEqual(errors, []);
    })
    .catch((e) => {
      console.error(e);
      process.exitCode = 1;
    })
    .finally(() => {
      clearTimeout(timeout);
      win?.destroy();
      app.exit(process.exitCode || 0);
    });
}
