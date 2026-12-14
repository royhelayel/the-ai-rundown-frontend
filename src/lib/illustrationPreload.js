import {BACKEND_URL} from './backend';
const images=new Map();
export const illustrationURL=(id,deliveryURL)=>{
 try{const url=new URL(deliveryURL),storage=new URL(process.env.REACT_APP_SUPABASE_URL);
  if(url.protocol==='https:'&&url.origin===storage.origin&&url.pathname===`/storage/v1/object/sign/daily-news-illustrations/paper-v1/${id}.png`)return url.href;
 }catch{}
 return `${BACKEND_URL}/api/world-illustrations/image/${id}?paper=transparent-v1`;
};
export const illustrationReady=id=>images.get(id)?.ready===true;
// A refreshed signed URL must not discard the bitmap already downloaded for
// this immutable artwork ID, or readiness and the displayed URL can disagree.
export const preparedIllustrationURL=(id,deliveryURL)=>images.get(id)?.url||illustrationURL(id,deliveryURL);
// Keep a small decoded-image window, independent of component remounts.
export function preloadIllustration(id,deliveryURL,{priority='low'}={}){
 if(!/^[a-f0-9]{64}$/.test(id||''))return Promise.resolve(false);
 if(images.has(id))return images.get(id).promise;
 const image=new Image(),entry={image,ready:false,url:illustrationURL(id,deliveryURL)};let retried=false;
 image.fetchPriority=priority;
 entry.promise=new Promise(resolve=>{
  image.onload=async()=>{try{await image.decode?.();}catch{} entry.ready=true;resolve(true);};
  image.onerror=()=>{const backup=illustrationURL(id);if(!retried&&image.src!==backup){retried=true;entry.url=backup;image.src=backup;return;}if(images.get(id)===entry)images.delete(id);resolve(false);};
 });
 images.set(id,entry);
 while(images.size>16)images.delete(images.keys().next().value);
 image.src=entry.url;
 return entry.promise;
}
