import {supabase} from "/core/authentication/client.js";
import {fillWelcomeBar} from "/js/welcome-bar.js?v=3";
import {mountAccountModeToggle} from "@alysum/account/mode-toggle.js";
const byId=id=>document.getElementById(id);
const opt=byId("lb-opt"), status=byId("lb-status"), prefStatus=byId("lb-pref-status"), list=byId("lb-list"), personal=byId("lb-personal");
let period="week", request=0, session=null, participating=false, saving=false;
const fmt=new Intl.NumberFormat();
const podium=byId("lb-podium");
function avatarFor(row){const a=document.createElement("span");a.className="lb-avatar";a.textContent=(row?.display_name||"").slice(0,1).toUpperCase();const url=safeAvatar(row?.avatar_url);if(url){const img=document.createElement("img");img.alt="";img.loading="lazy";img.referrerPolicy="no-referrer";img.src=url;img.addEventListener("error",()=>img.remove());a.append(img);}return a;}
function renderPodium(rows){const featured=new Set();podium.replaceChildren();for(const place of [2,1,3]){const row=rows.find(r=>Number(r.place)===place && Number(r.score)>0);if(row)featured.add(row);const card=document.createElement("div");card.className="lb-podium-place lb-place-"+place+(row?"":" lb-vacant");const medal=document.createElement("span");medal.className="lb-medal";medal.textContent=place===1?"♛":place===2?"Ⅱ":"Ⅲ";const avatar=avatarFor(row);if(!row)avatar.textContent="—";const name=document.createElement("strong");name.textContent=row?row.display_name:"Open spot";const score=document.createElement("span");score.className="lb-podium-score";score.textContent=row?fmt.format(row.score)+(period==="streak"?" days":" words"):"Not ranked";const base=document.createElement("div");base.className="lb-podium-base";base.textContent="#"+place;card.append(medal,avatar,name,score,base);podium.append(card);}return featured;}
function safeAvatar(value){try{const u=new URL(value);return u.protocol==="https:"?u.href:null}catch{return null}}
function render(rows){
 list.replaceChildren(); personal.hidden=true; const featured=renderPodium(rows);
 for(const row of rows){
  if(row.is_me){personal.hidden=false;personal.textContent="Your rank: #"+row.place+" · "+fmt.format(row.score)+(period==="streak"?" days":" words");}
  if(featured.has(row))continue;
  const li=document.createElement("li");li.className="lb-row"+(row.is_me?" lb-me":"");li.dataset.rank=String(row.place);
  const rank=document.createElement("span");rank.className="lb-rank";rank.textContent="#"+row.place;
  const avatar=document.createElement("span");avatar.className="lb-avatar";avatar.textContent=(row.display_name||"W").slice(0,1).toUpperCase();
  const url=safeAvatar(row.avatar_url);if(url){const img=document.createElement("img");img.alt="";img.loading="lazy";img.referrerPolicy="no-referrer";img.src=url;img.addEventListener("error",()=>img.remove());avatar.append(img);}
  const name=document.createElement("span");name.className="lb-name";name.textContent=row.display_name+(row.is_me?" (you)":"");
  const score=document.createElement("strong");score.textContent=fmt.format(row.score)+(period==="streak"?" d":"");
  li.append(rank,avatar,name,score);list.append(li);
 }
 status.textContent=rows.some(r=>Number(r.score)>0)?"":"The podium is open. Be the first to claim a spot.";
 if(!list.children.length){const empty=document.createElement("li");empty.className="lb-empty";empty.textContent=rows.length?"No other writers ranked yet.":"No rankings for this period yet.";list.append(empty);}
 if(participating&&personal.hidden){personal.hidden=false;personal.textContent="No recorded score for this period yet.";}
}
async function load(){
 const token=++request;list.replaceChildren();renderPodium([]);personal.hidden=true;status.textContent="Loading rankings…";
 if(!session){status.textContent="Sign in to view writing rankings.";return;}
 try{const rows=[];for(let offset=0;;offset+=100){const {data,error}=await supabase.rpc("writing_leaderboard",{p_period:period}).range(offset,offset+99);if(token!==request)return;if(error)throw error;rows.push(...(data||[]));if(!data||data.length<100)break;}render(rows);}
 catch(e){if(token===request)status.textContent="Rankings are temporarily unavailable. Please try again later.";}
}
document.querySelectorAll("[data-period]").forEach(btn=>btn.addEventListener("click",()=>{
 period=btn.dataset.period;byId("lb-period-label").textContent=({day:"Today",week:"This week",month:"This month",all:"All time",streak:"Writing streaks"})[period];document.querySelectorAll("[data-period]").forEach(b=>b.setAttribute("aria-pressed",String(b===btn)));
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
 if(session?.user?.id){
  void mountAccountModeToggle({supabase,userId:session.user.id,side:"studio"}).catch(console.error);
  void supabase.from("users").select("display_name,username,profile_image_url").eq("id",session.user.id).maybeSingle().then(({data:profile})=>{if(profile){fillWelcomeBar(profile);const title=byId("welcomeTitle");if(title){const name=document.createElement("span");name.className="wd-name";name.textContent="Leaderboards";title.replaceChildren("Writing ",name);}}}).catch(()=>{});
 }
 if(!session){renderPodium([]);status.textContent="Sign in to view writing rankings.";const a=document.createElement("a");a.href="/login";a.textContent=" Sign in";status.append(a);return;}
 const pref=await supabase.rpc("writing_leaderboard_preference");if(pref.error){prefStatus.textContent="Participation is not available yet.";await load();return;}
 participating=!!pref.data;opt.checked=participating;prefStatus.textContent=participating?"You’re participating.":"Your rankings are hidden.";opt.disabled=false;await load();
 }catch{status.textContent="Could not connect. Try refreshing.";}
}
void init();