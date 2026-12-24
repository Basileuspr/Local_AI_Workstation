// Full renderer, synthetic API and isolated storage; never loads a real model.
const fs = require('node:fs'), path = require('node:path'), os = require('node:os'), assert = require('node:assert/strict');
if (!process.versions.electron) {
  const env = { ...process.env }; delete env.ELECTRON_RUN_AS_NODE;
  const child = require('node:child_process').spawn(require('electron'), [__filename], { env, windowsHide: true, stdio: 'inherit' });
  child.on('error', error => { console.error(error); process.exitCode = 1; }); child.on('exit', code => { process.exitCode = code; });
} else {
  const { app, BrowserWindow, protocol } = require('electron');
  const { appAsset, APP_HEADERS } = require('../electron/security');
  const root = path.resolve(__dirname, '..'), work = fs.mkdtempSync(path.join(os.tmpdir(), 'law-research-qa-'));
  app.setPath('userData', path.join(work, 'profile')); app.disableHardwareAcceleration();
  protocol.registerSchemesAsPrivileged([{ scheme: 'app', privileges: { standard: true, secure: true, supportFetchAPI: true, stream: true } }]);
  let win; const checks = [], sleep = ms => new Promise(resolve => setTimeout(resolve, ms));
  const timer = setTimeout(() => { console.error('Research QA timed out', work); app.exit(1); }, 180000);
  app.whenReady().then(async () => {
    const { build } = await import('vite'), react = (await import('@vitejs/plugin-react')).default;
    await build({ configFile: false, root, base: './', plugins: [react()], logLevel: 'error', worker: { format: 'es' }, assetsInclude: ['**/*.bin'],
      define: { __LAW_BUILD_INFO__: JSON.stringify({ build_id: 'research-diagnostic' }) },
      build: { outDir: path.join(work, 'dist'), rollupOptions: { input: path.join(root, 'tests/fixtures/modelProfiles.html') } } });
    protocol.handle('app', request => { const file = appAsset(path.join(work, 'dist'), request.url); return new Response(fs.readFileSync(file), { headers: { ...APP_HEADERS,
      'Content-Type': ({ '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.wasm': 'application/wasm' }[path.extname(file)] || 'application/octet-stream') } }); });
    win = new BrowserWindow({ show: false, width: 1500, height: 1000, webPreferences: { sandbox: true, contextIsolation: true, nodeIntegration: false, backgroundThrottling: false } });
    win.webContents.session.webRequest.onBeforeRequest({ urls: ['http://*/*', 'https://*/*'] }, (_details, callback) => callback({ cancel: true }));
    const js = code => win.webContents.executeJavaScript(code, true);
    const until = async code => { for (let i = 0; i < 180; i++) { if (await js('Boolean(' + code + ')')) return; await sleep(40); } throw Error('Timed out: ' + code); };
    const field = (selector, value) => js(`(()=>{const e=document.querySelector(${JSON.stringify(selector)});Object.getOwnPropertyDescriptor(Object.getPrototypeOf(e),'value').set.call(e,${JSON.stringify(String(value))});e.dispatchEvent(new Event(e.tagName==='SELECT'?'change':'input',{bubbles:true}));})()`);
    const click = selector => js(`document.querySelector(${JSON.stringify(selector)}).click()`);
    const capture = async name => { const [width, height] = win.getSize(); win.setSize(width + 1, height); await sleep(100); win.setSize(width, height); win.webContents.invalidate(); await sleep(240); fs.writeFileSync(path.join(work, name), (await win.webContents.capturePage(undefined, { stayHidden: true, stayAwake: true })).toPNG()); };
    await win.loadURL('app://local/tests/fixtures/modelProfiles.html');
    await until("document.querySelector('#model-select option[value=\"Reasoning model\"]')");
    await field('#model-select', 'Reasoning model');
    await until("document.querySelector('#header .model-status-text')?.textContent.includes('131,072')");
    await js("window.researchQA = { starts: [], decisions: [], stops: [], downloads: [] }");
    await js('(' + function installFixture() {
      const qa = window.researchQA, fallback = window.fetch;
      const json = data => new Response(JSON.stringify(data), { headers: { 'Content-Type': 'application/json' } });
      window.fetch = async (input, options = {}) => {
        const path = new URL(input, location.href).pathname;
        if (path === '/web-system/search') return json({ provider: 'wikipedia' });
        if (!path.startsWith('/coordinator/runs')) return fallback(input, options);
        const body = options.body && JSON.parse(options.body);
        if (path.endsWith('/runs')) {
          if (!body) return json({ runs: qa.run ? [qa.run] : [], warnings: [] });
          qa.starts.push(body);
          qa.run = { ...body, id: String(qa.starts.length).repeat(32), inputs: body, harness_version: 1, status: 'running',
            phase: 'Waiting for you', progress: { round: 1, searches: 0, pages: 0 }, receipts: [], events: [], plan: ['Verify evidence'],
            pending: { id: 'b'.repeat(32), kind: 'search', value: 'wikipedia · solar weather stations' },
            activity: [{ at: 1700000000, round: 1, stage: 'Planning', detail: 'Choosing a search' }] };
        } else if (path.endsWith('/download')) {
          qa.downloads.push(body);
          return new Promise((resolve, reject) => options.signal.addEventListener('abort', () => {
            qa.aborted = true;
            reject(new DOMException('Stopped', 'AbortError'));
          }));
        } else if (path.endsWith('/decision')) {
          qa.decisions.push(body);
          Object.assign(qa.run, { status: 'completed', phase: 'Cited answer ready', pending: null,
            result: { answer: [{ text: 'The station uses solar power.', citations: ['S1'] }],
              files: [{ key: 'c'.repeat(64), url: 'https://field.example.org/guide.pdf', source: 'S1' }],
              sources: [{ id: 'S1', title: 'Field report', url: 'https://field.example.org/', retrieved_at: 1700000001 }] } });
        } else if (path.endsWith('/stop')) {
          qa.stops.push(path);
          Object.assign(qa.run, { status: 'cancelled', phase: 'Stopped', pending: null });
        }
        return json(qa.run);
      };
    }.toString() + ')()');
    await field('#chat-input', 'What powers the station?');
    await click('#input-area [title="Research this question using public sources"]');
    await until("document.querySelector('.chat-research .research-access select')");
    await field('.chat-research .research-access select', 'ask');
    await field('.chat-research .research-settings input[placeholder="All public sites"]', 'field.example.org');
    await capture('research-options.png');
    await click('.chat-research .research-submit');
    await until("document.querySelector('.chat-research-live .research-decision')");
    assert.equal(await js('researchQA.starts[0].policy.searches'), 'ask');
    assert.equal(await js('researchQA.starts[0].goal'), 'What powers the station?');
    assert.equal(await js('researchQA.starts[0].model'), 'Reasoning model');
    assert.equal(await js('researchQA.starts[0].policy.allowed_hosts[0]'), 'field.example.org');
    assert.equal(await js('modelProfileQA.requests.length'), 0);
    await click('.chat-research-live summary');
    await capture('research-live.png');
    await click('.chat-research-live .research-buttons button');
    await until("document.querySelector('.research-answer')?.textContent.includes('[S1]')");
    assert.equal(await js("document.querySelector('.research-reference a').href"), 'https://field.example.org/');
    assert.deepEqual(await js("Object.values(modelProfileQA.sessions)[0].messages.map(m=>m.role)"), ['user', 'assistant']);
    checks.push('Chat runs one research task with the selected model and stores the cited reply in its conversation');
    await click('.research-files summary');
    await click('.research-files [aria-label^="Review download"]');
    await until("document.querySelector('.action-confirmation')?.textContent.includes('https://field.example.org/guide.pdf')");
    await click('.action-confirmation button');
    await until("!document.querySelector('.research-files [aria-label^=\"Review download\"]').disabled");
    assert.equal(await js('researchQA.downloads.length'), 0);
    await click('.research-files [aria-label^="Review download"]');
    await until("document.querySelector('.action-confirmation')");
    await click('.action-confirmation button:last-child');
    await until("researchQA.downloads.length === 1");
    assert.equal(await js('researchQA.downloads[0].expected_url'), 'https://field.example.org/guide.pdf');
    await click('.research-files > button');
    await until("researchQA.aborted && document.querySelector('.research-files').textContent.includes('Download stopped')");
    checks.push('Rejecting a file makes no request and an approved transfer can be stopped');
    await field('#chat-input', '/research Compare storage options');
    await click('#send-btn');
    await until("document.querySelector('.chat-research')");
    assert.equal(await js("document.querySelector('.chat-research .research-access select').value"), 'ask');
    await click('.chat-research .research-submit');
    await until("document.querySelector('.chat-research-live .research-decision')");
    await click('.chat-research-live .research-status button');
    await until("document.querySelectorAll('.research-answer')[1]?.textContent.includes('stopped')");
    assert.equal(await js('researchQA.stops.length'), 1);
    checks.push('The chat command opens review and Stop cancels the task while waiting for permission');
    await field('#chat-input', 'Find details about regional energy storage');
    await click('#input-area [title="Research this question using public sources"]');
    await click('.chat-research .research-submit');
    await until("document.querySelector('.chat-research-live .research-decision')");
    await click('[data-sidebar-route="coordinator"]');
    await until("document.querySelector('[aria-label=\"Coordinator harness\"]')");
    await until("document.querySelector('[aria-label=\"Coordinator task history\"] option[value^=\"research:\"]')");
    await field('[aria-label="Coordinator task history"]', 'research:' + '3'.repeat(32));
    await until("document.querySelector('.coordinator-output .research-decision')");
    await click('.coordinator-output .research-buttons button');
    await until("document.querySelectorAll('.research-answer')[2]?.textContent.includes('[S1]')");
    await until("document.querySelector('.coordinator-research-result')");
    assert.equal(await js('researchQA.decisions.length'), 2);
    checks.push('A Chat task can be approved from Coordinator and returns to the original chat');
    const scope = '.coordinator-harness[aria-label^="Research"] ';
    await until("document.querySelector('.coordinator-harness[aria-label^=Research] option[value=\"Reasoning model\"]')");
    await field(scope + 'textarea', 'Compare release notes');
    await field(scope + '.coordinator-card > label select', 'Reasoning model');
    await field(scope + '.research-access select', 'ask');
    await click(scope + '.coordinator-primary');
    await until("document.querySelector('.coordinator-output .research-decision')");
    await capture('research-coordinator.png');
    win.setSize(405, 900); await sleep(350);
    await js("document.querySelector('.coordinator-output .research-status').scrollIntoView({block:'center'})");
    assert(await js("[...document.querySelectorAll('.coordinator-harness[aria-label^=Research] .research-settings')].every(e=>e.scrollWidth<=e.clientWidth+1)"));
    await capture('research-narrow.png');
    await click(scope + '.research-status button');
    await until('researchQA.stops.length===2');
    checks.push('Coordinator starts and stops research with its own preferences and fits narrow panes');
    assert.deepEqual(await js('workspaceControlsQA.errors'), []);
    console.log(JSON.stringify({ ok: true, checks, artifacts: work }));
  }).catch(async error => {
    console.error(error, { checks, artifacts: work });
    if (win) console.error(await win.webContents.executeJavaScript("JSON.stringify({errors:window.workspaceControlsQA?.errors,view:document.querySelector('[data-capture-tab=coordinator]')?.innerText.slice(0,460),requests:window.workspaceControlsQA?.requests.slice(-10)})"));
    process.exitCode = 1;
  }).finally(() => { clearTimeout(timer); win?.destroy(); app.exit(process.exitCode || 0); });
}
