import test from 'node:test';
import assert from 'node:assert/strict';
import {readLocalListings, writeLocalListings, removeLocalListing} from '../../publishing/local-listings.js';
import {removeLocalListing as publishedRemove, readLocalLibraryListings} from '../../publishing/post-work.js';

test('the lightweight cache preserves the publishing API and removes only the requested local listing', () => {
    const values=new Map();
    globalThis.localStorage={getItem:key=>values.get(key),setItem:(key,value)=>values.set(key,value)};
    writeLocalListings([{id:'one',data:{isPublished:true}},{id:'two',data:{isPublished:true}}]);
    assert.ok(values.has('alysum:library:local-listings'));
    assert.deepEqual(readLocalLibraryListings(),readLocalListings());
    assert.equal(publishedRemove,removeLocalListing);
    removeLocalListing('one');
    assert.deepEqual(readLocalLibraryListings().map(row=>row.id),['two']);
    removeLocalListing('');
    assert.equal(readLocalLibraryListings().length,1);
    values.set('alysum:library:local-listings','invalid json');
    assert.deepEqual(readLocalListings(),[]);
});
