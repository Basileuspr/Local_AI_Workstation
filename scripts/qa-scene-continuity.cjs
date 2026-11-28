// Real Chromium controls, synthetic photos/APIs, isolated data and blocked networking.
const fs=require('node:fs'),path=require('node:path'),os=require('node:os'),assert=require('node:assert/strict');
if(!process.versions.electron){
  const env={...process.env};delete env.ELECTRON_RUN_AS_NODE;
  const child=require('node:child_process').spawn(require('electron'),[__filename],{env,windowsHide:true,stdio:'inherit'});
  child.on('error',error=>{console.error(error);process.exitCode=1;});child.on('exit',code=>{process.exitCode=code;});
}else{
  const {app,BrowserWindow,protocol}=require('electron'),{appAsset,APP_HEADERS}=require('../electron/security');
  const root=path.resolve(__dirname,'..'),work=fs.mkdtempSync(path.join(os.tmpdir(),'law-scene-continuity-'));
  app.setPath('userData',path.join(work,'profile'));app.disableHardwareAcceleration();
  protocol.registerSchemesAsPrivileged([{scheme:'app',privileges:{standard:true,secure:true,supportFetchAPI:true}}]);
  let win;const sleep=ms=>new Promise(resolve=>setTimeout(resolve,ms));
  const timer=setTimeout(()=>{console.error('Scene QA timed out',work);app.exit(1);},90000);
  app.whenReady().then(async()=>{
    const {build}=await import('vite'),react=(await import('@vitejs/plugin-react')).default;
    await build({configFile:false,root,base:'./',plugins:[react()],logLevel:'error',build:{outDir:path.join(work,'dist'),rollupOptions:{input:path.join(root,'tests/fixtures/sceneContinuity.html')}}});
    protocol.handle('app',request=>{const file=appAsset(path.join(work,'dist'),request.url);return new Response(fs.readFileSync(file),{headers:{...APP_HEADERS,'Content-Type':({'.html':'text/html','.js':'text/javascript','.css':'text/css'}[path.extname(file)]||'application/octet-stream')}});});
    win=new BrowserWindow({show:false,width:1360,height:1000,webPreferences:{sandbox:true,contextIsolation:true,nodeIntegration:false,backgroundThrottling:false}});
    win.webContents.session.webRequest.onBeforeRequest({urls:['http://*/*','https://*/*']},(_details,callback)=>callback({cancel:true}));
    const js=code=>win.webContents.executeJavaScript(code,true);
    const until=async code=>{for(let i=0;i<160;i++){if(await js(code))return;await sleep(50);}throw Error('Timed out: '+code);};
    const button=text=>js(`[...document.querySelectorAll('button')].find(e=>e.textContent.trim()===${JSON.stringify(text)}).click()`);
    const field=(label,value)=>js(`(()=>{const e=[...document.querySelectorAll('label')].find(e=>e.querySelector('span')?.textContent===${JSON.stringify(label)}).querySelector('input,select,textarea');Object.getOwnPropertyDescriptor(Object.getPrototypeOf(e),'value').set.call(e,${JSON.stringify(value)});e.dispatchEvent(new Event(e.tagName==='SELECT'?'change':'input',{bubbles:true}));})()`);
    await win.loadURL('app://local/tests/fixtures/sceneContinuity.html');
    await until('!!document.querySelector(".workflow-toolbar button")');
    await button('+ New iterative scene');await until('!!document.querySelector(".workflow-editor")');
    await js(`(async()=>{const dt=new DataTransfer();for(const file of await sceneQA.makeFiles())dt.items.add(file);const e=document.querySelector('input[type=file][multiple]');e.files=dt.files;e.dispatchEvent(new Event('change',{bubbles:true}));})()`);
    await until('sceneQA.workflow.scene.identity_asset_ids.length===2 && !document.querySelector(".workflow-editor").disabled');
    assert.equal(await js('sceneQA.workflow.scene.identity_conditioning'),'ip_adapter');
    assert.deepEqual(await js('sceneQA.workflow.scene.identity_asset_ids'),await js('sceneQA.uploads'));
    await js("document.querySelector('.model-guidance').open=true;const selector=document.querySelector('.model-guidance select');Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype,'value').set.call(selector,'1');selector.dispatchEvent(new Event('change',{bubbles:true}));");
    await js("document.querySelector('.model-guidance button').click()");
    await field('Reference influence',.75);await field('Visible action','The chin is raised slightly');
    await field('Seed when continuing','fixed');
    await button('Generate first frame');await until('sceneQA.submissions.length===1');
    const submitted=await js('sceneQA.submissions[0]');
    assert.equal(submitted.scene.reference_scale,.75);assert.equal(submitted.scene.state.current_action,'The chin is raised slightly');
    assert.equal(submitted.scene.identity_asset_ids.length,2);assert.equal(submitted.prompt_settings.seed,42);
    assert.equal(submitted.scene.denoise,.3);assert.equal(submitted.prompt_settings.guidance,5.5);
    assert.equal(submitted.prompt_settings.steps,30);
    assert.equal(submitted.scene.continuation_seed,'fixed');
    await until('!document.querySelector(".workflow-editor").disabled');
    await field('Scene continuity','off');await button('Save scene');
    await until('sceneQA.workflow.scene.identity_conditioning==="off" && !document.querySelector(".workflow-editor").disabled');
    await field('Scene continuity','ip_adapter');await button('Save scene');
    await until('sceneQA.workflow.scene.identity_conditioning==="ip_adapter" && !document.querySelector(".workflow-editor").disabled');
    assert.deepEqual(await js('sceneQA.errors'),[]);
    await new Promise(resolve=>{win.webContents.once('did-finish-load',resolve);win.reload();});
    await until('!!document.querySelector(".workflow-editor")');
    assert(await js('document.body.innerText.includes("Use first reference as starting image")'));
    assert.equal(await js('document.querySelector("input[step=\\"0.05\\"]").value'),'0.75');
    await js(`document.querySelector('input[type=file][multiple]').closest('details').open=true`);
    fs.writeFileSync(path.join(work,'desktop.png'),(await win.webContents.capturePage(undefined,{stayHidden:true,stayAwake:true})).toPNG());
    win.setSize(430,1000);await sleep(150);assert(await js('document.documentElement.scrollWidth<=innerWidth'));
    fs.writeFileSync(path.join(work,'narrow.png'),(await win.webContents.capturePage(undefined,{stayHidden:true,stayAwake:true})).toPNG());
    assert.deepEqual(await js('sceneQA.errors'),[]);
    console.log(JSON.stringify({ok:true,checks:['Two photos uploaded with current revisions','Reference continuity enabled','Pending edits saved before generation','References retained when toggled off/on','Continuity settings survive reload','430px layout'],artifacts:work}));
  }).catch(error=>{console.error(error);process.exitCode=1;}).finally(()=>{clearTimeout(timer);win?.destroy();app.exit(process.exitCode||0);});
}
