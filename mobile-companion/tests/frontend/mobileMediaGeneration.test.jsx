import {it,expect} from 'vitest';
import {renderToStaticMarkup} from 'react-dom/server';
import {defaultMediaSettings,mobileMediaSubmission} from '../../web/src/MediaGenerationForm';
import {mediaUrl} from '../../web/src/api';
import JobTiming from '../../web/src/JobTiming';

const qwen={id:'qwen',kind:'image',family:'qwen-image',ready:true,steps:8,fixed_steps:8,guidance:1,reference_mode:'optional'};
const wan={id:'wan',kind:'video',family:'wan2.2-5b',ready:true,steps:50,guidance:6,reference_mode:'required'};
const catalog={ready:true,models:[qwen,wan]};
const settings={...defaultMediaSettings,modelId:'qwen',prompt:'A ceramic cup',steps:8,guidance:1,referenceIds:['library/first','session/chat/reply/second']};

it('captures only submitted settings and preserves ordered visible reference identities',()=>{
  const body=mobileMediaSubmission({...settings,seed:0,path:'private',outputDir:'private'},catalog);
  expect(body).toEqual({model:'qwen',prompt:'A ceramic cup',negative_prompt:'',width:512,height:512,steps:8,guidance_scale:1,seed:0,frames:17,fps:16,reference_ids:settings.referenceIds});
  expect(body.reference_ids).not.toBe(settings.referenceIds);
});

it.each([{steps:20},{width:513},{guidance:Infinity},{seed:-1},{referenceIds:Array(5).fill('library/ref')}])('rejects unsupported image settings %j',change=>{
  expect(()=>mobileMediaSubmission({...settings,...change},catalog)).toThrow();
});

it('checks Wan references, temporal shape, runtime and image area before admission',()=>{
  const value={...settings,modelId:'wan',steps:50,guidance:6,referenceIds:['library/first'],width:832,height:480,frames:17};
  expect(mobileMediaSubmission(value,catalog)).toMatchObject({frames:17,width:832,height:480});
  for(const change of [{referenceIds:[]},{referenceIds:['library/first','library/second']},{frames:13},{width:1024,height:1024}])expect(()=>mobileMediaSubmission({...value,...change},catalog)).toThrow();
  expect(()=>mobileMediaSubmission(value,{...catalog,ready:false})).toThrow();
});

it('allows only canonical per-device generation URLs',()=>{
  const value='/api/media/generation/12345678-abcd-1234-abcd-123456789012';
  expect(mediaUrl(value,true)).toBe(value+'?download=true');
  for(const url of [value+'/../secret',value+'?token=secret','/api/media/generation/'+'-'.repeat(36),'https://outside.example'+value])expect(mediaUrl(url)).toBe('');
});

it('labels measured elapsed and approximate remaining progress',()=>{
  const html=renderToStaticMarkup(<JobTiming progress={{step:3,total_steps:8,elapsed_seconds:12,estimated_remaining_seconds:21}}/>);
  expect(html).toContain('Step 3 of 8');
  expect(html).toContain('12s elapsed');
  expect(html).toContain('About 21s remaining');
});
