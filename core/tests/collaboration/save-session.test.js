import test from 'node:test';
import assert from 'node:assert/strict';
import {saveWithSession} from '../../synchronization-engine/save-session.js';
const session = (id='owner', expires_at=Date.now()/1000+3600) => ({user:{id},expires_at});
function client(initial=session(), next=session()) {
 let refreshes=0;
 return {auth:{getSession:async()=>({data:{session:initial}}),refreshSession:async()=>{refreshes++;return{data:{session:next}};}},count:()=>refreshes};
}
test('missing or switched accounts never start a write',async()=>{
 for(const initial of [null,session('another')]){
  let writes=0;await assert.rejects(saveWithSession(client(initial),'owner',async()=>{writes++;}),e=>['SAVE_AUTH_REQUIRED','SAVE_ACCOUNT_CHANGED'].includes(e.code));assert.equal(writes,0);
 }
});
test('valid sessions write once without a refresh',async()=>{
 const c=client();let writes=0;assert.deepEqual(await saveWithSession(c,'owner',async()=>{writes++;return{data:'saved'};}),{data:'saved'});assert.equal(writes,1);assert.equal(c.count(),0);
});
test('expiring sessions refresh before writing',async()=>{
 const c=client(session('owner',1));let writes=0;await saveWithSession(c,'owner',async()=>{writes++;return{};});assert.equal(c.count(),1);assert.equal(writes,1);
});
test('a definitive RLS rejection gets one same-account refresh and retry',async()=>{
 const c=client();let writes=0;const result=await saveWithSession(c,'owner',async()=>++writes===1?{error:{code:'42501'}}:{data:'saved'});assert.equal(result.data,'saved');assert.equal(writes,2);assert.equal(c.count(),1);
});
test('account changes during refresh prevent the retry',async()=>{
 const c=client(session(),session('another'));let writes=0;await assert.rejects(saveWithSession(c,'owner',async()=>{writes++;return{error:{code:'42501'}};}),e=>e.code==='SAVE_ACCOUNT_CHANGED');assert.equal(writes,1);
});
test('persistent policy failures remain failures after a bounded retry',async()=>{
 const c=client();let writes=0;const error={code:'42501',message:'RLS denied'};const result=await saveWithSession(c,'owner',async()=>{writes++;return{error};});assert.equal(result.error,error);assert.equal(writes,2);
});
test('ambiguous network failures and timeouts are never replayed',async()=>{
 for(const code of ['SAVE_TIMEOUT','NETWORK_ERROR']){
 const c=client();let writes=0;await assert.rejects(saveWithSession(c,'owner',async()=>{writes++;throw Object.assign(Error('Unconfirmed'),{code});}));assert.equal(writes,1);assert.equal(c.count(),0);
 }
});

test('a stalled session check cannot hang saving or start a mutation',async()=>{
 let writes=0;await assert.rejects(saveWithSession({auth:{getSession:()=>new Promise(()=>{})}},'owner',async()=>{writes++;},{authTimeoutMs:5}),e=>e.code==='SAVE_AUTH_REQUIRED');assert.equal(writes,0);
});
