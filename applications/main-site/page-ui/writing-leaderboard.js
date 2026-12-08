import {supabase} from "/core/authentication/client.js";
const byId=id=>document.getElementById(id);
const opt=byId("lb-opt"), status=byId("lb-status"), prefStatus=byId("lb-pref-status"), list=byId("lb-list"), personal=byId("lb-personal");
let period="week", request=0, session=null, participating=false, saving=false;
const fmt=new Intl.NumberFormat();
function safeAvatar(value){try{const u=new URL(value);return u.protocol==="https:"?u.href:null}catch{return null}}
function render(rows){
 list.replaceChildren(); personal.hidden=true;
 for(const row of rows){
  if(row.is_me){personal.hidden=false;personal.textContent="Your rank: #"+row.place+" · "+fmt.format(row.score)+(period==="streak"?" days":" words");}
  if(Number(row.place)>100)continue;
  const li=document.createElement("li");li.className="lb-row"+(row.is_me?" lb-me":"");
  const rank=document.createElement("span");rank.className="lb-rank";rank.textContent="#"+row.place;
  const avatar=document.createElement("span");avatar.className="lb-avatar";avatar.textContent=(row.display_name||"W").slice(0,1).toUpperCase();
  const url=safeAvatar(row.avatar_url);if(url){const img=document.createElement("img");img.alt="";img.loading="lazy";img.referrerPolicy="no-referrer";img.src=url;img.addEventListener("error",()=>img.remove());avatar.append(img);}
  const name=document.createElement("span");name.className="lb-name";name.textContent=row.display_name+(row.is_me?" (you)":"");
  const score=document.createElement("strong");score.textContent=fmt.format(row.score)+(period==="streak"?" d":"");
  li.append(rank,avatar,name,score);list.append(li);
 }
 status.textContent=rows.length?"":"No ranked writers yet. Join and start writing!";
 if(participating&&personal.hidden){personal.hidden=false;personal.textContent="No recorded score for this period yet.";}
}
async function load(){
 const token=++request;list.replaceChildren();personal.hidden=true;status.textContent="Loading rankings…";
 if(!session){status.textContent="Sign in to view writing rankings.";return;}
 try{const {data,error}=await supabase.rpc("writing_leaderboard",{p_period:period});if(token!==request)return;if(error)throw error;render(data||[]);}
 catch(e){if(token===request)status.textContent="Rankings are temporarily unavailable. Please try again later.";}
}
document.querySelectorAll("[data-period]").forEach(btn=>btn.addEventListener("click",()=>{
 period=btn.dataset.period;document.querySelectorAll("[data-period]").forEach(b=>b.setAttribute("aria-pressed",String(b===btn)));
 byId("lb-explanation").textContent=period==="streak"?"Consecutive days with recorded writing (up to 600). An unfinished today does not break a streak.":"Net words recorded, minus deletions. Calendar periods use UTC date labels; weeks begin Sunday.";
 void load();
}));
byId("lb-refresh").addEventListener("click",load);
opt.addEventListener("change",async()=>{
 if(!session||saving)return; saving=true;opt.disabled=true;
 try{const {data,error}=await supabase.rpc("writing_leaderboard_preference",{p_enabled:opt.checked});if(error)throw error;participating=!!data;opt.checked=participating;prefStatus.textContent=participating?"You’re participating.":"Your rankings are hidden.";await load();}
 catch{opt.checked=participating;prefStatus.textContent="Could not save your preference. Try again.";}
 finally{saving=false;opt.disabled=false;}
});
async function init(){
 try{const {data,error}=await supabase.auth.getSession();if(error)throw error;session=data.session;
 if(!session){status.textContent="Sign in to view writing rankings.";const a=document.createElement("a");a.href="/login";a.textContent=" Sign in";status.append(a);return;}
 const pref=await supabase.rpc("writing_leaderboard_preference");if(pref.error){prefStatus.textContent="Participation is not available yet.";await load();return;}
 participating=!!pref.data;opt.checked=participating;opt.disabled=false;await load();
 }catch{status.textContent="Could not connect. Try refreshing.";}
}
void init();