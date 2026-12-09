import test from 'node:test';
import assert from 'node:assert/strict';
import {handleSharedSection,renderSharedSection} from '../../server/http-handlers/shared-section.mjs';
import {handleExcerptContent} from '../../server/http-handlers/excerpt-content.mjs';
import {fetchSharedExcerpt} from '../../publishing/excerpt-reader.js';
const token='a'.repeat(48),origin='https://alysum.example',url=origin+'/shared-section/'+token;
const section={title:'Private title',author:'Private author',excerpt:'SECRET unpublished prose.',word_count:3};
test('initial shell and social metadata never contain excerpt text, identity or token',async()=>{
 const html=renderSharedSection(section,new URL(url));
 for(const value of [section.title,section.author,section.excerpt,token])assert.ok(!html.includes(value));
 assert.match(html,/I understand — Read excerpt/);
 assert.match(html,/id="section-text"><\/div>/);
 const response=await handleSharedSection(new Request(url),{token,read:()=>{throw Error('must not read');}});
 assert.equal(response.status,200);
 assert.equal(response.headers.get('Cache-Control'),'private, no-store');
 assert.equal((await handleSharedSection(new Request(url),{token:'invalid'})).status,404);
});
const request=(body={token,acknowledged:true},agent='Mozilla/5.0',requestOrigin=origin)=>new Request(origin+'/api/excerpt-content',{method:'POST',headers:{Origin:requestOrigin,'Content-Type':'application/json','User-Agent':agent},body:JSON.stringify(body)});
const env={SUPABASE_SERVICE_ROLE_KEY:'test-only'};
const opts=fetcher=>({ip:'192.0.2.1',hash:async()=> 'a'.repeat(64),fetcher});
test('reject known AI, missing acknowledgment, cross-origin and missing token before database',async()=>{
 const deps=opts(()=>{throw Error('unexpected call')});
 assert.equal((await handleExcerptContent(request(undefined,'GPTBot'),env,deps)).status,403);
 assert.equal((await handleExcerptContent(request({token}),env,deps)).status,400);
 assert.equal((await handleExcerptContent(request(undefined,'Mozilla','https://other.example'),env,deps)).status,403);
 assert.equal((await handleExcerptContent(request({token:'invalid',acknowledged:true}),env,deps)).status,400);
});
test('rate limit before token retrieval; revoked link remains unavailable',async()=>{
 let calls=0;
 assert.equal((await handleExcerptContent(request(),env,opts(async()=>{calls++;return Response.json(false)}))).status,429);
 assert.equal(calls,1);
 assert.equal((await handleExcerptContent(request(),env,opts(async url=>Response.json(url.endsWith('allow_library_read_request')?true:null)))).status,404);
});
test('acknowledged read returns only selected snapshot and does not cache it',async()=>{
 const response=await handleExcerptContent(request(),env,opts(async url=>Response.json(url.endsWith('allow_library_read_request')?true:{...section,book_id:'PRIVATE',sections:['PRIVATE']})));
 assert.equal(response.status,200);
 assert.equal(response.headers.get('Cache-Control'),'private, no-store');
 const result=await response.json();
 assert.equal(result.section.excerpt,section.excerpt);
 assert.ok(!JSON.stringify(result).includes('PRIVATE'));
});
test('legacy reader transport uses same-origin acknowledged POST',async()=>{
 const result=await fetchSharedExcerpt(token,async(path,init)=>{
 assert.equal(path,'/api/excerpt-content');assert.equal(init.method,'POST');assert.equal(init.cache,'no-store');
 assert.deepEqual(JSON.parse(init.body),{token,acknowledged:true});return Response.json({section});
 });
 assert.equal(result.excerpt,section.excerpt);
});

test('restricted link denies anonymous access and exposes no recipient or prose',async()=>{
 const response=await handleExcerptContent(request(),env,opts(async url=>Response.json(url.endsWith('allow_library_read_request')?true:{requiresAccount:true})));
 assert.equal(response.status,403);assert.equal((await response.json()).requiresAccount,true);
});
test('verified session user, not client-supplied identity, reaches secure RPC',async()=>{
 const req=new Request(origin+'/api/excerpt-content',{method:'POST',headers:{Origin:origin,'Content-Type':'application/json',Authorization:'Bearer example'},body:JSON.stringify({token,acknowledged:true,reader:'spoofed'})});
 const response=await handleExcerptContent(req,env,opts(async(url,init)=>{
  if(url.endsWith('allow_library_read_request'))return Response.json(true);
  if(url.endsWith('/auth/v1/user'))return Response.json({id:'verified'});
  assert.match(url,/secure_wip_excerpt$/);assert.deepEqual(JSON.parse(init.body),{p_token:token,p_reader:'verified'});return Response.json(section);
 }));
 assert.equal(response.status,200);
});
