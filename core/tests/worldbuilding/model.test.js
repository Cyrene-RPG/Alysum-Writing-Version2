import test from 'node:test';
import assert from 'node:assert/strict';
import {MAGIC_SECTIONS, MAGIC_QUESTIONS, QUESTION_COUNT} from '../../worldbuilding/questions.js';
import {createDocument, normalizeDocument, exportBackup, importBackup, exportMarkdown, getProgress, matchesQuestion} from '../../worldbuilding/model.js';

test('240 distinct original prompts form 24 stable topics with detailed guidance', () => {
    assert.equal(QUESTION_COUNT,240); assert.equal(MAGIC_SECTIONS.length,24);
    assert.equal(new Set(MAGIC_QUESTIONS.map(question=>question.id)).size,240);
    assert.equal(new Set(MAGIC_QUESTIONS.map(question=>question.prompt)).size,240);
    for(const section of MAGIC_SECTIONS) {
        assert.equal(section.questions.length,10);
        for(const question of section.questions) {
            assert.ok(question.prompt.length>45,question.id); assert.ok(question.guidance.length>60,question.id);
            assert.match(question.id,new RegExp('^'+section.id+'-\\d{2}$'));
        }
    }
});
test('backup round-trip retains all 240 answers, notes, Unicode, flags, and reading position', () => {
    const doc=normalizeDocument({...createDocument(),title:'潮の記憶 ✨',world:'A world\nwith a history',summary:'A\nB',notes:'<script>not executable</script>\nLong notes',lastSectionId:'continuity',lastQuestionId:'continuity-04',answers:{}});
    for(const [index,question] of MAGIC_QUESTIONS.entries()) doc.answers[question.id]={text:`Answer ${index}: café\nSecond line`,revisit:index%3===0,notApplicable:index%5===0};
    doc.answers['future-question-01']={text:'Preserve future data',revisit:true,notApplicable:false};
    assert.deepEqual(importBackup(exportBackup(doc)),doc);
    const markdown=exportMarkdown(doc); assert.match(markdown,/潮の記憶/); assert.match(markdown,/Long notes/);
    for(const question of MAGIC_QUESTIONS)assert.ok(markdown.includes(question.prompt));
});
test('progress counts meaningful answers or not-applicable, and searches include answers and guidance', () => {
    const doc=createDocument();
    doc.answers['foundations-01']={text:'   ',revisit:true,notApplicable:false};
    doc.answers['foundations-02']={text:'A tidal exchange',revisit:false,notApplicable:false};
    doc.answers['foundations-03']={text:'',revisit:true,notApplicable:true};
    assert.deepEqual(getProgress(doc),{completed:2,total:240,revisit:2});
    assert.equal(matchesQuestion(MAGIC_QUESTIONS[1],doc.answers['foundations-02'],'TIDAL','answered'),true);
    assert.equal(matchesQuestion(MAGIC_QUESTIONS[0],doc.answers['foundations-01'],'','unanswered'),true);
    assert.equal(matchesQuestion(MAGIC_QUESTIONS[2],doc.answers['foundations-03'],'','unanswered'),false);
    assert.equal(matchesQuestion(MAGIC_QUESTIONS[0],{},'apparent miracle'),true);
});
test('invalid or future backups never silently replace or truncate a document', () => {
    for(const invalid of ['bad JSON','{}',JSON.stringify({format:'alysum-worldbuilding-backup',version:1}),exportBackup({...createDocument(),schemaVersion:2}),exportBackup({...createDocument(),answers:{'bad key':{text:'text'}}})])assert.throws(()=>importBackup(invalid));
    assert.throws(()=>normalizeDocument({...createDocument(),notes:'x'.repeat(200001)}),/exceeds/);
    const tooLarge={...createDocument(),answers:Object.fromEntries(MAGIC_QUESTIONS.map(q=>[q.id,{text:'x'.repeat(7000)}]))};
    assert.throws(()=>normalizeDocument(tooLarge),/1.5 MB/);
    assert.ok(exportBackup(tooLarge).includes('x'.repeat(7000)),'oversized in-memory answers can still be backed up');
});
test('older documents keep their saved topic, and guided writing resumes the exact saved question', () => {
    const old={...createDocument(),lastSectionId:'costs',notes:'Keep every note',answers:{'costs-03':{text:'A price',revisit:true}}};
    delete old.lastQuestionId;
    assert.equal(normalizeDocument(old).lastQuestionId,'costs-01');
    const updated=normalizeDocument({...old,lastQuestionId:'costs-07'});
    assert.equal(importBackup(exportBackup(updated)).lastQuestionId,'costs-07');
    assert.equal(normalizeDocument({...old,lastQuestionId:'mind-01'}).lastQuestionId,'costs-01');
    assert.equal(updated.notes,'Keep every note');assert.equal(updated.answers['costs-03'].text,'A price');
});
