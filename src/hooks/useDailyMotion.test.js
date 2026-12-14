import {renderHook,waitFor} from '@testing-library/react';
import useDailyMotion,{clearDailyMotionCache} from './useDailyMotion';
import {preloadIllustration} from '../lib/illustrationPreload';
jest.mock('../lib/illustrationPreload',()=>({preloadIllustration:jest.fn()}));
const texts=Array.from({length:12},(_,i)=>`Story ${i} has a published summary.`);
beforeEach(()=>{clearDailyMotionCache();jest.clearAllMocks();global.fetch=jest.fn(async(url,init)=>({ok:true,json:async()=>({version:1,entries:JSON.parse(init.body).texts.map((text,i)=>({text,status:'ready',artifact:{type:'illustration',id:String(i).padStart(64,'a'),policy:'world-three-families-v2',from:0,to:1,regions:[{top:0,bottom:1,at:0}]}}))})}));});
test('loads all topic manifests ahead, decodes a bounded window and reuses them on navigation',async()=>{
 const options={category:'World News',day:'2026-12-14',preloadTexts:texts.slice(0,6)};
 const {result,rerender}=renderHook(({ahead})=>useDailyMotion(texts,{...options,preloadTexts:ahead}),{initialProps:{ahead:texts.slice(0,6)}});
 await waitFor(()=>expect(result.current(texts[11]).status).toBe('ready'));
 expect(JSON.parse(fetch.mock.calls[0][1].body).texts).toHaveLength(12);
 expect(preloadIllustration).toHaveBeenCalledTimes(6);
 rerender({ahead:texts.slice(1,7)});
 await waitFor(()=>expect(preloadIllustration).toHaveBeenCalledTimes(12));
 expect(fetch).toHaveBeenCalledTimes(1);
});
test('overlapping mounted consumers share pending text lookups',async()=>{
 let complete;fetch.mockImplementationOnce((url,init)=>new Promise(resolve=>{complete=()=>resolve({ok:true,json:async()=>({version:1,entries:JSON.parse(init.body).texts.map(text=>({text,status:'withheld'}))})});}));
 const options={category:'Business',day:'2026-12-14'};
 renderHook(()=>useDailyMotion(texts.slice(0,2),options));
 const {result}=renderHook(()=>useDailyMotion(texts.slice(0,2),options));
 expect(fetch).toHaveBeenCalledTimes(1);complete();
 await waitFor(()=>expect(result.current(texts[0]).status).toBe('withheld'));
 expect(preloadIllustration).not.toHaveBeenCalled();
});
