import { searchMuseumArt, downloadMuseumArt, museumImage } from "./book-museum-art.js";
import { listDesignRecovery, saveDesign } from "./book-storage.js";
import { defaults } from "./book-designer-panels.js";
import { interiorStyles, paginate, editionSections } from "./book-interior.js";
import { printSignatures } from "./book-signatures.js";
import { createBookPrintJob } from "./book-print.js";
import { imposeInteriorOnHomeSheet } from "./book-print-home.js";


export function openMuseumBrowser(ctx){
    const browser=document.createElement("dialog");
    browser.className="bd-museum";
    browser.setAttribute("aria-label","Public-domain artwork library");
    browser.innerHTML='<header><div><h2>Artwork library</h2><p>Art Institute of Chicago · Public domain only</p></div><button type="button" data-dismiss>Close</button></header><form><input type="search" aria-label="Search artworks" placeholder="Search paintings, prints, artists…" value="botanical"><button type="submit">Search</button></form><div class="bd-museum-categories"></div><label>Place on <select data-face><option value="front">Front cover</option><option value="back">Back cover</option></select></label><p role="status"></p><div class="bd-museum-grid"></div><button type="button" data-more hidden>More artwork</button><p><a href="https://www.artic.edu/open-access/open-access-images" target="_blank" rel="noopener">Museum open access policy</a></p>';
    document.body.append(browser);browser.showModal();
    const q=browser.querySelector("input"),grid=browser.querySelector(".bd-museum-grid"),feedback=browser.querySelector("[role=status]"),more=browser.querySelector("[data-more]");
    let page=1,controller,query="",loading=false,importing=false;
    browser.querySelector("[data-dismiss]").onclick=()=>{if(!importing)browser.close();};
    browser.addEventListener("cancel",e=>{if(importing)e.preventDefault();});
    browser.addEventListener("close",()=>{controller?.abort();browser.remove();},{once:true});
    for(const term of ["Botanical","Landscape","Woodcut","Engraving","Ocean","Night","Flowers","Architecture","Portrait","Still life"]){
        const b=document.createElement("button");b.type="button";b.textContent=term;b.onclick=()=>{q.value=term;void load(false);};browser.querySelector(".bd-museum-categories").append(b);
    }
    async function load(append){
        if(importing || (append&&loading))return;
        controller?.abort();controller=new AbortController();const token=controller;
        if(!append){page=1;query=q.value.trim();grid.replaceChildren();}else page++;
        if(!query){feedback.textContent="Enter a search term.";return;}
        loading=true;more.hidden=true;feedback.textContent="Searching the museum collection…";
        try{
            const data=await searchMuseumArt(query,page,token.signal);if(token!==controller)return;
            for(const item of data.items){
                const card=document.createElement("article"),img=document.createElement("img"),title=document.createElement("strong"),artist=document.createElement("small"),add=document.createElement("button"),link=document.createElement("a");
                img.src=museumImage(item.image_id);img.loading="lazy";img.alt=item.title||"Museum artwork";title.textContent=item.title||"Untitled";artist.textContent=item.artist_display||item.date_display||"Artist not listed";add.type="button";add.textContent="Add to cover";link.href="https://www.artic.edu/artworks/"+item.id;link.target="_blank";link.rel="noopener";link.textContent="View source";
                card.append(img,title,artist,add,link);grid.append(card);
                add.onclick=async()=>{
                    if(importing||ctx.busy)return;importing=true;add.disabled=true;feedback.textContent="Verifying rights and downloading full-resolution artwork…";
                    try{
                        const {file,credit}=await downloadMuseumArt(item,controller.signal);
                        const before=ctx.d.layers.length;
                        await ctx.importArtwork({dataset:{upload:"layer"}},file,{face:browser.querySelector("[data-face]").value,x:10,y:10,width:80,credit});
                        if(ctx.d.layers.length===before)throw new Error(ctx.error.textContent||"Import failed.");
                        ctx.view="cover";ctx.render();browser.close();
                    }catch(err){feedback.textContent=err.message+" You can also open the museum source, download its image, and upload it manually.";}
                    finally{importing=false;add.disabled=false;}
                };
            }
            feedback.textContent=grid.children.length?grid.children.length+" public-domain artworks":"No public-domain images on this page.";
            more.hidden=!data.more;
        }catch(err){if(err.name!=="AbortError")feedback.textContent=err.message+" Try again or visit the museum directly.";}
        finally{if(token===controller)loading=false;}
    }
    browser.querySelector("form").onsubmit=e=>{e.preventDefault();void load(false);};
    more.onclick=()=>void load(true);void load(false);
}
export async function recoverDesign(ctx) {
    const rows = await listDesignRecovery(ctx.key);
    if(ctx.localBackup) rows.unshift({key:"Device copy at opening",design:ctx.localBackup});
    if(ctx.cloudBackup) rows.unshift({key:"Cloud copy at opening",design:ctx.cloudBackup});
    const current=structuredClone(ctx.d);
    const recovery=document.createElement("dialog");
    recovery.style.cssText="width:min(850px,95vw);max-height:90vh;overflow:auto;background:var(--panel,#222);color:var(--text,#eee);padding:20px";
    recovery.innerHTML='<h2>Recover previous design</h2><p>Preview only. Nothing is saved until you explicitly restore. Compare the page text with your printed book.</p><label>Saved version <select></select></label><p data-settings></p><label>Page <input type="number" min="1" value="239"></label> <button data-preview>Preview page</button><p data-result role="status"></p><iframe title="Recovery page preview" style="width:100%;height:480px;background:white"></iframe><p><button data-restore disabled>Restore this version</button> <button data-cancel>Cancel</button></p>';
    document.body.append(recovery);recovery.showModal();
    const select=recovery.querySelector("select"), frame=recovery.querySelector("iframe"), result=recovery.querySelector("[data-result]"), restore=recovery.querySelector("[data-restore]");
    rows.forEach((row,n)=>{const stamp=Number(row.key.split(":recovery:").at(-1));select.add(new Option(Number.isFinite(stamp)?new Date(stamp).toLocaleString():row.key,String(n)));});
    if(!rows.length){result.textContent="No previous copies found on this device.";recovery.querySelector("[data-preview]").disabled=true;}
    let candidate=null, previewed=-1;
    function settings(){
        restore.disabled=true;candidate=null;previewed=-1;
        const v=rows[Number(select.value)]?.design;
        recovery.querySelector("[data-settings]").textContent=v?["font","size","leading","spacing","indent","width","height","inside","outside","top","bottom","align"].map(k=>k+": "+(v[k]??"not saved")).join(" · "):"";
    }
    select.onchange=settings;settings();
    recovery.querySelector("[data-preview]").onclick=async()=>{
        const v=rows[Number(select.value)]?.design;if(!v)return;
        restore.disabled=true;result.textContent="Preparing preview…";
        try{
            const next=Object.assign(defaults(ctx.book,ctx.author),structuredClone(v));
            const old=(next.outline||[]).filter(item=>ctx.byId.has(item.id)), known=new Set(old.map(item=>item.id));
            next.outline=[...old,...ctx.chapters.filter(ch=>!known.has(ch.id)).map(ch=>({id:ch.id,included:true,heading:"",ornaments:""}))];
            const doc=frame.contentDocument;doc.head.replaceChildren();const style=doc.createElement("style");style.textContent=interiorStyles(next);doc.head.append(style);
            if(next.fontFile){const font=new FontFace("Uploaded font",'url("'+next.fontFile+'")');await font.load();doc.fonts.add(font);}
            await doc.fonts.ready;
            const proof=paginate(doc,editionSections(ctx.chapters,next),next);
            const page=Number(recovery.querySelector("input").value);
            const target=doc.body.children[page-1];if(!target)throw Error("Page not present. Edition has "+proof.count+" pages.");
            target.scrollIntoView();result.textContent=proof.count+" pages. "+(proof.issues.join(" ")||"Compare the selected page with your printed copy.");
            candidate=next;previewed=Number(select.value);restore.disabled=false;
        }catch(err){result.textContent=err.message;}
    };
    restore.onclick=async()=>{
        if(!candidate||previewed!==Number(select.value)||!confirm("Restore this saved design? Your current design will be backed up first."))return;
        try{
            await saveDesign(ctx.key+":recovery:"+Date.now(),current);
            const missing=(rows[previewed].design.outline||[]).filter(item=>!ctx.byId.has(item.id));
            for(const k of Object.keys(ctx.d))delete ctx.d[k];Object.assign(ctx.d,candidate);ctx.unavailableOutline=missing;
            await ctx.installFont();ctx.showPanel();ctx.render();await ctx.persist();recovery.close();
        }catch(err){result.textContent=err.message;}
    };
    recovery.querySelector("[data-cancel]").onclick=()=>recovery.close();
    recovery.addEventListener("close",()=>recovery.remove(),{once:true});
}
export async function choosePrintPages(ctx, mode="pages"){
    ctx.view="interior";ctx.render(true);
    if(ctx.blocked)throw new Error("Resolve the interior layout or missing-image issues before printing.");
    const doc=ctx.interior.contentDocument;
    const pages=[...doc.body.querySelectorAll(":scope > .page")];
    if(!pages.length)throw new Error("No pages available to print.");
    const signatureMode=mode!=="pages",whole=mode==="signature-batches",size=Number(ctx.d.signaturePages);
    const entries=whole?Array.from({length:Math.ceil(pages.length/size)},(_,i)=>({name:"Signature "+(i+1),excerpt:"Book pages "+(i*size+1)+"–"+Math.min((i+1)*size,pages.length)+" · "+Math.ceil(Math.min(size,pages.length-i*size)/4)+" folded sheets"})):pages.map((page,i)=>({name:"Page "+(i+1),excerpt:(page.querySelector(".body>h1")?.textContent||page.querySelector(".body")?.textContent||"Blank page").replace(/\s+/g," ").trim().slice(0,100)||"Blank page"}));
    const picker=document.createElement("dialog");
    picker.className="bd-print-picker";
    picker.setAttribute("aria-label","Select pages to print");
    picker.innerHTML='<header><h2>Choose pages to print</h2><button type="button" data-cancel>Cancel</button></header><p>Uncheck pages to skip. This is temporary and does not change your book. Original page numbers and left/right margins are preserved.</p><div class="bd-print-actions"><button type="button" data-all>Select all</button><button type="button" data-none>Clear all</button><button type="button" data-odd>Odd pages</button><button type="button" data-even>Even pages</button></div><form><label>Page ranges (optional)<input type="text" data-range placeholder="1-5, 8, 12-15"></label><button type="submit">Select range</button></form><p role="status" data-count></p><div data-pages></div><footer><button type="button" data-print>Print selected</button></footer>';
    if(signatureMode){
        picker.querySelector("h2").textContent=whole?"Choose whole signatures":"Choose book pages for signatures";
        picker.setAttribute("aria-label",picker.querySelector("h2").textContent);
        picker.querySelector("header + p").textContent=whole?"Reprint complete original signatures. Page arrangement, numbering and blank padding stay intact.":"Selected book pages will be rearranged into new folded signatures. Original printed page numbers and contents references remain unchanged; binding margins follow the new order. Your saved book is not modified.";
        picker.querySelector("[data-odd]").textContent=whole?"Odd signatures":"Odd pages";
        picker.querySelector("[data-even]").textContent=whole?"Even signatures":"Even pages";
        if(whole)picker.querySelector("form label").firstChild.textContent="Signature ranges (optional)";
        picker.querySelector("[data-print]").textContent="Print selected signatures / Save PDF";
    }
    const list=picker.querySelector("[data-pages]"), summary=picker.querySelector("[data-count]"), print=picker.querySelector("[data-print]");
    const selected=new Set(entries.map((_,i)=>i));
    let printing=false;
    const inputs=entries.map((entry,i)=>{
        const label=document.createElement("label"), check=document.createElement("input"), copy=document.createElement("span");
        check.type="checkbox";check.checked=true;
        const name=document.createElement("strong");name.textContent=entry.name;
        const excerpt=document.createElement("small");excerpt.textContent=entry.excerpt;
        copy.append(name,excerpt);label.append(check,copy);list.append(label);
        check.onchange=()=>{if(check.checked)selected.add(i);else selected.delete(i);update();};
        return check;
    });
    function update(){summary.textContent=selected.size+" of "+entries.length+(whole?" signatures selected":" pages selected");print.disabled=!selected.size||printing;}
    function selectWhere(test){selected.clear();inputs.forEach((check,i)=>{check.checked=test(i);if(check.checked)selected.add(i);});update();}
    picker.querySelector("[data-all]").onclick=()=>selectWhere(()=>true);
    picker.querySelector("[data-none]").onclick=()=>selectWhere(()=>false);
    picker.querySelector("[data-odd]").onclick=()=>selectWhere(i=>i%2===0);
    picker.querySelector("[data-even]").onclick=()=>selectWhere(i=>i%2===1);
    picker.querySelector("form").onsubmit=e=>{
        e.preventDefault();
            const value=picker.querySelector("[data-range]").value.trim(), ranges=value.split(",").map(x=>x.trim().match(/^(\d+)(?:\s*-\s*(\d+))?$/));
        if(!value||ranges.some(m=>!m||Number(m[1])<1||Number(m[2]||m[1])<Number(m[1])||Number(m[2]||m[1])>entries.length)){summary.textContent="Enter valid numbers from 1 to "+entries.length+".";return;}
        selectWhere(i=>ranges.some(m=>i+1>=Number(m[1])&&i+1<=Number(m[2]||m[1])));
    };
    picker.querySelector("[data-cancel]").onclick=()=>{if(!printing)picker.close();};
    picker.addEventListener("cancel",e=>{if(printing)e.preventDefault();});
    picker.addEventListener("close",()=>picker.remove(),{once:true});
    print.onclick=async()=>{
        if(printing||!selected.size)return;
        printing=true;update();picker.querySelector("[data-cancel]").disabled=true;
        let printJob;
        try{
                printJob=createBookPrintJob({title:doc.title+" — selected pages",mobile:ctx.mobile.matches});
            if(signatureMode){
                await printSignatures(doc,ctx.d,whole?{signatureIndices:[...selected]}:{pageIndices:[...selected]},printJob);
                picker.close();return;
            }
            // Print a separate copy: never delete or reflow the live proof.
            const target=printJob.document;
            target.title=doc.title+" — selected pages";
            const style=target.createElement("style");
            style.textContent=interiorStyles(ctx.d)+"\n@media print{.page:last-child{break-after:auto}}";
            target.head.append(style);
            if(doc.documentElement.lang)target.documentElement.lang=doc.documentElement.lang;
            for(const [i,page] of pages.entries()){
                if(!selected.has(i))continue;
                const clone=target.importNode(page,true);
                // Preserve original physical page parity even after skipped pages.
                clone.style.paddingLeft=(i%2?ctx.d.outside:ctx.d.inside)+"in";
                clone.style.paddingRight=(i%2?ctx.d.inside:ctx.d.outside)+"in";
                for(const [key,cls] of [["runningAlign","running"],["folioAlign","folio"]]){
                    const align=ctx.d[key],el=clone.querySelector("."+cls);
                    if(!el||!["left","right","inside","outside"].includes(align))continue;
                    el.style.left=(i%2?ctx.d.outside:ctx.d.inside)+"in";el.style.right=(i%2?ctx.d.inside:ctx.d.outside)+"in";
                    el.style.textAlign=align==="outside"?(i%2?"left":"right"):align==="inside"?(i%2?"right":"left"):align;
                }
                target.body.append(clone);
            }
            imposeInteriorOnHomeSheet(target, ctx.d);
            await printJob.print();
            picker.close();
        }catch(err){printJob?.cancel();summary.textContent=err.message||"Could not print selected pages.";summary.scrollIntoView({block:'nearest'});}
        finally{printing=false;print.disabled=!selected.size;picker.querySelector("[data-cancel]").disabled=false;}
    };
    document.body.append(picker);picker.showModal();update();
}