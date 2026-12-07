import {mountLibraryHub} from './hub.js?v=catalog25';
import {filterHubBooks,normalizeHubBook} from '/core/library/hub.js';
import {createReadingState} from '/core/library/reading-state.js';
const titles=['The Glass Harbor','A Court of Quiet Stars','Letters from the Last City','The Orchard at Midnight','Where the Wolves Remember','A Little More Thunder','The Clockmaker’s Daughter','Saltwater Promises','The Hollow House','When Summer Comes Back','Between Two Kingdoms','The Night Train Home','The Last Lightkeeper','The Art of Almost','A Thousand Small Endings','An Unlikely Alliance','Beyond the Blue Door','The Sparrow’s Promise','The Unfinished Map','We Were Fire'];
const genres=['fantasy','romance','scifi','horror','mystery'];
const books=titles.map((title,i)=>normalizeHubBook({id:'sample-'+i,ownerId:'author-'+i,title,author:['Mara Voss','Eli Rowan','C. L. Rivers','Aster Vale'][i%4],summary:['A city built on glass. A secret beneath the tide. One apprentice with everything to lose.','Two strangers, an impossible promise, and the long road back to each other.','The stars have gone quiet. The crew of a forgotten ship knows why.','Something is waiting at the edge of town, and it remembers every name.'][i%4],genres:[genres[i%5],...(i===0?['cozy-fantasy']:[])],warnings:i%4===3?['Major Character Death']:i%4===2?['Graphic Violence']:[],tags:[i%2?'slow burn':'found family'],status:i%3?'in_progress':'complete',chapters:12+i,words:12000+i*4300,paid:i===7,rating:i%4?'general':'mature',format:'novel',publishedAt:new Date(Date.now()-i*86400000).toISOString(),lastReleaseAt:i%2?new Date().toISOString():null,readers:i*8,weeklyReaders:i*2,coverCrop:{x:0.1,y:0.05,w:0.8,h:0.9},coverUrl:'/applications/library/design/hub-covers/cover-'+(i%4)+'.svg'}));
// Sample covers and descriptions from the library design reference.
const showcase=[
 ['endless','Endless','StrangaStrigo','What might happen if someone decides to make a real effort to befriend an entity that was never meant to be understood?',['Adventure','Body Horror','Friendship','Found Family']],
 ['dreamcore','DreamCore/3','Uehara','I already published the semiconductor one. go check it out or whatever.',['Adventure','Sci-Fi','Mystery']],
 ['wolves','Wolves of Last Rites','wander_the_dark','James Bucky Barnes is no longer the Winter Soldier. Now, pardoned as an average civilian, he’s expected to leave behind the world of chaos…',['Supernatural','Marvel Cinematic Universe','Romance','Slow Burn']],
 ['tree','The Golden Tree'],['sea','Moonlit Tide'],['serpent','The Flowering Serpent']
].map(([id,title,author,summary,tags],i)=>normalizeHubBook({
 id,title,author,summary,tags,status:i?'in_progress':'complete',chapters:i===2?2:10,
 words:i===2?13897:3408,rating:i===2?'Explicit':'Teen',
 publishedAt:new Date(Date.now()+6000-i*1000).toISOString(),
 coverUrl:'/applications/library/design/hub-covers/'+id+'.webp'
}));
books.unshift(...showcase);
const state=createReadingState({scope:'user:demo',storage:null});state.hydrate('read-position',{'sample-0':{chapterId:'one',progress:37}});state.hydrate('shelves',{...Object.fromEntries(showcase.map(b=>[b.id,'reading'])),'sample-0':'reading','sample-4':'want','sample-7':'finished'});
const lists=[{id:'demo-favorites',title:'Favorites',public:false,mine:true,ownerName:'You',count:3,bookIds:['wolves','serpent','dreamcore']},{id:'demo-public',title:'Stories for a stormy evening',description:'Atmospheric mysteries, old houses, and a little magic.',public:true,mine:false,ownerName:'Sample Reader',count:3,bookIds:['sample-3','sample-8','sample-13']},{id:'demo-private',title:'My weekend reads',description:'A shelf just for me.',public:false,mine:true,ownerName:'You',count:2,bookIds:['sample-2','sample-4']}];
let prefs=[];
const failDiscovery=new URLSearchParams(location.search).has('failDiscovery');
let failedCatalogOnce=false;
const api={available:true,async catalog(){if(new URLSearchParams(location.search).has('failCatalog')&&!failedCatalogOnce){failedCatalogOnce=true;throw new TypeError('Failed to fetch');}return books;},async query(filters={},offset=0,limit=24){if(failDiscovery&&filters.sort==='updated')throw Error('Simulated discovery timeout');let result=filterHubBooks(books,filters);if(filters.shelf){const saved=state.read('shelves');result=result.filter(b=>filters.shelf==='subscriptions'?['sample-2','sample-5'].includes(b.id):filters.shelf==='reading'?(saved[b.id]==='reading'||state.read('read-position')[b.id]&&!['want','finished','dnf','removed'].includes(saved[b.id])):saved[b.id]===filters.shelf);}if(filters.sort==='updated')result=result.filter(b=>b.lastReleaseAt);result.sort((a,b)=>filters.sort==='az'?a.title.localeCompare(b.title):filters.sort==='popular'?b.readers-a.readers:filters.sort==='trending'?b.weeklyReaders-a.weeklyReaders:filters.sort==='gems'?a.readers-b.readers:Date.parse(b.publishedAt)-Date.parse(a.publishedAt));return{items:result.slice(offset,offset+limit),total:result.length,hasMore:result.length>offset+limit};},async facets(){if(failDiscovery)throw Error('Simulated facets timeout');return{genres:genres.map(id=>({id,count:4}))};},async state(){return{records:[{kind:'preferences',bookId:'discovery',value:{genres:prefs}}]};},async collection(action,id,payload={}){
 if(action==='mine')return lists.filter(l=>l.mine);if(action==='public')return lists.filter(l=>l.public);
 if(action==='create'){const l={id:'demo-'+lists.length,title:payload.title,description:payload.description,public:false,mine:true,ownerName:'You',bookIds:[],count:0};lists.push(l);return l;}
 const list=lists.find(l=>l.id===id);if(!list)throw Error('This sample list is unavailable.');
 if(action==='get')return{...list,is_public:list.public,books:list.bookIds.map(id=>books.find(b=>b.id===id)).filter(Boolean)};
 if(action==='update'){Object.assign(list,payload);return{saved:true};}if(action==='delete'){lists.splice(lists.indexOf(list),1);return{deleted:true};}
 if(action==='add'&&!list.bookIds.includes(payload.bookId))list.bookIds.push(payload.bookId);if(action==='remove')list.bookIds=list.bookIds.filter(b=>b!==payload.bookId);list.count=list.bookIds.length;return{saved:true};
}};
const oldState=api.state;api.state=async(user,kind,book,value,write)=>{if(write){prefs=value.genres;return{saved:true};}return oldState();};
mountLibraryHub(document.getElementById('hubMain'),{api,opened:{state,session:new URLSearchParams(location.search).has('guest')?{mode:'none',user:null}:{mode:'cloud',user:{id:'demo'}},snapshot:{records:[]},cloudAvailable:true,flush:async()=>true},preview:true});
