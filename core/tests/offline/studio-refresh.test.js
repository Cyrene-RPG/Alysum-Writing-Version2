import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFile} from 'node:fs/promises';
const source=await readFile(new URL('../../../applications/main-site/public/sw.js',import.meta.url),'utf8');
const studio=await readFile(new URL('../../../applications/studio/pages/studio.html',import.meta.url),'utf8');
function fixture({fetchResponse=async()=>new Response(studio),cached=true}={}){
 const listeners={},entries=new Map();if(cached)entries.set('/studio',new Response('<p>Old Studio menu</p>'));
 const key=request=>typeof request==='string'?request:new URL(request.url).pathname+new URL(request.url).search;
 const cache={async match(request,options){return (entries.get(key(request)) || (options?.ignoreSearch?entries.get(key(request).split('?')[0]):null))?.clone();},async put(request,response){entries.set(key(request),response);}};
 const context=vm.createContext({URL,Response,Request,clearTimeout,setTimeout:(fn,ms)=>setTimeout(fn,Math.min(ms,25)),fetch:fetchResponse,
   caches:{async open(){return cache;}},self:{location:{origin:'https://alysumwriting.com'},addEventListener:(name,fn)=>listeners[name]=fn}});
 vm.runInContext(source,context);
 async function navigate(path){
  let response;const pending=[];
  listeners.fetch({request:{method:'GET',mode:'navigate',url:'https://alysumwriting.com'+path,headers:new Headers({accept:'text/html'})},respondWith(value){response=Promise.resolve(value);},waitUntil(value){pending.push(value);}});
  return{response:await response,pending,entries};
 }
 async function asset(path){
  let response;const pending=[];
  listeners.fetch({request:{method:'GET',mode:'no-cors',url:'https://alysumwriting.com'+path,headers:new Headers()},respondWith(value){response=Promise.resolve(value);},waitUntil(value){pending.push(value);}});
  return{response:await response,pending};
 }
 return{navigate,entries,asset};
}
test('online Studio serves the deployed reminder controls instead of an old cached menu',async()=>{
 const f=fixture();const {response}=await f.navigate('/studio');assert.match(await response.text(),/id="bookMenuReminders"/);
 assert.match(await f.entries.get('/studio').clone().text(),/id="bookReminderForm"/);
});
test('offline Studio keeps its cached bookshelf available without clearing draft storage',async()=>{
 const f=fixture({fetchResponse:async()=>{throw Error('offline');}});
 const {response,pending}=await f.navigate('/studio');assert.match(await response.text(),/Old Studio menu/);await Promise.all(pending);
});
test('a slow Studio request falls back quickly, then updates the cache for the next visit',async()=>{
 let finish;const f=fixture({fetchResponse:()=>new Promise(resolve=>finish=resolve)});
 const {response,pending}=await f.navigate('/studio');assert.match(await response.text(),/Old Studio menu/);
 finish(new Response(studio));await Promise.all(pending);assert.match(await f.entries.get('/studio').clone().text(),/id="bookMenuReminders"/);
});
test('a server error falls back to the saved Studio document',async()=>{
 const {response}=await fixture({fetchResponse:async()=>new Response('server error',{status:503})}).navigate('/studio');assert.match(await response.text(),/Old Studio menu/);
});
test('online editor loads the current Focus mode HTML over a cached older shell',async()=>{
 const html=await readFile(new URL('../../../applications/editor/pages/editor.html',import.meta.url),'utf8');
 const f=fixture({fetchResponse:async()=>new Response(html)});f.entries.set('/editor',new Response('Old editor without focus'));
 const {response}=await f.navigate('/editor');assert.match(await response.text(),/id="focusMode"/);
});
test('offline editor preserves its saved shell',async()=>{
 const f=fixture({fetchResponse:async()=>{throw Error('offline');}});f.entries.set('/editor',new Response('Saved editor'));
 const {response}=await f.navigate('/editor');assert.equal(await response.text(),'Saved editor');
});
test('slow editor uses its cached shell and saves the fresh shell for the next visit',async()=>{
 let finish;const f=fixture({fetchResponse:()=>new Promise(resolve=>finish=resolve)});f.entries.set('/editor',new Response('Saved editor'));
 const {response,pending}=await f.navigate('/editor');assert.equal(await response.text(),'Saved editor');finish(new Response('New editor'));await Promise.all(pending);assert.equal(await f.entries.get('/editor').clone().text(),'New editor');
});
test('legacy Studio HTML URLs still redirect to the canonical page',async()=>{
 const {response}=await fixture().navigate('/studio.html');assert.equal(response.status,302);assert.equal(response.headers.get('location'),'https://alysumwriting.com/studio');
});
test('studio css waits for the network instead of a saved stylesheet',async()=>{
 const fresh='grid-template-columns: repeat(2, minmax(0, 1fr))';
 const f=fixture({fetchResponse:async()=>new Response(fresh,{status:200,headers:{'Content-Type':'text/css'}})});
 f.entries.set('/css/studio/page.css',new Response('grid-auto-columns: 150px'));
 const {response}=await f.asset('/css/studio/page.css?v=18');
 assert.equal(await response.text(),fresh);
});
test('studio css falls back to the saved sheet only when the network fails',async()=>{
 const f=fixture({fetchResponse:async()=>{throw Error('offline');}});
 f.entries.set('/css/studio/page.css',new Response('saved sheet'));
 const {response}=await f.asset('/css/studio/page.css?v=18');
 assert.equal(await response.text(),'saved sheet');
});
test('a stalled Studio module uses the cached matching release without waiting for its network response',async()=>{
 let finish;const f=fixture({fetchResponse:()=>new Promise(resolve=>finish=resolve)});
 f.entries.set('/js/studio/page.js?v=14071',new Response('matching Studio release'));
 const {response,pending}=await f.asset('/js/studio/page.js?v=14071');
 assert.equal(await response.text(),'matching Studio release');
 finish(new Response('fresh matching release'));await Promise.all(pending);
});
test('a slow Studio module cannot borrow an older release from the cache',async()=>{
 let finish,returned=false;const f=fixture({fetchResponse:()=>new Promise(resolve=>finish=resolve)});
 f.entries.set('/js/studio/page.js?v=old',new Response('old code'));
 const result=f.asset('/js/studio/page.js?v=new').then(value=>{returned=true;return value;});
 await new Promise(resolve=>setTimeout(resolve,40));
 assert.equal(returned,false);
 finish(new Response('new code'));assert.equal(await (await result).response.text(),'new code');
});
