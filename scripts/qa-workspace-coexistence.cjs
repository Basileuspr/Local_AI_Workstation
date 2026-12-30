// Run the workspaceControls Vite fixture first (default URL below), then run
// node scripts/qa-workspace-coexistence.cjs. This uses a disposable profile,
// generated muted video and simulated inference; it never connects to live data.
const fs=require('node:fs'),path=require('node:path'),os=require('node:os'),assert=require('node:assert/strict');
if(!process.versions.electron) {
  const {spawn,spawnSync}=require('node:child_process');
  const work=fs.mkdtempSync(path.join(os.tmpdir(),'law-workspace-coexistence-'));
  const encoded=spawnSync('ffmpeg',['-hide_banner','-loglevel','error','-f','lavfi','-i','testsrc2=size=320x180:rate=24',
    '-t','4','-c:v','libx264','-preset','ultrafast','-pix_fmt','yuv420p','-threads','1','-movflags','+faststart',path.join(work,'clip.mp4')],
    {windowsHide:true,encoding:'utf8'});
  if(encoded.status!==0)throw Error(encoded.stderr||encoded.error?.message||'Video fixture encoding failed');
  const env={...process.env,LAW_COEXISTENCE_WORK:work};delete env.ELECTRON_RUN_AS_NODE;
  const child=spawn(require('electron'),[__filename],{env,windowsHide:true,stdio:'inherit'});
  child.on('error',error=>{console.error(error);process.exitCode=1;});child.on('exit',code=>{process.exitCode=code;});
} else {
  const {app,BrowserWindow,WebContentsView,session,ipcMain}=require('electron'),http=require('node:http');
  const {createBrowserPanes,registerBrowserPaneIpc}=require('../electron/browserPanes');
  const {configureRendering}=require('../electron/windowRendering');
  const work=process.env.LAW_COEXISTENCE_WORK,host=process.env.LAW_COEXISTENCE_URL||'http://127.0.0.1:5299';
  app.setPath('userData',path.join(work,'profile'));configureRendering({app});
  app.commandLine.appendSwitch('host-resolver-rules','MAP coexistence.example.com 127.0.0.1');
  app.commandLine.appendSwitch('no-proxy-server');
  app.commandLine.appendSwitch('disable-features','CalculateNativeWinOcclusion');
  let win,browser,reels,research,server,view;const checks=[];
  const sleep=ms=>new Promise(resolve=>setTimeout(resolve,ms));
  async function until(fn,label){for(let i=0;i<150;i++){if(await fn())return;await sleep(100);}throw Error('Timed out: '+label);}
  const watchdog=setTimeout(()=>{console.error('Coexistence QA exceeded two minutes');app.exit(1);},120000);
  app.whenReady().then(async()=>{
    const bytes=fs.readFileSync(path.join(work,'clip.mp4'));
    server=http.createServer((req,res)=>{
      if(req.url==='/clip.mp4') {
        const range=/bytes=(\d+)-(\d*)/.exec(req.headers.range||''),start=range?Number(range[1]):0,end=range?.[2]?Number(range[2]):bytes.length-1;
        res.writeHead(range?206:200,{'Content-Type':'video/mp4','Accept-Ranges':'bytes','Content-Length':end-start+1,
          ...(range?{'Content-Range':`bytes ${start}-${end}/${bytes.length}`}:{})});return res.end(bytes.subarray(start,end+1));
      }
      res.setHeader('Content-Type','text/html');
      if(req.url==='/conversation')return res.end('<title>Fixture account</title><h2>Reels conversation</h2><input id="draft"><a href="/reel/">Next reel</a>');
      res.end('<!doctype html><title>Coexistence video</title><style>body{margin:0;background:#142434;color:white}video{width:100%}</style><h1>Owned video fixture</h1><video controls muted loop src="/clip.mp4"></video>');
    });await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
    const site=`http://coexistence.example.com:${server.address().port}`;
    win=new BrowserWindow({show:false,skipTaskbar:true,title:'Workspace coexistence QA - sample data',width:1440,height:900,webPreferences:{preload:path.join(__dirname,'../electron/preload.js'),
      sandbox:true,contextIsolation:true,nodeIntegration:false,backgroundThrottling:false}});
    // A hidden native window intentionally suspends video. Show only this
    // disposable sample window without taking the user's focus.
    win.showInactive();
    win.webContents.on('console-message',event=>{if(['error','warning'].includes(event.level))console.log('Renderer:',event.message);});
    const trusted=event=>event.sender===win.webContents && event.senderFrame===win.webContents.mainFrame && event.senderFrame.url.startsWith(host+'/');
    const find=require('../electron/workspaceFind').createWorkspaceFind({ipcMain,getWindow:()=>win,trustedDesktop:trusted,
      targets:{browser:()=>browser.findContents(),'reels-analyzer':()=>reels.findContents(),'web-system':()=>research.findContents()}});
    ({viewerBrowser:browser,reelsBrowser:reels,researchBrowser:research}=createBrowserPanes({WebContentsView,session,getWindow:()=>win,watchFind:find.watch,profileDirectory:path.join(work,'browser'),
      workflowDirectory:path.join(work,'workflows'),dialog:{showMessageBox:async()=>({response:1})},
      allowRequest:url=>{try{return new URL(url).origin===site;}catch{return false;}}}));
    ipcMain.on('app:connection',event=>{event.returnValue=trusted(event)?{base:'http://127.0.0.1:1',token:''}:null;});
    ipcMain.handle('app:capabilities',()=>({features:{media_manager:{available:false,detail:'QA only'}}}));
    ipcMain.handle('app:startup-status',()=>({state:'ready'}));ipcMain.on('documents:dirty',()=>{});
    for(const name of ['media-manager:place','sound-mixer:configure','linked-content:place','linked-content:close','playback-capture:cancel'])ipcMain.handle(name,()=>({}));
    ipcMain.handle('function-workflows:state',()=>null);
    ipcMain.handle('maintenance:import-status',()=>({active:false}));
    ipcMain.handle('github-publication:state',()=>({running:false}));
    ipcMain.handle('reels:state',()=>({batches:[],summaries:[],active:null}));
    registerBrowserPaneIpc({ipcMain,trustedDesktop:trusted,viewerBrowser:browser,reelsBrowser:reels,researchBrowser:research,reelsAnalyzer:{busy:()=>false}});
    const js=code=>win.webContents.executeJavaScript(code);
    const settled=()=>js('new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)))');
    const navigate=async tab=>{
      if(tab==='markdown'){
        await navigate('design-programming');
        await until(()=>js("!!document.querySelector('[data-capture-tab=design-programming] [data-design-route=markdown]')"),'design tools');
        await js("document.querySelector('[data-capture-tab=design-programming] [data-design-route=markdown]').click()");
      } else await js(`document.querySelector('[data-sidebar-route="${tab}"]').click()`);
      await settled();
    };
    const select=(selector,value)=>js(`(()=>{const e=document.querySelector(${JSON.stringify(selector)});Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype,'value').set.call(e,${JSON.stringify(value)});e.dispatchEvent(new Event('change',{bubbles:true}));})()`);
    await win.loadURL(`${host}/tests/fixtures/workspaceControls.html?coexistence=1`);
    await until(()=>js("!!document.querySelector('[data-sidebar-route=browser]')"),'app mount');
    await navigate('browser');await until(()=>browser.state().ready,'browser start');await browser.navigate(site);
    await until(()=>!browser.state().loading && browser.findContents(),'video page');
    const original=browser.findContents();
    view=win.contentView.children.find(candidate=>candidate.webContents===original);
    original.setBackgroundThrottling(false);
    await until(()=>original.executeJavaScript("document.querySelector('video')?.readyState>=2"),'video decode');
    await original.executeJavaScript("document.querySelector('video').play()",true);
    await until(()=>original.executeJavaScript("document.querySelector('video').currentTime>.2"),'video playback');
    await navigate('generate');await select('[aria-label="Side pane workspace"]','browser');
    await until(()=>view.getVisible(),'native browser beside Generate');
    assert.equal(view.webContents,original,'uses the existing browser renderer');
    await until(()=>js("!!document.querySelector('#image-studio textarea') && !!document.querySelector('[aria-label=\"Image model\"] option[value=\"preview-image\"]')"),'Generate model selector');
    await select('[aria-label="Image model"]','preview-image');
    await js("(()=>{const e=document.querySelector('#image-studio textarea');Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype,'value').set.call(e,'Keep this prompt while watching the video');e.dispatchEvent(new Event('input',{bubbles:true}));})()");
    await until(()=>js("!document.querySelector('.image-generate-btn').disabled"),'Generate enabled');
    await js("document.querySelector('.image-generate-btn').click()");
    await until(()=>js("!!document.querySelector('[aria-label=\"Image denoising steps\"]')"),'generation progress');
    await js('window.workspaceCoexistenceQA.advance(2)');
    await until(()=>js("document.querySelector('[aria-label=\"Image denoising steps\"]').value===2"),'progress while browser stays visible');
    assert(view.getVisible());await original.executeJavaScript("document.querySelector('video').pause()");
    assert(await original.executeJavaScript("document.querySelector('video').paused"));await original.executeJavaScript("document.querySelector('video').play()");
    checks.push('Generation progresses with the original Browser visible and video pause/play available');
    async function boundsCheck(label) {
      await settled();await sleep(150);
      const ui=await js(`(()=>{const box=id=>{const n=document.querySelector('[data-capture-tab="'+id+'"]'),r=n.getBoundingClientRect();return {hidden:n.hidden,x:r.x,y:r.y,width:r.width,height:r.height};};return {main:box('generate'),side:box('browser'),errors:window.workspaceControlsQA.errors};})()`);
      assert(!ui.main.hidden&&!ui.side.hidden,label+' keeps both panes active');assert.deepEqual(ui.errors,[]);
      if(view.getVisible()) {
        const b=view.getBounds(),side=ui.side;
        assert(b.x>=side.x-1&&b.x+b.width<=side.x+side.width+1,label+' browser stays within its pane horizontally');
        assert(b.y>=side.y-1&&b.y+b.height<=side.y+side.height+1,label+' browser stays within its pane vertically');
        const main=ui.main;assert(b.x>=main.x+main.width-1||b.x+b.width<=main.x+1||b.y>=main.y+main.height-1||b.y+b.height<=main.y+1,label+' never covers Generate');
      }
      checks.push(label);
    }
    await boundsCheck('Wide layout');
    const divider='[aria-label="Resize Generate Images and Browser"]';
    const beforeSize=await js(`Number(document.querySelector('${divider}').getAttribute('aria-valuenow'))`);
    await js(`document.querySelector('${divider}').focus()`);
    win.webContents.sendInputEvent({type:'keyDown',keyCode:'Right'});win.webContents.sendInputEvent({type:'keyUp',keyCode:'Right'});
    await until(()=>js(`Number(document.querySelector('${divider}').getAttribute('aria-valuenow'))>${beforeSize}`),'keyboard pane resize');
    await boundsCheck('Resized layout');
    const savedSize=await js("JSON.parse(localStorage.getItem('local-ai-workstation-layout-v1')).splits['workspace:generate'].horizontal");
    assert(savedSize>50,'tool split size saved independently');
    const originalTab=browser.state().activeTabId;
    await js("[...document.querySelectorAll('.viewer-browser button')].find(n=>n.textContent.trim()==='+ New tab').click()");
    await until(()=>browser.state().activeTabId!==originalTab,'new browser tab while generating');
    await until(()=>js("document.querySelectorAll('.browser-tabs [role=tab]:enabled').length===2 && document.querySelector('.browser-tabs [role=tab]').getAttribute('aria-selected')==='false'"),'tab switch controls ready');
    await js("document.querySelector('.browser-tabs [role=tab]').click()");
    await until(()=>browser.state().activeTabId===originalTab&&browser.findContents()===original,'original browser tab restored');
    view=win.contentView.children.find(candidate=>candidate.webContents===original);
    assert(await original.executeJavaScript("document.querySelector('video').getVideoPlaybackQuality().totalVideoFrames>0"),'native video decoded frames');
    fs.writeFileSync(path.join(work,'generate-browser.png'),(await win.webContents.capturePage(undefined,{stayHidden:true,stayAwake:true})).toPNG());
    fs.writeFileSync(path.join(work,'browser-video.png'),(await original.capturePage()).toPNG());
    for(const size of [[740,720],[390,720]]) {
      win.setContentSize(...size);await boundsCheck('Stacked '+size.join('x'));
      await js("(()=>{const n=document.getElementById('app-workspace-panes');n.scrollTop=n.scrollHeight;const b=document.querySelector('.viewer-browser');b.scrollTop=b.scrollHeight;})()");
      await boundsCheck('Scrolled '+size.join('x'));
      await js("document.getElementById('app-workspace-panes').scrollTop=0");
    }
    win.setContentSize(1440,900);await settled();await js("document.querySelector('.viewer-browser').scrollTop=0");
    for(const tab of ['markdown','audio','document-editor','web-system','reels-analyzer']) {
      await navigate(tab);await select('[aria-label="Side pane workspace"]','browser');
      await until(()=>view.getVisible(),'Browser paired with '+tab);
      assert.equal(view.webContents,original);checks.push('Browser paired with '+tab);
      if(tab==='web-system') {
        const press=label=>js("[...document.querySelectorAll('.web-workspace button')].find(n=>n.textContent.trim()==="+JSON.stringify(label)+").click()");
        const scroll=()=>js("document.querySelector('.web-workspace .browser-surface').scrollIntoView({block:'center'})");
        const before=browser.state();
        await until(()=>js("!!document.querySelector('.web-workspace .web-mode-tabs')"),'research tabs');
        await js("(()=>{const n=document.querySelector('.pinned-workspace .browser-toolbar input');n.focus();Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(n,'unfinished address');n.dispatchEvent(new Event('input',{bubbles:true}))})()");
        await press('Live research');
        await js("document.querySelector('.web-workspace [aria-label=\"Research question\"]').focus()");
        await press('Browser fallback');
        await until(()=>research.state().ready,'research browser ready');
        await js("workstationDesktop.researchBrowser.navigateViewerBrowser("+JSON.stringify(site+'/conversation')+")");
        await scroll();
        await until(()=>!research.state().loading && research.findContents(),'research alongside Browser');
        const guest=research.findContents();
        assert.notEqual(guest,original);assert.notEqual(guest.session,original.session);
        await guest.executeJavaScript("document.querySelector('#draft').value='Keep research'");
        const a=view.getBounds(),b=win.contentView.children.find(child=>child.webContents===guest).getBounds();
        assert(b.height>50 && (a.x+a.width<=b.x+1 || b.x+b.width<=a.x+1),'research stays inside its pane');
        await press('Hide browser fallback');
        await until(()=>!research.findContents(),'hide only research');
        assert.equal(browser.findContents(),original);
        await press('Browser fallback');await scroll();
        await until(()=>research.findContents()===guest,'restore same research tab');
        assert.equal(await guest.executeJavaScript("document.querySelector('#draft').value"),'Keep research');
        assert.equal(browser.state().url,before.url);assert.equal(browser.state().revision,before.revision);
        assert.equal(browser.findContents(),original);assert(await original.executeJavaScript("!document.querySelector('video').paused"));
        await new Promise(resolve=>setTimeout(resolve,1650));
        assert.equal(await js("document.querySelector('.pinned-workspace .browser-toolbar input').value"),'unfinished address');
        checks.push('Research fallback keeps a separate session, preserves its draft and leaves Browser playback alone');
      }
      if(tab==='reels-analyzer') {
        const frames=()=>original.executeJavaScript("document.querySelector('video').getVideoPlaybackQuality().totalVideoFrames");
        const scrollPage=()=>js("document.querySelector('.reels-analyzer .browser-surface').scrollIntoView({block:'center'})");
        const addressPane=()=>js("document.activeElement?.closest('[data-capture-tab]')?.dataset.captureTab");
        const key=(wc,keyCode)=>{for(const type of ['keyDown','keyUp'])wc.sendInputEvent({type,keyCode,modifiers:['control']});};
        const before=browser.state(),beforeFrames=await frames();
        await until(()=>reels.state().ready,'Reels account browser ready');
        await js("workstationDesktop.reelsBrowser.navigateViewerBrowser("+JSON.stringify(site+'/conversation')+")");
        await scrollPage();
        await until(()=>!reels.state().loading && reels.findContents(),'Reels conversation alongside Browser');
        const account=reels.findContents(),accountTab=reels.state().activeTabId;
        const accountView=win.contentView.children.find(candidate=>candidate.webContents===account);
        assert.notEqual(account,original);assert.notEqual(account.session,original.session);
        await account.executeJavaScript("document.querySelector('#draft').value='Keep this conversation'");
        await settled();
        const a=view.getBounds(),b=accountView.getBounds();
        assert(view.getVisible() && accountView.getVisible() && b.height>50 && b.width>50);
        assert(a.x+a.width<=b.x+1 || b.x+b.width<=a.x+1,'native surfaces do not overlap');
        key(account,'L');await until(async()=>await addressPane()==='reels-analyzer','Reels address shortcut');
        key(original,'L');await until(async()=>await addressPane()==='browser','Browser address shortcut');
        key(account,'T');await until(()=>reels.state().tabs.length===2,'Reels-only new tab');
        assert.equal(browser.state().tabs.length,before.tabs.length);
        await until(()=>js("document.querySelector('.reels-analyzer [aria-label=\"Close tab 2\"]:enabled')!==null"),'Reels close button');
        await js("document.querySelector('.reels-analyzer [aria-label=\"Close tab 2\"]').click()");
        await scrollPage();await until(()=>reels.findContents()===account,'original Reels tab restored');
        assert.equal(await account.executeJavaScript("document.querySelector('#draft').value"),'Keep this conversation');
        await account.executeJavaScript("document.querySelector('a').click()",true);
        await until(()=>!reels.state().loading && reels.state().url===site+'/reel/','Reels follows link');
        await account.executeJavaScript("document.querySelector('video').play()",true);
        const playingFrames=await frames();
        await until(async()=>await frames()>playingFrames+5 && await account.executeJavaScript("document.querySelector('video').currentTime>.2"),'both videos playing');
        await account.executeJavaScript("document.querySelector('video').pause()");
        assert(await original.executeJavaScript("!document.querySelector('video').paused"),'pausing Reels does not pause Browser');
        assert.equal(reels.state().back,true,'Reels can go back to its own conversation');
        await js("workstationDesktop.reelsBrowser.viewerBrowserCommand('back')");
        await until(()=>!reels.state().loading && reels.state().url===site+'/conversation','Reels history');
        assert.equal(browser.state().url,before.url);assert.equal(browser.state().revision,before.revision);
        assert.equal(browser.findContents(),original);assert.equal(browser.state().activeTabId,originalTab);
        await until(async()=>await frames()>beforeFrames+3,'Browser video continues through Reels navigation');
        await account.executeJavaScript("document.querySelector('#draft').value='Keep this conversation'");
        await js("[...document.querySelectorAll('.reels-analyzer button')].find(n=>n.textContent==='Hide account browser').click()");
        await until(()=>!reels.findContents(),'hide only Reels');
        assert.equal(browser.findContents(),original);
        await js("[...document.querySelectorAll('.reels-analyzer button')].find(n=>n.textContent==='Open account browser').click()");
        await scrollPage();await until(()=>reels.findContents()===account,'show Reels again');
        await js("document.querySelector('.pinned-pane-heading .workspace-info-button').click()");
        await until(()=>!browser.findContents(),'Browser guide only hides Browser');
        assert.equal(reels.findContents(),account);
        await js("document.querySelector('.pinned-workspace .workspace-info-heading button').click()");
        await until(()=>browser.findContents()===original,'restore adjacent Browser');
        assert.equal(reels.state().activeTabId,accountTab);
        assert.equal(await account.executeJavaScript("document.querySelector('#draft').value"),'Keep this conversation');
        await navigate('browser');await select('[aria-label="Side pane workspace"]','reels-analyzer');
        await until(()=>js("!!document.querySelector('.pinned-workspace .reels-analyzer .browser-surface')"),'Reels pinned');
        await scrollPage();await until(()=>browser.findContents()===original && reels.findContents()===account,'panes reversed');
        key(account,'F');await until(()=>js("document.activeElement.getAttribute('aria-label')==='Find text'"),'Find from pinned Reels');
        key(win.webContents,'F');await settled();
        await js("(()=>{const e=document.querySelector('[aria-label=\"Find text\"]');Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(e,'Reels conversation');e.dispatchEvent(new Event('input',{bubbles:true}));})()");
        await until(()=>js("document.querySelector('.workspace-find output').textContent==='1 of 1'"),'Find still targets the Reels guest');
        key(original,'F');await until(()=>js("document.querySelector('.workspace-find output').textContent==='No matches'"),'Find switches to Browser');
        await js("document.querySelector('[aria-label=\"Close find\"]').click()");
        await settled();assert.equal(reels.findContents(),account);assert.equal(browser.findContents(),original);
        const cleared=await js("workstationDesktop.reelsBrowser.clearViewerBrowserData('cache')");
        assert.equal(cleared.ready,false);assert.equal(cleared.error,'');assert(account.isDestroyed());
        assert.equal(browser.findContents(),original);assert.equal(browser.state().activeTabId,originalTab);
        await navigate('web-system');await select('[aria-label="Side pane workspace"]','reels-analyzer');
        await js("document.querySelector('.web-workspace .browser-surface').scrollIntoView({block:'center'})");
        await until(()=>research.findContents() && reels.state().ready,'both embedded browser workspaces');
        const retained=research.findContents();
        await js("workstationDesktop.reelsBrowser.navigateViewerBrowser("+JSON.stringify(site+'/conversation')+")");
        await scrollPage();
        await until(()=>!reels.state().loading && reels.findContents(),'Reels beside Research');
        assert.equal(research.findContents(),retained);
        assert.notEqual(retained.session,reels.findContents().session);
        assert.equal(await retained.executeJavaScript("document.querySelector('#draft').value"),'Keep research');
        checks.push('Reels and Research remain separate when the main Browser is hidden');
        checks.push('Find follows the focused page in either pane order and clearing Reels cache leaves Browser untouched');
        checks.push('Reels and Browser render simultaneously with independent tabs, Ctrl+L/T, history, sign-ins, visibility and advancing playback');
      }
    }
    await navigate('generate');await until(()=>view.getVisible(),'restored Generate pair');
    assert.equal(await js(`Number(document.querySelector('${divider}').getAttribute('aria-valuenow'))`),Math.round(savedSize),'saved Generate divider restored');
    assert.equal(await js("document.querySelector('#image-studio textarea').value"),'Keep this prompt while watching the video');
    assert.equal(await js("document.querySelector('[aria-label=\"Image denoising steps\"]').value"),2);
    const options=await js("[...document.querySelector('[aria-label=\"Side pane workspace\"]').options].map(n=>n.value)");
    assert(options.includes('chats')&&options.includes('media-manager')&&!options.includes('generate'));
    await js("document.querySelector('[aria-label=\"Generate information\"]').click()");
    await until(()=>js("!!document.querySelector('.primary-workspace .workspace-info-dialog[open]')"),'primary guide');
    await sleep(200);
    assert(view.getVisible(),'Generate guide leaves the pinned native browser usable');
    await js("document.querySelector('.pinned-pane-heading .workspace-info-button').click()");
    await until(()=>!view.getVisible(),'Browser guide hides its own native surface');
    await js("document.querySelector('.pinned-workspace .workspace-info-heading button').click()");
    await until(()=>view.getVisible(),'browser restored while Generate guide remains open');
    assert(await js("!!document.querySelector('.primary-workspace .workspace-info-dialog[open]')"));
    await js("document.querySelector('[aria-label=\"Close Generate information\"]').click()");
    await until(()=>view.getVisible(),'browser restored after information dialog');
    await js("document.querySelector('[aria-label=\"Close side pane\"]').click()");
    await until(()=>!view.getVisible(),'unpin hides native browser');assert(!original.isDestroyed());
    assert.deepEqual(await js('window.workspaceCoexistenceQA.stopped'),[],'tab changes and unpin never cancel image generation');
    checks.push('Pin choices cover other workspaces; drafts, generation, browser identity and dialog boundaries survive navigation/unpin');
    await navigate('chats');
    await js("document.querySelector('[aria-label=\"Workspace options\"]').click()");
    await select('[aria-label="Pin tool beside chat"]','browser');
    await js("document.querySelector('[aria-label=\"Workspace options\"]').click()");
    await until(()=>view.getVisible(),'pinned Browser beside Chat');
    await js("document.querySelector('[aria-label=\"Chat options\"]').click()");
    await until(()=>js("!!document.querySelector('.chat-options .disclosure-panel:not([hidden])')"),'Chat options visible');
    await sleep(200);
    assert(view.getVisible(),'Chat options leave the adjacent browser visible');
    checks.push('Chat options leave Browser and its native video visible');
    fs.writeFileSync(path.join(work,'result.json'),JSON.stringify({passed:true,checks,simulatedInference:true,work},null,2));
    console.log(JSON.stringify({passed:true,checks:checks.length,work}));
    clearTimeout(watchdog);await research.dispose();await reels.dispose();await browser.dispose();win.destroy();server.close();app.quit();
  }).catch(async error=>{console.error(error.stack||error);clearTimeout(watchdog);
    if(win&&!win.isDestroyed()) {
      console.error(await win.webContents.executeJavaScript('JSON.stringify({text:document.body.innerText.slice(0,1600),errors:window.workspaceControlsQA?.errors})').catch(()=>''));
      console.error(await win.webContents.executeJavaScript(`JSON.stringify({viewport:[innerWidth,innerHeight],surfaces:[...document.querySelectorAll('.browser-surface')].map(n=>{
        const rows=[];for(let p=n;p;p=p.parentElement){const r=p.getBoundingClientRect(),s=getComputedStyle(p);rows.push({tag:p.tagName,cls:p.className,size:[p.clientWidth,p.clientHeight],box:[r.x,r.y,r.width,r.height],overflow:[s.overflowX,s.overflowY]});}return rows;})})`).catch(()=>''));
      fs.writeFileSync(path.join(work,'failure.png'),(await win.webContents.capturePage(undefined,{stayHidden:true,stayAwake:true})).toPNG());win.destroy();
    }
    server?.close();app.exit(1);
  });
}
