import {preloadIllustration,illustrationReady,illustrationURL,preparedIllustrationURL} from './illustrationPreload';
test('only approved project storage delivery URLs can replace the backend route',()=>{
 const original=process.env.REACT_APP_SUPABASE_URL;process.env.REACT_APP_SUPABASE_URL='https://project.supabase.co';
 try{const id='a'.repeat(64),url=`https://project.supabase.co/storage/v1/object/sign/daily-news-illustrations/paper-v1/${id}.png?token=example`;
  expect(illustrationURL(id,url)).toBe(url);
  expect(illustrationURL(id,url.replace('project.supabase.co','other.example'))).toBe(illustrationURL(id));
  expect(illustrationURL(id,url.replace('paper-v1/','claims/'))).toBe(illustrationURL(id));
 }finally{if(original===undefined)delete process.env.REACT_APP_SUPABASE_URL;else process.env.REACT_APP_SUPABASE_URL=original;}
});
test('refreshed signed links retain the already decoded immutable image URL',async()=>{
 const Original=global.Image,originalProject=process.env.REACT_APP_SUPABASE_URL,created=[];
 process.env.REACT_APP_SUPABASE_URL='https://project.supabase.co';global.Image=class{constructor(){created.push(this);}decode(){return Promise.resolve();}};
 try{const id='f'.repeat(64),first=`https://project.supabase.co/storage/v1/object/sign/daily-news-illustrations/paper-v1/${id}.png?token=first`,later=first.replace('first','later');
  const request=preloadIllustration(id,first);await created[0].onload();await request;
  expect(illustrationReady(id)).toBe(true);expect(preparedIllustrationURL(id,later)).toBe(first);
  expect(preloadIllustration(id,later)).toBe(request);expect(created).toHaveLength(1);
 }finally{global.Image=Original;if(originalProject===undefined)delete process.env.REACT_APP_SUPABASE_URL;else process.env.REACT_APP_SUPABASE_URL=originalProject;}
});
test('deduplicates downloads and waits for decode; failed downloads can retry',async()=>{
 const Original=global.Image,created=[];
 global.Image=class{constructor(){created.push(this);this.decode=jest.fn(()=>Promise.resolve());}};
 try{
  const id='c'.repeat(64),first=preloadIllustration(id);
  expect(preloadIllustration(id)).toBe(first);expect(created).toHaveLength(1);
  expect(illustrationReady(id)).toBe(false);
  await created[0].onload();expect(await first).toBe(true);expect(illustrationReady(id)).toBe(true);
  const failedId='d'.repeat(64),failed=preloadIllustration(failedId);
  created[1].onerror();expect(await failed).toBe(false);
  preloadIllustration(failedId);expect(created).toHaveLength(3);
 }finally{global.Image=Original;}
});
