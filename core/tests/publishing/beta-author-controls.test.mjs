import test from 'node:test';
import assert from 'node:assert/strict';
import {betaLinkOpen,matchesInvitation,accessSettings} from '../../server/http-handlers/beta-access.mjs';
import {handleBetaGuestAction} from '../../../functions/api/beta-guest-actions.js';
const now=Date.parse('2026-12-09T00:00:00Z');
test('legacy links stay open, expired and closed links do not',()=>{
 assert.equal(betaLinkOpen({status:'active'},now),true);
 assert.equal(betaLinkOpen({status:'closed'},now),false);
 assert.equal(betaLinkOpen({status:'active',expires_at:'2026-12-09T00:00:00Z'},now),false);
 assert.equal(betaLinkOpen({status:'active',expires_at:'2026-12-10T00:00:00Z'},now),true);
});
test('named invitation requires the intended verified account',()=>{
 const read={invited_email:'a@example.com'};
 assert.equal(matchesInvitation({},null),true);
 assert.equal(matchesInvitation(read,null),false);
 assert.equal(matchesInvitation(read,{email:'a@example.com'}),false);
 assert.equal(matchesInvitation(read,{email:'A@EXAMPLE.COM',email_confirmed_at:'now'}),true);
 assert.equal(matchesInvitation(read,{email:'b@example.com',email_confirmed_at:'now'}),false);
});
test('settings validate expiry and email; blank settings preserve open access',()=>{
 assert.deepEqual(accessSettings({},now),{invited_email:null,expires_at:null});
 for(const input of [{expiresAt:'bad'},{expiresAt:'2020-01-01'},{invitedEmail:'bad'}])assert.throws(()=>accessSettings(input,now));
});
test('revoked credential cannot rejoin or submit feedback',async()=>{
 for(const action of ['join','comment','suggest','reply','delete-comment']){
  await assert.rejects(handleBetaGuestAction({action,body:{guestToken:'a'.repeat(64)},read:{id:'read'},rows:async()=>[{id:'reader',revoked_at:'now',acknowledged_at:'now'}],insert:()=>{throw Error('unexpected insert')},update:()=>{throw Error('unexpected update')},sha:async x=>x,random:()=> 'b'.repeat(64)}),/revoked/);
 }
});
