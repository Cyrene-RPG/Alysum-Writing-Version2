import { supabase } from "/core/authentication/client.js";
const invite = "https://discord.gg/ue7uSCWU9w";
const field = "community_banner_dismissed_month";
const month = () => { const d = new Date(); return d.getFullYear()+"-"+String(d.getMonth()+1).padStart(2,"0"); };
let user = null, banner, started = false, generation = 0;
const key = () => "alysum.community."+ (user?.id || "guest");
function stored(){try{return localStorage.getItem(key());}catch{return null;}}
function link(){const a=document.createElement("a");a.href=invite;a.target="_blank";a.rel="noopener noreferrer";a.textContent="Join our Discord";return a;}
function menu(){const panel=document.getElementById("welcomePfpDropdown");if(!panel||panel.querySelector("[data-community-link]"))return;const a=link();a.textContent="Discord community ↗";a.dataset.communityLink="";a.setAttribute("role","menuitem");a.addEventListener("click",()=>{panel.hidden=true;document.getElementById("welcomePfpBtn")?.setAttribute("aria-expanded","false");document.getElementById("welcomePfpMenu")?.classList.remove("is-open");});panel.insertBefore(a,panel.querySelector("[data-logout-btn]"));}
function paint(){menu();if(!banner)return;banner.hidden=stored()===month()||user?.user_metadata?.[field]===month();}
async function refresh(){const g=++generation;try{const {data}=await supabase.auth.getSession();if(g!==generation)return;user=data?.session?.user||null;paint();if(user){const {data:fresh}=await supabase.auth.getUser();if(g===generation&&fresh?.user?.id===user?.id){user=fresh.user;paint();}}}catch{if(g===generation)paint();}}
export function mountCommunityBanner(){
 menu();
 if(started)return;
 const path=location.pathname.replace(/\.html$/,"").replace(/\/$/,"");
 if(!["/studio","/reader","/reader/home","/reader/discover","/reader/shelf","/library","/art-marketplace","/artist","/artist-gallery","/updates","/reader/updates","/word-wars-lobby","/"].includes(path))return;
 const nav=document.querySelector(".reader-nav-slot:not([hidden]), .wd-nav-wrap, .reader-icon-nav");
 if(!nav)return;
 started=true;
 const style=document.createElement("style");style.textContent=`
 .community-banner{box-sizing:border-box;display:grid;grid-template-columns:40px minmax(0,1fr) auto 32px;align-items:center;gap:12px;margin:12px auto 18px;width:calc(100% - 32px);max-width:1120px;padding:14px 16px;border:1px solid #7565a455;border-radius:14px;background:#28233c;color:#fff;font:inherit;}
 .community-banner[hidden]{display:none!important}.community-banner img{width:36px;height:36px;object-fit:contain}.community-banner strong{display:block;font-size:15px;line-height:1.4}.community-banner p{margin:4px 0 0;color:#d4cce3;font-size:13px;line-height:1.5}.community-banner a{background:#5865f2;color:white!important;text-decoration:none;padding:10px 14px;border-radius:9px;font-size:13px;font-weight:600;text-align:center;white-space:nowrap}.community-banner button{background:transparent;color:#ddd;border:0;cursor:pointer;font-size:24px;min-height:36px;min-width:32px}.community-banner :focus-visible{outline:2px solid #fff;outline-offset:3px}
 @media(max-width:600px){.community-banner{grid-template-columns:32px minmax(0,1fr) 32px;gap:8px;padding:12px}.community-banner img{width:30px;height:30px}.community-banner a{grid-column:1/-1;grid-row:2;white-space:normal}.community-banner button{grid-column:3;grid-row:1;align-self:start}}
 `;document.head.append(style);
 banner=document.createElement("aside");banner.className="community-banner";banner.hidden=true;banner.setAttribute("aria-label","Alysum community");
 const img=document.createElement("img");img.loading="lazy";img.decoding="async";img.src="/applications/main-site/assets/discord-banner.png";img.alt="";
 const copy=document.createElement("div");copy.innerHTML="<strong>Join the Alysum community</strong><p>Connect with writers, readers and artists. Stay updated, share your work and join the conversation.</p>";
 const close=document.createElement("button");close.type="button";close.textContent="×";close.setAttribute("aria-label","Dismiss Discord banner for this month");close.title="Dismiss for this month";
 close.addEventListener("click",async()=>{const value=month();try{localStorage.setItem(key(),value);}catch{}banner.hidden=true;if(user){const id=user.id;try{const {data,error}=await supabase.auth.updateUser({data:{[field]:value}});if(!error&&user?.id===id)user=data.user;}catch{}}});
 banner.append(img,copy,link(),close);nav.after(banner);
 void refresh();supabase.auth.onAuthStateChange(()=>setTimeout(()=>void refresh(),0));window.addEventListener("storage",paint);window.addEventListener("focus",()=>void refresh());document.addEventListener("visibilitychange",()=>{if(!document.hidden)void refresh();});setInterval(paint,60000);
}
