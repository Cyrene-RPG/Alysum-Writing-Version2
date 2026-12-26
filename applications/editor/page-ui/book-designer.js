import { openArtworkEditor } from "./book-artwork-editor.js?v=2";
import {
    themes,
    readChapters,
    editionSections,
    interiorStyles,
    advancedInteriorDefaults,
    pageFurnitureDefaults,
    paginate,
    escapeText as esc,
} from "./book-interior.js?v=advanced23";
import { drawCover, coverSize, proofCover } from "./book-cover.js?v=museum22";
import { readDesign, saveDesign } from "./book-storage.js?v=recovery17";
import { bnTrims, jackets, defaults, button, panel } from "./book-designer-panels.js";
import { bindDesignerActions } from "./book-designer-actions.js";
import { bindDesignerArtwork } from "./book-designer-artwork.js";
import { openMuseumBrowser as openMuseumDialog, recoverDesign as recoverSavedDesign, choosePrintPages as chooseDesignerPrintPages } from "./book-designer-dialogs.js";
import { applySavedChapters, openChapterImport, removeImportedChapter, seedBlankChapter } from "./book-designer-import.js";
import { openBookEditor } from "./book-designer-editor.js";

async function prepareImages(chapters) {
    const sizes = new Map(),
        warnings = [];
    for (const chapter of chapters) {
        const template = document.createElement("template");
        template.innerHTML = chapter.html;
        for (const el of template.content.querySelectorAll("img")) {
            const src = el.getAttribute("src");
            if (!sizes.has(src)) {
                const img = new Image();
                img.src = src;
                sizes.set(
                    src,
                    img
                        .decode()
                        .then(() => [img.naturalWidth, img.naturalHeight])
                        .catch(() => null),
                );
            }
            const size = await sizes.get(src);
            if (!size) warnings.push("An image in “" + chapter.title + "” could not load.");
            else {
                el.width = size[0];
                el.style.height = "auto";
                el.style.aspectRatio = size.join("/");
                el.dataset.pixels = size[0];
            }
        }
        chapter.html = template.innerHTML;
    }
    return warnings;
}

export async function openBookDesigner(book, key, author = "", options = {}) {
    const chapters = readChapters(book);
    let saved,
        storageIssue = "";
    try {
        saved = await readDesign(key);
    } catch {
        storageIssue = "Device storage is unavailable.";
    }
    const cloud=options.supabase, [owner,bookKey]=JSON.parse(key);
    let revision=null, cloudReady=false;
    const localBackup=saved;
    // An explicitly promoted design wins over an older cloud copy.
    const mainStamp = value => Number(value?.mainVersionAt) || 0;
    let cloudBackup;
    const d = Object.assign(defaults(book, author), saved);
    d.matchingColor ||= d.coverColor;
    d.matchingInk ||= d.ink;
    const byId = new Map();
    let unavailableOutline = applySavedChapters(chapters, byId, d);
    if (!chapters.length) {
        seedBlankChapter(d);
        unavailableOutline = applySavedChapters(chapters, byId, d);
    }
    let tab = "Structure",
        view = "interior",
        zoom = "fit",
        report = "",
        timer,
        generation = 0;
    let angle = -28, tilt = 5;
    let count = 0,
        blocked = false,
        busy = false;
    let imageWarnings = [];
    const dialog = document.createElement("dialog");
    dialog.className = "book-designer";
    dialog.setAttribute("aria-labelledby", "bd-title");
    dialog.innerHTML = `<header class="bd-header"><div><h2 id="bd-title">Book Designer</h2><small data-save role="status"></small></div><button type="button" class="bd-mobile-toggle" aria-expanded="false" aria-controls="bd-mobile-tools">Tools ▾</button><button type="button" class="bd-mobile-fullscreen" aria-pressed="false">Full screen</button><div class="bd-header-actions">${button("recover-design", "Recover")}${button("close", options.returnLabel || "Back to manuscript")}</div></header><div class="bd-main"><aside class="bd-tools" id="bd-mobile-tools"><button type="button" class="bd-mobile-done">Done — show preview</button><nav aria-label="Designer tools" class="bd-tabs">${["Structure", "Interior", "Cover", "Export"].map((n) => button(n, n)).join("")}</nav><div class="bd-fields"></div><p class="bd-error" role="alert"></p></aside><section class="bd-preview"><div class="bd-proofbar"><label>Proof <select data-view><option value="interior">Single pages</option><option value="spread">Facing pages (book spread)</option><option value="cover">Full cover</option><option value="bound">3D book cover</option></select></label><label data-turn hidden>Rotate 3D cover (or drag) <input type="range" min="-180" max="180" value="-28" data-angle></label><span data-count></span>${button("load-new-pages", "Load New Pages")}<span data-refresh-status role="status"></span><label title="Screen only; exports retain original colors">Preview appearance <select data-appearance><option value="original">Original paper</option><option value="cream">Soft cream</option><option value="dim">Dim</option><option value="dark">Dark</option></select></label><label>Zoom <select data-zoom><option value="fit">Fit page</option><option value=".5">50%</option><option value=".75">75%</option><option value="1">100%</option></select></label></div><div class="bd-frames"><iframe title="Interior page proof"></iframe><iframe title="Wraparound cover proof" hidden></iframe></div></section></div>`;
    document.body.append(dialog);
    dialog.showModal();
    const mobile=matchMedia("(max-width:660px), (max-width:950px) and (pointer:coarse)");
    const toolsToggle=dialog.querySelector(".bd-mobile-toggle"), toolsDone=dialog.querySelector(".bd-mobile-done"), fullToggle=dialog.querySelector(".bd-mobile-fullscreen"), preview=dialog.querySelector(".bd-preview");
    function mobileTools(open){
        dialog.dataset.mobileTools=open?"open":"closed";toolsToggle.setAttribute("aria-expanded",String(open));toolsToggle.textContent=open?"Tools ▴":"Tools ▾";preview.inert=mobile.matches&&open;
        if(mobile.matches&&open)toolsDone.focus();else if(mobile.matches)toolsToggle.focus();
    }
    toolsToggle.onclick=()=>mobileTools(dialog.dataset.mobileTools!=="open");
    toolsDone.onclick=()=>mobileTools(false);
    fullToggle.onclick=async()=>{
        const active=dialog.dataset.mobileFocus!=="true";dialog.dataset.mobileFocus=String(active);fullToggle.setAttribute("aria-pressed",String(active));fullToggle.textContent=active?"Exit full screen":"Full screen";
        if(active){mobileTools(false);try{await dialog.requestFullscreen?.();}catch{}}
        else if(document.fullscreenElement===dialog){try{await document.exitFullscreen();}catch{}}
    };
    const resetMobile=()=>{if(!mobile.matches){mobileTools(false);dialog.dataset.mobileFocus="false";fullToggle.setAttribute("aria-pressed","false");fullToggle.textContent="Full screen";}};
    mobile.addEventListener("change",resetMobile);
    const fullscreenChanged=()=>{if(!document.fullscreenElement&&dialog.dataset.mobileFocus==="true"){dialog.dataset.mobileFocus="false";fullToggle.setAttribute("aria-pressed","false");fullToggle.textContent="Full screen";}};
    document.addEventListener("fullscreenchange",fullscreenChanged);
    dialog.addEventListener("close",()=>{mobile.removeEventListener("change",resetMobile);document.removeEventListener("fullscreenchange",fullscreenChanged);},{once:true});
    const [interior, cover] = dialog.querySelectorAll("iframe");
    for (const frame of [interior, cover]) {
        frame.contentDocument.head.append(document.createElement("style"));
        frame.contentDocument.title = d.title;
    }
    // Screen-only styles are separate from the printable document styles.
    const appearanceKey = "alysum:book-designer:preview:" + JSON.stringify((() => { try { return JSON.parse(key)[0] || "guest"; } catch { return "guest"; } })());
    const appearance = dialog.querySelector("[data-appearance]");
    const palette = {
        original: ["#fffdf8", "#211e1c", "#3f3c38"],
        cream: ["#e4dac4", "#393329", "#a49a88"],
        dim: ["#aaa9a5", "#292929", "#555555"],
        dark: ["#242424", "#c4c4c4", "#171717"]
    };
    const bg = getComputedStyle(dialog).backgroundColor.match(/[\d.]+/g)?.map(Number);
    const darkProfile = bg && bg.length >= 3 ? (bg[0]*.2126 + bg[1]*.7152 + bg[2]*.0722 < 128) : matchMedia("(prefers-color-scheme: dark)").matches;
    let preferred = darkProfile ? "dim" : "original";
    try { const stored = localStorage.getItem(appearanceKey); if (Object.hasOwn(palette, stored)) preferred = stored; } catch {}
    appearance.value = preferred;
    const comfortStyle = interior.contentDocument.createElement("style");
    comfortStyle.dataset.previewAppearance = "";
    interior.contentDocument.head.append(comfortStyle);
    function applyAppearance() {
        const [paper, ink, surround] = palette[appearance.value] || palette.original;
        comfortStyle.textContent = appearance.value === "original" ? "" :
            `@media screen { body { background: ${surround} !important; color: ${ink} !important; } .page { background: ${paper} !important; color: ${ink} !important; } }`;
    }
    appearance.addEventListener("change", () => {
        try { localStorage.setItem(appearanceKey, appearance.value); } catch {}
        applyAppearance();
    });
    applyAppearance();
    const fieldPane = dialog.querySelector(".bd-fields");
    const status = dialog.querySelector("[data-save]"),
        error = dialog.querySelector("[role=alert]");
    status.textContent = storageIssue || (cloudReady?"Design syncs to your account":"Design saves on this device");
    function showPanel() {
        d.trim = bnTrims.includes([d.width, d.height].join(","))
            ? [d.width, d.height].join(",")
            : "custom";
        const previous=new Map([...fieldPane.querySelectorAll("details[data-section]")].map(el=>[el.dataset.section,el.open]));
        fieldPane.innerHTML = (tab === "Cover" ? button("make-main-cover", "Make This MAIN Version") + '<p data-main-cover-status role="status"></p>' : "") + panel(tab, d, chapters, report);
        if(tab === "Cover" && d.mainVersionAt) fieldPane.querySelector("[data-main-cover-status]").textContent = "Main version saved " + new Date(d.mainVersionAt).toLocaleString();
        for(const el of fieldPane.querySelectorAll("details[data-section]"))if(previous.has(el.dataset.section))el.open=previous.get(el.dataset.section);
        searchableFonts();
        dialog
            .querySelectorAll(".bd-tabs button")
            .forEach((b) => b.setAttribute("aria-pressed", b.dataset.action === tab));
    }
    const spreadStyle = interior.contentDocument.createElement("style");
    spreadStyle.dataset.previewAppearance = '';
    interior.contentDocument.head.append(spreadStyle);
    function showView() {
        const isCover = view !== "interior" && view !== "spread";
        const nextSpread = view === "spread" ? `@media screen {
            body { display:grid; grid-template-columns:repeat(2, ${d.width}in); gap: 12px 0; justify-content:center; align-content:start; padding:12px; min-width: max-content; }
            .page { margin:0 !important; }
            .page:first-child { grid-column:2; }
        }` : "";
        if (spreadStyle.textContent !== nextSpread) spreadStyle.textContent = nextSpread;
        dialog.querySelector("[data-turn]").hidden = view !== "bound";
        appearance.closest("label").hidden = isCover;
        interior.hidden = isCover;
        cover.hidden = !isCover;
        dialog.querySelector("[data-view]").value = view;
        const frame = isCover ? cover : interior;
        const width = view === "bound" ? d.width + 1 : isCover ? coverSize(d, count).width : view === "spread" ? d.width * 2 : d.width;
        const height = view === "bound" ? d.height + 1 : isCover ? coverSize(d, count).height : d.height;
        if (zoom === "fit") {
            const scale = Math.min((frame.clientWidth - 36) / (width * 96), (frame.clientHeight - 36) / (height * 96));
            frame.contentDocument.body.style.zoom = Math.max(0.1, Math.min(2.4, scale));
        } else frame.contentDocument.body.style.zoom = zoom;
    }
    let interiorKey=null, interiorChecks=null;
    function render(forceInterior=false) {
        clearTimeout(timer);
        const layoutKey=JSON.stringify([d.title,d.author,d.titlePage,d.copyright,d.dedication,d.contents,d.front,d.back,d.pages,d.outline,d.illustrations,d.acknowledgments,d.width,d.height,d.inside,d.outside,d.top,d.bottom,d.font,d.fontFile,d.size,d.leading,d.spacing,d.indent,d.align,d.drop,d.recto,d.folios,d.header,d.ornament,d.language,chapters.map((chapter)=>[chapter.id,chapter.title,chapter.html]),...Object.keys(advancedInteriorDefaults).map(k=>d[k]),...Object.keys(pageFurnitureDefaults).map(k=>d[k])]);
        const isCover=view==="cover"||view==="bound";
        const reuse=interiorKey===layoutKey&&interiorChecks&&(!forceInterior)&&(isCover||interior.contentDocument.body.childElementCount>0);
        const warnings = [...imageWarnings], hard = [];
        if(reuse){hard.push(...interiorChecks.hard);warnings.push(...interiorChecks.warnings);}else{
        const sections = editionSections(chapters, d);
        if (unavailableOutline.length) hard.push("Some previously included manuscript chapters are unavailable. Reopen the latest manuscript before printing.");
        if (!sections.length) hard.push("Add a chapter or a custom page to export.");
        if (d.width - d.inside - d.outside < 1 || d.height - d.top - d.bottom < 1)
            hard.push("Margins leave less than an inch for the text.");
        // A hidden frame has no layout metrics; keep it measurable while typesetting.
        interior.hidden = false;
        spreadStyle.textContent = "";
        interior.contentDocument.head.querySelector("style").textContent = interiorStyles(d);
        interior.contentDocument.body.style.zoom = 1;
        if (!hard.length) {
            const proof = paginate(interior.contentDocument, sections, d);
            count = proof.count;
            hard.push(...proof.issues);
        } else {
            count = 0;
            interior.contentDocument.body.replaceChildren();
        }
        for (const img of interior.contentDocument.images) {
            if (
                +img.dataset.pixels &&
                Number(img.dataset.pixels) / (img.getBoundingClientRect().width / 96) < 200
            )
                warnings.push("An interior image is below 200 pixels per printed inch.");
        }
        interiorKey=layoutKey;interiorChecks={hard:[...hard],warnings:warnings.slice(imageWarnings.length)};
        }
        if(isCover&&!forceInterior)interior.contentDocument.body.replaceChildren();
        cover.contentDocument.body.style.perspective = "";
        const size = drawCover(cover.contentDocument, d, count, true);
        if (d.frontArtwork && d.frontArtworkPixels / d.width < 200) warnings.push("The front cover image is below 200 pixels per printed inch.");
        if (d.jacket && d.jacketPixels / size.width < 200)
            warnings.push("The full-wrap image is below 200 pixels per printed inch.");
        if (
            d.layers.some(
                (layer) => layer.kind === "image" && layer.pixels / ((d.width * layer.width) / 100) < 200,
            )
        )
            warnings.push("A cover image layer is below 200 pixels per printed inch.");
        if (view === "bound") {
            proofCover(cover.contentDocument, d, count, angle);
            updateRotation();
        }
        cover.contentDocument.body.style.cursor = view === "bound" ? "grab" : "";
        cover.contentDocument.body.style.touchAction = view === "bound" ? "none" : "";
        cover.contentDocument.body.style.userSelect = view === "bound" ? "none" : "";
        if (d.spineLabel && size.spine < 0.25)
            warnings.push("The spine is narrow. Check your printer’s minimum for spine lettering.");
        if (d.inside < 0.375 || d.outside < 0.25)
            warnings.push("Check the narrow margins against your printer’s specification.");
        blocked = hard.length > 0 || imageWarnings.length > 0;
        report = `<p>${count} interior pages · ${d.width} × ${d.height} in</p><p>Wrap ${size.width.toFixed(3)} × ${size.height.toFixed(3)} in · Spine ${size.spine.toFixed(3)} in</p>${[...new Set([...hard, ...warnings])].map((w) => "<p>• " + esc(w) + "</p>").join("") || "<p>Layout checks passed.</p>"}<p>Confirm bleed and spine measurements with your printer.</p>`;
        if (tab === "Export") fieldPane.querySelector("[data-report]").innerHTML = report;
        dialog.querySelector("[data-count]").textContent = count + (count === 1 ? " page" : " pages");
        interior.contentDocument.title = d.title + " — interior";
        cover.contentDocument.title = d.title + " — cover";
        showView();
    }
    let saveQueue=Promise.resolve(), pendingSave=false, saving=false;
    function persist(){generation++;pendingSave=true;if(!saving){saving=true;saveQueue=(async()=>{let ok=true;try{while(pendingSave){pendingSave=false;const version=generation;const snapshot=structuredClone(d);snapshot.outline.push(...unavailableOutline);ok=await persistSnapshot(snapshot,version);}return ok;}finally{saving=false;}})();}return saveQueue;}
    async function persistSnapshot(snapshot,version) {
        status.textContent = "Saving design…";
        try {
            await saveDesign(key, snapshot);
            if(cloudReady){
                const q=cloud.from("book_designer_designs");
                const result=revision===null?await q.insert({user_id:owner,book_key:bookKey,design:snapshot}).select("revision").single():await q.update({design:snapshot,revision:revision+1,updated_at:new Date().toISOString()}).eq("user_id",owner).eq("book_key",bookKey).eq("revision",revision).select("revision").single();
                if(result.error){cloudReady=false;status.textContent="Saved locally — cloud sync failed or another device changed this design. Reopen to reconcile.";return false;}
                revision=result.data.revision;
            }
            if (version === generation) status.textContent = cloudReady?"Design synced to your account":cloud?"Saved locally — cloud sync unavailable":"Design saved on this device";
            return true;
        } catch {
            status.textContent = "Design could not be saved on this device";
            return false;
        }
    }
    function changed(redraw = false) {
        if (redraw) showPanel();
        clearTimeout(timer);
        timer = setTimeout(render, 180);
        void persist();
    }
    function group(el) {
        const chapter = el.closest("[data-chapter]");
        if (chapter) return [d.outline, Number(chapter.dataset.chapter)];
        const illustration = el.closest("[data-illustration]");
        if (illustration) return [d.illustrations, Number(illustration.dataset.illustration)];
        const layer = el.closest("[data-layer]"),
            page = el.closest("[data-page]");
        if (layer) return [d.layers, Number(layer.dataset.layer)];
        if (page) return [d.pages, Number(page.dataset.page)];
        return [null, 0];
    }
    // Keep the actual select as the source of truth for existing persistence.
    const fontAliases={"sci fi":"science fiction futuristic techno space geometric cinematic","fantasy":"magic medieval epic gothic ornamental","romance":"romantic script calligraphy handwritten","horror":"dark gothic distressed creepy","chrome":"futuristic techno geometric","serif":"literary elegant historical","sans":"modern cinematic geometric"};
    function searchableFonts(){
        for(const select of fieldPane.querySelectorAll('select[data-key="font"],select[data-key="coverFont"],select[data-key="backFont"],select[data-key="spineFont"]')){
            if(select.options.length<30||select.dataset.searchable)continue;
            select.dataset.searchable="true";
            const options=Array.from(select.options).map(o=>({value:o.value,label:o.textContent}));
            const search=document.createElement("input");search.type="search";search.placeholder="Search fonts or styles…";search.setAttribute("aria-label","Search "+select.parentElement.firstChild.textContent.trim());
            const status=document.createElement("small");status.setAttribute("aria-live","polite");
            select.before(search);select.after(status);
            const normalize=v=>v.toLowerCase().replace(/[^a-z0-9]+/g," ").trim();
            const keywords=o=>{let k=normalize(o.label);if(/michroma|orbitron|audiowide|oxanium|rajdhani|exo 2|bruno ace|electrolize|tektur|syncopate|zen dots|nasalization|neuropol/.test(k))k+=" sci fi science fiction futuristic techno geometric extended space";if(/cinzel|almendra|medieval|uncial|pirata|grenze|unifraktur|jacquard/.test(k))k+=" fantasy medieval gothic blackletter epic";if(/cursive|script|calligraphy|romance|handwritten/.test(k))k+=" romantic wedding elegant";for(const [term,alias] of Object.entries(fontAliases))if(k.includes(term))k+=" "+alias;return k;};
            let lastQuery="";
            status.textContent=options.length+" matching fonts";
            const indexed=options.map(o=>({...o,keywords:keywords(o)}));
            const update=()=>{const selected=select.value,query=normalize(search.value);if(query===lastQuery)return;lastQuery=query;const terms=query.split(" ").filter(Boolean),matches=indexed.filter(o=>terms.every(t=>o.keywords.includes(t)));const fragment=document.createDocumentFragment();if(!matches.some(o=>o.value===selected)){const current=options.find(o=>o.value===selected);if(current)fragment.append(new Option(current.label+" (current)",current.value));}for(const o of matches)fragment.append(new Option(o.label,o.value));select.replaceChildren(fragment);select.value=selected;status.textContent=matches.length+" matching fonts";};
            search.addEventListener("input",update);update();
        }
    }
    fieldPane.addEventListener("input", (e) => {
        const el = e.target,
            name = el.dataset.key;
        if (!name) return;
        if (!el.checkValidity()) {
            el.reportValidity();
            return;
        }
        const [list, index] = group(el);
        const target = list ? list[index] : d;
        target[name] =
            el.type === "checkbox" ? el.checked : el.type === "number" ? el.valueAsNumber : el.value;
        if (name === "autoCoverPalette" && d.autoCoverPalette && d.frontArtwork) { const image=new Image();image.src=d.frontArtwork;image.decode().then(()=>{if(d.autoCoverPalette&&image.src===d.frontArtwork){matchPalette(image);changed(true);}}).catch(err=>error.textContent=err.message); }
        if (name === "matchingColor" || name === "matchingInk") d.autoCoverPalette=false;
        if (name === "jacketTheme") {
            [d.coverColor, d.ink, d.endColor, d.coverAlign, d.titleSize, d.titleY] = jackets[d.jacketTheme];
            d.matchingColor = d.coverColor; d.matchingInk = d.ink;
        }
        if (name === "theme") [d.font, d.size, d.leading, d.ornament] = themes[d.theme];
        if(name === "publisher" && d.publisher === "Barnes & Noble Press"){if(!bnTrims.includes(d.trim)){d.trim="6,9";d.width=6;d.height=9;}d.bleed=.125;d.manualSpine=true;}
        if (name === "trim" && d.trim !== "custom") [d.width, d.height] = d.trim.split(",").map(Number);
        changed(
            ["theme", "manualSpine", "jacketTheme", "gradient", "publisher"].includes(name) ||
                (name === "trim" && d.trim !== "custom"),
        );
    });
    function layer(kind) {
        return {
            kind,
            face: "front",
            x: 10,
            y: 45,
            width: 60,
            height: 8,
            angle: 0,
            color: kind === "shape" ? "#ad945c" : d.ink,
            text: "Cover text",
            size: 18, font:d.coverFont||d.font, weight:"normal", spacing:0, align:"center", outline:0, outlineColor:"#000000", shadow:0,
        };
    }
    function updateRotation() {
        const bound = cover.contentDocument.querySelector(".bound-proof");
        if (bound) bound.style.transform = "rotateX(" + tilt + "deg) rotateY(" + angle + "deg)";
        dialog.querySelector("[data-angle]").value = angle;
    }
    dialog.querySelector("[data-angle]").addEventListener("input", (e) => {
        angle = Number(e.target.value);
        updateRotation();
    });
    const designer = {
        get busy() { return busy; }, set busy(value) { busy = value; },
        get view() { return view; }, set view(value) { view = value; },
        get tab() { return tab; }, set tab(value) { tab = value; },
        get count() { return count; },
        get unavailableOutline() { return unavailableOutline; }, set unavailableOutline(value) { unavailableOutline = value; },
        get imageWarnings() { return imageWarnings; }, set imageWarnings(value) { imageWarnings = value; },
        get interiorKey() { return interiorKey; }, set interiorKey(value) { interiorKey = value; },
        get revision() { return revision; }, set revision(value) { revision = value; },
        get cloudReady() { return cloudReady; }, set cloudReady(value) { cloudReady = value; },
        get blocked() { return blocked; },
        get timer() { return timer; }, set timer(value) { timer = value; },
        get angle() { return angle; }, set angle(value) { angle = value; },
        get tilt() { return tilt; }, set tilt(value) { tilt = value; },
        get saveQueue() { return saveQueue; },
        dialog, error, fieldPane, d, options, byId, chapters, key, cloud, owner, bookKey, mobile, interior, cover,
        book, author, localBackup, cloudBackup, changed, persist, showPanel, render, editArtwork, matchPalette, layer, group, prepareImages, updateRotation,
        openChapterImport(options) { openChapterImport(designer, options); },
        removeImportedChapter(id) { removeImportedChapter(designer, id); },
        openBookEditor(options) { openBookEditor(designer, options); },
    };
    const { importArtwork, installFont } = bindDesignerArtwork(designer);
    designer.importArtwork = importArtwork;
    designer.installFont = installFont;
    dialog.addEventListener("change", async (e) => {
        const el = e.target;
        if (el.hasAttribute("data-view")) {
            view = el.value;
            render();
        }
        if (el.hasAttribute("data-zoom")) {
            zoom = el.value;
            showView();
        }
        if (!el.dataset.upload || !el.files?.length) return;
        await importArtwork(el, el.files[0]);
    });
    async function editArtwork() {
        if (!d.frontArtwork || busy) return;
        try { await openArtworkEditor(dialog,d.frontArtwork,d.artworkProject,(png,project)=>{d.originalFrontArtwork ||= d.frontArtwork;d.frontArtwork=png;d.artworkProject=project;changed(true);if(d.autoCoverPalette){const image=new Image();image.src=png;image.decode().then(()=>{if(d.frontArtwork===png&&d.autoCoverPalette){matchPalette(image);changed(true);}}).catch(err=>error.textContent=err.message);}}); } catch(err){error.textContent=err.message;}
    }
    function matchPalette(image) {
        const canvas = document.createElement("canvas");
        canvas.width = canvas.height = 64;
        const ctx = canvas.getContext("2d", {willReadFrequently:true});
        ctx.drawImage(image, 0, 0, 64, 64);
        const pixels = ctx.getImageData(0,0,64,64).data, bins = new Map();
        for (let y=0;y<64;y++) for(let x=0;x<64;x++) {
            const i=(y*64+x)*4;
            if(pixels[i+3]<220) continue;
            const rgb=[pixels[i],pixels[i+1],pixels[i+2]];
            const key=rgb.map(v=>v>>5).join(",");
            const weight=x<10?8:x>53||y<10||y>53?3:1;
            const bin=bins.get(key)||{n:0,sum:[0,0,0]};
            bin.n+=weight; rgb.forEach((v,j)=>bin.sum[j]+=v*weight); bins.set(key,bin);
        }
        const best=[...bins.values()].sort((a,b)=>b.n-a.n)[0];
        if(!best) throw new Error("No opaque artwork colors found.");
        const rgb=best.sum.map(v=>Math.round(v/best.n));
        d.matchingColor="#"+rgb.map(v=>v.toString(16).padStart(2,"0")).join("");
        const linear=rgb.map(v=>{v/=255;return v<=.04045?v/12.92:((v+.055)/1.055)**2.4;});
        const luminance=linear[0]*.2126+linear[1]*.7152+linear[2]*.0722;
        d.matchingInk=(1.05/(luminance+.05)>=(luminance+.05)/.05)?"#ffffff":"#000000";
    }
    const observer = new ResizeObserver(showView);
    observer.observe(dialog.querySelector(".bd-frames"));
    async function close() {
        if (busy) return;
        if (
            generation &&
            !(await persist()) &&
            !window.confirm("Close without saving the latest design changes?")
        )
            return;
        clearTimeout(timer);
        observer.disconnect();
        dialog.close();
        dialog.remove();
        options.onClose?.();
    }
    dialog.addEventListener("cancel", (e) => {
        e.preventDefault();
        if (document.querySelector("dialog.bd-book-editor[open]")) return;
        if(mobile.matches&&dialog.dataset.mobileTools==="open"){mobileTools(false);return;}
        void close();
    });
    designer.close = close;
    designer.openMuseumBrowser = () => openMuseumDialog(designer);
    designer.recoverDesign = () => recoverSavedDesign(designer);
    designer.choosePrintPages = (mode) => chooseDesignerPrintPages(designer, mode);
    bindDesignerActions(designer);
    await installFont();
    showPanel();
    status.textContent = "Preparing pages…";
    await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
    render();
    status.textContent = storageIssue || "Design saves on this device";
    imageWarnings = await prepareImages(chapters);
    if (imageWarnings.length) render(true);
    if (cloud) {
        try {
            const { data, error: cloudError } = await cloud.from("book_designer_designs").select("design,revision").eq("user_id", owner).eq("book_key", bookKey).maybeSingle();
            if (cloudError) throw cloudError;
            cloudReady = true;
            cloudBackup = data?.design;
            revision = data?.revision ?? revision;
            if (data?.design && JSON.stringify(data.design) !== JSON.stringify(d)) {
                await saveDesign(key + ":recovery:" + Date.now(), structuredClone(d));
                const useLocal = mainStamp(d) > mainStamp(data.design) || (mainStamp(d) === mainStamp(data.design) && confirm("A different cloud design exists. Use this device's design instead? Cancel loads the cloud version. A local recovery copy is retained."));
                if (!useLocal) {
                    const next = Object.assign(defaults(book, author), data.design);
                    for (const field of Object.keys(d)) delete d[field];
                    Object.assign(d, next);
                    unavailableOutline = applySavedChapters(chapters, byId, d);
                    if (!chapters.length) {
                        seedBlankChapter(d);
                        unavailableOutline = applySavedChapters(chapters, byId, d);
                    }
                    interiorKey = null;
                    showPanel();
                    render(true);
                }
            }
            status.textContent = "Design syncs to your account";
        } catch {
            cloudReady = false;
            status.textContent = "Cloud sync unavailable — local copy only.";
        }
    }
    if (String(bookKey).startsWith("designer-blank-")) openBookEditor(designer);
}
