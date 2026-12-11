import {mountTermPicker} from './filter-terms.js';
import {CORE_WARNINGS,searchWarnings} from '/core/publishing/warning-catalog.js';
import {THEME_TAGS} from '/core/publishing/work-tags.js';
import {selectWeeklyFeature,dailyGenreSpotlights,spotlightDay} from '/core/library/weekly-feature.js';
import {HUB_SHELVES,filterHubBooks,catalogFacets,readingRecommendations} from '/core/library/hub.js';
import {genreLabel,matchingGenreKeys} from '/core/publishing/genres.js';
import {safeCoverUrl,cropFrameStyle} from '/core/publishing/cover-upload.js';
import {getUiMode,READER_ROUTES} from '@alysum/account/mode.js';
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const csv=v=>String(v||'').split(',').map(x=>x.trim().toLowerCase()).filter(Boolean).slice(0,20);
const sortOptions=[['new','Newest arrivals'],['updated','Recently updated'],['trending','Readers this week'],['popular','Most read'],['gems','Worth discovering'],['az','Title A–Z']];
const detailLabels={title:'Title',author:'Author',minWords:'Minimum words',maxWords:'Maximum words',minChapters:'Minimum chapters',maxChapters:'Maximum chapters'};
const keys=['q',...Object.keys(detailLabels),'warnings','genres','tags','excludeTags','excludeWarnings','status','length','availability','format','rating','sort','shelf'];
const icons={
 book:'M12 5Q7 2 2 4v15q5-2 10 1 5-3 10-1V4q-5-2-10 1v15',
 bookmark:'M5 3h14v18l-7-5-7 5z',plus:'M12 3v18M3 12h18',
 heart:'M12 21 3 12C-3 4 7-1 12 6c5-7 15-2 9 6z',
 layers:'m2 8 10-6 10 6-10 6zM2 13l10 6 10-6M2 17l10 6 10-6',
 compass:'M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0ZM16 7l-3 7-6 3 3-7z',
 filters:'M2 7h10m5 0h5M2 17h4m5 0h11M17 7a2.5 2.5 0 1 1-5 0 2.5 2.5 0 0 1 5 0ZM11 17a2.5 2.5 0 1 1-5 0 2.5 2.5 0 0 1 5 0Z',
 list:'M8 5h14M8 12h14M8 19h14M2 5h1M2 12h1M2 19h1'
};
const symbol=name=>`<svg width="24" height="24" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="${icons[name]}"/></svg>`;
export function mountLibraryHub(root,{api,opened,preview=false}){
 // A previously cached library document can start the current catalog module.
 // Supply the layout dependency even when that document predates its link.
 if(!document.querySelector('link[rel="stylesheet"][href^="/applications/library/library-css/catalog.css"]')){
  const stylesheet=document.createElement('link');
  stylesheet.rel='stylesheet';
  stylesheet.href='/applications/library/library-css/catalog.css?v=2';
  document.head.append(stylesheet);
 }
 if(!document.getElementById('librarySearchButton')){
  const header=document.querySelector('.wd-welcome-inner');
  if(header){
   for(const id of ['writerLibraryNav','reader-icons']){
    const nav=document.getElementById(id);
    if(nav)header.prepend(nav);
   }
   const search=document.createElement('button');
   search.id='librarySearchButton';
   search.type='button';
   search.textContent='Search';
   search.setAttribute('aria-label','Search the library');
   search.setAttribute('aria-haspopup','dialog');
   header.append(search);
  }
 }
 document.body.classList.add('library-hub');
 const {state,session}=opened,user=session.mode==='cloud'?session.user:null;
 let active=true,lastSnapshot=opened.snapshot;
 let epoch=0,books=new Map(),facets=[],tagChoices=[],warningChoices=[],personal=opened.snapshot||{records:[],subscriptions:[]},pending=false;
 const dialog=document.getElementById('hubDialog'),dialogBody=document.getElementById('hubDialogBody');
 const current=()=>new URL(location.href);
 const hubBase=()=>((location.pathname.startsWith('/reader/')||getUiMode()==='library')?READER_ROUTES.discover:'/library');
 const hubHref=(params={})=>{const url=new URL(hubBase(),location.origin);for(const[k,v]of Object.entries(params))if(v!==undefined&&v!==null&&v!==''&&v!=='all')url.searchParams.set(k,Array.isArray(v)?v.join(','):v);return url.pathname+url.search;};
 function filters(url=current()){const f={};for(const k of keys){const value=url.searchParams.get(k);if(value)f[k]=['genres','tags','excludeTags','excludeWarnings','warnings'].includes(k)?csv(value):value;}return f;}
 function route(params={},replace=false){if(!active)return;const url=new URL(hubBase(),location.origin);if(preview){url.searchParams.set('preview','1');if(current().searchParams.has('guest'))url.searchParams.set('guest','1');}for(const[k,v]of Object.entries(params))if(v!==undefined&&v!==null&&v!==''&&v!=='all')url.searchParams.set(k,Array.isArray(v)?v.join(','):v);history[replace?'replaceState':'pushState']({libraryScroll:0},'',url);void render();}
 function notice(text,error=false){const el=root.querySelector('#hubStatus');if(el){el.textContent=text;el.classList.toggle('is-error',error);}}
 function needUser(){if(user)return true;location.href='/login?next='+encodeURIComponent(location.pathname+location.search);return false;}
 function remember(items){for(const book of items)books.set(book.id,book);return items;}
 const progress=b=>state.read('read-position')[b.id];
 const shelf=b=>state.read('shelves')[b.id]||'';
 function card(b,{reason='',collection=null,mine=false,detail=false}={}){
  const p=progress(b),cover=preview&&b.coverUrl.startsWith('/applications/library/design/hub-covers/')?b.coverUrl:safeCoverUrl(b.coverUrl),saved=shelf(b),read='/read?id='+encodeURIComponent(b.id)+(p?.chapterId?'&chapter='+encodeURIComponent(p.chapterId):'');
  if(!detail)return `<article class="hub-cover-tile"><a class="hub-cover" href="${p?read:'/book?id='+encodeURIComponent(b.id)}" aria-label="${p?'Continue ':'View '}${esc(b.title)}" title="${esc(b.title)}">${cover?`<img src="${esc(cover)}" style="${esc(cropFrameStyle(b.coverCrop))}" alt="${esc(b.title)}" loading="lazy" decoding="async">`:`<span>${esc(b.title)}</span>`}</a><details class="hub-tile-menu"><summary aria-label="Manage ${esc(b.title)}">⋯</summary><div><button type="button" data-add="${esc(b.id)}">Add to list</button>${user&&(saved&&saved!=='removed'||p)?`<button type="button" data-remove-library="${esc(b.id)}">Remove from My Library</button>`:'' }${mine&&collection?`<button type="button" data-remove="${esc(b.id)}" data-list="${esc(collection)}">Remove from shelf</button>`:''}</div></details></article>`;
  return `<article class="hub-book hub-story-card"><a class="hub-cover" href="/book?id=${encodeURIComponent(b.id)}" aria-label="View ${esc(b.title)}">${cover?`<img src="${esc(cover)}" style="${esc(cropFrameStyle(b.coverCrop))}" alt="" loading="lazy" decoding="async">`:`<span>${esc(b.title)}</span>`}</a><div class="hub-book-info">
  <div class="hub-book-badges"><span>${b.status==='complete'?'Completed':'Ongoing'}</span>${b.paid?'<span>Paid chapters</span>':''}</div>
  <h3><a href="/book?id=${encodeURIComponent(b.id)}">${esc(b.title)}</a></h3><p class="hub-author">by ${b.ownerId?`<a href="/author?id=${encodeURIComponent(b.ownerId)}">${esc(b.author)}</a>`:esc(b.author)}</p>
  <p class="hub-description">${esc(b.summary||'A new story waiting to be discovered.')}</p><div class="hub-tags">${b.genres.slice(0,4).map(g=>`<a href="${hubHref({view:'browse',genres:g})}" data-genre-link="${esc(g)}">${esc(genreLabel(g))}</a>`).join('')}${b.tags.slice(0,5).map(t=>`<span>${esc(t)}</span>`).join('')}</div>
  <p class="hub-book-meta">${b.chapters} chapter${b.chapters===1?'':'s'}${b.words?' · '+b.words.toLocaleString()+' words':''}${b.rating?' · '+esc(b.rating):''}</p>${reason?`<p class="hub-reason">${esc(reason)}</p>`:''}
  ${p?`<p class="hub-progress">${Math.min(100,Math.max(0,Number(p.progress)||0))}% read</p>`:''}
  <div class="hub-card-actions"><a class="hub-read" href="${p?read:'/book?id='+encodeURIComponent(b.id)}">${p?'Continue':'View book'} <span aria-hidden="true">→</span></a><button type="button" data-add="${esc(b.id)}" aria-label="Add ${esc(b.title)} to a list">＋ List</button>${mine&&collection?`<button type="button" data-remove="${esc(b.id)}" data-list="${esc(collection)}">Remove</button>`:''}</div>
  ${user?.id===b.ownerId?`<a class="hub-owner-link" href="/publish?book=${encodeURIComponent(b.id)}">${!b.summary||!b.genres.length?'Improve discovery details':'Edit discovery details'}</a>`:''}
  </div><details class="catalog-shelf-menu"><summary aria-label="Manage shelf for ${esc(b.title)}">⋯</summary><label class="hub-shelf-picker"><span class="hub-visually-hidden">Shelf for ${esc(b.title)}</span><select aria-label="Shelf for ${esc(b.title)}" data-shelf-select="${esc(b.id)}" ${user?'':'disabled title="Sign in to save books"'}><option value="" ${!saved||saved==='removed'?'selected':''}>${saved&&saved!=='removed'||p&&saved!=='removed'?'Remove from My Library':'Add to shelf'}</option>${Object.entries(HUB_SHELVES).filter(([k])=>k!=='subscriptions').map(([k,v])=>`<option value="${k}" ${saved===k?'selected':''}>${v}</option>`).join('')}</select></label>${user&&saved!=='removed'&&(saved||p)?`<button type="button" data-remove-library="${esc(b.id)}" aria-label="Remove ${esc(b.title)} from My Library">Remove from My Library</button>`:''}</details></article>`;
 }
 function listCard(l){return `<a class="hub-list-card" href="${hubHref({view:'collection',list:l.id})}" data-list-link="${esc(l.id)}"><span class="hub-eyebrow">${l.public?'Public reading list':'Private shelf'}</span><h3>${esc(l.title)}</h3><p>${esc(l.description||'A collection of stories worth keeping.')}</p><small>${Number(l.count)||0} books · ${esc(l.ownerName||'You')}</small></a>`;}
 function row(title,copy,items,params,reason=''){if(!items.length)return '';return `<section class="hub-shelf ${reason==='Saved reading progress'?'hub-continue':''}"><div class="hub-section-heading"><div><h2>${esc(title)}</h2><p>${esc(copy)}</p></div><a href="${hubHref({view:'browse',...params})}" data-see="${esc(JSON.stringify(params))}">See all →</a></div><div class="hub-row">${items.map(b=>card(b,{reason})).join('')}</div></section>`;}
 function shell(view){
  const shelfKey=filters().shelf||'reading';
  const links=[
   ['All stories','book','browse'],['Currently reading','bookmark','mine','reading'],
   ['Want to read','plus','mine','want'],['Favorites','heart','favorites'],
   ['My shelves','layers','collections'],['Genre explorer','compass','discover']
  ];
  root.innerHTML=`<nav class="catalog-sidebar" aria-label="Library">${links.map(([label,icon,target,shelf])=>{
   const selected=view===target&&(!shelf||shelf===shelfKey);
   return `<a href="${hubHref({view:target,shelf})}" data-view="${target}" ${shelf?`data-target-shelf="${shelf}"`:''} ${selected?'aria-current="page"':''}>${symbol(icon)}${label}</a>`;
  }).join('')}<button type="button" data-filters>${symbol('filters')}Filters</button></nav>
  <div class="catalog-main"><p id="hubStatus" class="hub-status" role="status" aria-live="polite">Loading your Library…</p><div id="hubContent" aria-busy="true"></div></div><div id="catalogShelves"></div>${preview?'<small class="catalog-preview">Design preview · Sample library</small>':''}`;
 }
 function searchDialog(){
  showDialog('Search the library',`<form><label>Search books, authors, genres, and tags<input autofocus type="search" name="q" value="${esc(filters().q||'')}"></label><button type="submit">Search</button></form>`,data=>route({...filters(),shelf:'',view:'browse',q:data.get('q'),offset:0}));
 }
 document.getElementById('librarySearchButton')?.addEventListener('click',searchDialog);
 function shelfStrip(title,items,view,shelf){
  return `<section><h2><a href="${hubHref({view,shelf})}" data-view="${view}" ${shelf?`data-target-shelf="${shelf}"`:''}>${title} ›</a></h2>${items.length?`<div class="hub-row">${items.map(b=>card(b)).join('')}</div>`:`<p>${user?(shelf?'Books you’re reading appear here.':'Save books to Favorites with + List.'):'Sign in to see your books.'}</p>`}</section>`;
 }
 async function favoriteList(){
  for(let offset=0;;offset+=40){
   const lists=await api.collection('mine',null,{offset,limit:40});
   const found=lists.find(l=>l.title==='Favorites');
   if(found||lists.length<40)return found;
  }
 }
 async function loadStrips(turn){
  const [reading,favorites]=await Promise.allSettled(user?[
   api.query({shelf:'reading'},0,6).then(r=>r.items),
   favoriteList().then(l=>l?api.collection('get',l.id).then(r=>r.books.slice(0,3)):[])
  ]:[[],[]]);
  if(turn!==epoch||!active)return;
  root.querySelector('#catalogShelves').innerHTML=[[reading,'Currently reading','mine','reading'],[favorites,'Favorites','favorites','']].map(([result,title,view,shelf])=>result.status==='fulfilled'?shelfStrip(title,result.value,view,shelf):'').join('');
 }
 function featuredBook(b, genre=null, first=true){
  if(!b)return '';
  const cover=preview&&b.coverUrl.startsWith('/applications/library/design/hub-covers/')?b.coverUrl:safeCoverUrl(b.coverUrl);
  return `<section class="hub-feature" aria-label="${genre?esc(genreLabel(genre))+' daily spotlight':'Weekly featured book'}"><a class="hub-feature-cover hub-cover" href="/book?id=${encodeURIComponent(b.id)}" aria-label="View ${esc(b.title)}">${cover?`<img src="${esc(cover)}" style="${esc(cropFrameStyle(b.coverCrop))}" alt="" decoding="async" ${first?'fetchpriority="high"':'loading="lazy"'}>`:`<span>${esc(b.title)}</span>`}</a><div class="hub-feature-copy"><p class="hub-eyebrow"> ${genre?esc(genreLabel(genre))+' · Daily spotlight':'This week’s spotlight'}</p><h2><a href="/book?id=${encodeURIComponent(b.id)}">${esc(b.title)}</a></h2><p class="hub-feature-author">by ${b.ownerId?`<a href="/author?id=${encodeURIComponent(b.ownerId)}">${esc(b.author)}</a>`:esc(b.author)}</p><p class="hub-feature-summary">${esc(b.summary||(genre?'':'Discover this week’s story from the Alysum community.'))}</p><div class="hub-tags">${b.genres.slice(0,3).map(g=>`<a href="${hubHref({view:'browse',genres:g})}" data-genre-link="${esc(g)}">${esc(genreLabel(g))}</a>`).join('')}</div><a class="hub-feature-cta" href="/book?id=${encodeURIComponent(b.id)}">Explore this story <span aria-hidden="true">→</span></a>${genre?'':'<p class="hub-feature-note">A randomly selected community story. A new spotlight every week.</p>'}</div></section>`;
 }
 async function discover(turn){
  const catalog=remember(await api.catalog());if(!active||turn!==epoch)return;
  const historyIds=[...new Set([...Object.keys(state.read('read-position')),...Object.keys(state.read('finished-chapters')),...Object.entries(state.read('shelves')).filter(([,v])=>['reading','finished','dnf'].includes(v)).map(([id])=>id)])];
  const meta=catalogFacets(catalog);facets=meta.genres;tagChoices=meta.tags;warningChoices=meta.warnings;
  const weekly=await api.featured?.();if(!active||turn!==epoch)return;
  const feature=catalog.find(b=>b.id===weekly?.bookId)||selectWeeklyFeature(catalog);
  const continuing=catalog.filter(b=>{const p=progress(b),saved=shelf(b);return p&&!['finished','want','dnf','removed'].includes(saved)&&Number(p.progress||0)<100;}).slice(0,6);
  const favoriteGenres=personal.records?.find(r=>r.kind==='preferences'&&r.bookId==='discovery')?.value?.genres||[];
  const picks=readingRecommendations(catalog,{readIds:historyIds,preferredGenres:favoriteGenres,exclude:feature?[feature.id]:[]});
  const recommendations=picks.items,genres=picks.genres;
  let html=featuredBook(feature);
  html+=continuing.length?row('Currently reading','Pick up where you left off.',continuing,{shelf:'reading'},'Saved reading progress'):`<section class="hub-shelf hub-reading-empty"><div><h2>Currently reading</h2><p>${user?'Start a story and your place will be waiting here.':'Sign in to keep your place across your stories.'}</p></div><a href="${user?'#hubBrowse':'/login?next=%2Flibrary'}">${user?'Find a story':'Sign in'} →</a></section>`;
  html+=row('Top picks for you',picks.personalized?'Inspired by your reading and favorite genres.':'Explore the community. Your picks become personal as you read.',recommendations,genres.length?{genres}:{},picks.personalized?'Matches your reading history':'');
  html+=`<section class="hub-home-browse" id="hubBrowse"><div class="hub-explore"><div><h2>Browse by genre</h2></div><div class="hub-genre-shortcuts">${facets.slice(0,8).map(g=>`<button type="button" data-genre-link="${esc(g.id)}">${esc(genreLabel(g.id))} <span>${g.count}</span></button>`).join('')}</div><button type="button" class="hub-subtle" data-preferences>Choose favorite genres</button><a href="${hubHref({view:'spotlights'})}" data-view="spotlights">Daily spotlights</a></div>${await browse(turn,{catalog})}</section>`;
  return html;
 }
 function chips(f){return keys.filter(k=>!['sort','shelf'].includes(k)&&f[k]&&f[k]!=='all').flatMap(k=>(Array.isArray(f[k])?f[k]:[f[k]]).map(v=>`<button type="button" data-clear="${k}" data-value="${esc(v)}">${esc(detailLabels[k]?detailLabels[k]+' · ':k==='excludeWarnings'||k==='excludeTags'?'Exclude · ':k==='warnings'?'Warning · ':'')}${esc(k==='genres'?genreLabel(v):({in_progress:'Ongoing',complete:'Completed',short:'Under 10,000 words',medium:'10,000–49,999 words',long:'50,000+ words',paid:'Contains paid chapters',free:'Free to read',novel:'Novel',manga:'Manga',comic:'Comic',manhwa:'Manhwa',screenplay:'Screenplay',general:'General audiences',mature:'Mature',explicit:'Explicit'}[v]||v))} ×</button>`)).join('');}
 async function browse(turn,{mine=false,catalog=null}={}){
  const url=current(),f=filters(),offset=Math.max(0,Number(url.searchParams.get('offset'))||0);if(mine)f.shelf=f.shelf||'reading';
  const size=mine||url.searchParams.get('layout')==='grid'?24:3;
  const matches=catalog&&!f.sort?filterHubBooks(catalog,f):null;
  const result=matches?{items:matches.slice(offset,offset+size),total:matches.length,hasMore:matches.length>offset+size}:await api.query(f,offset,size);if(!active||turn!==epoch)return;
  let items=remember(result.items);
  const browsing=!mine&&!f.shelf;const detailed=browsing&&url.searchParams.get('layout')!=='grid';
  return `${mine?`<div class="hub-section-heading"><div><p class="hub-eyebrow">Your reading space</p><h2>Keep every story close.</h2><p><a class="hub-read" href="/purchase-passes?view=reader">Purchased books &amp; redeem a code</a></p></div><button type="button" data-create-list>Create a shelf</button></div><div class="hub-personal-tabs">${Object.entries(HUB_SHELVES).map(([k,v])=>`<button type="button" data-shelf-view="${k}" aria-pressed="${f.shelf===k}">${v}</button>`).join('')}<button type="button" data-custom-lists>Custom shelves</button></div><p class="hub-help">${opened.cloudAvailable?'Shelves and reading progress sync to your account.':'Your saved books are available on this device. Cloud sync is temporarily unavailable.'}</p>`:''}
  <div class="hub-browse-bar"><div><h2>${mine?esc(HUB_SHELVES[f.shelf]):'All stories'}</h2><p>${result.total} book${result.total===1?'':'s'}${Object.keys(f).length?' found':''}</p></div><div class="hub-browse-controls"><button type="button" data-filters>${symbol('filters')}Filters${chips(f)?' •':''}</button><label class="hub-sort-label">Sort<select id="hubSort">${sortOptions.map(([v,l])=>`<option value="${v}" ${f.sort===v?'selected':''}>${l}</option>`).join('')}</select></label>${browsing?`<button type="button" data-layout="${detailed?'grid':'list'}" aria-label="Switch to ${detailed?'grid':'list'} view">${symbol('list')}${detailed?'List':'Grid'} view</button>`:''}</div></div>
  <div class="hub-active-filters">${chips(f)}${chips(f)?'<button type="button" data-reset>Clear all</button>':''}</div>
  ${['popular','trending'].includes(f.sort)?'<p class="hub-help">Based on distinct signed-in readers, excluding the author. Repeat visits do not add extra readers.</p>':''}
  <div class="hub-grid ${detailed?'hub-story-list':'hub-cover-grid'}">${items.map(b=>card(b,{detail:detailed})).join('')}</div>
  ${!items.length?`<div class="hub-empty"><h3>${mine?'Your next chapter starts here.':'No matches this time.'}</h3><p>${mine?'Save a book or start reading to build your Library.':'Try fewer filters or a broader search.'}</p><button type="button" ${mine?'data-view="browse"':'data-reset'}>${mine?'Browse stories':'Reset filters'}</button></div>`:''}
  <div class="hub-pagination">${offset?'<button type="button" data-page="'+Math.max(0,offset-size)+'">← Previous</button>':''}<span>Page ${Math.floor(offset/size)+1}</span>${result.hasMore?'<button type="button" data-page="'+(offset+size)+'">Next →</button>':''}</div>`;
 }
 async function collections(turn,publicLists=false){
  const offset=Math.max(0,Number(current().searchParams.get('offset'))||0),lists=await api.collection(publicLists?'public':'mine',null,{offset,limit:12});if(!active||turn!==epoch)return;
  return `<div class="hub-section-heading"><div><p class="hub-eyebrow">${publicLists?'Community collections':'Your own organization'}</p><h2>${publicLists?'Stories worth sharing.':'Your custom shelves'}</h2><p>${publicLists?'Explore reading lists shared by other readers.':'Private by default. Share a list only when you choose.'}</p></div>${user?'<button type="button" data-create-list>Create a shelf</button>':''}</div><div class="hub-list-grid">${lists.map(listCard).join('')}</div>${!lists.length?'<p class="hub-empty">No reading lists here yet.</p>':''}<div class="hub-pagination">${offset?`<button type="button" data-page="${Math.max(0,offset-12)}">Previous</button>`:''}${lists.length===12?`<button type="button" data-page="${offset+12}">More lists →</button>`:''}</div>`;
 }
 async function collection(turn,id=current().searchParams.get('list')){const list=await api.collection('get',id);if(!active||turn!==epoch)return;remember(list.books||[]);
  return `<div class="hub-section-heading"><div><p class="hub-eyebrow">${list.is_public?'Public reading list':'Private shelf'} · by ${esc(list.ownerName)}</p><h2>${esc(list.title)}</h2><p>${esc(list.description)}</p></div><div>${list.mine?`<button type="button" data-edit-list="${esc(id)}">Edit list</button>`:''}${list.is_public?'<button type="button" data-share-list>Copy link</button>':''}</div></div>${list.mine?'<p class="hub-help">Use “＋ List” on any book to add it to this collection.</p>':''}<div class="hub-grid hub-cover-grid">${(list.books||[]).map(b=>card(b,{collection:id,mine:list.mine})).join('')}</div>${!list.books?.length?'<p class="hub-empty">No available books in this list yet.</p>':''}`;
 }
 async function render(){
  if(opened.snapshot&&opened.snapshot!==lastSnapshot){personal=opened.snapshot;lastSnapshot=opened.snapshot;}
  if(!active)return;
  const turn=++epoch,url=current(),view=url.searchParams.get('view')||(url.pathname.startsWith('/reader/shelf')?'mine':url.pathname.startsWith('/reader/')?'discover':'browse');shell(view);
  const content=root.querySelector('#hubContent');
  try{let html;if(['mine','collections','favorites'].includes(view)&&!user){html=`<div class="hub-empty"><h2>A place for your favorite stories.</h2><p>Sign in to save books and organize your shelves across devices.</p><a href="/login?next=${encodeURIComponent(hubHref({view:'mine'}))}">Sign in to My Library</a></div>`;}
   else if(view==='browse'||view==='mine')html=await browse(turn,{mine:view==='mine'});
   else if(view==='collections'||view==='lists')html=await collections(turn,view==='lists');
   else if(view==='spotlights'){
    const catalog=await api.catalog();
    const now=new Date();lastSpotlightDay=spotlightDay(now);
    const picks=dailyGenreSpotlights(catalog,now);
    html=picks.length?picks.map(({book,genre},index)=>featuredBook(book,genre,index===0)).join(''):'<p class="hub-empty">Daily spotlights appear once a story has a genre and a released chapter.</p>';
   }
   else if(view==='favorites'){
    const list=await favoriteList();
    html=list?await collection(turn,list.id):'<div class="hub-empty"><h2>Favorites</h2><p>Use + List on a story and choose Favorites to save it here.</p><button data-view="browse">Browse stories</button></div>';
   }else if(view==='collection')html=await collection(turn);
   else html=await discover(turn);
   if(!active||turn!==epoch)return;content.innerHTML=html||'';content.setAttribute('aria-busy','false');notice(api.available?'':'Some Library features are temporarily unavailable. You can still browse and read.');
   if(view==='browse'&&!Object.keys(filters()).length)void loadStrips(turn);
   const sort=root.querySelector('#hubSort');if(sort)sort.value=filters().sort||'new';
   sort?.addEventListener('change',()=>route({...Object.fromEntries(current().searchParams),sort:sort.value,offset:0}));
   requestAnimationFrame(()=>window.scrollTo(0,Number(history.state?.libraryScroll)||0));
  }catch(error){if(!active||turn!==epoch)return;content.innerHTML='<div class="hub-empty"><h2>We couldn’t load this part of the Library.</h2><button type="button" data-retry>Try again</button></div>';content.setAttribute('aria-busy','false');notice(error.message||'We couldn’t reach the Library. Please try again.',true);}
 }
 function showDialog(title,html,onSubmit){document.getElementById('hubDialogTitle').textContent=title;dialogBody.innerHTML=html+'<p class="hub-dialog-error" role="alert"></p>';if(!dialog.open)dialog.showModal();const form=dialogBody.querySelector('form');form?.addEventListener('submit',async event=>{event.preventDefault();const buttons=[...form.querySelectorAll('button')];buttons.forEach(b=>b.disabled=true);try{await onSubmit(new FormData(form));if(form.isConnected)dialog.close();}catch(error){dialogBody.querySelector('.hub-dialog-error').textContent=error.message;}finally{buttons.forEach(b=>b.disabled=false);}});}
 async function filterDialog(){
  if(!facets.length){const meta=await api.facets();facets=meta.genres||[];tagChoices=meta.tags||[];warningChoices=meta.warnings||[];}const f=filters();const options=(name,values,label)=>`<label>${label}<select name="${name}"><option value="all">Any</option>${values.map(([v,l])=>`<option value="${v}" ${f[name]===v?'selected':''}>${l}</option>`).join('')}</select></label>`;
  const details=Object.entries(detailLabels).map(([name,label])=>{
   const numeric=name.startsWith('min')||name.startsWith('max');
   return `<label>${label}<input name="${name}" ${name==='author'?'list="hubAuthorNames" autocomplete="off"':''} ${numeric?'type="number" min="0" max="100000000" step="1"':'type="search" maxlength="200"'} value="${esc(f[name]||'')}"></label>`;
  }).join('');
  const termFields=[['tags','Include tags and tropes'],['excludeTags','Exclude tags and tropes'],['warnings','Include content warnings'],['excludeWarnings','Exclude content warnings']];
  const pickers=termFields.map(([key,label])=>`<details class="hub-term-picker" data-terms="${key}" ${f[key]?.length?'open':''}><summary>${label}</summary><div data-picked></div><label>Find or enter a label<input type="search" maxlength="80" autocomplete="off"></label><div data-matches></div></details>`).join('');
  showDialog('Advanced search',`<form id="hubFilterForm"><fieldset><legend>Work details</legend><label>Any field<input name="q" type="search" maxlength="200" value="${esc(f.q||'')}"></label><div class="hub-form-grid">${details}</div></fieldset><details><summary>Genres</summary><label>Find a genre<input type="search" id="hubGenreSearch" placeholder="Search genres…"></label><fieldset class="hub-genre-choices"><legend>Genres · match any selected genre</legend>${[...new Set([...facets.map(g=>g.id),...matchingGenreKeys(''),...(f.genres||[])])].map(g=>`<label data-genre-label="${esc(genreLabel(g).toLowerCase())}"><input type="checkbox" name="genres" value="${esc(g)}" ${f.genres?.includes(g)?'checked':''}>${esc(genreLabel(g))}</label>`).join('')}</fieldset></details><div class="hub-form-grid">${options('status',[['in_progress','Ongoing'],['complete','Completed']],'Story status')}${options('length',[['short','Under 10,000 words'],['medium','10,000–49,999 words'],['long','50,000+ words']],'Released length')}${options('availability',[['free','Free chapters'],['paid','Contains paid chapters']],'Availability')}${options('format',[['novel','Novel'],['comic','Comic'],['manga','Manga'],['manhwa','Manhwa'],['screenplay','Screenplay']],'Format')}${options('rating',[['general','General audiences'],['mature','Mature'],['explicit','Explicit']],'Content rating')}</div>${pickers}${options('sort',sortOptions,'Sort results by')}<p class="hub-help">Unspecified metadata is not treated as a rating or a guarantee about content.</p><div class="hub-dialog-actions"><button type="button" data-filter-reset>Reset</button><button type="submit" class="hub-primary">Apply filters</button></div></form>`,data=>{
   for(const unit of ['Words','Chapters']){
    const min=data.get('min'+unit),max=data.get('max'+unit);
    if(min&&max&&Number(min)>Number(max))throw Error('Minimum '+unit.toLowerCase()+' must be at most the maximum.');
   }
   const details=Object.fromEntries(Object.keys(detailLabels).map(key=>[key,data.get(key).trim()]));
   route({...Object.fromEntries(current().searchParams),view:current().searchParams.get('view')==='mine'?'mine':'browse',offset:0,...details,sort:data.get('sort'),q:data.get('q').trim(),warnings:data.getAll('warnings'),genres:data.getAll('genres'),status:data.get('status'),length:data.get('length'),availability:data.get('availability'),format:data.get('format'),rating:data.get('rating'),tags:data.getAll('tags'),excludeTags:data.getAll('excludeTags'),excludeWarnings:data.getAll('excludeWarnings')});});
  for(const container of dialogBody.querySelectorAll('[data-terms]')){
   const key=container.dataset.terms,isWarning=key.toLowerCase().includes('warning');
   mountTermPicker(container,{selected:f[key]||[],escape:esc,choices:isWarning?warningChoices:tagChoices,
    suggest:query=>isWarning?(query?searchWarnings(query,{limit:8}).items:CORE_WARNINGS).map(item=>item.label):THEME_TAGS.filter(tag=>tag.toLowerCase().includes(query.toLowerCase()))});
  }
  const authorInput=dialogBody.querySelector('[name="author"]');
  const authorList=document.createElement('datalist');
  authorList.id='hubAuthorNames';
  authorInput.after(authorList);
  let authors=[];
  function updateSuggestions(){
   const prefix=authorInput.value.trim().toLocaleLowerCase();
   const matches=prefix?authors.filter(name=>name.toLocaleLowerCase().startsWith(prefix)).slice(0,12):[];
   authorList.replaceChildren(...matches.map(name=>new Option(name,name)));
  }
  function loadNames(rows){
   const names=new Map();
   for(const book of rows){
    const name=book.author?.trim();
    if(name&&!book.anonymous&&name!=='Unknown author')names.set(name.toLocaleLowerCase(),name);
   }
   authors=[...names.values()].sort((a,b)=>a.localeCompare(b));
   updateSuggestions();
  }
  loadNames(books.values());
  authorInput.addEventListener('input',updateSuggestions);
  authorInput.addEventListener('focus',async()=>{
   try{const rows=await api.catalog();if(authorInput.isConnected)loadNames(rows);}catch{/* Keep suggestions from loaded results. */}
  },{once:true});
  dialogBody.querySelector('#hubGenreSearch').addEventListener('input',e=>{for(const label of dialogBody.querySelectorAll('[data-genre-label]'))label.hidden=!label.dataset.genreLabel.includes(e.target.value.toLowerCase());});dialogBody.querySelector('[data-filter-reset]').onclick=()=>{dialog.close();route({view:'browse'});};
 }
 function createList(bookId=null){if(!needUser())return;showDialog('Create a private shelf','<form><label>Shelf name<input name="title" maxlength="100" required></label><label>Description<textarea name="description" maxlength="1000"></textarea></label><p class="hub-help">New shelves are private. You can make a reading list public later.</p><button type="submit" class="hub-primary">Create shelf</button></form>',async data=>{const list=await api.collection('create',null,{title:data.get('title'),description:data.get('description')});if(bookId)await api.collection('add',list.id,{bookId});route({view:'collection',list:list.id});});}
 async function editList(id){const list=await api.collection('get',id);showDialog('Reading list settings',`<form><label>Name<input name="title" required maxlength="100" value="${esc(list.title)}"></label><label>Description<textarea name="description" maxlength="1000">${esc(list.description)}</textarea></label><label class="hub-check"><input type="checkbox" name="public" ${list.is_public?'checked':''}> Make this reading list public</label><p class="hub-help">Public lists appear in Discover and anyone with the link can see their available books. Your reading progress and other shelves stay private.</p><div class="hub-dialog-actions"><button type="button" data-delete-list="${esc(id)}">Delete list</button><button type="submit" class="hub-primary">Save changes</button></div></form>`,async data=>{await api.collection('update',id,{title:data.get('title'),description:data.get('description'),public:data.has('public')});await render();});}
 async function addToList(id){if(!needUser())return;const lists=await api.collection('mine',null,{limit:40});const existing=lists.find(l=>l.title==='Favorites')|| (lists.length===40?await favoriteList():null);
  showDialog('Add to a reading list',`<form><label>Choose a list<select name="list">${existing?'':'<option value="new-favorite">Favorites</option>'}${lists.map(l=>`<option value="${esc(l.id)}">${esc(l.title)}${l.public?' · Public':''}</option>`).join('')}${existing&&!lists.some(l=>l.id===existing.id)?`<option value="${esc(existing.id)}">Favorites</option>`:''}<option value="new-list">Create a shelf…</option></select></label><p class="hub-help">Books added to a public list are visible to other readers.</p><button type="submit" class="hub-primary">Add book</button></form>`,async data=>{let list=data.get('list');if(list==='new-list'){createList(id);return;}if(list==='new-favorite')list=(await favoriteList()||await api.collection('create',null,{title:'Favorites',description:''})).id;await api.collection('add',list,{bookId:id});await render();notice('Added to your reading list.');});
 }
 async function preferences(){if(!needUser())return;if(!facets.length)facets=(await api.facets()).genres||[];const selected=personal.records?.find(r=>r.kind==='preferences')?.value?.genres||[];
  showDialog('Your discovery genres',`<form><p class="hub-help">Choose up to twelve genres. Recommendations use genre matches, never external AI analysis of manuscripts.</p><fieldset class="hub-genre-choices"><legend>Favorite genres</legend>${[...new Set([...(facets.length?facets.map(g=>g.id):matchingGenreKeys('')),...selected])].map(g=>`<label><input type="checkbox" name="genres" value="${esc(g)}" ${selected.includes(g)?'checked':''}>${esc(genreLabel(g))}</label>`).join('')}</fieldset><button type="submit" class="hub-primary">Save genres</button></form>`,async data=>{const genres=data.getAll('genres');if(genres.length>12)throw Error('Choose up to twelve genres.');await api.state(user.id,'preferences','discovery',{genres},true);personal=await api.state(user.id);await render();});
 }
 async function changeShelf(id,value){
  state.update('shelves',id,value||'removed');
  let syncError='';
  try{if(!await opened.flush())syncError='Saved on this device. Cloud sync will retry when you reconnect.';}catch(error){syncError=error.message||'Saved on this device. Cloud sync will retry when you reconnect.';}
  await render();if(syncError)notice(syncError,true);
 }
 root.addEventListener('change',event=>{const select=event.target.closest('[data-shelf-select]');if(!select||!active||!user)return;select.disabled=true;void changeShelf(select.dataset.shelfSelect,select.value).catch(error=>notice(error.message,true)).finally(()=>{select.disabled=false;});});
 root.addEventListener('click',event=>{if(!active)return;const button=event.target.closest('button,a');if(!button)return;const d=button.dataset;
  const run=async()=>{
   if(d.view){event.preventDefault();route({view:d.view,shelf:d.targetShelf});}
   else if(d.genreLink){event.preventDefault();route({view:'browse',genres:[d.genreLink]});}
   else if(d.see){event.preventDefault();route({view:'browse',...JSON.parse(d.see)});}
   else if(d.listLink){event.preventDefault();route({view:'collection',list:d.listLink});}
   else if(d.add){event.preventDefault();await addToList(d.add);}
   else if(d.removeLibrary){if(!needUser())return;button.disabled=true;await changeShelf(d.removeLibrary,'removed');}
   else if(d.remove){await api.collection('remove',d.list,{bookId:d.remove});await render();}
   else if(d.shelfView){route({view:'mine',shelf:d.shelfView});}
   else if('customLists'in d){route({view:'collections'});}
   else if('publicLists'in d){route({view:'lists'});}
   else if('createList'in d){createList();}
   else if(d.editList){await editList(d.editList);}
   else if('preferences'in d){await preferences();}
   else if('filters'in d){await filterDialog();}
   else if('reset'in d){route({view:current().searchParams.get('view')==='mine'?'mine':'browse',shelf:filters().shelf});}
   else if(d.clear){const f=filters();f[d.clear]=Array.isArray(f[d.clear])?f[d.clear].filter(v=>v!==d.value):'';route({...Object.fromEntries(current().searchParams),...f,offset:0});}
   else if('page'in d){route({...Object.fromEntries(current().searchParams),view:current().searchParams.get('view')||'browse',offset:d.page});}
   else if(d.layout){route({...Object.fromEntries(current().searchParams),layout:d.layout,offset:0});}
   else if('retry'in d){await render();}
   else if('shareList'in d){try{await navigator.clipboard.writeText(location.href);notice('Reading list link copied.');}catch{showDialog('Share this reading list',`<label>Public link<input readonly value="${esc(location.href)}"></label>`,()=>{});}}
  };
  if(pending&&['save','remove','removeLibrary'].some(k=>k in d))return;
  if('save'in d||'remove'in d||'removeLibrary'in d)pending=true;
  void run().catch(error=>notice(error.message,true)).finally(()=>{pending=false;button.disabled=false;});
 });
 dialog.addEventListener('click',event=>{const id=event.target.closest('[data-delete-list]')?.dataset.deleteList;if(id){showDialog('Delete this list?','<form><p>This removes the list and its saved membership. Books and reading progress will stay intact.</p><button type="submit" class="hub-primary">Delete list</button></form>',async()=>{await api.collection('delete',id);route({view:'collections'});});}});
 document.getElementById('hubDialogClose').addEventListener('click',()=>dialog.close());
 window.addEventListener('popstate',()=>void render());
 let scrollTimer;window.addEventListener('scroll',()=>{if(scrollTimer)return;scrollTimer=setTimeout(()=>{scrollTimer=null;history.replaceState({...history.state,libraryScroll:scrollY},'',location.href);},200);},{passive:true});
 let lastSpotlightDay=spotlightDay();
 function refreshSpotlights(){if(active&&!document.hidden&&current().searchParams.get('view')==='spotlights'&&spotlightDay()!==lastSpotlightDay){lastSpotlightDay=spotlightDay();void render();}}
 const spotlightTimer=setInterval(refreshSpotlights,1000);
 document.addEventListener('visibilitychange',refreshSpotlights);window.addEventListener('focus',refreshSpotlights);
 void render();return{render,route,stop(){document.getElementById('librarySearchButton')?.removeEventListener('click',searchDialog);clearInterval(spotlightTimer);document.removeEventListener('visibilitychange',refreshSpotlights);window.removeEventListener('focus',refreshSpotlights);active=false;epoch++;books.clear();root.replaceChildren();dialog.close();dialogBody.replaceChildren();}};
}
