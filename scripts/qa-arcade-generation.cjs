// Opt-in via qa-atari-arcade.cjs --benchmark. Uses an installed local SDXL model.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),{spawn}=require('node:child_process');
module.exports=async({root,work,win,js,button,until})=>{
  const directory=path.join(work,'generation-benchmark');fs.mkdirSync(directory,{recursive:true});
  const child=spawn(path.join(root,'venv/Scripts/python.exe'),['-B',path.join(root,'scripts/qa-arcade-generation.py'),directory],{cwd:root,windowsHide:true,stdio:['pipe','pipe','pipe']});
  const log=fs.createWriteStream(path.join(directory,'model.log'));child.stderr.pipe(log);
  let pending=null,buffer='',failure=null;
  const waitResult=()=>new Promise((resolve,reject)=>{if(failure)return reject(failure);pending={resolve,reject};});
  const ready=waitResult();
  child.stdout.on('data',data=>{
    buffer+=data;
    while(buffer.includes('\n')){const index=buffer.indexOf('\n'),line=buffer.slice(0,index);buffer=buffer.slice(index+1);let value;try{value=JSON.parse(line);}catch{continue;}
      if(value.ready||value.case){pending?.resolve(value);pending=null;}
    }
  });
  child.on('error',error=>{failure=error;pending?.reject(error);pending=null;});
  child.on('exit',code=>{if(code!==0||pending){failure=Error('Generation benchmark worker exited unexpectedly: '+code);pending?.reject(failure);pending=null;}});
  const exit=new Promise(resolve=>child.once('exit',resolve));
  const records=[];
  try{
    await ready;
    win.setSize(1220,1050);
    for(const [index,mode] of ['warmup','paused','running','running','paused','paused','running'].entries()){
      const playing=await js("document.querySelector('.atari-actions button').textContent==='Pause'");
      if(mode==='running'&&!playing){await button('Play');await until("document.querySelector('.atari-actions button').textContent==='Pause'");}
      if(mode!=='running'&&playing)await button('Pause');
      await js('arcadeQA.frames.length=0;arcadeQA.messages.length=0');
      console.log(JSON.stringify({benchmark:'starting',index,mode}));
      const result=waitResult();child.stdin.write(JSON.stringify({action:'generate',case:`${index}-${mode}`})+'\n');
      const record=await result;
      const samples=await js('({frames:arcadeQA.frames,messages:arcadeQA.messages.filter(value=>value.type===\'tick\').length})');
      if(mode==='running')assert(samples.messages>50,'Arcade must actually run during inference');
      else assert(samples.messages<=1,'Paused arcade must not tick during inference');
      assert(record.gpu_lease_released,'GPU lease released');
      records.push({...record,mode,arcade:samples});
      fs.writeFileSync(path.join(directory,'measurements.json'),JSON.stringify(records,null,2));
      console.log(JSON.stringify({benchmark:'completed',mode,seconds:record.elapsed_seconds,workerTicks:samples.messages}));
    }
    await button('Pause');
    const median=values=>{const sorted=[...values].sort((a,b)=>a-b);return sorted[Math.floor(sorted.length/2)];};
    const measured=records.filter(value=>value.mode!=='warmup');
    const paused=median(measured.filter(value=>value.mode==='paused').map(value=>value.elapsed_seconds));
    const running=median(measured.filter(value=>value.mode==='running').map(value=>value.elapsed_seconds));
    const cpu=measured.filter(value=>value.mode==='running').flatMap(value=>value.arcade.frames.map(frame=>frame.cpuMs));
    const summary={model:'dreamshaper-xl-1-0',size:[512,512],steps:24,seed:7654321,samples_per_state:3,order:records.map(value=>value.mode),paused_median_seconds:paused,running_median_seconds:running,
      running_difference_percent:Math.round((running/paused-1)*10000)/100,worker_tick_median_ms:median(cpu),worker_tick_p95_ms:[...cpu].sort((a,b)=>a-b)[Math.floor(cpu.length*.95)],
      output_pixels_identical:new Set(records.map(value=>value.pixel_sha256)).size===1,
      notes:'One isolated desktop fixture, synthetic ROM, muted audio, CPU canvas rendering and a warm local SDXL model. These small paired samples do not establish performance for other games or AI workloads.'};
    fs.writeFileSync(path.join(directory,'summary.json'),JSON.stringify(summary,null,2));console.log(JSON.stringify({benchmark:'summary',...summary}));
  }finally{
    if(child.exitCode===null&&!child.stdin.destroyed)child.stdin.end(JSON.stringify({action:'stop'})+'\n');
    // Let the backend release its model normally; on failure the outer QA timeout
    // remains a last resort, while generated files and measurements are retained.
    await exit;log.end();
  }
};
