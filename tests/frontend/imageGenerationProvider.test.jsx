import React,{act} from 'react';
import {createRoot} from 'react-dom/client';
import {parseHTML} from 'linkedom';
import {afterEach,beforeEach,expect,it,vi} from 'vitest';
import {ImageGenerationProvider,useImageGeneration} from '../../src/ImageGenerationContext';
import ImageGenerationStatus from '../../src/components/ImageGenerationStatus';
import * as api from '../../src/api';

let state,refs,dispatch,subscriber,phoneSubscriber,context,root;
vi.mock('../../src/useStore',()=>({useStore:()=>state,useRefs:()=>refs,useDispatch:()=>dispatch}));
vi.mock('../../src/appPolling',()=>({imageTasksObserver:()=>({subscribe:listener=>{subscriber=listener;return ()=>{};}}),mobileImageTasksObserver:()=>({subscribe:listener=>{phoneSubscriber=listener;return ()=>{};}})}));
vi.mock('../../src/api',()=>({loadImageGenerationModels:vi.fn(),listSessionImageInventory:vi.fn(),loadSession:vi.fn(),imageGenerationTasks:vi.fn(),stopImageGeneration:vi.fn(),stopMobileImageGeneration:vi.fn()}));
const catalog={models:[{id:'fixture',name:'Fixture'}],loras:[],runtime:{ready:true}};
function Harness(){context=useImageGeneration();return <p>{context.batch?.slots.map(slot=>slot.status).join(',')}</p>;}
beforeEach(()=>{
  const {window,document}=parseHTML('<html><body><div id="root"></div></body></html>');
  vi.stubGlobal('window',window);vi.stubGlobal('document',document);vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT',true);
  vi.stubGlobal('sessionStorage',{getItem:()=> 'fixture-client',setItem:()=>{}});
  state={currentSessionId:'chat',selectedModel:'model',isGenerating:false,conversationHistory:[],sessionRevision:'rev',imageSettings:{modelId:'fixture',loraId:''},sessions:[]};
  refs={};dispatch=vi.fn();vi.clearAllMocks();
  api.loadImageGenerationModels.mockResolvedValue(catalog);
  api.listSessionImageInventory.mockResolvedValue({images:[],hiddenImages:[]});
  api.loadSession.mockResolvedValue({id:'chat',revision:'saved',messages:[],title:'Fixture'});
  api.stopMobileImageGeneration.mockResolvedValue({});
  api.stopImageGeneration.mockResolvedValue({});
  root=createRoot(document.getElementById('root'));
});

const phoneTask = (id, status='completed') => ({request_id:`mobile-${id}`,session_id:'phone-chat',prompt:'Phone fixture',label:'Phone',status,
  result:status==='completed'?{url:`/phone-${id}.png`,session_id:'phone-chat',request_id:`mobile-${id}`} : null});
const phoneSnapshot = (sequence, tasks) => ({backend_id:'phone-run',snapshot_sequence:sequence,tasks});
it('shows phone output in Generate without opening Gallery, even if its snapshot arrives first',async()=>{
  await mount();
  await act(async()=>phoneSubscriber.data(phoneSnapshot(1,[phoneTask('a')])));
  await act(async()=>subscriber.data({backend_id:'run',snapshot_sequence:1,tasks:[]}));
  expect(context.result.url).toBe('/phone-a.png');
  expect(context.generatedImages).toHaveLength(1);
  await act(async()=>phoneSubscriber.data(phoneSnapshot(2,[phoneTask('a')])));
  expect(context.generatedImages).toHaveLength(1);
});
it('keeps desktop batch slots while tracking and stopping phone work separately',async()=>{
  await mount();
  const desktop = {request_id:'pc-job',session_id:'chat',status:'running',batch_id:'pc-batch',batch_index:0,batch_count:1};
  await act(async()=>subscriber.data({backend_id:'run',snapshot_sequence:1,tasks:[desktop]}));
  await act(async()=>phoneSubscriber.data(phoneSnapshot(1,[phoneTask('b','running')])));
  expect(context.requests.map(task=>task.id)).toEqual(['pc-job','mobile-b']);
  await act(async()=>context.stop());
  expect(api.stopImageGeneration).toHaveBeenCalledWith('pc-job');
  expect(api.stopMobileImageGeneration).toHaveBeenCalledWith('b');
  await act(async()=>phoneSubscriber.data(phoneSnapshot(2,[phoneTask('b')])));
  expect(context.batch.id).toBe('pc-batch');
  expect(context.batch.slots[0].status).toBe('pending');
  expect(context.generatedImages[0].url).toBe('/phone-b.png');
  expect(context.requests).toHaveLength(1);
});
it('respects Clear for known phone jobs, then shows a new phone result',async()=>{
  await mount();
  await act(async()=>subscriber.data({backend_id:'run',snapshot_sequence:1,tasks:[]}));
  await act(async()=>phoneSubscriber.data(phoneSnapshot(1,[phoneTask('old','running')])));
  await act(async()=>context.clear());
  await act(async()=>phoneSubscriber.data(phoneSnapshot(2,[phoneTask('old')])));
  expect(context.result).toBeNull();
  await act(async()=>phoneSubscriber.data(phoneSnapshot(3,[phoneTask('old'),phoneTask('new')])));
  expect(context.result.url).toBe('/phone-new.png');
  expect(context.generatedImages).toHaveLength(1);
});
afterEach(async()=>{await act(async()=>root.unmount());vi.unstubAllGlobals();});
async function mount(){await act(async()=>root.render(<ImageGenerationProvider><Harness/></ImageGenerationProvider>));}
it('keeps a saved adapter selection while the first catalog is still loading',async()=>{
  let resolve;state.imageSettings.loraId='saved-adapter';
  api.loadImageGenerationModels.mockImplementation(()=>new Promise(done=>{resolve=done;}));
  await mount();
  expect(dispatch.mock.calls.some(([action])=>action.type==='CLEAR_UNAVAILABLE_IMAGE_LORA')).toBe(false);
  await act(async()=>resolve(catalog));
  expect(dispatch.mock.calls.filter(([action])=>action.type==='CLEAR_UNAVAILABLE_IMAGE_LORA')).toHaveLength(1);
});
it('keeps completed output when an older POST acknowledgement arrives after a poll',async()=>{
  let resolve;api.imageGenerationTasks.mockImplementation(()=>new Promise(done=>{resolve=done;}));
  await mount();await act(async()=>subscriber.data({backend_id:'run',snapshot_sequence:1,tasks:[]}));
  const settings={modelId:'fixture',prompt:'Neutral fixture',negativePrompt:'',width:512,height:512,steps:4,guidanceScale:5.5,seed:0,loraId:'',longPrompt:true};
  let submitted;
  await act(async()=>{submitted=context.generateBatch([{settings},{settings}]);await Promise.resolve();});
  const body=api.imageGenerationTasks.mock.calls[0][1];
  const tasks=body.requests.map((request,index)=>({...request,batch_id:body.batch_id,batch_index:index,batch_count:2,status:'completed',result:{url:`/output-${index}.png`,request_id:request.request_id,batch_id:body.batch_id,session_id:'chat'}}));
  await act(async()=>subscriber.data({backend_id:'run',snapshot_sequence:3,tasks}));
  await act(async()=>{resolve({backend_id:'run',snapshot_sequence:2,tasks:tasks.map(task=>({...task,status:'queued',result:null}))});await submitted;});
  expect(context.requests).toHaveLength(0);
  expect(context.generatedImages).toHaveLength(2);
  expect(context.batch.slots.map(slot=>slot.status)).toEqual(['complete','complete']);
});

it('sends one stop for repeated clicks and hides stale elapsed and ETA during cancellation',async()=>{
  await act(async()=>root.render(<ImageGenerationProvider><Harness/><ImageGenerationStatus/></ImageGenerationProvider>));
  const task={request_id:'slow',session_id:'chat',status:'running',progress:{
    phase:'Generating image',step:2,total_steps:135,elapsed_seconds:2327,estimated_remaining_seconds:34395}};
  const next={request_id:'next',session_id:'chat',status:'queued'};
  const report=(n,status)=>act(async()=>subscriber.data({backend_id:'run',snapshot_sequence:n,tasks:[
    {...task,status,progress:{...task.progress,elapsed_seconds:2327+n}},next]}));
  await report(1,'running');
  const button=document.querySelector('.image-studio-status-heading button');
  expect(document.body.textContent).toContain('2328.0s elapsed');
  await act(async()=>{for(let n=0;n<38;n++) button.click();});
  expect(button.disabled).toBe(true);
  await report(2,'running');
  await act(async()=>context.stop('slow'));
  await report(3,'cancelling');
  expect(api.stopImageGeneration).toHaveBeenCalledTimes(1);
  expect(document.body.textContent).toContain('Stop requested');
  expect(document.body.textContent).not.toMatch(/elapsed|Estimated|Denoising/);
  await report(4,'cancelled');
  expect(context.stopping.size).toBe(0);
  expect(button.disabled).toBe(false);
  expect(button.textContent).toBe('Cancel image');
});

it('allows a retry after a failed stop and marks an offline snapshot as stale',async()=>{
  await act(async()=>root.render(<ImageGenerationProvider><Harness/><ImageGenerationStatus/></ImageGenerationProvider>));
  const task={request_id:'slow',session_id:'chat',status:'running',progress:{elapsed_seconds:99}};
  await act(async()=>subscriber.data({backend_id:'run',snapshot_sequence:1,tasks:[task]}));
  api.stopImageGeneration.mockRejectedValueOnce(new Error('offline'));
  await act(async()=>context.stop('slow'));
  expect(context.stopping.size).toBe(0);
  await act(async()=>subscriber.error(new Error('offline')));
  expect(document.body.textContent).toContain('Image status unavailable');
  expect(document.body.textContent).not.toContain('elapsed');
  await act(async()=>subscriber.recovered());
  await act(async()=>context.stop('slow'));
  expect(api.stopImageGeneration).toHaveBeenCalledTimes(2);
});
