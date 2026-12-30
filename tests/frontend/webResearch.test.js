import {createRequire} from 'node:module';
import {describe,it,expect} from 'vitest';
const require=createRequire(import.meta.url);
const {createWebResearch}=require('../../electron/webResearch');
const id='a'.repeat(32);
function fixture(){let current={selected:'default',url:'https://site.example.com/release',title:'Release'};const calls=[];let afterRead=null;
  const browser={state:()=>({...current}),researchExcerpt:async()=>{afterRead?.();return 'Bearer PRIVATE token=SECRET Captured body.';}};
  const researchBrowser={state:()=>({...current,title:'Research tab'}),researchExcerpt:async()=>'Fallback page only'};
  const service=createWebResearch({browser,researchBrowser,request:async(route,body)=>{calls.push({route,body});return {status:'RUNNING'};}});
  return {service,calls,change:value=>{current={...current,...value};},onRead:callback=>{afterRead=callback;}};
}
describe('Explicit rendered research fallback',()=>{
  it('reads one selected document and redacts session secrets',async()=>{const f=fixture();await f.service.read(id);expect(f.calls).toHaveLength(1);expect(f.calls[0].body.text).not.toMatch(/PRIVATE|SECRET/);expect(f.calls[0].route).toContain(id);});
  it('reads only the specifically selected browser without starting or cancelling a workflow',async()=>{
    const f=fixture();
    await f.service.readFallback(id);
    expect(f.calls[0].body).toMatchObject({title:'Research tab',text:'Fallback page only'});
    await f.service.read(id);
    expect(f.calls[1].body.title).toBe('Release');
  });
  it('rejects changed profiles or documents before handoff',async()=>{const f=fixture();f.onRead(()=>f.change({selected:'different'}));await expect(f.service.read(id)).rejects.toThrow('changed');expect(f.calls).toEqual([]);});
  it('rejects signed URLs and arbitrary operations',async()=>{const f=fixture();f.change({url:'https://site.example.com/?token=SECRET'});await expect(f.service.read(id)).rejects.toThrow('stable');await expect(f.service.read('bad/id')).rejects.toThrow('current');expect(()=>f.service.background('True')).toThrow('enable');});
});
