// Full production renderer in a disposable profile; synthetic import API only.
const fs = require('node:fs'), path = require('node:path'), os = require('node:os'), assert = require('node:assert/strict');
if (!process.versions.electron) {
  const env = { ...process.env }; delete env.ELECTRON_RUN_AS_NODE;
  const child = require('node:child_process').spawn(require('electron'), [__filename], { env, windowsHide: true, stdio: 'inherit' });
  child.on('error', error => { console.error(error); process.exitCode = 1; }); child.on('exit', code => { process.exitCode = code; });
} else {
  const { app, BrowserWindow, protocol } = require('electron');
  const { appAsset, APP_HEADERS } = require('../electron/security');
  const root = path.resolve(__dirname, '..'), work = fs.mkdtempSync(path.join(os.tmpdir(), 'law-actions-qa-'));
  app.setPath('userData', path.join(work, 'profile')); app.disableHardwareAcceleration();
  protocol.registerSchemesAsPrivileged([{ scheme: 'app', privileges: { standard: true, secure: true, supportFetchAPI: true, stream: true } }]);
  let win; const checks = [], network = [], sleep = ms => new Promise(resolve => setTimeout(resolve, ms));
  const timer = setTimeout(() => { console.error('Actions QA timed out', work); app.exit(1); }, 180000);
  app.whenReady().then(async () => {
    const { build } = await import('vite'), react = (await import('@vitejs/plugin-react')).default;
    await build({ configFile: false, root, base: './', plugins: [react()], logLevel: 'error', worker: { format: 'es' }, assetsInclude: ['**/*.bin'],
      define: { __LAW_BUILD_INFO__: JSON.stringify({ build_id: 'actions-diagnostic' }) },
      build: { outDir: path.join(work, 'dist'), rollupOptions: { input: path.join(root, 'tests/fixtures/actionsBoard.html') } } });
    protocol.handle('app', request => { const file = appAsset(path.join(work, 'dist'), request.url); return new Response(fs.readFileSync(file), { headers: { ...APP_HEADERS,
      'Content-Type': ({ '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.wasm': 'application/wasm' }[path.extname(file)] || 'application/octet-stream') } }); });
    win = new BrowserWindow({ show: false, width: 1500, height: 1100, webPreferences: { sandbox: true, contextIsolation: true, nodeIntegration: false, backgroundThrottling: false } });
    win.webContents.session.webRequest.onBeforeRequest({ urls: ['http://*/*', 'https://*/*'] }, (details, callback) => { network.push(details.url); callback({ cancel: true }); });
    win.webContents.session.on('will-download', (event, item) => { event.preventDefault(); item.cancel(); });
    const js = code => win.webContents.executeJavaScript(code, true);
    const until = async code => { for (let i = 0; i < 180; i++) { if (await js(code)) return; await sleep(40); } throw Error('Timed out: ' + code); };
    const click = text => js(`[...document.querySelectorAll('button')].find(b=>b.textContent===${JSON.stringify(text)} && b.getClientRects().length).click()`);
    const labelClick = label => js(`document.querySelector('[aria-label='+CSS.escape(${JSON.stringify(label)})+']').click()`);
    const field = async (label, value) => {
      await until(`[...document.querySelectorAll('.actions-workspace label')].some(l=>l.firstChild?.textContent===${JSON.stringify(label)})`);
      return js(`(()=>{const l=[...document.querySelectorAll('.actions-workspace label')].find(l=>l.firstChild?.textContent===${JSON.stringify(label)});const e=l.querySelector('input,select,textarea');Object.getOwnPropertyDescriptor(Object.getPrototypeOf(e),'value').set.call(e,${JSON.stringify(value)});e.dispatchEvent(new Event(e.tagName==='SELECT'?'change':'input',{bubbles:true}));})()`);
    };
    const route = tab => js(`document.querySelector('[data-sidebar-route="${tab}"]').click()`);
    const upload = (name, text) => js(`(()=>{const input=document.querySelector('.actions-workspace input[type=file]'),dt=new DataTransfer();dt.items.add(new File([${JSON.stringify(text)}],${JSON.stringify(name)}));input.files=dt.files;input.dispatchEvent(new Event('change',{bubbles:true}));})()`);
    const capture = async name => { const [width, height] = win.getSize(); win.setSize(width + 1, height); await sleep(100); win.setSize(width, height); win.webContents.invalidate(); await sleep(250); fs.writeFileSync(path.join(work, name), (await win.webContents.capturePage(undefined, { stayHidden: true, stayAwake: true })).toPNG()); };
    await win.loadURL('app://local/tests/fixtures/actionsBoard.html'); await until("!!document.querySelector('[data-sidebar-route=actions]')");
    assert.equal(await js("!!document.querySelector('.actions-workspace')"), false);
    await route('actions'); await until("!!document.querySelector('.actions-workspace')");
    await labelClick('Actions information'); await until("!!document.querySelector('.workspace-info-dialog[open]')"); await labelClick('Close Actions information');
    await click('Add note'); await field('Note title', 'Night Light — 12:15 AM'); await field('Note text', 'Open Windows settings and review the Night Light schedule.'); await click('Save note');
    await until('actionsQA.getBoard().notes.length===1');
    await labelClick('Add note inside Night Light — 12:15 AM'); await field('Note title', 'Evening checklist'); await field('Note text', 'Dim the lights. Save your work.'); await click('Save note');
    await until('actionsQA.getBoard().notes.length===2');
    assert(await js('actionsQA.getBoard().notes[1].parentId===actionsQA.getBoard().notes[0].id'));
    await js("document.querySelector('.actions-card:not(.nested) .actions-title').click()"); await until("!document.querySelector('.actions-card.nested')");
    await js("document.querySelector('.actions-card:not(.nested) .actions-title').click()"); await until("!!document.querySelector('.actions-card.nested')");
    checks.push('Navigation and help open the lazy workspace; saved notes expand, collapse and nest');
    await js("document.querySelector('.actions-grip').dispatchEvent(new KeyboardEvent('keydown',{key:'ArrowRight',shiftKey:true,bubbles:true}))");
    assert.equal(await js('actionsQA.getBoard().notes[0].x'), 82);
    await js("document.querySelector('.actions-grip').scrollIntoView({block:'center'})");
    await sleep(150);
    const grip = await js("(()=>{const r=document.querySelector('.actions-grip').getBoundingClientRect();return {x:Math.round(r.x+r.width/2),y:Math.round(r.y+r.height/2)}})()");
    win.webContents.debugger.attach('1.3');
    await win.webContents.debugger.sendCommand('Input.dispatchMouseEvent', { type: 'mouseMoved', ...grip });
    await win.webContents.debugger.sendCommand('Input.dispatchMouseEvent', { type: 'mousePressed', ...grip, button: 'left', buttons: 1, clickCount: 1 });
    await win.webContents.debugger.sendCommand('Input.dispatchMouseEvent', { type: 'mouseMoved', x: grip.x + 80, y: grip.y + 40, button: 'left', buttons: 1 });
    await win.webContents.debugger.sendCommand('Input.dispatchMouseEvent', { type: 'mouseReleased', x: grip.x + 80, y: grip.y + 40, button: 'left', buttons: 0, clickCount: 1 });
    win.webContents.debugger.detach();
    await until('actionsQA.getBoard().notes[0].x===162');
    await click('Undo'); assert.equal(await js('actionsQA.getBoard().notes[0].x'), 82); await click('Redo');
    checks.push('Keyboard and native pointer dragging move cards; undo and redo restore positions');
    await labelClick('Edit Night Light — 12:15 AM'); await field('Note text', 'A draft that must survive navigation and failed saves.');
    await route('chats'); await route('actions'); assert.equal(await js("document.querySelector('.actions-editor textarea').value"), 'A draft that must survive navigation and failed saves.');
    await js('actionsQA.failSave=true'); await click('Save note'); await until("document.querySelector('.actions-error')?.textContent.includes('Synthetic storage full')");
    assert.equal(await js('actionsQA.getBoard().notes[0].text'), 'Open Windows settings and review the Night Light schedule.');
    await js('actionsQA.failSave=false'); await click('Save note'); await until("!document.querySelector('.actions-editor')");
    checks.push('Draft survives workspace switching; failed saves retain draft and saved content');
    await upload('Morning routine.txt', 'Stretch, drink water, and review the plan.'); await until("document.querySelector('.actions-editor textarea')?.value.includes('Stretch')");
    assert.equal(await js('actionsQA.getBoard().notes.length'), 2); await click('Save note'); await until('actionsQA.getBoard().notes.length===3');
    await click('Export board'); await until('actionsQA.downloads.length===1');
    const exported = await js('JSON.stringify(actionsQA.downloads[0])');
    await upload('Actions.actions.json', exported); await until("!!document.querySelector('.actions-import-review')"); assert.equal(await js('actionsQA.getBoard().notes.length'), 3); await click('Cancel import');
    await upload('Actions.actions.json', exported); await until("!!document.querySelector('.actions-import-review')"); await click('Add imported notes'); await until('actionsQA.getBoard().notes.length===6');
    checks.push('Text import stays a draft until saved; export and reviewed board import preserve existing notes');
    // Delete only one root by ID because importing creates equal titles with new IDs.
    await js("document.querySelector('.actions-card:not(.nested) footer button:last-child').click()"); await until("!!document.querySelector('.action-confirmation[open]')"); await click('Cancel'); assert.equal(await js('actionsQA.getBoard().notes.length'), 6);
    await js("document.querySelector('.actions-card:not(.nested) footer button:last-child').click()"); await until("!!document.querySelector('.action-confirmation[open]')"); await click('Confirm'); await until('actionsQA.getBoard().notes.length===5');
    assert.equal(await js('actionsQA.getBoard().notes[0].parentId'), null); await click('Undo');
    checks.push('Delete confirmation respects Cancel and retains child notes; undo restores the parent');
    await win.reload(); await until("!!document.querySelector('[data-sidebar-route=actions]')"); await route('actions'); await until('actionsQA.getBoard().notes.length===6');
    assert.equal(await js('actionsQA.getBoard().notes[0].x'), 162);
    await field('Find a note', 'Evening'); await until("document.querySelectorAll('.actions-matches button').length===2");
    await js("document.querySelector('.actions-matches button').click()"); await until("document.querySelector('.actions-editor input')?.value==='Evening checklist'");
    await capture('actions-desktop.png');
    await js("document.querySelector('.actions-workspace').style.maxWidth='400px'"); await sleep(200);
    assert(await js("document.querySelector('.actions-workspace').scrollWidth<=document.querySelector('.actions-workspace').clientWidth+1"));
    await capture('actions-narrow.png');
    assert.deepEqual(await js('window.workspaceControlsQA.errors'), []); assert.deepEqual(network, []);
    checks.push('Saved board survives reload; search reveals nested notes, narrow panes fit, and no external network is used');
    console.log(JSON.stringify({ ok: true, checks, artifacts: work }));
  }).catch(async error => { console.error(error, { checks, work }); if (win) console.error(await win.webContents.executeJavaScript("JSON.stringify({errors:window.workspaceControlsQA?.errors,notes:window.actionsQA?.getBoard().notes.map(n=>({title:n.title,x:n.x})),labels:[...document.querySelectorAll('.actions-workspace label')].map(e=>e.firstChild?.textContent),notice:document.querySelector('.actions-notice')?.textContent,error:document.querySelector('.actions-error')?.textContent})")); process.exitCode = 1; }).finally(() => { clearTimeout(timer); win?.destroy(); app.exit(process.exitCode || 0); });
}
