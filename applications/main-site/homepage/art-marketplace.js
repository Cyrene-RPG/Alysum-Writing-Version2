import { supabase } from "/core/authentication/client.js";
import { loadPublicGallery } from "/core/artist/shop.js";
import { publicGalleryUrl, publicArtistUrl } from "/core/artist/public-profile.js";
const results = document.getElementById("artResults"), status = document.getElementById("artStatus"), search = document.getElementById("artSearch"), filters = document.getElementById("artFilters");
let entries = [], kind = new URLSearchParams(location.search).get("kind") || "all";
const preview = !search;
if (!["all","commission","buy","adopt","artist"].includes(kind)) kind="all";
function render() {
    const term = (search?.value || "").trim().toLowerCase();
    let rows = entries.filter(x => (kind === "all" || x.kind === kind) && [x.title,x.artist,x.summary].join(" ").toLowerCase().includes(term));
    if (preview) rows = rows.filter(x=>x.kind!=="artist").sort((a,b)=>Number(Boolean(b.image))-Number(Boolean(a.image))).slice(0,12);
    results.replaceChildren();
    for (const row of rows) {
        const card = document.createElement("a"); card.className = "fcard"; card.href = row.href; if(preview) card.style.cssText="flex:0 0 190px;scroll-snap-align:start;min-width:0";
        const body = document.createElement("div"); body.className = "body";
        if (row.image) { try { const url = new URL(row.image); if (url.protocol === "https:") { const img = document.createElement("img"); img.src = url.href; img.alt = row.title; img.loading = "lazy"; img.referrerPolicy = "no-referrer"; img.style.cssText = "width:100%;aspect-ratio:4/3;object-fit:contain"; card.append(img); } } catch {} }
        const title = document.createElement("h3"); title.textContent = row.title;
        const detail = document.createElement("p"); detail.textContent = [row.artist,row.price,row.kind==="commission"?"Commissions":row.kind==="adopt"?"Adoptable":row.kind==="buy"?"For sale":"Artist"].filter(Boolean).join(" · ");
        body.append(title,detail); card.append(body); results.append(card);
    }
    status.textContent = rows.length ? rows.length + " results" : "No matching public listings.";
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
        const {data,error} = await supabase.from("users").select("id,username,display_name").in("id",ids.slice(i,i+20)); if(error) throw error;
        const galleries = await Promise.all((data||[]).filter(u=>u.username).map(async u=>({u,g:await loadPublicGallery(supabase,u)})));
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
boot().catch(()=>{entries=[];results.replaceChildren();status.textContent="Public listings could not be loaded. Please try again later.";});
