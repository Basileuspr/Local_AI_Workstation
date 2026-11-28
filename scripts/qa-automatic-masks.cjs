// Real Chromium pixels, UI state and workflow payloads; synthetic fixtures only.
const fs=require('node:fs'),path=require('node:path'),os=require('node:os'),assert=require('node:assert/strict');
if(!process.versions.electron){
  const env={...process.env};delete env.ELECTRON_RUN_AS_NODE;
  const child=require('node:child_process').spawn(require('electron'),[__filename],{env,windowsHide:true,stdio:'inherit'});
  child.on('error',error=>{console.error(error);process.exitCode=1;});child.on('exit',code=>{process.exitCode=code;});
}else{
  const {app,BrowserWindow,protocol}=require('electron'),{appAsset,APP_HEADERS}=require('../electron/security');
  const root=path.resolve(__dirname,'..'),work=fs.mkdtempSync(path.join(os.tmpdir(),'law-automatic-masks-'));
  app.setPath('userData',path.join(work,'profile'));app.disableHardwareAcceleration();
  protocol.registerSchemesAsPrivileged([{scheme:'app',privileges:{standard:true,secure:true,supportFetchAPI:true}}]);
  let win;const checks=[],sleep=ms=>new Promise(resolve=>setTimeout(resolve,ms));
  const timer=setTimeout(()=>{console.error('Automatic mask QA timed out',work);app.exit(1);},90000);
  app.whenReady().then(async()=>{
    const {build}=await import('vite'),react=(await import('@vitejs/plugin-react')).default;
    await build({configFile:false,root,base:'./',plugins:[react()],logLevel:'error',build:{outDir:path.join(work,'dist'),rollupOptions:{input:path.join(root,'tests/fixtures/automaticMasks.html')}}});
    protocol.handle('app',request=>{const file=appAsset(path.join(work,'dist'),request.url);return new Response(fs.readFileSync(file),{headers:{...APP_HEADERS,'Content-Type':({'.html':'text/html','.js':'text/javascript','.css':'text/css'}[path.extname(file)]||'application/octet-stream')}});});
    win=new BrowserWindow({show:false,width:1120,height:1000,webPreferences:{sandbox:true,contextIsolation:true,nodeIntegration:false,backgroundThrottling:false,offscreen:true}});
    win.webContents.session.webRequest.onBeforeRequest({urls:['http://*/*','https://*/*']},(_details,callback)=>callback({cancel:true}));
    const js=code=>win.webContents.executeJavaScript(code,true);
    const until=async code=>{for(let i=0;i<200;i++){if(await js(code))return;await sleep(50);}throw Error('Timed out: '+code+' '+await js('JSON.stringify(maskQA.errors)'));};
    const button=text=>js(`[...document.querySelectorAll('button')].find(e=>e.textContent.trim()===${JSON.stringify(text)}).click()`);
    const field=(selector,value)=>js(`(()=>{const e=document.querySelector(${JSON.stringify(selector)});Object.getOwnPropertyDescriptor(Object.getPrototypeOf(e),'value').set.call(e,${JSON.stringify(value)});e.dispatchEvent(new Event(e.tagName==='SELECT'?'change':'input',{bubbles:true}));})()`);
    await win.loadURL('app://local/tests/fixtures/automaticMasks.html');await until('!!document.querySelector(".ie-magic")');
    await js("document.querySelector('.ie-magic').open=true");await until("!!document.querySelector('[aria-label=\"Magic Edit image model\"] option[value=fixture]')");
    checks.push(await js('maskQA.checkMagicGeometry()'));
    await button('Select subject automatically');await until("document.querySelector('.ie-mask-stage canvas')?.width===320 && !maskQA.busy");
    assert.equal(await js("document.querySelector('.ie-mask-stage canvas').getContext('2d').getImageData(160,80,1,1).data[3]"),128);
    assert.equal(await js("document.querySelector('.ie-mask-stage canvas').getContext('2d').getImageData(5,5,1,1).data[3]"),0);
    assert.deepEqual(await js('(async()=>{const b=await createImageBitmap(maskQA.input);const size=[b.width,b.height];b.close();return size;})()'),[320,320]);
    checks.push('Explicit automatic selection sends a small current-image copy; overlay selects the main subject');
    await js("document.querySelector('.ie-mask-stage').scrollIntoView({block:'center'})");await sleep(200);
    fs.writeFileSync(path.join(work,'subject.png'),(await win.webContents.capturePage()).toPNG());
    await field('[aria-label="Mask brush"]','erase');
    const r=await js("(()=>{const r=document.querySelector('.ie-mask-stage canvas').getBoundingClientRect();return {x:Math.round(r.x+r.width/2),y:Math.round(r.y+r.height/2)};})()");
    win.webContents.sendInputEvent({type:'mouseDown',...r,button:'left',clickCount:1});win.webContents.sendInputEvent({type:'mouseUp',...r,button:'left',clickCount:1});
    await until("document.querySelector('.ie-mask-stage canvas').getContext('2d').getImageData(160,80,1,1).data[3]===0");
    await button('Undo mask stroke');await until("document.querySelector('.ie-mask-stage canvas').getContext('2d').getImageData(160,80,1,1).data[3]===128");
    await button('Invert edit area');await until("document.querySelector('.ie-mask-stage canvas').getContext('2d').getImageData(5,5,1,1).data[3]===128");
    await button('Invert edit area');await field('[aria-label="Mask edge softness"]','1');await sleep(100);
    const edge=await js("document.querySelector('.ie-mask-stage canvas').getContext('2d').getImageData(80,80,1,1).data[3]");assert(edge>0&&edge<128);
    checks.push('Remove brush, undo, inversion and soft edges update the same selection');
    await field('[aria-label="Magic edit request"]','Change only the selected area');await button('Generate edited candidate');await until("!!document.querySelector('.ie-magic-candidate')&&!maskQA.busy");
    assert.equal(await js('maskQA.saved.stages[0].operation'),'inpaint');
    await button('Use this edited image');await until('!!maskQA.accepted');
    assert.deepEqual(await js(`(async()=>{const b=await createImageBitmap(maskQA.accepted),c=new OffscreenCanvas(b.width,b.height),x=c.getContext('2d');x.drawImage(b,0,0);b.close();return {size:[c.width,c.height],outside:[...x.getImageData(5,5,1,1).data],inside:[...x.getImageData(160,80,1,1).data]};})()`),{size:[320,160],outside:[40,80,120,255],inside:[120,90,80,255]});
    checks.push('Automatic mask travels through inpainting; accepted candidate preserves outside pixels and source size');
    await button('Select background automatically');await until("!maskQA.busy && document.querySelector('.ie-mask-stage canvas').getContext('2d').getImageData(5,5,1,1).data[3]===128");
    await js('maskQA.delay=true');await button('Select subject automatically');await until('maskQA.busy&&maskQA.requests===3');await button('Stop Magic Edit');await until('!maskQA.busy&&maskQA.aborted');
    await js('maskQA.delay=false');
    checks.push('Background selection and abort preserve the current image without applying a candidate');
    await js('maskQA.replace()');await until("document.querySelector('.ie-mask-stage canvas')?.getContext('2d').getImageData(5,5,1,1).data[3]===0");
    await button('Generate edited candidate');await until("document.querySelector('[role=alert]')?.textContent.includes('Paint or select')");
    checks.push('Replacing the source clears stale masks and blocks empty selections');
    assert.deepEqual(await js('maskQA.errors'),[]);
    fs.writeFileSync(path.join(work,'result.json'),JSON.stringify({ok:true,checks,work},null,2));console.log(JSON.stringify({ok:true,checks,work},null,2));
  }).catch(error=>{console.error(error);process.exitCode=1;}).finally(()=>{clearTimeout(timer);win?.destroy();app.exit(process.exitCode||0);});
}
