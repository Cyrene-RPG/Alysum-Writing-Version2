import test from 'node:test';
import assert from 'node:assert/strict';
import {publicReadingRow,handlePublicReading} from '../../server/http-handlers/public-reading.mjs';
const row={id:'test',user_id:'owner',data:{isPublished:true,title:'Test',publishedChapterIds:['one','locked'],chapters:[{id:'one',content:'public'},{id:'locked',locked:true,content:'SECRET'},{id:'draft',content:'UNRELEASED'}],privateNote:'SECRET'}};
const env={SUPABASE_SERVICE_ROLE_KEY:'test-only'};
const req=(agent='Mozilla/5.0',method='GET',book='test')=>new Request('https://alysumwriting.com/api/book-content?book='+book,{method,headers:{'User-Agent':agent}});
const opts=fetcher=>({ip:'192.0.2.1',hash:async()=> 'a'.repeat(64),fetcher});
test('only released, unlocked bodies leave the gateway; no extra private fields',()=>{
 const result=publicReadingRow(row,'test');
 assert.equal(result.data.chapters.length,2);
 assert.equal(result.data.chapters[1].content,'');
 assert.doesNotMatch(JSON.stringify(result),/SECRET|UNRELEASED/);
 assert.equal(publicReadingRow({...row,data:{...row.data,publishedChapterIds:[]}},'test').data.chapters.length,0);
 assert.equal(publicReadingRow({...row,data:{...row.data,isPublished:false}},'test'),null);
 assert.equal(publicReadingRow({...row,data:{...row.data,isAnonymous:true,author:'Real Name',ownerUid:'owner'}},'test').user_id,null);
});
test('known AI, invalid requests and unconfigured gateway never reach database',async()=>{
 const deps=opts(()=>{throw Error('unexpected call')});
 assert.equal((await handlePublicReading(req('GPTBot'),env,deps)).status,403);
 assert.equal((await handlePublicReading(req('Mozilla','POST'),env,deps)).status,405);
 assert.equal((await handlePublicReading(req('Mozilla','GET','bad!'),env,deps)).status,400);
 assert.equal((await handlePublicReading(req(),{},deps)).status,503);
});
test('rate limiting precedes any content retrieval',async()=>{
 let calls=0;
 const denied=await handlePublicReading(req(),env,opts(async url=>{calls++;assert.match(url,/allow_library_read_request$/);return Response.json(false);}));
 assert.equal(denied.status,429);assert.equal(calls,1);
});
test('gateway calls existing moderation-aware RPC and does not cache bodies',async()=>{
 const calls=[];
 const result=await handlePublicReading(req(),env,opts(async(url,init)=>{calls.push([url,JSON.parse(init.body)]);return Response.json(url.endsWith('allow_library_read_request')?true:[row]);}));
 assert.equal(result.status,200);assert.equal(result.headers.get('Cache-Control'),'private, no-store');
 assert.equal(calls.length,2);assert.match(calls[1][0],/get_published_book$/);
 assert.doesNotMatch(await result.text(),/SECRET|UNRELEASED/);
});
test('upstream outage fails closed',async()=>assert.equal((await handlePublicReading(req(),env,opts(async()=>{throw Error('offline');}))).status,503));
