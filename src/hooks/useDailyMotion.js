import {preloadIllustration} from '../lib/illustrationPreload';
import {useEffect,useState} from'react';
import{BACKEND_URL}from'../lib/backend';
import{cleanForTTS}from'../audio/narrationText';
export function validIllustration(a){
 if(a?.type!=='illustration'||!Array.isArray(a.regions)||a.regions.length<1||a.regions.length>5)return false;
 let edge=0;for(const r of [...a.regions].sort((x,y)=>x.top-y.top)){if(!Number.isFinite(r.top)||!Number.isFinite(r.bottom)||!Number.isFinite(r.at)||r.at<0||r.at>1||r.top<0||r.bottom>1||r.bottom<=r.top||Math.abs(r.top-edge)>.002)return false;edge=r.bottom;}return Math.abs(edge-1)<.002;
}
const allowed=new Set(['World News','Technology','Business','Politics','Sports','Entertainment','Science','Health','UAE','KSA','QAT','LEB','AI','Crypto','Football','Basketball']),cache=new Map(),requests=new Map();
const clean=t=>cleanForTTS(String(t||'')).replace(/\s+/g,' ').trim();
const key=(category,day,language,text)=>JSON.stringify([category,day,language,clean(text)]);
let epoch=0;
export function clearDailyMotionCache(){epoch++;cache.clear();requests.clear();}

// Overlapping consumers (the player and the visible card) share each text's
// request. Metadata for the whole topic can load ahead of the visible card.
async function loadRecords(wanted,category,day,language){
 const missing=wanted.filter(t=>!cache.has(key(category,day,language,t))||cache.get(key(category,day,language,t)).expires<Date.now());
 const fresh=missing.filter(t=>!requests.has(key(category,day,language,t)));
 if(fresh.length){const generation=epoch;
  const request=fetch(`${BACKEND_URL}/api/daily-motion/lookup`,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({category,day,language,texts:fresh})})
   .then(async r=>{if(!r.ok)throw Error('Motion lookup failed');const body=await r.json();if(body.version!==1||!Array.isArray(body.entries))throw Error('Invalid motion manifest');if(generation!==epoch)return;
    for(const text of fresh){const row=body.entries.find(e=>e.text===text),a=row?.artifact;
     const valid=row?.status==='ready'&&(a?.type==='remotion'||validIllustration(a))&&/^[a-f0-9]{64}$/.test(a.id)&&Number.isFinite(a.from)&&Number.isFinite(a.to)&&a.from>=0&&a.to<=1&&a.from<a.to;
     const value=valid?{status:'ready',artifact:a}:{status:row?.status||'not_ready',artifact:null};
     if(cache.size>=400)cache.delete(cache.keys().next().value);
     cache.set(key(category,day,language,text),{...value,expires:Date.now()+(valid&&(category!=='World News'||a.policy==='world-three-families-v2')?3600e3:30000)});
    }
   }).catch(()=>{if(generation===epoch)for(const text of fresh)cache.set(key(category,day,language,text),{status:'not_ready',artifact:null,expires:Date.now()+30000});})
   .finally(()=>{if(generation===epoch)for(const text of fresh)requests.delete(key(category,day,language,text));});
  for(const text of fresh)requests.set(key(category,day,language,text),request);
 }
 await Promise.all(missing.map(t=>requests.get(key(category,day,language,t))));
}
export default function useDailyMotion(texts,{category,day,language='en',enabled=true,preloadTexts=texts}={}){
 const signature=JSON.stringify([...new Set(texts.map(clean).filter(Boolean))].slice(0,16));
 const preloadSignature=JSON.stringify([...new Set(preloadTexts.map(clean).filter(Boolean))].slice(0,8));
 const [records,setRecords]=useState({});
 useEffect(()=>{
  const wanted=JSON.parse(signature),preload=JSON.parse(preloadSignature);
  if(!enabled||!allowed.has(category)||!/^\d{4}-\d{2}-\d{2}$/.test(day||'')||!wanted.length)return undefined;
  let cancelled=false,timer,tries=0;
  const load=async()=>{
   await loadRecords(wanted,category,day,language);if(cancelled)return;
   const next=Object.fromEntries(wanted.map(t=>[key(category,day,language,t),cache.get(key(category,day,language,t))]));
   for(const [i,text] of preload.entries()){const record=next[key(category,day,language,text)];if(record?.artifact?.type==='illustration')void preloadIllustration(record.artifact.id,record.artifact.imageUrl,{priority:i===0?'high':'low'});}
   setRecords(next);
   if(++tries<20&&Object.values(next).some(r=>['pending','not_ready','running'].includes(r?.status)||(category==='World News'&&r?.artifact&&r.artifact.policy!=='world-three-families-v2')))timer=setTimeout(load,31000);
  };
  void load();return()=>{cancelled=true;clearTimeout(timer);};
 },[signature,preloadSignature,category,day,language,enabled]);
 return text=>enabled&&allowed.has(category)?records[key(category,day,language,text)]||cache.get(key(category,day,language,text))||{status:'not_ready',artifact:null}:{status:'disabled',artifact:null};
}
