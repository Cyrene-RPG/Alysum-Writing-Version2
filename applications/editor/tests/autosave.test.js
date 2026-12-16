import test from 'node:test';
import assert from 'node:assert/strict';
import {createAutosave} from '../page-ui/autosave.js';
globalThis.window={setTimeout:(...args)=>setTimeout(...args)};
test('a failed edit is retained and flush retries it instead of reporting a completed save',async()=>{
 let fails=true,calls=0;const seen=[];
 const autosave=createAutosave({delay:60000,save:async book=>{calls++;seen.push(book.text);if(fails)throw Error('not saved online');}});
 autosave.schedule({text:'Do not lose this writing'});assert.equal(await autosave.flush(),'error');assert.equal(autosave.getStatus(),'error');assert.equal(calls,1);
 fails=false;assert.equal(await autosave.flush(),'saved');assert.deepEqual(seen,['Do not lose this writing','Do not lose this writing']);
});
test('newer edits replace a failed pending payload',async()=>{
 let fails=true;const seen=[];const autosave=createAutosave({delay:60000,save:async book=>{seen.push(book.text);if(fails)throw Error('offline');}});
 autosave.schedule({text:'old'});await autosave.flush();autosave.schedule({text:'latest'});fails=false;assert.equal(await autosave.flush(),'saved');assert.deepEqual(seen,['old','latest']);
});
test('flush waits for in-flight saves and then saves newer typing',async()=>{
 let release;const gate=new Promise(r=>release=r),seen=[];const autosave=createAutosave({delay:60000,save:async book=>{seen.push(book.text);if(book.text==='first')await gate;}});
 autosave.schedule({text:'first'});const finished=autosave.flush();autosave.schedule({text:'second'});release();assert.equal(await finished,'saved');assert.deepEqual(seen,['first','second']);await autosave.flush();
});
test('a confirmed reviewed version clears the failed payload and later typing saves normally',async()=>{let fail=true;const seen=[];const autosave=createAutosave({delay:60000,save:async b=>{seen.push(b.text);if(fail)throw Error('conflict');}});autosave.schedule({text:'Old pending'});assert.equal(await autosave.flush(),'error');autosave.acceptConfirmedSave();assert.equal(await autosave.flush(),'saved');assert.equal(seen.length,1);fail=false;autosave.schedule({text:'New typing'});assert.equal(await autosave.flush(),'saved');assert.deepEqual(seen,['Old pending','New typing']);});
test('a reviewed version cannot be accepted while an older save is still in flight',async()=>{let release;const gate=new Promise(r=>release=r);const autosave=createAutosave({delay:60000,save:()=>gate});autosave.schedule({text:'Saving'});const saving=autosave.flush();assert.throws(()=>autosave.acceptConfirmedSave(),/Wait/);release();await saving;autosave.acceptConfirmedSave();assert.equal(autosave.getStatus(),'saved');});

test('continuous typing checkpoints the latest edit without writing for every input', async (t) => {
    t.mock.timers.enable({ apis: ['setTimeout'] });
    const checkpoints = [];
    const saved = [];
    const autosave = createAutosave({
        checkpoint: book => checkpoints.push(book.text),
        save: async book => saved.push(book.text),
    });

    autosave.schedule({ text: 'First' }, { deferCheckpoint: true });
    t.mock.timers.tick(150);
    autosave.schedule({ text: 'Second' }, { deferCheckpoint: true });
    assert.deepEqual(checkpoints, []);
    assert.equal(autosave.getStatus(), 'saving');
    t.mock.timers.tick(100);
    assert.deepEqual(checkpoints, ['Second']);

    autosave.schedule({ text: 'Third' }, { deferCheckpoint: true });
    t.mock.timers.tick(250);
    assert.deepEqual(checkpoints, ['Second', 'Third']);
    assert.deepEqual(saved, []);

    t.mock.timers.tick(150);
    assert.deepEqual(saved, ['Third']);
    await autosave.flush();
    assert.deepEqual(checkpoints, ['Second', 'Third']);
});

test('flushing checkpoints the latest typing before an older save finishes', async (t) => {
    t.mock.timers.enable({ apis: ['setTimeout'] });
    const checkpoints = [];
    const saved = [];
    let release;
    const firstSave = new Promise(resolve => { release = resolve; });
    const autosave = createAutosave({
        checkpoint: book => checkpoints.push(book.text),
        async save(book) {
            saved.push(book.text);
            if (book.text === 'First') await firstSave;
        },
    });

    autosave.schedule({ text: 'First' });
    assert.deepEqual(checkpoints, ['First']);
    const saving = autosave.flush();
    autosave.schedule({ text: 'Latest' }, { deferCheckpoint: true });
    assert.deepEqual(checkpoints, ['First']);
    const flushed = autosave.flush();
    assert.deepEqual(checkpoints, ['First', 'Latest']);
    assert.deepEqual(saved, ['First']);

    release();
    await saving;
    assert.equal(await flushed, 'saved');
    t.mock.timers.tick(400);
    assert.deepEqual(checkpoints, ['First', 'Latest']);
    assert.deepEqual(saved, ['First', 'Latest']);
});

test('accepting a confirmed version cancels a queued checkpoint', async (t) => {
    t.mock.timers.enable({ apis: ['setTimeout'] });
    const checkpoints = [];
    const saved = [];
    const autosave = createAutosave({
        checkpoint: book => checkpoints.push(book.text),
        save: async book => saved.push(book.text),
    });

    autosave.schedule({ text: 'Old typing' }, { deferCheckpoint: true });
    autosave.acceptConfirmedSave();
    t.mock.timers.tick(400);
    assert.equal(await autosave.flush(), 'saved');
    assert.deepEqual(checkpoints, []);
    assert.deepEqual(saved, []);
});
