import {fetchSharedExcerpt} from "/core/publishing/excerpt-reader.js?v=2";
import {excerptWatermark} from "/core/publishing/excerpt-watermark.js";
import {excerptPages} from "/core/publishing/excerpts.js";
let generation=0;
const el=id=>document.getElementById(id);
function tokenFromLocation(){return window.location.hash.slice(1)||window.location.pathname.match(/^\/shared-section\/([a-f0-9]{48})\/?$/)?.[1]||'';}
function reset(){
 generation++;
 el('section-content').hidden=true;
 el('section-text').replaceChildren();
 el('section-unavailable').hidden=true;
 el('section-status').hidden=true;
 el('section-notice-continue').disabled=false;
 el('section-notice-author').textContent='the author';
 const valid=/^[a-f0-9]{48}$/.test(tokenFromLocation());
 el('section-copyright-notice').hidden=!valid;
 el('section-unavailable').hidden=valid;
}
async function read(){
 const version=++generation,button=el('section-notice-continue');
 button.disabled=true;el('section-status').textContent='Loading section…';el('section-status').hidden=false;
 try{
  const section=await fetchSharedExcerpt(tokenFromLocation());
  if(version!==generation)return;
  if(!section)throw Error('Section unavailable.');
  el('section-title').textContent=section.title;
  el('section-author').textContent=section.author?'by '+section.author:'';
  el('section-author').hidden=!section.author;
  el('section-meta').textContent=section.wordCount.toLocaleString()+' words · '+Math.max(1,Math.ceil(section.wordCount/220))+' min read';
  el('section-text').replaceChildren(...excerptPages(section.excerpt).map((text,index)=>{const page=document.createElement('div');page.dataset.readingPage='';page.hidden=index!==0;page.textContent=text;return page;}));
  el('section-text').style.setProperty('--excerpt-watermark',excerptWatermark(section.author));
  document.title=section.title+' — Alysum';
  document.dispatchEvent(new Event('alysum:excerpt-ready'));
 }catch(error){if(version===generation){el('section-copyright-notice').hidden=true;el('section-unavailable').hidden=false;el('section-status').textContent=error.message;}}
 finally{if(version===generation){button.disabled=false;el('section-status').hidden=el('section-unavailable').hidden;}}
}
el('section-notice-continue').addEventListener('click',read);
el('section-retry').addEventListener('click',reset);
window.addEventListener('hashchange',reset);
window.addEventListener('pageshow',event=>{if(event.persisted)reset();});
window.addEventListener('pagehide',reset);
reset();
