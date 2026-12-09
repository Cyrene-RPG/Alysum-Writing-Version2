import test from 'node:test';
import assert from 'node:assert/strict';
import {handleBetaGuestAction} from '../../../functions/api/beta-guest-actions.js';
const old='a'.repeat(64),fresh='b'.repeat(64);
function fixture(){
 const inserted=[],updated=[];
 return {inserted,updated,args:{read:{id:'beta'},body:{guestToken:old},sha:async x=>x,random:()=>fresh,
 rows:async(table,q)=>q.guest_token_hash===`eq.${old}`?[{id:'one',guest_number:1,authenticated_user_id:'owner',acknowledged_at:'now'}]:[],
 insert:async(t,d)=>{inserted.push(d);return{id:'new',guest_number:2}},
 update:async(t,q,d)=>{updated.push({q,d});return[{}]}}};
}
test('a different account cannot claim an existing signed-in reader identity',async()=>{
 const {args,inserted,updated}=fixture();
 const result=await handleBetaGuestAction({...args,action:'join',authenticatedUser:{id:'other',email:'other@example.test'}});
 assert.equal(result.guestToken,fresh);assert.equal(inserted.length,1);assert.equal(updated[0].q.id,'eq.new');
});
test('signed-in reader token cannot be used to delete feedback from another account',async()=>{
 const {args}=fixture();
 await assert.rejects(handleBetaGuestAction({...args,action:'delete-comment',authenticatedUser:{id:'other'}}),/account that joined/);
});
test('original account retains its guest token',async()=>{
 const {args,inserted}=fixture();
 const result=await handleBetaGuestAction({...args,action:'join',authenticatedUser:{id:'owner',email:'owner@example.test'}});
 assert.equal(result.guestToken,old);assert.equal(inserted.length,0);
});
