// Real worker, CPU emulation, canvas, controls and IndexedDB; original synthetic ROM.
const fs=require('node:fs'),path=require('node:path'),os=require('node:os'),assert=require('node:assert/strict');
if(!process.versions.electron){
  const env={...process.env};delete env.ELECTRON_RUN_AS_NODE;
  const child=require('node:child_process').spawn(require('electron'),[__filename,...process.argv.slice(2)],{env,windowsHide:true,stdio:'inherit'});
  child.on('error',error=>{console.error(error);process.exitCode=1;});child.on('exit',code=>{process.exitCode=code;});
}else{
  const {app,BrowserWindow,protocol}=require('electron'),{appAsset,APP_HEADERS}=require('../electron/security');
  const root=path.resolve(__dirname,'..'),work=fs.mkdtempSync(path.join(os.tmpdir(),'law-atari-arcade-'));
  app.setPath('userData',path.join(work,'profile'));app.disableHardwareAcceleration();
  protocol.registerSchemesAsPrivileged([{scheme:'app',privileges:{standard:true,secure:true,supportFetchAPI:true}}]);
  let win;const checks=[],network=[],sleep=ms=>new Promise(resolve=>setTimeout(resolve,ms));
  const timer=setTimeout(()=>{console.error('Atari arcade QA timed out',work);app.exit(1);},process.argv.includes('--benchmark')?900000:180000);
  app.whenReady().then(async()=>{
    const {build}=await import('vite'),react=(await import('@vitejs/plugin-react')).default;
    await build({configFile:false,root,base:'./',plugins:[react()],logLevel:'error',worker:{format:'es'},assetsInclude:['**/*.bin'],build:{outDir:path.join(work,'dist'),rollupOptions:{input:path.join(root,'tests/fixtures/atariArcade.html')}}});
    protocol.handle('app',request=>{const file=appAsset(path.join(work,'dist'),request.url);return new Response(fs.readFileSync(file),{headers:{...APP_HEADERS,'Content-Type':({'.html':'text/html','.js':'text/javascript','.css':'text/css'}[path.extname(file)]||'application/octet-stream')}});});
    win=new BrowserWindow({show:false,width:1220,height:1050,webPreferences:{sandbox:true,contextIsolation:true,nodeIntegration:false,backgroundThrottling:false,offscreen:true}});
    win.webContents.setAudioMuted(true);
    win.webContents.session.webRequest.onBeforeRequest({urls:['http://*/*','https://*/*']},(details,callback)=>{network.push(details.url.split('?')[0]);callback({cancel:true});});
    const js=code=>win.webContents.executeJavaScript(code,true);
    const until=async code=>{for(let i=0;i<240;i++){if(await js(code))return;await sleep(50);}throw Error('Timed out: '+code+' '+await js('JSON.stringify({errors:arcadeQA.errors,status:document.querySelector(".atari-status")?.textContent,error:document.querySelector(".atari-error")?.textContent})'));};
    const button=text=>js(`[...document.querySelectorAll('.atari-arcade button')].find(e=>e.textContent.trim()===${JSON.stringify(text)}).click()`);
    const open=async()=>{await until('!!document.querySelector(".break-room-arcade")');await js("document.querySelector('.break-room-arcade').open=true");await until('!!document.querySelector(".atari-arcade")');};
    const load=()=>js(`(()=>{const input=document.querySelector('[aria-label="Atari cartridge"]'),dt=new DataTransfer();dt.items.add(new File([arcadeQA.rom],'Synthetic signal test.a26'));input.files=dt.files;input.dispatchEvent(new Event('change',{bubbles:true}));})()`);
    await win.loadURL('app://local/tests/fixtures/atariArcade.html');await until('!!window.arcadeQA');
    assert.equal(await js('arcadeQA.workers.length'),0);await open();assert.equal(await js('arcadeQA.workers.length'),0);
    await load();await until("document.querySelector('.atari-status').textContent.includes('Cartridge ready')");
    assert.equal(await js('arcadeQA.messages.filter(m=>m.type===\'tick\').length'),0);
    checks.push('Arcade UI is lazy; no worker before loading and no CPU ticks until explicit Play');
    await button('Play');await until('arcadeQA.frames.length>15');
    assert(await js("(()=>{const c=document.querySelector('.atari-screen-wrap canvas'),d=c.getContext('2d').getImageData(0,0,c.width,c.height).data;return d.some((v,i)=>i%4!==3&&v>0);})()"));
    await js("document.querySelector('.atari-screen-wrap').scrollIntoView({block:'center'})");await sleep(200);
    fs.writeFileSync(path.join(work,'arcade-playing.png'),(await win.webContents.capturePage()).toPNG());
    await js("document.querySelector('.atari-screen-wrap canvas').dispatchEvent(new KeyboardEvent('keydown',{code:'ArrowLeft',bubbles:true}))");await until('arcadeQA.messages.at(-1)?.input?.players[0]?.dirs===4');
    await js("document.querySelector('.atari-screen-wrap canvas').dispatchEvent(new KeyboardEvent('keyup',{code:'ArrowLeft',bubbles:true}))");await until('arcadeQA.messages.at(-1)?.input?.players[0]?.dirs===0');
    await js("arcadeQA.pads=[{connected:true,axes:[.8,0],buttons:Array.from({length:16},(_,i)=>({pressed:i===0}))}]");await until('arcadeQA.messages.at(-1)?.input?.players[0]?.dirs===8&&arcadeQA.messages.at(-1)?.input?.players[0]?.fire');
    await js('arcadeQA.pads=[]');await until('arcadeQA.messages.at(-1)?.input?.players[0]?.dirs===0');
    checks.push('Original synthetic ROM renders through the worker; keyboard and simulated gamepad press/release reach the console');
    await button('Save state');await until("document.querySelector('[aria-label=\"Atari save slot\"] option').textContent.includes('saved')");
    assert.equal(await js("document.querySelector('.atari-actions button').textContent"),'Play');
    const savedCycles=await js('(async()=>{const hash=await arcadeQA.romHash(arcadeQA.rom);const value=await arcadeQA.readArcadeSlot(hash,1);return value.machine.state.fields.cycles;})()');assert(savedCycles>0);
    await button('Play');await sleep(400);await button('Load state');await until("document.querySelector('.atari-status').textContent.includes('restored')");
    checks.push('Saving pauses; slot stores real machine state and restoring remains paused');
    await win.reload();await until('!!window.arcadeQA');await open();await load();await until("document.querySelector('.atari-status').textContent.includes('Cartridge ready')");await until("document.querySelector('[aria-label=\"Atari save slot\"] option').textContent.includes('saved')");
    await button('Load state');await until("document.querySelector('.atari-status').textContent.includes('restored')");
    assert.equal(await js('(async()=>{const hash=await arcadeQA.romHash(arcadeQA.rom);return (await arcadeQA.readArcadeSlot(hash,1)).machine.state.fields.cycles;})()'),savedCycles);
    checks.push('Save state survives renderer restart and binds to the same cartridge hash');
    for(const reason of ['blur','visibility','workspace','collapse']){
      await button('Play');await until("document.querySelector('.atari-actions button').textContent==='Pause'");await sleep(150);
      if(reason==='blur')await js("window.dispatchEvent(new Event('blur'))");
      if(reason==='visibility')await js("Object.defineProperty(document,'hidden',{value:true,configurable:true});document.dispatchEvent(new Event('visibilitychange'))");
      if(reason==='workspace')await js('arcadeQA.setActive(false)');
      if(reason==='collapse')await js("document.querySelector('.break-room-arcade').open=false");
      await until("document.querySelector('.atari-actions button').textContent==='Play'");await sleep(100);
      const count=await js('arcadeQA.messages.filter(m=>m.type===\'tick\').length');await sleep(200);assert.equal(await js('arcadeQA.messages.filter(m=>m.type===\'tick\').length'),count);
      if(reason==='workspace')await js('arcadeQA.setActive(true)');if(reason==='collapse')await open();
      if(reason==='visibility')await js("delete document.hidden;document.dispatchEvent(new Event('visibilitychange'))");
      await sleep(100);assert.equal(await js("document.querySelector('.atari-actions button').textContent"),'Play');
    }
    checks.push('Window blur, hidden document, inactive workspace and collapsed arcade stop all ticks and require manual resume');
    await js("document.querySelector('.atari-arcade details').open=true;document.querySelector('.atari-options input[type=checkbox]').click()");
    await button('Play');await until('arcadeQA.audioNodes===1');await until("document.querySelector('.atari-actions button').textContent==='Pause'");await sleep(150);await button('Pause');
    assert.equal(await js('arcadeQA.audioStops'),1);assert.equal(await js("document.querySelector('.atari-error')?.textContent||''"),'');
    await js("document.querySelector('.atari-options input[type=checkbox]').click();document.querySelector('.atari-arcade details').open=false");
    checks.push('Muted QA starts the real audio worklet through the shared mixer and permanently stops it on pause');
    win.setSize(410,900);await sleep(100);await js("document.querySelector('.atari-screen-wrap').scrollIntoView({block:'center'})");await sleep(100);
    assert(await js('document.documentElement.scrollWidth<=window.innerWidth'),'Narrow layout does not overflow');
    fs.writeFileSync(path.join(work,'arcade-narrow.png'),(await win.webContents.capturePage()).toPNG());
    if(process.argv.includes('--benchmark'))await require('./qa-arcade-generation.cjs')({root,work,win,js,button,until});
    await button('Clear slot');await until("document.querySelector('[aria-label=\"Atari save slot\"] option').textContent.includes('empty')");await button('Close cartridge');
    assert.deepEqual(await js('arcadeQA.errors'),[]);assert.deepEqual(network,[]);
    checks.push('Narrow layout, clearing one save slot, closing the cartridge and no external networking');
    const chunks=fs.readdirSync(path.join(work,'dist/assets')).filter(name=>/^(worker-|AtariArcade-|tia-worklet-)/.test(name)).map(name=>({name,bytes:fs.statSync(path.join(work,'dist/assets',name)).size}));
    fs.writeFileSync(path.join(work,'result.json'),JSON.stringify({ok:true,checks,chunks,work},null,2));console.log(JSON.stringify({ok:true,checks,chunks,work},null,2));
  }).catch(error=>{console.error(error);process.exitCode=1;}).finally(()=>{clearTimeout(timer);win?.destroy();app.exit(process.exitCode||0);});
}
