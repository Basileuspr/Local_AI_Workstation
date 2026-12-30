// Production workspace pairing audit. Uses a hidden window and simulated APIs only.
const fs=require('node:fs'),path=require('node:path'),os=require('node:os');
const root=path.resolve(__dirname,'..');
if(!process.versions.electron){
  const env={...process.env};delete env.ELECTRON_RUN_AS_NODE;
  require('node:child_process').spawn(require('electron'),[__filename],{stdio:'inherit',windowsHide:true,env}).on('exit',code=>process.exitCode=code??1);
}else{
  const {app,BrowserWindow,protocol}=require('electron');
  const {appAsset,APP_HEADERS}=require('../electron/security');
  const work=fs.mkdtempSync(path.join(os.tmpdir(),'law-pairs-')),outDir=path.join(work,'dist');
  app.setPath('userData',path.join(work,'profile'));app.disableHardwareAcceleration();
  protocol.registerSchemesAsPrivileged([{scheme:'app',privileges:{standard:true,secure:true,supportFetchAPI:true}}]);
  const timer=setTimeout(()=>{console.error('Pane audit timeout',work);app.exit(1);},1200000);
  async function inspect(width,primary) {
    const q=selector=>document.querySelector(selector),pause=ms=>new Promise(resolve=>setTimeout(resolve,ms));
    const present=tab=>q('.workspace-panes > [data-capture-tab="'+tab+'"]:not([hidden])');
    const ready=tab=>{const body=present(tab)?.querySelector('.pane-content');return body?.firstElementChild && !body.textContent.trim().startsWith('Opening workspace');};
    async function wait(test,label){
      for(let i=0;i<250;i++){if(test())return;await pause(16);}
      throw Error('Timeout waiting for '+label);
    }
    const change=(node,value)=>{
      Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype,'value').set.call(node,value);
      node.dispatchEvent(new Event('change',{bubbles:true}));
    };
    const picker=()=>q('[aria-label="'+(primary==='chats'?'Pin tool beside chat':'Side pane workspace')+'"]');
    if(!primary) {
      await wait(()=>q('[aria-label="Pin tool beside chat"]'),'Chat side pane selector');
      return ['chats',...Array.from(q('[aria-label="Pin tool beside chat"]').options,o=>o.value).filter(id=>id && id!=='chat')];
    }
    if(primary==='interactions') {
      const problems=[],check=(ok,label)=>{if(!ok)problems.push(label);};
      const select=async (id,chat=true)=>{
        change(q(chat?'[aria-label="Pin tool beside chat"]':'[aria-label="Side pane workspace"]'),id);
        await wait(()=>ready(id),id);
      };
      const press=node=>{
        node.dispatchEvent(new PointerEvent('pointerdown',{bubbles:true}));
        node.focus();node.click();
      };
      q('[data-sidebar-route="chats"]').click();
      await wait(()=>ready('chats'),'Chat');
      await select('html-viewer');
      const chat=present('chats');
      press(chat.querySelector('[title="Research this question using public sources"]'));
      await wait(()=>q('.chat-research textarea[rows="2"]'),'research input');
      const urls=q('.chat-research textarea[rows="2"]');
      Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype,'value').set.call(urls,'https://example.org/test');
      urls.dispatchEvent(new Event('input',{bubbles:true}));
      await pause(30);
      const route=(tab,id)=>present(tab).querySelector('[data-design-route="'+id+'"]');
      press(route('html-viewer','html-viewer'));
      await pause(60);
      check(urls.isConnected && urls.value==='https://example.org/test','clicking in another pane lost chat research sources');
      if(urls.isConnected)press(q('.chat-research header button'));
      const overlay=chat.querySelector('#drop-overlay');
      const transfer=new DataTransfer();transfer.setData('text/plain','text');
      const drag=type=>overlay.dispatchEvent(new DragEvent(type,{bubbles:true,cancelable:true,dataTransfer:transfer}));
      drag('dragenter');await pause(30);
      check(!overlay.classList.contains('visible'),'dragging plain text into chat shows the file overlay');
      drag('dragleave');
      press(route('html-viewer','css-viewer'));
      await wait(()=>ready('css-viewer'),'CSS from pinned HTML');
      check(present('chats')===chat && present('css-viewer').classList.contains('pinned-workspace'),'pinned design navigation replaced Chat');
      q('[data-sidebar-route="design-programming"]').click();
      await wait(()=>ready('design-programming'),'design');
      await select('chats',false);
      const composer=chat.querySelector('textarea');
      composer.focus();composer.dispatchEvent(new KeyboardEvent('keydown',{key:'f',ctrlKey:true,bubbles:true,cancelable:true}));
      await wait(()=>q('[aria-label="Find text"]'),'find in Chat');
      press(route('design-programming','markdown'));
      await wait(()=>ready('markdown'),'Markdown');
      await pause(80);
      check(present('chats')===chat && chat.classList.contains('pinned-workspace'),'primary design navigation replaced side chat');
      check(!!q('[aria-label="Find text"]'),'Find in Chat closed when its neighbor changed');
      return {problems,errors:window.workspaceControlsQA.errors};
    }
    const open=async id=>{
      const nav=q('[data-sidebar-route="'+id+'"]');
      if(nav)nav.click();
      else{
        q('[data-sidebar-route="design-programming"]').click();
        await wait(()=>present('design-programming')?.querySelector('[data-design-route="'+id+'"]'),'design route '+id);
        present('design-programming').querySelector('[data-design-route="'+id+'"]').click();
      }
      await wait(()=>ready(id),'visible '+id);
    };
    if(!present(primary)||present(primary).classList.contains('pinned-workspace'))await open(primary);
    await wait(()=>picker(),'picker '+primary);
    const expected=window.pairTabs.filter(tab=>tab!==primary);
    const ids=Array.from(picker().options,o=>o.value).filter(id=>id && id!=='chat');
    if(expected.some(id=>!ids.includes(id))||ids.includes(primary))throw Error('Missing or invalid pairing option in '+primary);
    const anchor=present(primary).querySelector('.pane-content');
    const problems=[];
    for(const id of expected) {
      if(!picker())throw Error('Lost '+primary+' before '+id);
      change(picker(),id);
      // Yield to Chromium between interactions, as a real pointer event does.
      await pause(0);
      if(!ready(id)||!present(id)?.classList.contains('pinned-workspace'))await wait(()=>ready(id)&&present(id)?.classList.contains('pinned-workspace'),primary+' + '+id);
      const p=present(primary),s=present(id),nodes=document.querySelectorAll('.workspace-panes > [data-capture-tab]:not([hidden])');
      if(!p||nodes.length!==2||!p.classList.contains('primary-workspace')||anchor!==p.querySelector('.pane-content'))throw Error('Unexpected pane replacement '+primary+' + '+id);
      const r=p.getBoundingClientRect(),t=s.getBoundingClientRect();
      const issue=why=>problems.push([width,primary,id,why]);
      if(Math.min(r.right,t.right)-Math.max(r.left,t.left)>1 && Math.min(r.bottom,t.bottom)-Math.max(r.top,t.top)>1)issue('overlap');
      if(document.querySelector('dialog:modal'))issue('window-wide dialog');
      for(const pane of [p,s]){
        const body=pane.querySelector('.pane-content'),b=body.getBoundingClientRect();
        if(b.width<60||b.height<40||body.closest('[inert]')||getComputedStyle(body).visibility==='hidden')issue('blocked '+pane.dataset.captureTab);
        if(body.textContent.includes('This workspace could not display'))issue('render failure '+pane.dataset.captureTab);
        const top=Math.max(0,b.top),bottom=Math.min(innerHeight,b.bottom);
        if(bottom-top>15){
          const hit=document.elementFromPoint(b.left+b.width/2,(top+bottom)/2);
          if(hit&&!pane.contains(hit))issue('covered '+pane.dataset.captureTab+' by '+hit.tagName+'.'+hit.className);
        }
      }
    }
    change(picker(),'');await pause(0);
    await wait(()=>!q('.workspace-panes.split-chat'),'unpin '+primary);
    if(!present(primary)||anchor!==present(primary).querySelector('.pane-content'))throw Error('Unpin replaced '+primary);
    return {pairs:expected.length,problems,errors:window.workspaceControlsQA.errors.splice(0)};
  }
  app.whenReady().then(async()=>{
    const {build}=await import('vite');
    const {default:react}=await import('@vitejs/plugin-react');
    await build({configFile:false,root,cacheDir:path.join(work,'cache'),base:'./',plugins:[react()],logLevel:'error',worker:{format:'es'},assetsInclude:['**/*.bin'],
      define:{__LAW_BUILD_INFO__:JSON.stringify({build_id:'pairs-diagnostic'})},
      build:{outDir,rollupOptions:{input:path.join(root,'tests/fixtures/workspaceControls.html')}}});
    protocol.handle('app',request=>{
      const file=appAsset(outDir,request.url);
      return new Response(fs.readFileSync(file),{headers:{...APP_HEADERS,'Content-Type':({'.html':'text/html','.js':'text/javascript','.css':'text/css','.wasm':'application/wasm'}[path.extname(file)]||'application/octet-stream')}});
    });
    const win=new BrowserWindow({show:false,width:1450,height:1000,webPreferences:{sandbox:true,contextIsolation:true,nodeIntegration:false,backgroundThrottling:false}});
    win.webContents.session.webRequest.onBeforeRequest({urls:['http://*/*','https://*/*']},(_event,reply)=>reply({cancel:true}));
    const js=code=>win.webContents.executeJavaScript(code,true);
    await win.loadURL('app://local/tests/fixtures/workspaceControls.html?coexistence');
    const run=(width,primary)=>'('+inspect.toString()+')('+width+','+JSON.stringify(primary)+')';
    const tabs=await js(run(1450,null));
    await js('window.pairTabs='+JSON.stringify(tabs));
    const result={tabs,checks:0,problems:[],errors:[],work};
    console.log('Pane audit',tabs.length,'workspaces',work);
    for(const width of [1450,540]){
      win.setContentSize(width,1000);await new Promise(resolve=>setTimeout(resolve,150));
      for(const primary of tabs){
        const {pairs,problems,errors}=await js(run(width,primary));
        result.checks+=pairs;result.problems.push(...problems);result.errors.push(...errors);
        fs.writeFileSync(path.join(work,'results.json'),JSON.stringify(result));
        if(problems.length||errors.length||tabs.indexOf(primary)%10===0)console.log(width,primary,result.checks,problems.length,problems.slice(0,2),errors.slice(0,2));
      }
    }
    win.setContentSize(1450,1000);
    const interactions=await js(run(1450,'interactions'));
    result.problems.push(...interactions.problems);
    result.errors.push(...interactions.errors);
    if(interactions.problems.length)console.error(interactions.problems);
    fs.writeFileSync(path.join(work,'results.json'),JSON.stringify(result));
    console.log('Total',result.checks,'issues',result.problems.length,'errors',result.errors.length,work);
    win.destroy();clearTimeout(timer);app.exit(result.problems.length||result.errors.length?1:0);
  }).catch(error=>{console.error(error.stack||error,work);app.exit(1);});
}
