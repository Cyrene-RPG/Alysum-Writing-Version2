import test from 'node:test';
import assert from 'node:assert/strict';
import {createDocument,normalizeDocument,exportBackup,importBackup,exportMarkdown} from '../../worldbuilding/model.js';
import {createNote,updateNote,duplicateNote,selectNote,listNotes,packNotebook,exportNote} from '../../worldbuilding/notebook.js';
import {createMagicSystemStore} from '../../worldbuilding/store.js';
const timestamp='2026-12-14T12:00:00.000Z';
const add=(document,id,title,text)=>createNote(document,{id,title,text,timestamp});

test('an old free-notes field becomes one stable page without losing whitespace, Unicode or question answers',()=>{
    const notes='  A thought\r\n私の世界 ✨\n## This is part of the note\n  ';
    const original={kind:'alysum-magic-system',schemaVersion:1,title:'World',notes,answers:{'costs-01':{text:'A memory',revisit:true}}};
    const updated=normalizeDocument(original);
    assert.equal(updated.notePages.length,1);assert.equal(updated.notePages[0].id,'legacy-note');assert.equal(updated.notePages[0].text,notes);
    assert.equal(updated.notes,notes);assert.equal(updated.answers['costs-01'].text,'A memory');assert.equal(updated.activeNoteId,'legacy-note');
    assert.deepEqual(normalizeDocument(updated),updated);
});
test('separate pages rename, pin, archive, restore and duplicate independently',()=>{
    let doc=add(add(createDocument(),'first','Ideas','A copper spell'),'second','Places','A moonlit pier');
    const original=structuredClone(doc);
    doc=updateNote(doc,'first',{title:'Spell ideas',pinned:true},timestamp);
    doc=updateNote(doc,'second',{archived:true},timestamp);
    assert.deepEqual(listNotes(doc).map(page=>page.id),['first']);assert.equal(listNotes(doc,{filter:'archived'})[0].text,'A moonlit pier');
    assert.equal(listNotes(doc,{filter:'pinned'})[0].title,'Spell ideas');assert.equal(listNotes(doc,{search:'COPPER'}).length,1);
    doc=duplicateNote(doc,'first',{id:'third',timestamp});assert.equal(doc.activeNoteId,'third');assert.equal(doc.notePages[2].text,'A copper spell');assert.equal(doc.notePages[2].pinned,false);
    doc=updateNote(doc,'third',{text:'Different words'},timestamp);assert.equal(doc.notePages[0].text,'A copper spell');
    doc=updateNote(doc,'second',{archived:false},timestamp);assert.equal(listNotes(doc).length,3);
    assert.equal(selectNote(doc,'first').activeNoteId,'first');assert.deepEqual(original.notePages.map(p=>p.title),['Ideas','Places']);
});
test('the existing JSON storage holds note text once and decodes exact ranges, including headings and emoji',()=>{
    const first='UNIQUE_NOTE_A\n私の世界 🪄\n\n---\n\n## Not a separator';
    let doc=add(add(createDocument(),'one','First',first),'two','Second','UNIQUE_NOTE_B\nAnother thought');
    doc=updateNote(doc,'one',{pinned:true},timestamp);doc=updateNote(doc,'two',{archived:true},timestamp);
    const wire=packNotebook(doc),raw=JSON.stringify(wire);
    assert.equal(wire.notePages[0].text,undefined);assert.equal(raw.split('UNIQUE_NOTE_A').length-1,1);
    assert.deepEqual(normalizeDocument(JSON.parse(raw)),normalizeDocument(doc));
    assert.equal(normalizeDocument(wire).notePages[0].text,first);
});
test('backups and exports retain every page, with individual note downloads independent of the questionnaire',()=>{
    let doc=add(add(createDocument(),'one','World fragments','A quiet harbor'),'two','Hidden history','A secret route');
    doc=updateNote(doc,'two',{archived:true,pinned:true},timestamp);
    assert.deepEqual(importBackup(exportBackup(doc)),normalizeDocument(doc));
    const all=exportMarkdown(doc);assert.match(all,/World fragments/);assert.match(all,/Hidden history/);assert.match(all,/Archived note/);
    assert.equal(exportNote(doc,'one'),'# World fragments\n\nA quiet harbor\n');assert.doesNotMatch(exportNote(doc,'one'),/Unanswered|Hidden history/);
});
test('inconsistent backups preserve both bodies and malformed page IDs or ranges are rejected',()=>{
    const doc=add(createDocument(),'one','First','Existing text');
    const recovered=normalizeDocument({...doc,notes:'An older, different body'});
    assert.equal(recovered.notePages.length,2);assert.ok(recovered.notePages.some(p=>p.text==='Existing text'));assert.ok(recovered.notePages.some(p=>p.text==='An older, different body'));
    assert.deepEqual(normalizeDocument(recovered),recovered);
    assert.throws(()=>normalizeDocument({...doc,notePages:[...doc.notePages,...doc.notePages]}),/repeated ID/);
    const wire=packNotebook(doc);assert.throws(()=>normalizeDocument({...wire,notePages:[{...wire.notePages[0],end:999999}]}),/invalid text/);
    assert.throws(()=>normalizeDocument(add(doc,'two','Too much','x'.repeat(200000))),/200,000/);
});
test('autosaved pages survive a store reload with titles, pinning, archive and selection intact',async()=>{
    const values=new Map(),storage={get length(){return values.size;},key:index=>[...values.keys()][index],getItem:key=>values.get(key)||null,setItem:(key,value)=>values.set(key,value)};
    const store=createMagicSystemStore({userId:'writer',storage});
    let doc=add(add(createDocument(),'first','First idea','Notes before the debounce'),'second','Second idea','Another page');
    doc=updateNote(doc,'first',{pinned:true},timestamp);doc=updateNote(doc,'second',{archived:true},timestamp);
    await store.save(store.stage('system',doc));
    const reloaded=await createMagicSystemStore({userId:'writer',storage}).get('system');
    assert.deepEqual(reloaded.document,normalizeDocument(doc));
    const cached=JSON.parse([...values.values()][0]);assert.equal(cached.document.notePages[0].text,undefined);
    assert.equal(reloaded.document.notePages[0].text,'Notes before the debounce');assert.equal(reloaded.document.notePages[1].archived,true);
    assert.equal(createMagicSystemStore({userId:'other',storage}).cached().length,0);
});
