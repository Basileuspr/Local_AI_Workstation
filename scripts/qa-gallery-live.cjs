// Full production renderer, synthetic APIs, disposable profile. No live models or data.
const fs = require('node:fs'), path = require('node:path'), os = require('node:os'), assert = require('node:assert/strict');
if (!process.versions.electron) {
  const env = {...process.env}; delete env.ELECTRON_RUN_AS_NODE;
  const child = require('node:child_process').spawn(require('electron'), [__filename], {env, windowsHide: true, stdio: 'inherit'});
  child.on('error', error => {console.error(error); process.exitCode = 1;}); child.on('exit', code => {process.exitCode = code;});
} else {
  const {app, BrowserWindow, protocol} = require('electron'), {appAsset, APP_HEADERS} = require('../electron/security');
  const root = path.resolve(__dirname, '..'), work = fs.mkdtempSync(path.join(os.tmpdir(), 'law-gallery-live-'));
  app.setPath('userData', path.join(work, 'profile')); app.disableHardwareAcceleration();
  protocol.registerSchemesAsPrivileged([{scheme: 'app', privileges: {standard: true, secure: true, supportFetchAPI: true}}]);
  let win; const checks = [], sleep = ms => new Promise(resolve => setTimeout(resolve, ms));
  const timer = setTimeout(() => {console.error('Gallery QA timed out', work); app.exit(1);}, 180000);
  app.whenReady().then(async () => {
    const {build} = await import('vite'), react = (await import('@vitejs/plugin-react')).default;
    await build({configFile: false, root, base: './', plugins: [react()], logLevel: 'error', worker: {format: 'es'}, assetsInclude: ['**/*.bin'],
      define: {__LAW_BUILD_INFO__: JSON.stringify({build_id: 'gallery-diagnostic'})},
      build: {outDir: path.join(work, 'dist'), rollupOptions: {input: path.join(root, 'tests/fixtures/galleryLive.html')}}});
    const preview = fs.readFileSync(path.join(root, 'tests/fixtures/generatePreview.svg'));
    protocol.handle('app', request => {
      if (new URL(request.url).pathname === '/fixture.svg') return new Response(preview, {headers: {'Content-Type': 'image/svg+xml'}});
      const file = appAsset(path.join(work, 'dist'), request.url);
      return new Response(fs.readFileSync(file), {headers: {...APP_HEADERS, 'Content-Type': ({'.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.wasm': 'application/wasm'}[path.extname(file)] || 'application/octet-stream')}});
    });
    win = new BrowserWindow({show: false, width: 1440, height: 1000, webPreferences: {sandbox: true, contextIsolation: true, nodeIntegration: false, backgroundThrottling: false}});
    win.webContents.session.webRequest.onBeforeRequest({urls: ['http://*/*', 'https://*/*']}, (details, callback) => {
      const url = new URL(details.url);
      callback(url.origin === 'http://127.0.0.1:1' && /\/images\//.test(url.pathname) ? {redirectURL: 'app://local/fixture.svg'} : {cancel: true});
    });
    const js = code => win.webContents.executeJavaScript(code, true);
    const until = async code => {for (let i = 0; i < 200; i++) {if (await js(code)) return; await sleep(50);} throw Error('Timed out: ' + code);};
    const click = selector => js(`document.querySelector(${JSON.stringify(selector)}).click()`);
    async function key(keyCode, modifiers = []) {
      for (const type of ['keyDown','keyUp']) win.webContents.sendInputEvent({type,keyCode,modifiers});
      await sleep(80);
    }
    const viewer = '[data-capture-tab=images] .image-viewer[open]';
    const checkViewer = async () => {
      await until(`!!document.querySelector('${viewer} .image-zoom-viewport img')?.naturalWidth`);
      const bounds = await js(`(() => {
        const d = document.querySelector('${viewer}'), pane = d.closest('.pane').getBoundingClientRect();
        const r = d.getBoundingClientRect(), image = d.querySelector('.image-zoom-viewport').getBoundingClientRect();
        const editor = document.querySelector('#chat-input'), chat = editor.getBoundingClientRect();
        return {inPane:r.left>=pane.left-1 && r.right<=pane.right+1 && r.top>=pane.top-1 && r.bottom<=pane.bottom+1,
          modal:d.matches(':modal'), usable:image.height>=95 && image.width>=100 && image.bottom<=r.bottom+1,
          canType:document.elementFromPoint(chat.x+10,chat.y+10)===editor, overflow:d.scrollWidth>d.clientWidth+1};
      })()`);
      assert.deepEqual(bounds, {inPane:true,modal:false,usable:true,canType:true,overflow:false});
    };
    const field = (selector, value) => js(`(()=>{const e=document.querySelector(${JSON.stringify(selector)});Object.getOwnPropertyDescriptor(Object.getPrototypeOf(e),'value').set.call(e,${JSON.stringify(value)});e.dispatchEvent(new Event(e.tagName==='SELECT'?'change':'input',{bubbles:true}));})()`);
    const count = number => until(`[...document.querySelectorAll('.image-library-workspace .gallery-item')].filter(node=>node.getClientRects().length).length===${number}`);
    const pickerVisible = () => js(`(()=>{const picker=document.querySelector('[aria-label="Image collection"]'),rect=picker.getBoundingClientRect(),pane=picker.closest('.image-library-workspace').getBoundingClientRect();return picker.getClientRects().length>0&&rect.top>=pane.top&&rect.bottom<=pane.bottom&&rect.left>=pane.left&&rect.right<=pane.right;})()`);
    await win.loadURL('app://local/tests/fixtures/galleryLive.html?coexistence'); win.webContents.focus();
    await until('!!document.querySelector("[data-sidebar-route=generate]")');
    assert.equal(await js('galleryQA.sessionReads'), 0);
    await click('[data-sidebar-route="generate"]'); await until('!!document.querySelector("#image-studio textarea")');
    await field('#image-studio textarea', 'Preserve my generation draft');
    for (const [width, height] of [[2100,950], [1040,720], [460,720], [540,520], [1440,1000]]) {
      win.setSize(width, height);
      await sleep(150);
      const metrics = await js(`(() => {
        const studio = document.querySelector('#image-studio'), form = studio.querySelector('form.image-studio-controls');
        const layout = studio.querySelector('.image-studio-layout'), tools = studio.querySelector('.image-studio-tools');
        const submit = tools.querySelector('button[type=submit]'), before = submit.getBoundingClientRect();
        const scroller = getComputedStyle(layout).overflowY === 'auto' ? layout : form;
        scroller.scrollTop = scroller.scrollHeight;
        const pane = studio.getBoundingClientRect(), box = tools.getBoundingClientRect();
        const inside = [...tools.querySelectorAll(':scope > button, .image-output-folder button, .image-batch > summary')].filter(node=>node.getClientRects().length).every(node=>{
          const r=node.getBoundingClientRect();
          return r.left>=pane.left-1 && r.right<=pane.right+1 && r.top>=pane.top && r.bottom<=pane.bottom;
        });
        const batch = tools.querySelector('details');
        batch.open = true;
        const panel = tools.querySelector('.image-batch-settings').getBoundingClientRect();
        batch.open = false;
        const result = {width:pane.width,box:box.height,available:layout.clientHeight,inside,
          attached:submit.form===form, scrolled:scroller.scrollTop>0,
          fixed:Math.abs(before.top-submit.getBoundingClientRect().top)<1,
          fits:panel.width>100 && panel.height>90 && panel.right<=pane.right+1 && panel.bottom<=pane.bottom+1};
        scroller.scrollTop = 0;
        return result;
      })()`);
      fs.writeFileSync(path.join(work,'toolbar-'+width+'.png'),(await win.webContents.capturePage(undefined,{stayHidden:true,stayAwake:true})).toPNG());
      assert(metrics.inside && metrics.attached && metrics.fixed && metrics.scrolled && metrics.fits && metrics.available>95, JSON.stringify(metrics));
    }
    checks.push('Generate actions stay visible while scrolling and batch options fit wide and narrow panes');
    await field('[aria-label="Side pane workspace"]', 'images'); await count(1);
    assert(await pickerVisible());
    assert(await js(`document.querySelector('[data-capture-tab="images"]').firstElementChild.classList.contains('pinned-pane-heading')`));
    await js('galleryQA.completeSession()'); await count(2);
    assert.equal(await js('document.querySelector("#image-studio textarea").value'), 'Preserve my generation draft');
    checks.push('First pin loads Gallery; completed generation appears beside Generate without switching tabs or losing its draft');
    await field('[aria-label="Image collection"]', 'folder:fixture-folder'); await until('document.querySelector(".image-library-header h1").textContent==="My collection"');
    await field('[aria-label="Image collection"]', 'general'); await count(2);
    checks.push('Wide pinned Gallery can switch custom folders and collections');
    await click('[data-sidebar-route="chats"]'); await click('[aria-label="Workspace options"]');
    await field('[aria-label="Pin tool beside chat"]', 'images'); await click('[aria-label="Workspace options"]'); await count(2);
    await js('galleryQA.completeSession()'); await count(3);
    await js('galleryQA.completeQwen()'); await count(4);
    assert(await pickerVisible());
    await field('[aria-label="Image collection"]', 'saved'); await count(1);
    assert(await js('document.querySelector(".image-library-workspace").textContent.includes("Qwen completed image")'));
    await field('[aria-label="Image collection"]', 'general'); await count(4);
    checks.push('Chat side pane receives new chat images and Qwen completion while Generate is hidden; Qwen is also in Saved Images');
    await js('galleryQA.failSessions=true; window.dispatchEvent(new Event("focus"));');
    await until('document.querySelector(".image-library-workspace").textContent.includes("last loaded images")'); await count(4);
    await js('galleryQA.failSessions=false; window.dispatchEvent(new Event("focus"));');
    await until('!document.querySelector(".image-library-workspace").textContent.includes("last loaded images")');
    checks.push('Disconnection retains images and reports recovery');
    await click('.image-library-workspace .gallery-item'); await checkViewer();
    await js("document.querySelector('#chat-input').focus()");
    await win.webContents.insertText('Chat with this image open');
    await until("document.querySelector('#chat-input').value==='Chat with this image open'");
    await click('.chat-emoji-slot .emoji-launch');
    await until('!!document.querySelector(".primary-workspace .emoji-dialog[open]")');
    assert(await js("!!document.querySelector('.pinned-workspace .image-viewer[open]')"));
    await key('Escape'); await until('!document.querySelector(".emoji-dialog[open]")');
    await js("document.querySelector('#chat-input').focus()");
    await key('Right'); await key('Escape');
    assert.equal(await js(`document.querySelector('${viewer} h2').textContent`), 'Generated image 1');
    await key('F',['control']);
    await until('!!document.querySelector("#workspace-find-slot .workspace-find")');
    await key('Escape');
    await js(`document.querySelector('${viewer} .image-zoom-viewport').focus()`);
    await key('Right');
    await until(`document.querySelector('${viewer} h2')?.textContent==='Generated image 2'`);
    await js(`const hideImage = [...document.querySelectorAll('${viewer} button')].find(b=>b.textContent==='Hide from gallery');hideImage.focus();hideImage.click();`);
    await until('!!document.querySelector(".pinned-workspace .action-confirmation[open]")');
    await js("document.querySelector('#chat-input').focus()");
    assert.equal(await js("document.activeElement.id || document.activeElement.outerHTML.slice(0,180)"),'chat-input');
    await js("document.querySelector('.action-confirmation button').focus()");
    await key('Escape');
    await until('!document.querySelector(".action-confirmation")');
    await js(`{
      galleryQA.holdFolder = true;
      const button = [...document.querySelectorAll('${viewer} button')].find(b=>b.textContent==='Start Folder with item');
      button.focus(); button.click();
    }`);
    await until('!!galleryQA.folderReady');
    await js("document.querySelector('#chat-input').focus(); galleryQA.folderReady()");
    await until('!!document.querySelector(".pinned-workspace .collection-dialog[open]")');
    assert.equal(await js("document.activeElement.id || document.activeElement.outerHTML.slice(0,180)"),'chat-input');
    await js("document.querySelector('.collection-dialog input[placeholder]').focus()");
    await key('Escape');
    await until('!document.querySelector(".collection-dialog[open]")');
    checks.push('A delayed Gallery folder dialog opens inside Gallery without taking the Chat caret');
    await js(`document.querySelector('${viewer}').scrollTop=0`);
    await checkViewer();
    checks.push('Gallery stays open while typing and finding text in Chat. Arrow keys and Escape apply only to the focused viewer or its confirmation');
    win.setSize(1441, 1000); await sleep(100); win.setSize(1440, 1000); win.webContents.invalidate(); await sleep(300);
    fs.writeFileSync(path.join(work, 'chat-gallery-wide.png'), (await win.webContents.capturePage(undefined, {stayHidden: true, stayAwake: true})).toPNG());
    win.setSize(430, 900); await sleep(250); assert(await pickerVisible());
    assert(await js('document.documentElement.scrollWidth<=innerWidth'));
    fs.writeFileSync(path.join(work, 'chat-gallery-narrow.png'), (await win.webContents.capturePage(undefined, {stayHidden: true, stayAwake: true})).toPNG());
    await checkViewer();
    win.setSize(1440, 1000); await sleep(100);
    await js(`document.querySelector('${viewer} .image-zoom-viewport').focus()`); await key('Escape');
    await until(`!document.querySelector('${viewer}')`);
    assert.equal(await js('document.querySelector("#chat-input").value'),'Chat with this image open');
    await click('[aria-label="Close side pane"]');
    await click('[data-sidebar-route="images"]'); await count(4);
    await click('.image-library-workspace .gallery-item');
    await until('!!document.querySelector(".image-viewer:modal")');
    await key('Escape'); await until('!document.querySelector("[data-capture-tab=images] .image-viewer h2")');
    await field('[aria-label="Side pane workspace"]', 'chats');
    await click('.image-library-workspace .gallery-item'); await checkViewer();
    await js("document.querySelector('#chat-input').focus()");
    await key('Enter'); await until('!!galleryQA.finishReply');
    await js(`document.querySelector('${viewer} .image-zoom-viewport').focus(); galleryQA.finishReply()`);
    await until('galleryQA.chat.messages.length===2 && document.querySelector("#messages").textContent.includes("Gallery chat reply")');
    await sleep(150);
    assert(await js(`document.querySelector('${viewer}').contains(document.activeElement)`));
    assert.equal(await js("galleryQA.chat.messages[0].content"),'Chat with this image open');
    await checkViewer();
    await click('.pinned-pane-heading .workspace-info-button');
    await until('document.querySelectorAll(".pane-dialog-layer dialog[open]").length===2');
    await key('Escape'); await until('!document.querySelector(".pinned-workspace .pane-dialog-layer")');
    await checkViewer();
    checks.push('Single-pane modal preserved. Reversed pair sends and receives a first chat reply without switching tabs or taking focus from Gallery. Two dialogs coexist');
    await click('.sidebar-pane-controls button:last-child');
    await until('!!document.querySelector("[data-capture-sidebar=chats]:not([hidden]) .session-open-button")');
    await js("document.querySelector('.session-open-button').focus()");
    await key('F2');
    await until('!!document.querySelector(".pinned-workspace .chat-rename-dialog[open]")');
    assert(await js(`!!document.querySelector('${viewer}') && document.activeElement.closest('.chat-rename-dialog') !== null`));
    await key('Escape');
    await until('!document.querySelector(".chat-rename-dialog")');
    await click('#new-chat-btn');
    await until('!document.querySelector("#messages").textContent.includes("Gallery chat reply")');
    await checkViewer();
    await click('[aria-label="Open chat Gallery chat"]');
    await until('document.querySelector("#messages").textContent.includes("Gallery chat reply")');
    assert(await js("!!document.querySelector('.pinned-workspace #chat-input')"));
    await checkViewer();
    checks.push('Pinned Chat can start and reopen a conversation from the sidebar without replacing Gallery');
    await click('[data-sidebar-route="generate"]'); await count(4);
    assert.equal(await js('document.querySelector("#image-studio textarea").value'), 'Preserve my generation draft');
    assert.deepEqual(await js('workspaceCoexistenceQA.stopped'), []);
    assert.deepEqual(await js('workspaceControlsQA.errors'), []);
    checks.push('Narrow layout, unpin/repin, independent pair persistence and generation draft preservation');
    await win.loadURL('app://local/tests/fixtures/galleryLive.html?coexistence&first'); win.webContents.focus();
    await until('!!document.querySelector("[data-sidebar-route=chats]")');
    await click('[data-sidebar-route="chats"]'); await click('[aria-label="Workspace options"]');
    await field('[aria-label="Pin tool beside chat"]', 'images'); await click('[aria-label="Workspace options"]'); await count(1);
    await click('.image-library-workspace .gallery-item'); await checkViewer();
    await js(`galleryQA.original = document.querySelector('${viewer}'); document.querySelector('#chat-input').focus()`);
    await win.webContents.insertText('First message in main Chat'); await key('Enter');
    await until('!!galleryQA.finishReply'); await js('galleryQA.finishReply()');
    await until('galleryQA.chat.messages.length===2 && document.querySelector("#messages").textContent.includes("Gallery chat reply")');
    assert.equal(await js('galleryQA.chat.messages[0].content'), 'First message in main Chat');
    await checkViewer();
    assert(await js("galleryQA.original === document.querySelector('.pinned-workspace .image-viewer[open]')"));
    await js("galleryQA.holdImageRead=true; const edit=[...galleryQA.original.querySelectorAll('button')].find(b=>b.textContent==='Edit Image');edit.focus();edit.click()");
    await until("!!galleryQA.finishRead");
    await js("document.querySelector('#chat-input').focus()");
    await win.webContents.insertText('Keep typing during the image read');
    await js('galleryQA.finishRead()');
    await until("!!document.querySelector('.pinned-workspace[data-capture-tab=image-editor] .pane-content > *')");
    assert(await js("document.activeElement===document.querySelector('#chat-input') && document.activeElement.value==='Keep typing during the image read'"));
    await field('#chat-input','');
    checks.push('Delayed Gallery to Editor handoff replaces only Gallery, keeping Chat focused with its draft intact');
    await click('[aria-label="Close side pane"]');
    await until('!document.querySelector(".split-chat")');
    assert(await js("!document.querySelector('#chat-input').closest('[inert]')"));
    assert.deepEqual(await js('workspaceControlsQA.errors'), []);
    checks.push('Creating a session in main Chat keeps the same Gallery preview open. Unpin leaves the composer available');
    // Exercise every registered tool with the real AppLayout and tool contents.
    await js("document.querySelector('#chat-input').focus()");
    await win.webContents.insertText('A draft across all tools');
    const picker = '[aria-label="Pin tool beside chat"]';
    const tabs = await js(`[...document.querySelector('${picker}').options].map(n=>n.value).filter(id=>id && id!=='chat')`);
    assert(tabs.includes('images') && tabs.includes('browser') && tabs.includes('generate'));
    for (const width of [1370, 505]) {
      win.setSize(width, 905); await sleep(120);
      for (const tab of tabs) {
        await click('[aria-label="Workspace options"]'); await field(picker, tab); await click('[aria-label="Workspace options"]');
        await until(`document.querySelector('.pinned-workspace')?.dataset.captureTab===${JSON.stringify(tab)}`);
        await click('.pinned-pane-heading .workspace-info-button');
        await until('!!document.querySelector(".pinned-workspace .pane-dialog-layer .workspace-info-dialog[open]")');
        const usable = await js(`(() => {
          const p=document.querySelector('.pinned-workspace'), d=p.querySelector('.workspace-info-dialog[open]');
          const r=d.getBoundingClientRect(), b=p.getBoundingClientRect(), c=document.querySelector('#chat-input');
          c.focus();
          return r.width>0 && r.height>0 && r.left>=b.left-1 && r.right<=b.right+1 && r.top>=b.top-1 && r.bottom<=b.bottom+1
            && !d.matches(':modal') && p.querySelector('.pane-content').inert && document.activeElement===c && c.value==='A draft across all tools';
        })()`);
        assert(usable, tab + ' guide and Chat at width ' + width);
        await click('.pinned-workspace .workspace-info-dialog[open] .workspace-info-heading button');
        await until('!document.querySelector(".pinned-workspace .workspace-info-dialog[open]")');
      }
      assert.deepEqual(await js('workspaceControlsQA.errors'), []);
      checks.push(`${tabs.length} pinned tool guides stay in their panes with Chat still editable at width ${width}`);
    }
    fs.writeFileSync(path.join(work, 'result.json'), JSON.stringify({ok: true, checks}, null, 2));
    console.log(JSON.stringify({ok: true, checks, artifacts: work}));
  }).catch(async error => {console.error(error, {checks, artifacts: work}); if (win) console.error(await win.webContents.executeJavaScript('JSON.stringify({errors:window.workspaceControlsQA?.errors,text:document.body.innerText.slice(-2500)})')); process.exitCode = 1;})
    .finally(() => {clearTimeout(timer); win?.destroy(); app.exit(process.exitCode || 0);});
}
