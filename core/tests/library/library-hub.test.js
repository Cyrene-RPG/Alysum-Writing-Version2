import test from 'node:test';import assert from 'node:assert/strict';
import {normalizeHubBook,filterHubBooks,diverseBooks,createLibraryHub,readingRecommendations} from '../../library/hub.js';
const b=normalizeHubBook({id:'A',title:'Harbor',author:'Writer',genres:['fantasy'],tags:['found family'],words:14000,chapters:3,status:'complete'});
test('book metadata retains tags, distinguishes content ratings, and hides anonymous identity',()=>{assert.deepEqual(b.tags,['found family']);assert.equal(b.status,'complete');assert.equal(normalizeHubBook({id:'X',author:'Private',ownerId:'secret',anonymous:true}).ownerId,'');assert.equal(normalizeHubBook({id:'X',author:'Private',anonymous:true}).author,'Anonymous');});
test('search, inclusion/exclusion, status and length filters compose correctly',()=>{assert.equal(filterHubBooks([b],{q:'found family'}).length,1);assert.equal(filterHubBooks([b],{tags:['found family'],status:'complete',length:'medium'}).length,1);assert.equal(filterHubBooks([b],{excludeTags:['found family']}).length,0);assert.equal(filterHubBooks([b],{ids:['A']}).length,1);assert.equal(filterHubBooks([b],{length:'short'}).length,0);});
test('discovery deduplicates sections and limits repeated authors',()=>{const used=new Set(['a']);const books=[{id:'a',ownerId:'one'},{id:'b',ownerId:'one'},{id:'c',ownerId:'one'},{id:'d',ownerId:'one'},{id:'e',ownerId:'two'}];assert.deepEqual(diverseBooks(books,{exclude:used,limit:4}).map(x=>x.id),['b','c','e']);assert.deepEqual(diverseBooks(books,{exclude:used}).map(x=>x.id),['d']);});
test('missing hub setup uses metadata-only catalog fallback and filters personal shelves before paging',async()=>{const calls=[];const api=createLibraryHub({rpc:async(name,args)=>{calls.push(name);return name==='library_catalog_rows'?{data:[{id:'A',data:b},{id:'B',data:{title:'Other'}}]}:{error:{code:'PGRST202'}};}},{readingState:{read:kind=>kind==='shelves'?{A:'want'}:{}}});const result=await api.query({shelf:'want'},0,1);assert.equal(result.total,1);assert.equal(result.items[0].id,'A');assert.ok(!calls.includes('library'));assert.equal(api.available,false);});

test('a canceled discovery query recovers through public metadata without retrying the failing RPC',async()=>{let attempts=0;const calls=[];const api=createLibraryHub({rpc:async(name)=>{calls.push(name);if(name==='library_catalog_rows')return{data:[{id:'A',data:b}]};attempts++;return{error:{code:'57014',message:'canceling statement due to statement timeout'}};}});assert.equal((await api.query()).items[0].id,'A');assert.equal((await api.query({sort:'updated'})).items.length,0);assert.equal((await api.facets()).genres[0].id,'fantasy');assert.equal(attempts,1);assert.equal(api.available,false);assert.equal(calls.filter(x=>x==='library_catalog_rows').length,1);});

test('fallback genre and rating filters accept legacy mixed-case metadata',()=>{const book=normalizeHubBook({id:'legacy',genres:['Action','Urban Fantasy'],rating:'General'});assert.equal(filterHubBooks([book],{genres:['action'],rating:'general'}).length,1);assert.equal(filterHubBooks([book],{genres:['urban fantasy']}).length,1);});

test('fetch failures recover without poisoning subsequent catalog retries',async()=>{let calls=0;const api=createLibraryHub({rpc:async name=>{if(name==='library_hub_query')throw new TypeError('Failed to fetch');calls++;if(calls<3)throw new TypeError('Failed to fetch');return{data:[{id:'A',data:b}]};}});await assert.rejects(api.query(),/couldn’t reach/);assert.equal((await api.catalog())[0].id,'A');assert.equal(calls,3);});
test('a hung read has a deadline and recovers without retrying writes',async()=>{const api=createLibraryHub({rpc:name=>name==='library_catalog_rows'?Promise.resolve({data:[{id:'A',data:b}]}):new Promise(()=>{})},{readTimeoutMs:10});assert.equal((await api.query()).items[0].id,'A');await assert.rejects(api.collection('public'),e=>e.code==='HUB_TIMEOUT');});
test('recommendations use finished and previously read genres and exclude already read books',()=>{const history=normalizeHubBook({id:'read',title:'Past fantasy',genres:['fantasy']});const match=normalizeHubBook({id:'next',title:'New fantasy',genres:['fantasy']});const other=normalizeHubBook({id:'other',title:'Other',genres:['horror']});assert.deepEqual(readingRecommendations([history,match,other],{readIds:['read']}).items.map(b=>b.id),['next']);assert.equal(readingRecommendations([history,match,other],{readIds:['read']}).personalized,true);});

test('weekly spotlight is shared across catalog order and stable through the UTC week',async()=>{const {selectWeeklyFeature,weeklyFeatureKey}=await import('../../library/weekly-feature.js');const books=[b,{...b,id:'B'},{...b,id:'C'}];assert.equal(weeklyFeatureKey(new Date('2026-10-26T00:01:00Z')),'2026-10-26');assert.equal(selectWeeklyFeature(books,new Date('2026-10-26T12:00:00Z')).id,selectWeeklyFeature([...books].reverse(),new Date('2026-11-01T23:59:59Z')).id);});


test('personal shelf fallback excludes DNF and removed books from reading without clearing progress',async()=>{
 const shelves={A:'dnf',B:'removed',C:'reading'},positions={A:{progress:37},B:{progress:12},C:{progress:20},D:{progress:5}};
 const api=createLibraryHub({rpc:async name=>name==='library_catalog_rows'?{data:['A','B','C','D'].map(id=>({id,data:{title:id}}))}:{error:{code:'PGRST202'}}},{readingState:{read:kind=>kind==='shelves'?shelves:positions}});
 assert.deepEqual((await api.query({shelf:'reading'})).items.map(b=>b.id),['C','D']);
 assert.deepEqual((await api.query({shelf:'dnf'})).items.map(b=>b.id),['A']);
 assert.equal(positions.A.progress,37);assert.equal(positions.B.progress,12);
 shelves.A='reading';assert.ok((await api.query({shelf:'reading'})).items.some(b=>b.id==='A'));
});
test('advanced search combines field matches, inclusive ranges and required warnings',()=>{
 const book={...b,warnings:['Storms']};
 const filters={title:'ARB',author:'wri',minWords:'14000',maxWords:'14000',minChapters:'3',maxChapters:'3',warnings:['storms']};
 assert.deepEqual(filterHubBooks([book],filters),[book]);
 for(const override of [{title:'writer'},{author:'harbor'},{maxWords:'0'},{minChapters:'4'},{warnings:['storms','fire']},{excludeWarnings:['storms']}]){
  assert.deepEqual(filterHubBooks([book],{...filters,...override}),[]);
 }
});
test('daily genre spotlights rotate at 2 AM Pacific and ignore catalog order',async()=>{
 const {dailyGenreSpotlights}=await import('../../library/weekly-feature.js');
 const catalog=['a','b','c','d'].map(id=>({id,chapters:1,genres:[id]}));
 catalog.push({id:'a2',chapters:1,genres:['a','extra']});
 const picks=(rows,time)=>dailyGenreSpotlights(rows,new Date(time)).map(p=>p.book.id);
 const today=picks(catalog,'2026-12-05T10:00:00Z');
 assert.deepEqual(dailyGenreSpotlights(catalog).map(p=>p.genre),['a','b','c','d','extra']);
 assert.deepEqual(picks([...catalog].reverse(),'2026-12-06T09:59:59Z'),today);
 assert.notDeepEqual(picks(catalog,'2026-12-06T10:00:00Z'),today);
 assert.deepEqual(dailyGenreSpotlights([{id:'draft',chapters:0,genres:['a']}]),[]);
});

test('spotlight cutoff follows Pacific daylight saving and spring transition',async()=>{const {spotlightDay}=await import('../../library/weekly-feature.js');for(const cutoff of ['2026-07-01T09:00:00Z','2026-03-08T10:00:00Z','2026-11-01T10:00:00Z']){const at=new Date(cutoff);assert.equal(spotlightDay(at),spotlightDay(new Date(+at-1))+1);}});
