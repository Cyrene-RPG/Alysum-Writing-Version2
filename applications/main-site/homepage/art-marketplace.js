import { supabase } from "/core/authentication/client.js";
import { loadPublicGallery } from "/core/artist/shop.js";
import { publicGalleryUrl, publicArtistUrl } from "/core/artist/public-profile.js";
async function initGalleryShell(){
 const {initWorkspaceShell}=await import("/js/studio/shell.js?v=13");
 const {resolveStudioSession}=await import("/core/desktop/studio-session.js");
 const {loadWorkspaceProfile,peekWorkspaceProfile}=await import("/core/account/workspace-profile.js");
 const opts={lead:"The ",accent:"Art Gallery",subtitle:"Discover Alysum artists."};
 initWorkspaceShell(opts);
 const session=await resolveStudioSession(supabase);
 const guest=session.mode==="none";
 const {getUiMode}=await import("/core/account/mode.js");
 const mode=getUiMode();
 if(!guest && mode==="artist"){document.querySelector("#writerLibraryNav .wd-nav").innerHTML=`<a href="/artist">My characters</a><a href="/artist-gallery">My art</a><a href="/artist-draw">Draw</a><a href="/art-marketplace" class="is-active" aria-current="page">Gallery</a>`;}
 else if(!guest && mode==="library"){const {readerNavHtml}=await import("/applications/reader/page-ui/chrome.js");document.getElementById("writerLibraryNav").innerHTML=readerNavHtml("art");}
 document.getElementById("artGuestLogin").hidden=!guest;
 for(const el of document.querySelectorAll("#welcomePfpDropdown [data-logout-btn],#welcomePfpDropdown a[href='/overview'],#welcomePfpDropdown a[href='/settings']"))el.hidden=guest;
 if(!guest){const p=peekWorkspaceProfile(session);initWorkspaceShell({...opts,name:p.name,imageUrl:p.imageUrl});const loaded=await loadWorkspaceProfile(supabase,session); let avatar=loaded.imageUrl||p.imageUrl; let name=loaded.name||p.name; if(session.mode==="cloud"){const {data,error}=await supabase.from("users").select("display_name,username,profile_image_url").eq("id",session.user.id).maybeSingle();if(!error&&data){avatar=data.profile_image_url||"";name=data.display_name||data.username||name;}} initWorkspaceShell({...opts,name,imageUrl:avatar});}
}
const results = document.getElementById("artResults"), status = document.getElementById("artStatus"), search = document.getElementById("artSearch"), filters = document.getElementById("artFilters");
let entries = [], kind = new URLSearchParams(location.search).get("kind") || "all";
const preview = !search;
if(!preview) void initGalleryShell().catch(e=>console.warn("Gallery shell",e));
const browseView=new URLSearchParams(location.search).get("view")==="browse" || kind!=="all";
if(browseView){document.getElementById("artDiscover")?.removeAttribute("aria-current");document.getElementById("artBrowse")?.setAttribute("aria-current","page");}
document.getElementById("hubSearch")?.addEventListener("submit",e=>{e.preventDefault();render();});
if (!["all","commission","buy","adopt","artist"].includes(kind)) kind="all";
function render() {
    const heading=document.getElementById("artBrowseTitle"); if(heading) heading.textContent=({all:"Browse gallery",commission:"Commissions",buy:"Artwork for sale",adopt:"Adoptables",artist:"Artists"})[kind];
    const term = (search?.value || "").trim().toLowerCase();
    let rows = entries.filter(x => (kind === "all" || x.kind === kind) && [x.title,x.artist,x.summary].join(" ").toLowerCase().includes(term));
    if (preview) rows = rows.filter(x=>x.kind!=="artist").sort((a,b)=>Number(Boolean(b.image))-Number(Boolean(a.image))).slice(0,12);
    const spotlight=document.getElementById("artSpotlight");
    if(spotlight){spotlight.replaceChildren();const item=!browseView && kind==="all" && !term && rows.find(x=>x.image);if(item){try{const url=new URL(item.image);if(url.protocol==="https:"){const feature=document.createElement("section");feature.className="hub-feature";const cover=document.createElement("a");cover.className="hub-cover hub-feature-cover";cover.href=item.href;const img=document.createElement("img");img.src=url.href;img.alt=item.title;cover.append(img);const info=document.createElement("div");const eyebrow=document.createElement("p");eyebrow.className="hub-eyebrow";eyebrow.textContent="Artist spotlight";const title=document.createElement("h2");title.textContent=item.title;const artist=document.createElement("p");artist.className="hub-feature-author";artist.textContent=item.artist;const summary=document.createElement("p");summary.className="hub-feature-summary";summary.textContent=item.summary||"";const link=document.createElement("a");link.className="hub-feature-cta";link.href=item.href;link.textContent="Explore artwork →";info.append(eyebrow,title,artist,summary,link);feature.append(cover,info);spotlight.append(feature);}}catch{}}}
    if (!preview) results.replaceChildren();
    else for (const shelf of results.querySelectorAll("[data-art-shelf]")) shelf.replaceChildren();
    for (const row of rows) {
        const card = document.createElement("a"); card.className = preview ? "fcard" : "hub-book"; if(!preview) card.style.textDecoration="none"; card.href = row.href; 
        const body = document.createElement("div"); body.className = preview ? "body" : "hub-book-info";
        if (row.image) { try { const url = new URL(row.image); if (url.protocol === "https:") { const img = document.createElement("img"); img.src = url.href; img.alt = row.title; img.loading = "lazy"; img.referrerPolicy = "no-referrer"; img.style.cssText = "width:100%;aspect-ratio:4/3;object-fit:contain"; if(preview) card.append(img); else { const cover=document.createElement("div");cover.className="hub-cover";cover.append(img);card.append(cover); } } } catch {} }
        if(!preview && !card.firstChild){const cover=document.createElement("div");cover.className="hub-cover";const label=document.createElement("span");label.textContent=row.title;cover.append(label);card.append(cover);}
        const title = document.createElement("h3"); title.textContent = row.title;
        const detail = document.createElement("p"); if(!preview) detail.className="hub-author"; detail.textContent = [row.artist,row.price,row.kind==="commission"?"Commissions":row.kind==="adopt"?"Adoptable":row.kind==="buy"?"For sale":"Artist"].filter(Boolean).join(" · ");
        body.append(title,detail); card.append(body); (preview ? results.querySelector(`[data-art-shelf="${row.kind}"]`) : results)?.append(card);
    }
    if (preview) { for(const shelf of results.querySelectorAll("[data-art-shelf]")) { if(!shelf.children.length) { const note=document.createElement("p");note.className="art-empty";note.textContent="No listings available to display yet.";shelf.append(note); } } status.textContent=""; } else status.textContent = rows.length ? rows.length + " results" : "No matching public listings.";
}
search?.addEventListener("input", render);
filters?.addEventListener("click", event => { const button = event.target.closest("button[data-kind]"); if (!button) return; kind = button.dataset.kind; for (const b of filters.querySelectorAll("button")) { b.classList.toggle("on",b===button); b.setAttribute("aria-pressed",String(b===button)); } render(); });
for(const b of filters?.querySelectorAll("button") || []) {b.classList.toggle("on",b.dataset.kind===kind);b.setAttribute("aria-pressed",String(b.dataset.kind===kind));}
document.getElementById("artPrev")?.addEventListener("click",()=>results.scrollBy({left:-400,behavior:"smooth"}));
document.getElementById("artNext")?.addEventListener("click",()=>results.scrollBy({left:400,behavior:"smooth"}));
async function boot() {
    const [commissions,characters,artworks] = await Promise.all([
        supabase.from("users").select("id").eq("commission_open",true),
        supabase.from("artist_characters").select("owner_id").eq("visibility","public").in("offer_kind",["buy","adopt"]).neq("offer_status","closed"),
        supabase.from("artist_artworks").select("owner_id").eq("visibility","public").eq("offer_kind","buy").neq("offer_status","closed").in("protection_declared",["glaze","nightshade","both"])
    ]);
    if ([commissions,characters,artworks].every(r=>r.error)) throw commissions.error;
    const ids = [...new Set([...(commissions.data||[]).map(x=>x.id),...(characters.data||[]).map(x=>x.owner_id),...(artworks.data||[]).map(x=>x.owner_id)])];
    for (let i=0;i<ids.length;i+=20) {
        const {data,error} = await supabase.from("users").select("id,username,display_name").in("id",ids.slice(i,i+20)); if(error) { console.warn("Art directory profiles",error); continue; }
        const galleries = (await Promise.allSettled((data||[]).filter(u=>u.username).map(async u=>({u,g:await loadPublicGallery(supabase,u)})))).filter(r=>r.status==="fulfilled").map(r=>r.value);
        for (const {u,g} of galleries) {
            const artist=u.display_name||u.username, href=publicGalleryUrl(u.username);
            if (!g.commission && !g.buy.length && !g.adopt.length) continue;
            entries.push({kind:"artist",title:artist,artist:"@"+u.username,href:publicArtistUrl(u.username)});
            if(g.commission) entries.push({kind:"commission",title:"Commissions — "+artist,artist,summary:g.commission.accepting?g.commission.summary:"Slots full",price:g.commission.prices,href});
            for(const item of [...g.buy,...g.adopt]) entries.push({kind:item.type,title:item.title,artist,summary:item.summary,price:item.priceLabel,image:item.imageUrl,href:item.href || href});
        }
    }
    render();
}
boot().catch(error=>{console.warn("Art directory",error);render();status.textContent="Public listings are temporarily unavailable.";});
