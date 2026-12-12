import test from 'node:test';
import assert from 'node:assert/strict';
import { editDraftReference, rewriteBesideEditsUrl } from '../../writing-engine/edit-draft-reference.js';
import { blankRevisionPayload, draftSwitchUrl } from '../../writing-engine/draft-revisions.js';

test('marked-up references retain the saved edit-copy chapter structure without mutating either source', () => {
    const book = {id:'book',title:'Story',sections:{body:[]}};
    const document = {chapters:[{section:'body',title:'Earlier chapter name',html:'<p>Original text.</p>',entries:[{body:'Private comment'}]}]};
    const before = structuredClone({book,document});
    const reference = editDraftReference(book,document);
    assert.equal(reference.editDraft,true);
    assert.equal(reference.versionId,'edit-books');
    assert.equal(reference.sections.body[0].title,'Earlier chapter name');
    const blank = blankRevisionPayload({sourceBook:book,reference,label:'Rewrite'});
    assert.equal(blank.draft_parent_id,book.id);
    assert.equal(blank.sections.body[0].content,'');
    assert.deepEqual(blank.sections.body[0].notes,[]);
    assert.equal(JSON.stringify(blank).includes('Original text'),false);
    assert.equal(JSON.stringify(blank).includes('Private comment'),false);
    assert.deepEqual({book,document},before);
});
test('missing edit drafts report an actionable error', () => {
    assert.throws(() => editDraftReference({id:'book'},null),/no saved edit draft/);
});
test('rewrite links open setup without changing the writing target, and switching drafts clears setup', () => {
    const url = new URL(rewriteBesideEditsUrl('book & story','https://alysumwriting.com'));
    assert.equal(url.pathname,'/editor');
    assert.equal(url.searchParams.get('book'),'book & story');
    assert.equal(url.searchParams.get('referenceBook'),'book & story');
    assert.equal(url.searchParams.get('referenceVersion'),'edit-books');
    assert.equal(url.searchParams.get('startRewrite'),'1');
    const switched = new URL(draftSwitchUrl(url,'rewrite'));
    assert.equal(switched.searchParams.has('startRewrite'),false);
    assert.equal(switched.searchParams.has('referenceBook'),false);
});
