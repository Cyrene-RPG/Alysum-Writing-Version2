import test from 'node:test';
import assert from 'node:assert/strict';
import {createMagicSystemStore} from '../../worldbuilding/store.js';
import {createDocument} from '../../worldbuilding/model.js';
import {createAutosave} from '../../worldbuilding/autosave.js';

function memoryStorage() {const values=new Map();return {get length(){return values.size;},key:index=>[...values.keys()][index],getItem:key=>values.get(key)||null,setItem:(key,value)=>values.set(key,value)};}
function fakeClient() {
    const records=new Map();let failure=null,calls=[];
    return {records,calls,setFailure:error=>{failure=error;},
        from(table) {
            assert.equal(table,'magic_systems');let id,owner;
            const builder={select(){return this;},eq(key,value){if(key==='id')id=value;if(key==='owner_id')owner=value;return this;},order(){return this;},maybeSingle(){this.single=true;return this;},
                then(resolve){const rows=[...records.values()].filter(row=>(!id||row.id===id)&&row.owner_id===owner);return Promise.resolve({data:this.single?rows[0]||null:rows,error:failure}).then(resolve);}};
            return builder;
        },
        async rpc(name,args) {
            assert.equal(name,'save_magic_system');calls.push(args);
            if(failure)return {error:failure};
            const previous=records.get(args.p_id);
            if(previous?.owner_id!==args.p_owner_id&&previous)return {error:{code:'42501',message:'Unavailable'}};
            if(previous?.request_id===args.p_request_id)return {data:previous};
            if((previous?.version||0)!==args.p_expected_version)return {error:{code:'P0002'}};
            const row={id:args.p_id,owner_id:args.p_owner_id,document:structuredClone(args.p_document),version:(previous?.version||0)+1,request_id:args.p_request_id,updated_at:new Date().toISOString()};records.set(row.id,row);return {data:row};
        },
    };
}
test('immediate staging survives reload; accounts, systems, and per-tab recoveries stay separate', async () => {
    const storage=memoryStorage(),a=createMagicSystemStore({userId:'writer/a',storage}),b=createMagicSystemStore({userId:'writer/b',storage});
    const doc={...createDocument(),notes:'Keep this before the debounce'};
    a.stage('one',doc);a.stage('two',{...doc,title:'Second system'});
    assert.equal(b.cached().length,0);
    const nextTab=createMagicSystemStore({userId:'writer/a',storage});
    assert.equal((await nextTab.get('one')).document.notes,doc.notes);
    nextTab.stage('one',{...doc,notes:'Another tab'});
    assert.equal(a.recoveries('one').length,2);
    assert.ok(a.recoveries('one').some(row=>row.document.notes===doc.notes));
    assert.equal((await a.list()).length,2);
});
test('cloud saves are owner-bound, idempotent, and do not acknowledge newer device edits', async () => {
    const storage=memoryStorage(),client=fakeClient(),store=createMagicSystemStore({userId:'writer',client,storage});
    const first=store.stage('one',createDocument());
    const newer=store.stage('one',{...first.document,notes:'Typed during request'});
    const saved=await store.save(first);assert.equal(saved.version,1);
    assert.equal(store.read('one').requestId,newer.requestId);assert.equal(store.read('one').pending,true);
    assert.equal((await store.save(first)).version,1);
    assert.equal(client.calls[0].p_owner_id,'writer');
    assert.equal(createMagicSystemStore({userId:'other',client,storage}).cached().length,0);
    assert.equal((await createMagicSystemStore({userId:'other',client,storage}).list()).length,0);
});
test('a stale tab cannot overwrite a newer account version; recovery is preserved', async () => {
    const storage=memoryStorage(),client=fakeClient(),a=createMagicSystemStore({userId:'writer',client,storage}),b=createMagicSystemStore({userId:'writer',client,storage});
    await a.save(a.stage('one',createDocument()));
    const old=await b.get('one');
    await a.save(a.stage('one',{...old.document,notes:'Newest account text'},1));
    const stale=b.stage('one',{...old.document,notes:'Older tab’s text'},1);
    await assert.rejects(b.save(stale),error=>error.conflict===true);
    assert.equal(client.records.get('one').document.notes,'Newest account text');
    assert.ok(b.recoveries('one').some(row=>row.document.notes==='Older tab’s text'));
});
test('missing account storage and offline failures retain every pending edit for a later retry', async () => {
    const storage=memoryStorage(),client=fakeClient(),store=createMagicSystemStore({userId:'writer',client,storage});
    const staged=store.stage('one',{...createDocument(),notes:'Unsynced text'});
    client.setFailure({code:'PGRST202'});
    await assert.rejects(store.save(staged),/syncing is not enabled/);
    const reloaded=await createMagicSystemStore({userId:'writer',client,storage}).get('one');
    assert.equal(reloaded.document.notes,'Unsynced text');assert.equal(reloaded.pending,true);
    client.setFailure(null);assert.equal((await store.save(reloaded)).version,1);
});
test('storage quota errors are explicit and a confirmed cloud save still succeeds', async () => {
    const storage={getItem:()=>null,setItem(){throw Error('Quota exceeded');}},client=fakeClient(),store=createMagicSystemStore({userId:'writer',client,storage});
    const staged=store.stage('one',createDocument());assert.equal(staged.deviceSaved,false);assert.match(staged.deviceError,/not saved on this device/);
    assert.equal((await store.save(staged)).version,1);
});
test('autosave serializes rapid edits during an in-flight save and retains final answers', async () => {
    const states=[],requests=[];let release;
    const store={isLocal:false,stage:(id,document,version)=>({id,document,version,deviceSaved:true,requestId:crypto.randomUUID()}),
        save:async row=>{requests.push(row);if(requests.length===1)await new Promise(resolve=>{release=resolve;});return {...row,version:row.version+1,pending:false};}};
    const autosave=createAutosave({store,row:{id:'one',document:createDocument(),version:0},delay:100000,onStatus:state=>states.push(state)});
    autosave.change({...createDocument(),notes:'First'});const saving=autosave.flush();
    autosave.change({...createDocument(),notes:'Final answer'});release();await saving;
    assert.deepEqual(requests.map(row=>[row.version,row.document.notes]),[[0,'First'],[1,'Final answer']]);
    assert.equal(autosave.hasPending,false);assert.equal(states.at(-1).message,'Saved to your account.');autosave.stop();
});
test('a failed save keeps its request ID for safe retry and conflicts block automatic overwrites', async () => {
    const client=fakeClient(),storage=memoryStorage(),store=createMagicSystemStore({userId:'writer',client,storage}),states=[];
    const autosave=createAutosave({store,row:{id:'one',document:createDocument(),version:0},delay:100000,onStatus:state=>states.push(state)});
    client.setFailure({message:'Offline'});autosave.change({...createDocument(),notes:'Keep me'});await autosave.flush();
    assert.equal(autosave.hasPending,true);const request=client.calls[0].p_request_id;
    client.setFailure(null);await autosave.flush();assert.equal(client.calls[1].p_request_id,request);
    client.setFailure({code:'P0002'});autosave.change({...autosave.document,notes:'Conflict text'});await autosave.flush();
    assert.equal(states.at(-1).state,'conflict');const count=client.calls.length;await autosave.flush();assert.equal(client.calls.length,count);
    assert.equal(autosave.document.notes,'Conflict text');autosave.stop();
});
test('oversized in-memory changes are never sent or labeled as saved', async () => {
    const store=createMagicSystemStore({userId:'writer',storage:memoryStorage()}),states=[];
    const autosave=createAutosave({store,row:{id:'one',document:createDocument(),version:0},onStatus:state=>states.push(state)});
    autosave.change({...createDocument(),notes:'x'.repeat(200001)});await autosave.flush();
    assert.equal(autosave.hasUnsavedDevice,true);assert.equal(states.at(-1).state,'error');
    assert.equal(autosave.document.notes.length,200001);autosave.stop();
});
test('a late save acknowledgment cannot hide a newer invalid edit or advance its save status', async () => {
    let release;const statuses=[],storage=memoryStorage(),base=createMagicSystemStore({userId:'writer',storage});
    const store={...base,isLocal:false,save:async snapshot=>{await new Promise(resolve=>{release=resolve;});return {...snapshot,version:1};}};
    const autosave=createAutosave({store,row:{id:'one',document:createDocument(),version:0},delay:100000,onStatus:state=>statuses.push(state)});
    autosave.change({...createDocument(),notes:'Valid first edit'});const saving=autosave.flush();
    autosave.change({...createDocument(),notes:'x'.repeat(200001)});release();await saving;
    assert.equal(autosave.hasUnsavedDevice,true);assert.equal(statuses.at(-1).state,'error');
    assert.equal(autosave.document.notes.length,200001);autosave.stop();
});
test('a simultaneous device quota and cloud failure never claims the answer was saved', async () => {
    const client=fakeClient();client.setFailure({code:'PGRST202'});
    const store=createMagicSystemStore({userId:'writer',client,storage:{getItem:()=>null,setItem(){throw Error('quota');}}}),states=[];
    const autosave=createAutosave({store,row:{id:'one',document:createDocument(),version:0},delay:100000,onStatus:state=>states.push(state)});
    autosave.change({...createDocument(),notes:'Only in memory'});await autosave.flush();
    assert.equal(autosave.hasUnsavedDevice,true);assert.match(states.at(-1).message,/not saved on this device/);
    assert.doesNotMatch(states.at(-1).message,/Saved on this device|saved to your account/);autosave.stop();
});
