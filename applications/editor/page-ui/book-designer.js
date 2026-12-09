import { searchMuseumArt, downloadMuseumArt, museumImage } from "./book-museum-art.js?v=1";
import { coverFontChoices } from "./book-cover-fonts.js";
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
import { printSignatures } from "./book-signatures.js?v=select2";
const bnTrims = ["4,6","4.25,7","4.37,7","5,8","5.06,7.81","5.25,8","5.5,8.25","5.5,8.5","5.83,8.27","6,9","6.14,9.21","7,10","7.5,9.25","8,8","8,10","8.25,11","8.268,11.693","8.5,8.5","8.5,11","11,8.5"];
import { drawCover, coverSize, proofCover } from "./book-cover.js?v=museum22";
import { ornaments, textures, coverLayouts, layoutPatch } from "./book-cover-assets.js?v=1";
import { exportEpub, exportWord } from "./book-files.js";
import { readDesign, saveDesign, listDesignRecovery } from "./book-storage.js?v=recovery17";

const jackets = {
    Botanical: ["#1d3934", "#fff4d7", "#395f4a", "center", 38, 27],
    Noir: ["#151826", "#ffe5cc", "#582c46", "left", 48, 18],
    Linen: ["#f5ebda", "#3a2c22", "#e5d4b9", "center", 32, 35],
    Ocean: ["#193c64", "#f9f5dd", "#23959a", "left", 42, 23],
};
function defaults(book, author) {
    return {
        ...advancedInteriorDefaults,
        ...pageFurnitureDefaults,
        editionId: crypto.randomUUID(),
        publisher: "Custom", binding: "Paperback", stock: "B&W / cream 50 lb", finish: "Matte", signaturePages: "16", sheet: "Letter",
        title: book.title || "Untitled Book",
        author: author || "",
        language: "en",
        front: true,
        back: true,
        contents: true,
        titlePage: true,
        copyright: "",
        dedication: "",
        acknowledgments: "",
        pages: [],
        illustrations: [],
        width: 6,
        height: 9,
        inside: 0.8,
        outside: 0.65,
        top: 0.75,
        bottom: 0.75,
        theme: "Literary",
        font: "Georgia",
        size: 11,
        leading: 1.45,
        spacing: 2,
        indent: 1.2,
        align: "justify",
        drop: false,
        recto: false,
        folios: true,
        header: "",
        ornament: "⁂",
        jacketTheme: "Botanical",
        coverTexture:"None",textureColor:"#ffffff",textureOpacity:8,textureScale:100,coverLayout:Object.keys(coverLayouts)[0],
        gradient: false,
        autoCoverPalette: true,
        frontX: 0, frontY: 0, frontZoom: 100, frontFit: "Fill",
        matchingColor: "",
        matchingInk: "",
        endColor: "#395f4a",
        coverColor: "#1d3934",
        ink: "#fff4d7",
        titleY: 27,
        titleSize: 38,
        coverAlign: "center",
        blurb: "",
        backFrame:"None",backFrameFinish:"Solid",backFrameHighlight:"#ffffff",backFrameShine:75,backFrameReflection:80,backFramePosition:"Safe area",backFrameColor:"#c7b78c",backFrameWeight:2,backFramePadding:5,backArtwork:"",backOpacity:30,backFade:"Uniform",backBlur:0,backZoom:100,backX:50,backY:50,
        spineLabel: book.title || "",
        spineSize:14, spineX:50, spineY:50, spineFinish:"Solid", spineTint:"#b4c3d1", spineHighlight:"#ffffff", spineShine:75, spineReflection:80,
        manualSpine: false,
        spine: 0.5,
        caliper: 0.0023,
        bleed: 0.125,
        imageX: 50,
        imageY: 50,
        jacket: "",
        layers: [],
    };
}

function button(action, label, primary = false) {
    return `<button type="button" data-action="${action}" class="${primary ? "bd-primary" : ""}">${label}</button>`;
}
function fields(d) {
    return {
        input: (key, label, type = "text", extra = "") =>
            `<label>${label}<input data-key="${key}" type="${type}" value="${esc(d[key])}" ${extra}></label>`,
        num: (key, label, min, max, step) =>
            `<label>${label}<input data-key="${key}" type="number" min="${min}" max="${max}" step="${step}" value="${d[key]}"></label>`,
        check: (key, label) =>
            `<label class="check"><input type="checkbox" data-key="${key}" ${d[key] ? "checked" : ""}>${label}</label>`,
        area: (key, label) => `<label>${label}<textarea data-key="${key}">${esc(d[key])}</textarea></label>`,
        select: (key, label, choices) =>
            `<label>${label}<select data-key="${key}">${choices
                .map((option) => {
                    const [value, text] = Array.isArray(option) ? option : [option, option];
                    return `<option value="${esc(value)}" ${String(d[key]) === String(value) ? "selected" : ""}>${esc(text)}</option>`;
                })
                .join("")}</select></label>`,
    };
}
function upload(key, label) {
    return `<label>${label}<input type="file" data-upload="${key}" accept="image/jpeg,image/png,image/webp"></label>`;
}
function panel(name, d, chapters, report) {
    const { input, num, check, area, select } = fields(d);
    if (name === "Structure")
        return [
            input("title", "Book title", "text", "required"),
            input("author", "Author"),
            input("language", "Language tag", "text", 'required pattern="[a-zA-Z]{2,8}(-[a-zA-Z0-9]{1,8})*"'),
            check("titlePage", "Generate a title page"),
            check("contents", "Generate a table of contents"),
            check("front", "Include manuscript front matter"),
            check("back", "Include manuscript back matter"),
            area("copyright", "Copyright page"),
            area("dedication", "Dedication"),
            area("acknowledgments", "Acknowledgments"),
            '<details><summary>Chapter order and headings (' + chapters.filter(c=>c.section==="body").length + ' manuscript chapters)</summary><div class="bd-fields">' +
                d.outline
                    .map((item, index) => {
                        const f = fields(item);
                        const chapter = chapters.find((c) => c.id === item.id);
                        return (
                            '<div class="bd-item" data-chapter="' +
                            index +
                            '"><strong>' +
                            esc(chapter.title) +
                            "</strong>" +
                            f.check("included", "Include in edition") +
                            f.input("heading", "Edition heading") +
                            (chapter.breaks
                                ? f.area("ornaments", "Scene breaks (one symbol per line, in order)")
                                : "") +
                            button("up", "Move earlier") +
                            button("down", "Move later") +
                            "</div>"
                        );
                    })
                    .join("") +
                "</div></details>",
            "<h3>Custom pages</h3>",
            ...d.pages.map((p, i) => {
                const f = fields(p);
                return `<div class="bd-item" data-page="${i}">${f.input("title", "Heading")}${f.area("text", "Page text")}${upload("illustration", "Page illustration")}${p.image ? f.input("caption", "Caption and alt text") + f.num("scale", "Image width (%)", 10, 100, 1) + button("clear-illustration", "Remove illustration") : ""}${f.select("before", "Insert before", [["", "End of manuscript"], ...chapters.map((c) => [c.id, c.title])])}${button("up", "Move up")}${button("remove", "Remove page")}</div>`;
            }),
            button("page", "Add custom page"),
        ].join("");
    if (name === "Interior")
        return [
            select("publisher", "Publishing platform", ["Custom", "Barnes & Noble Press"]),
            ...(d.publisher === "Barnes & Noble Press" ? [select("binding","Binding",["Paperback","Hardcover printed case","Hardcover dust jacket"]),select("stock","Ink and paper",["B&W / cream 50 lb","B&W / white 50 lb","B&W / groundwood 38 lb","Standard color / white 50 lb","Standard color / white 70 lb","Premium color / white 70 lb"]),select("finish","Cover finish",["Matte","Glossy"]),'<p>Confirm availability for your selected trim and binding in B&amp;N Press. Use their exact cover template dimensions.</p>'] : []),
            select("trim", "Trim size", d.publisher === "Barnes & Noble Press" ? bnTrims.map(v=>[v,v.replace(","," × ")+" in"]) : [
                ["custom", "Custom"],
                ["5,8", "5 × 8 in"],
                ["5.5,8.5", "5½ × 8½ in"],
                ["6,9", "6 × 9 in"],
                ["8.5,11", "8½ × 11 in"],
            ]),
            num("width", "Trim width (in)", 3, 15, 0.01),
            num("height", "Trim height (in)", 4, 18, 0.01),
            "<h3>Margins</h3>",
            ...["inside", "outside", "top", "bottom"].map((k) =>
                num(k, k[0].toUpperCase() + k.slice(1) + " (in)", 0.1, 3, 0.01),
            ),
            "<h3>Typography</h3>",
            select("theme", "Interior theme", Object.keys(themes)),
            select("font", "Typeface", [
                "Georgia",
                "Times New Roman",
                "Palatino",
                "Arial",
                "Verdana",
                "Courier New",
                ...(d.fontFile ? ["Uploaded font"] : []),
            ]),
            '<label>Upload typeface<input type="file" data-upload="font" accept=".woff,.woff2,.ttf,.otf"></label>',
            num("size", "Body size (pt)", 8, 24, 0.5),
            num("leading", "Line height", 1, 2.5, 0.05),
            num("indent", "Paragraph indent (em)", 0, 4, 0.1),
            num("spacing", "Paragraph spacing (pt)", 0, 24, 0.5),
            select("align", "Alignment", ["justify", "left"]),
            input("ornament", "Scene break"),
            input("header", "Running header"),
            check("drop", "Drop cap on chapter openings"),
            check("recto", "Start chapters on right-hand pages"),
            check("folios", "Print page numbers"),
            '<details data-section="advanced-interior"><summary>Advanced print typography</summary><div class="bd-fields"><p>Optional fine adjustments for the page proof, printed PDF and folded signatures. EPUB and Word retain their existing formatting behavior.</p>',
            select("chapterAlign", "Chapter heading alignment", ["center","left","right"]),
            check("hyphenation", "Automatic hyphenation (browser and language dependent)"),
            "<h3>Drop caps</h3><p>Applies when chapter-opening drop caps are enabled above.</p>",
            num("dropScale", "Letter size (em)", 2, 5, .1),
            num("dropGap", "Gap beside letter (em)", 0, 1, .01),
            num("dropOffset", "Vertical offset (em)", -.25, .5, .01),
            input("dropColor", "Letter color (hex; blank inherits)", "text", 'pattern="#[0-9a-fA-F]{6}" placeholder="#211e1c"'),
            "<h3>Scene breaks</h3>",
            select("sceneStyle", "Default break style", [["symbol","Existing symbol"],["rule","Thin rule"],["blank","Blank space"]]),
            num("sceneAbove", "Space above (em)", 0, 4, .1),
            num("sceneBelow", "Space below (em)", 0, 4, .1),
            num("sceneWidth", "Break width (%)", 10, 100, 1),
            button("reset-advanced-interior", "Restore original print styling"),
            "</div></details>",
            '<details data-section="page-furniture"><summary>Chapter openings, headers &amp; page numbers</summary><div class="bd-fields"><p>Optional print layout controls. Existing editions retain their original appearance until you change these.</p>',
            num("chapterHeadingScale","Chapter heading size (em)",1,3.5,.1),
            num("chapterHeadingTop","Space above chapter heading (em)",0,5,.1),
            num("chapterHeadingBottom","Space below chapter heading (em)",0,4,.1),
            select("chapterHeadingWeight","Chapter heading weight",["normal","bold"]),
            check("chapterHeadingItalic","Italic chapter headings"),
            check("openingNoIndent","No indent on opening paragraph"),
            "<h3>Running headers</h3>",
            select("runningMode","Header content",[["custom","Existing custom header"],["none","None"],["title","Book title"],["author","Author name"],["chapter","Current chapter"],["alternate","Author / chapter (alternating)"]]),
            select("runningAlign","Header position",["center","left","right","outside","inside"]),
            num("runningSize","Header size (pt)",6,14,.5),
            "<h3>Page numbers</h3>",
            select("folioAlign","Page number position",["center","left","right","outside","inside"]),
            num("folioSize","Page number size (pt)",6,14,.5),
            check("hideOpeningFolios","Hide page numbers on chapter openings"),
            button("reset-page-furniture","Restore original chapter and page styling"),
            "</div></details>",
            "<h3>Chapter illustrations</h3>",
            ...d.illustrations.map((i, index) => {
                const f = fields(i);
                return `<div class="bd-item" data-illustration="${index}">${f.select(
                    "chapter",
                    "Chapter",
                    chapters.map((c) => [c.id, c.title]),
                )}${f.num("paragraph", "After paragraph (0 for start)", 0, 99999, 1)}${f.input("caption", "Caption and alt text")}${f.num("width", "Width (%)", 5, 100, 1)}${f.select("align", "Position", ["left", "center", "right"])}${f.select("ratio", "Crop", ["Original", "1/1", "4/3", "3/2", "16/9"])}${f.num("x", "Horizontal crop (%)", 0, 100, 1)}${f.num("y", "Vertical crop (%)", 0, 100, 1)}${button("remove", "Remove illustration")}</div>`;
            }),
            ...(chapters.length ? [upload("chapter-image", "Add chapter illustration")] : []),
        ].join("");
    if (name === "Cover") {
        const layerControls = [...d.layers.map((layer, i) => {
                const f = fields({finish:"Solid",chromeTint:"#b4c3d1",chromeHighlight:"#ffffff",chromeShine:75,chromeReflection:80,gradientColor:"#7896b0",bevel:0,glow:0,stretchX:100,stretchY:100,opacity:100,vectorStroke:2,vectorFill:false,imageBrightness:100,imageContrast:100,imageSaturation:100,imageSepia:0,imageMask:"None",imageCrop:false,imageHeight:60,imageCropX:50,imageCropY:50,...layer});
                return `<details class="bd-item" data-layer="${i}" data-section="layer-${i}"><summary>${esc(layer.face)} · ${esc(layer.kind==="text"?layer.text||"Text":layer.kind)}</summary>${f.select("face", "Panel", ["front", "back", "spine"])}${layer.kind === "text" ? f.area("text", "Text") + f.num("size", "Type size (pt)", 6, 100, 1) + f.select("font", "Typeface", coverFontChoices(d)) + f.select("weight","Weight",["normal","bold"]) + f.num("spacing","Letter spacing (pt)",-3,20,.1) + f.select("align","Alignment",["left","center","right"]) + f.num("outline","Outline (px)",0,5,.5) + f.input("outlineColor","Outline color","color") + f.num("shadow","Shadow (px)",0,20,1) + f.select("finish","Lettering finish",["Solid","Chrome","Brushed silver","Gold","Steel blue","Custom gradient"]) + f.input("gradientColor","Gradient end color","color") + f.input("chromeTint","Chrome tint color","color") + f.input("chromeHighlight","Chrome highlight color","color") + f.num("chromeShine","Chrome shine (%)",0,100,1) + f.num("chromeReflection","Chrome reflection intensity (%)",0,100,1) + f.num("bevel","Bevel depth (px)",0,8,.5) + f.num("glow","Outer glow (px)",0,30,1) + f.num("stretchX","Horizontal stretch (%)",50,250,1) + f.num("stretchY","Vertical stretch (%)",50,250,1) : ""}${layer.kind === "ornament" ? f.select("ornament","Vector artwork",Object.keys(ornaments))+f.num("vectorStroke","Line weight",.5,8,.1)+f.check("vectorFill","Filled silhouette") : ""}${layer.kind==="image"?f.num("imageBrightness","Brightness (%)",20,200,1)+f.num("imageContrast","Contrast (%)",20,200,1)+f.num("imageSaturation","Saturation (%)",0,200,1)+f.num("imageSepia","Sepia (%)",0,100,1)+f.select("imageMask","Edge fade",["None","Soft edges","Fade bottom","Fade top"])+f.check("imageCrop","Crop to fixed height")+f.num("imageHeight","Crop height (%)",1,150,1)+f.num("imageCropX","Horizontal crop (%)",0,100,1)+f.num("imageCropY","Vertical crop (%)",0,100,1)+(layer.credit?`<p>${esc(layer.credit.title)} · ${esc(layer.credit.artist)} · ${esc(layer.credit.source)} · Public domain</p>`:""):""}${layer.kind !== "image" ? f.input("color", "Color", "color") : ""}${f.num("opacity","Opacity (%)",0,100,1)}${f.check("hidden","Hide layer")}${f.check("locked","Lock layer position")}${f.num("x", "Left (%)", -50, 100, 1)}${f.num("y", "Top (%)", -50, 100, 1)}${f.num("width", "Width (%)", 1, 150, 1)}${["shape","ornament"].includes(layer.kind) ? f.num("height", "Height (%)", 1, 150, 1) : ""}${f.num("angle", "Rotation (degrees)", -180, 180, 1)}${button("duplicate-layer","Duplicate layer")}${button("up", "Move behind previous layer")}${button("down","Move in front of next layer")}${button("remove", "Remove layer")}</details>`;
            })];
        const section=(id,title,open=false)=>`<details data-section="${id}" ${open?"open":""}><summary>${title}</summary><div class="bd-fields">`;
        const endSection="</div></details>";
        return [
            section("museum-artwork","Public-domain artwork library",true),
            '<p>Real paintings, prints and illustrations from the Art Institute of Chicago. Free public-domain images, no AI.</p>',
            button("museum-browser","Browse museum artwork",true),
            endSection,
            section("professional-layouts","Ready-to-edit genre layouts"),
            '<p>Typography-first designs, original vector linework and mathematical textures. No AI artwork or external image services. Applying a layout replaces cover styling and layers only after confirmation; a recovery copy is retained.</p>',
            select("coverLayout","Choose a layout",Object.keys(coverLayouts)),
            button("apply-cover-layout","Apply layout"),
            endSection,
            section("vector-assets","Decorations and textures"),
            select("coverTexture","Background texture",textures),
            input("textureColor","Texture color","color"),
            num("textureOpacity","Texture opacity (%)",0,100,1),
            num("textureScale","Texture scale (%)",50,300,1),
            '<p>Optional scalable line art. Add a decoration, then adjust the panel, color, size and position in its layer controls.</p>',
            ...Object.keys(ornaments).map(name=>button("ornament:"+name,name)),
            endSection,
            section("colors","Cover colors and template"),
            select("jacketTheme", "Cover template", Object.keys(jackets)),
            check("gradient", "Gradient background"),
            ...(d.gradient ? [input("endColor", "Gradient end color", "color")] : []),
            input("coverColor", "Cover color", "color"),
            input("ink", "Front lettering color", "color"),
            check("autoCoverPalette", "Automatically match back and spine to front artwork"),
            input("matchingColor", "Back and spine background", "color"),
            input("matchingInk", "Back and spine lettering", "color"),
            button("match-palette", "Match colors from front artwork"),
            button("reset-palette", "Use original cover colors"),
            endSection, section("front","Front cover lettering"),
            select("coverFont", "Front title and author font", coverFontChoices(d)),


            '<label>Upload custom typeface<input type="file" data-upload="font" accept=".woff,.woff2,.ttf,.otf"></label>',
            select("coverAlign", "Title alignment", ["left", "center", "right"]),
            num("titleSize", "Title size (pt)", 12, 88, 1),
            num("titleY", "Title position from top (%)", 0, 80, 1),
            ...layerControls.filter((_,i)=>d.layers[i].face==="front"), button("text","Add front text"), endSection,
            section("back","Back cover lettering"), select("backFont","Back cover font",coverFontChoices(d)), area("blurb", "Back cover copy"), ...layerControls.filter((_,i)=>d.layers[i].face==="back"), button("back-text","Add back text"), endSection,
            section("back-frame","Back text frame"), select("backFrame","Frame style",["None","Classic","Double line","Art Deco","Gothic","Victorian","Celtic","Fantasy vines","Royal diamonds","Sci-fi circuit","Industrial","Minimal corners","Rounded","Oval","Stars","Moon phases","Baroque","Geometric"]), select("backFramePosition","Frame position",["Safe area","Trim edge","Bleed edge"]), input("backFrameColor","Frame color / chrome tint","color"), select("backFrameFinish","Frame finish",["Solid","Chrome"]), input("backFrameHighlight","Chrome highlight","color"), num("backFrameShine","Chrome shine (%)",0,100,1), num("backFrameReflection","Chrome reflection (%)",0,100,1), num("backFrameWeight","Line thickness",1,8,0.5), num("backFramePadding","Space around text (%)",1,9,0.5), endSection,
            section("back-art","Faded back artwork"), upload("back-artwork","Back background image — drop or browse"), num("backOpacity","Image opacity (%)",0,100,1), select("backFade","Fade direction",["Uniform","Fade top","Fade bottom","Fade left","Fade right","Soft edges"]), num("backBlur","Blur (px)",0,20,1), num("backZoom","Zoom (%)",100,300,1), num("backX","Horizontal crop (%)",0,100,1), num("backY","Vertical crop (%)",0,100,1), button("clear-back-artwork","Remove back image"), endSection,
            section("spine","Spine lettering",true), select("spineFont","Spine font",coverFontChoices(d)),
            input("spineLabel", "Spine lettering"),
            num("spineSize","Spine type size (pt)",4,100,1), num("spineX","Spine text across (%)",0,100,1), num("spineY","Spine text along (%)",0,100,1), select("spineFinish","Spine lettering finish",["Solid","Chrome"]), input("spineTint","Spine chrome tint","color"), input("spineHighlight","Spine chrome highlight","color"), num("spineShine","Spine shine (%)",0,100,1), num("spineReflection","Spine reflection (%)",0,100,1), ...layerControls.filter((_,i)=>d.layers[i].face==="spine"), button("spine-text","Add spine text box"), button("sync-spine-font","Match spine to front text font"), endSection, section("print","Print dimensions"),
            num("bleed", "Bleed on each edge (in)", 0, 0.5, 0.001),
            num("caliper", "Printer’s spine factor (in per page)", 0.0001, 0.02, 0.00001),
            check("manualSpine", "Use printer-supplied spine width"),
            ...(d.manualSpine ? [num("spine", "Spine width (in)", 0, 4, 0.001)] : []),
            endSection, section("artwork","Cover artwork"),
            upload("front-cover", "Finished front cover — drop here or browse"),
            ...(d.frontArtwork ? [select("frontFit", "Artwork fit", ["Fill","Fit"]), num("frontZoom", "Artwork zoom (%)", 25, 300, 1), num("frontX", "Horizontal position (%)", -100, 100, 1), num("frontY", "Vertical position (%)", -100, 100, 1), button("reset-front-position", "Reset artwork position"), button("edit-artwork", "Edit embedded lettering (manual retouch)"), button("restore-artwork", "Restore original artwork"), button("clear-front", "Remove finished front cover")] : []),
            upload("jacket", "Full-wrap artwork — drop an image here or browse"),
            ...(d.jacket
                ? [
                      num("imageX", "Horizontal crop (%)", 0, 100, 1),
                      num("imageY", "Vertical crop (%)", 0, 100, 1),
                      button("clear-jacket", "Remove artwork"),
                  ]
                : []),

            button("shape", "Add shape"),
            upload("layer", "Add image layer — drop here or browse"), endSection,
        ].join("");
    }
    return `<h3>Print check</h3><div data-report>${report}</div>${button("print", "Print interior / Save PDF", true)}${button("print-selected", "Choose pages to print")}<p>Choose individual proof pages for this print job only. Original page numbers and margins are retained.</p>${button("wrap", "Print cover / Save PDF")}<p>In the print dialog, use 100% scale, enable background graphics and disable browser headers and footers. Confirm the paper size matches the proof.</p><h3>Home bookbinding signatures</h3>${select("signaturePages","Pages per signature",["4","8","12","16","20","24","32"])}${select("sheet","Paper sheet",["Letter","A4","Legal","Tabloid","A3"])}${button("signatures","Print folded signatures / Save PDF")}${button("signature-pages","Choose book pages for signatures")}${button("signature-batches","Choose whole signatures")}<p>Book page selection creates new folded groups. Whole-signature selection keeps the original groups, ideal for reprints.</p><p>Print landscape, actual size, duplex short-edge. Pages are imposed in pairs with blank padding. Do not upload signatures to a publishing service.</p><h3>Digital editions</h3>${button("epub", "Download EPUB")}${button("docx", "Download Word document")}<p>EPUB reflows to the reader’s screen. Word uses editable paragraphs and chapter headings.</p>`;
}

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
    if(cloud){
        try{
            const {data,error}=await cloud.from("book_designer_designs").select("design,revision").eq("user_id",owner).eq("book_key",bookKey).maybeSingle();
            if(error)throw error;
            cloudReady=true;
            if(data){cloudBackup=data.design;revision=data.revision;if(saved&&JSON.stringify(saved)!==JSON.stringify(data.design)){await saveDesign(key+":recovery:"+Date.now(),saved);if(mainStamp(saved)>mainStamp(data.design) || (mainStamp(saved)===mainStamp(data.design) && confirm("A different cloud design exists. Use this device's design instead? Cancel loads the cloud version. A local recovery copy is retained."))){saved=localBackup;}else saved=data.design;}else saved=data.design;}
            if(saved&&(!data||saved===localBackup&&data&&JSON.stringify(saved)!==JSON.stringify(data.design))){
                const q=cloud.from("book_designer_designs");
                const result=revision===null?await q.insert({user_id:owner,book_key:bookKey,design:saved}).select("revision").single():await q.update({design:saved,revision:revision+1,updated_at:new Date().toISOString()}).eq("user_id",owner).eq("book_key",bookKey).eq("revision",revision).select("revision").single();
                if(result.error)throw result.error;revision=result.data.revision;
            }
            if(saved)await saveDesign(key,saved);
        }catch(e){cloudReady=false;storageIssue="Cloud sync unavailable — local copy only.";}
    }
    const d = Object.assign(defaults(book, author), saved);
    d.matchingColor ||= d.coverColor;
    d.matchingInk ||= d.ink;
    const byId = new Map(chapters.map((ch) => [ch.id, ch]));
    let unavailableOutline = (d.outline || []).filter(item => !byId.has(item.id));
    const remembered = (d.outline || []).filter((item) => byId.has(item.id));
    const known = new Set(remembered.map((item) => item.id));
    d.outline = [
        ...remembered,
        ...chapters
            .filter((ch) => !known.has(ch.id))
            .map((ch) => ({ id: ch.id, included: true, heading: "", ornaments: "" })),
    ];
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
    let imageWarnings = await prepareImages(chapters);
    const dialog = document.createElement("dialog");
    dialog.className = "book-designer";
    dialog.setAttribute("aria-labelledby", "bd-title");
    dialog.innerHTML = `<header class="bd-header"><div><h2 id="bd-title">Book Designer</h2><small data-save role="status"></small></div><button type="button" class="bd-mobile-toggle" aria-expanded="false" aria-controls="bd-mobile-tools">Tools ▾</button><button type="button" class="bd-mobile-fullscreen" aria-pressed="false">Full screen</button>${button("recover-design", "Recover previous design")}${button("close", options.returnLabel || "Back to manuscript")}</header><div class="bd-main"><aside class="bd-tools" id="bd-mobile-tools"><button type="button" class="bd-mobile-done">Done — show preview</button><nav aria-label="Designer tools" class="bd-tabs">${["Structure", "Interior", "Cover", "Export"].map((n) => button(n, n)).join("")}</nav><div class="bd-fields"></div><p class="bd-error" role="alert"></p></aside><section class="bd-preview"><div class="bd-proofbar"><label>Proof <select data-view><option value="interior">Single pages</option><option value="spread">Facing pages (book spread)</option><option value="cover">Full cover</option><option value="bound">3D book cover</option></select></label><label data-turn hidden>Rotate 3D cover (or drag) <input type="range" min="-180" max="180" value="-28" data-angle></label><span data-count></span>${button("load-new-pages", "Load New Pages")}<span data-refresh-status role="status"></span><label title="Screen only; exports retain original colors">Preview appearance <select data-appearance><option value="original">Original paper</option><option value="cream">Soft cream</option><option value="dim">Dim</option><option value="dark">Dark</option></select></label><label>Zoom <select data-zoom><option value="fit">Fit width</option><option value=".5">50%</option><option value=".75">75%</option><option value="1">100%</option></select></label></div><div class="bd-frames"><iframe title="Interior page proof"></iframe><iframe title="Wraparound cover proof" hidden></iframe></div></section></div>`;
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
        original: ["#ffffff", "#211e1c", "#dad7d1"],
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
        frame.contentDocument.body.style.zoom =
            zoom === "fit" ? Math.max(0.1, Math.min(1.2, (frame.clientWidth - 28) / (width * 96))) : zoom;
    }
    let interiorKey=null, interiorChecks=null;
    function render(forceInterior=false) {
        clearTimeout(timer);
        const layoutKey=JSON.stringify([d.title,d.author,d.titlePage,d.copyright,d.dedication,d.contents,d.front,d.back,d.pages,d.outline,d.illustrations,d.acknowledgments,d.width,d.height,d.inside,d.outside,d.top,d.bottom,d.font,d.fontFile,d.size,d.leading,d.spacing,d.indent,d.align,d.drop,d.recto,d.folios,d.header,d.ornament,d.language,...Object.keys(advancedInteriorDefaults).map(k=>d[k]),...Object.keys(pageFurnitureDefaults).map(k=>d[k])]);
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

    function openMuseumBrowser(){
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
                        if(importing||busy)return;importing=true;add.disabled=true;feedback.textContent="Verifying rights and downloading full-resolution artwork…";
                        try{
                            const {file,credit}=await downloadMuseumArt(item,controller.signal);
                            const before=d.layers.length;
                            await importArtwork({dataset:{upload:"layer"}},file,{face:browser.querySelector("[data-face]").value,x:10,y:10,width:80,credit});
                            if(d.layers.length===before)throw new Error(error.textContent||"Import failed.");
                            view="cover";render();browser.close();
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
    async function importArtwork(el, file, placement = null) {
        if (busy) return;
        error.textContent = "";
        try {
            if (el.dataset.upload === "font") {
                if (!/\.(woff2?|ttf|otf)$/i.test(file.name))
                    throw new Error("Choose a WOFF, WOFF2, TTF, or OTF font.");
                const data = await file.arrayBuffer();
                const face = new FontFace("Uploaded font", data);
                await face.load();
                const src = await new Promise((resolve, reject) => {
                    const reader = new FileReader();
                    reader.onload = () => resolve(reader.result);
                    reader.onerror = () => reject(reader.error);
                    reader.readAsDataURL(new Blob([data], { type: "application/octet-stream" }));
                });
                d.fontFile = src;
                d.fontExtension = file.name.split(".").pop().toLowerCase();
                d.font = "Uploaded font";
                await installFont();
                changed(true);
                return;
            }
            if (!["image/jpeg", "image/png", "image/webp"].includes(file.type))
                throw new Error("Choose a JPEG, PNG, or WebP image.");
            const src = await new Promise((resolve, reject) => {
                const r = new FileReader();
                r.onload = () => resolve(r.result);
                r.onerror = () => reject(r.error);
                r.readAsDataURL(file);
            });
            const test = new Image();
            test.src = src;
            await test.decode();
            if (el.dataset.upload === "chapter-image") {
                d.illustrations.push({
                    chapter: chapters[0].id,
                    paragraph: 0,
                    image: src,
                    caption: "",
                    width: 80,
                    align: "center",
                    ratio: "Original",
                    x: 50,
                    y: 50,
                    pixels: test.naturalWidth,
                    aspect: test.naturalWidth + "/" + test.naturalHeight,
                });
            } else if (el.dataset.upload === "back-artwork") {
                d.backArtwork=src; d.backArtworkPixels=test.naturalWidth;
            } else if (el.dataset.upload === "front-cover") {
                d.originalFrontArtwork = src;
                d.artworkProject = null; d.frontArtwork = src;
                d.frontX = d.frontY = 0; d.frontZoom = 100; d.frontFit = "Fill";
                d.frontArtworkPixels = test.naturalWidth;
                d.jacket = "";
                if (d.autoCoverPalette) { try { matchPalette(test); } catch {} }
            } else if (el.dataset.upload === "layer") {
                d.layers.push({ ...layer("image"), ...placement, src, pixels: test.naturalWidth });
                if (d.autoCoverPalette && (!placement || placement.face === "front") && !placement?.credit) matchPalette(test);
            }
            else if (el.dataset.upload === "illustration") {
                const [list, index] = group(el);
                Object.assign(list[index], {
                    image: src,
                    scale: 100,
                    pixels: test.naturalWidth,
                    aspect: test.naturalWidth + "/" + test.naturalHeight,
                    caption: list[index].caption || "",
                });
            } else {
                d.artworkProject = null; d.frontArtwork = "";
                d.jacket = src;
                d.jacketPixels = test.naturalWidth;
            }
            changed(true);
        } catch (err) {
            error.textContent = err.message;
        }
    }
    const isFileDrag = e => Array.from(e.dataTransfer?.types || []).includes("Files");
    function dropInput(e) {
        return e.target.closest("label")?.querySelector('input[data-upload="back-artwork"],input[data-upload="front-cover"],input[data-upload="jacket"],input[data-upload="layer"]');
    }
    function highlight(el, active) {
        if (el) { el.style.outline = active ? "2px dashed #429bce" : ""; el.style.outlineOffset = active ? "-2px" : ""; }
    }
    fieldPane.addEventListener("dragover", e => {
        const input = dropInput(e);
        if (!input || !isFileDrag(e)) return;
        e.preventDefault(); e.dataTransfer.dropEffect = "copy"; highlight(input.closest("label"), true);
    });
    fieldPane.addEventListener("dragleave", e => highlight(dropInput(e)?.closest("label"), false));
    fieldPane.addEventListener("drop", e => {
        const input = dropInput(e);
        if (!input || !isFileDrag(e)) return;
        e.preventDefault(); highlight(input.closest("label"), false);
        if (e.dataTransfer.files.length !== 1) { error.textContent = "Drop one cover image at a time."; return; }
        void importArtwork(input, e.dataTransfer.files[0]);
    });
    const proofDoc = cover.contentDocument;
    proofDoc.addEventListener("dragover", e => {
        if (!isFileDrag(e)) return;
        e.preventDefault();
        e.dataTransfer.dropEffect = view === "cover" && !busy && e.target.closest(".face") ? "copy" : "none";
        if (view === "cover" && !busy) highlight(e.target.closest(".face"), true);
    });
    proofDoc.addEventListener("dragleave", e => highlight(e.target.closest(".face"), false));
    proofDoc.addEventListener("drop", e => {
        if (!isFileDrag(e)) return;
        e.preventDefault();
        const face = e.target.closest(".face");
        proofDoc.querySelectorAll(".face").forEach(el => highlight(el, false));
        if (view !== "cover" || busy || !face) { error.textContent = "Switch to Full cover and drop onto the front or back, or use Full-wrap artwork."; return; }
        if (e.dataTransfer.files.length !== 1) { error.textContent = "Drop one cover image at a time."; return; }
        if (face.classList.contains("front")) { void importArtwork({dataset:{upload:"front-cover"}}, e.dataTransfer.files[0]); return; }
        const rect = face.getBoundingClientRect();
        const placement = {face: face.classList.contains("back") ? "back" : "front", x: Math.max(0, Math.min(40, Math.round((e.clientX-rect.left)/rect.width*100-30))), y: Math.max(0, Math.min(70, Math.round((e.clientY-rect.top)/rect.height*100-15))), width:60};
        void importArtwork({dataset:{upload:"layer"}}, e.dataTransfer.files[0], placement);
    });
    async function installFont() {
        if (!d.fontFile) return;
        await Promise.all(
            [interior, cover].map(async (frame) => {
                const face = new FontFace("Uploaded font", 'url("' + d.fontFile + '")');
                await face.load();
                frame.contentDocument.fonts.add(face);
            }),
        );
    }
    // Moving a layer updates its stored position in trim-relative coordinates.
    const coverDoc = cover.contentDocument;
    let drag, rotationDrag, artworkDrag;
    coverDoc.addEventListener("dragstart", e => { if (view === "bound") e.preventDefault(); });
    coverDoc.addEventListener("pointerdown", (e) => {
        if (view === "bound" && !busy && e.button === 0 && e.isPrimary) {
            const target = coverDoc.body;
            rotationDrag = { id: e.pointerId, x: e.clientX, y: e.clientY, angle, tilt };
            target.setPointerCapture(e.pointerId);
            target.style.cursor = "grabbing";
            e.preventDefault();
            return;
        }
        const panel = e.target.closest(".face.front");
        const artwork = !e.target.closest("[data-layer-index]") && panel?.querySelector(".front-artwork");
        if (artwork && view === "cover" && !busy && e.button === 0 && e.isPrimary) {
            clearTimeout(timer);
            artworkDrag = {id:e.pointerId, el:artwork, panel, rect:panel.getBoundingClientRect(), startX:e.clientX,startY:e.clientY,x:Number(d.frontX)||0,y:Number(d.frontY)||0};
            panel.setPointerCapture(e.pointerId); panel.style.cursor="grabbing"; e.preventDefault(); return;
        }
        const el = e.target.closest("[data-layer-index]");
        if (!el || view !== "cover" || busy || e.button !== 0) return;
        const layer = d.layers[Number(el.dataset.layerIndex)];
        if(!layer || layer.locked===true)return;
        const rect = el.parentElement.getBoundingClientRect();
        drag = { el, layer, rect, startX: e.clientX, startY: e.clientY, x: layer.x, y: layer.y };
        el.setPointerCapture(e.pointerId);
        e.preventDefault();
    });
    coverDoc.addEventListener("pointermove", (e) => {
        if (rotationDrag && rotationDrag.id === e.pointerId) {
            if (view !== "bound") { finishRotation(e); return; }
            angle = ((rotationDrag.angle + (e.clientX - rotationDrag.x) * .65 + 180) % 360 + 360) % 360 - 180;
            tilt = Math.max(-35, Math.min(35, rotationDrag.tilt - (e.clientY - rotationDrag.y) * .35));
            updateRotation();
            return;
        }
        if (artworkDrag && artworkDrag.id === e.pointerId) {
            const a=artworkDrag, clamp=v=>Math.max(-100,Math.min(100,Math.round(v)));
            d.frontX=clamp(a.x+(e.clientX-a.startX)*100/a.rect.width);
            d.frontY=clamp(a.y+(e.clientY-a.startY)*100/a.rect.height);
            a.el.style.transform=`translate(${d.frontX}%,${d.frontY}%) scale(${d.frontZoom/100})`;
            return;
        }
        if (!drag) return;
        const { el, layer, rect, startX, startY, x, y } = drag;
        const clamp = (v) => Math.max(-50, Math.min(100, Math.round(v)));
        layer.x = clamp(x + ((e.clientX - startX) * 100) / rect.width);
        layer.y = clamp(y + ((e.clientY - startY) * 100) / rect.height);
        el.style.left = layer.x + "%";
        el.style.top = layer.y + "%";
    });
    function finishArtwork(e) {
        if (!artworkDrag || artworkDrag.id !== e.pointerId) return;
        const panel=artworkDrag.panel; artworkDrag=null; panel.style.cursor="grab";
        if(panel.hasPointerCapture(e.pointerId)) panel.releasePointerCapture(e.pointerId);
        changed(true);
    }
    for(const event of ["pointerup","pointercancel","lostpointercapture"]) coverDoc.addEventListener(event,finishArtwork);
    function finishDrag() {
        if (!drag) return;
        drag = null;
        changed(true);
    }
    function finishRotation(e) {
        if (!rotationDrag || rotationDrag.id !== e.pointerId) return;
        rotationDrag = null;
        coverDoc.body.style.cursor = view === "bound" ? "grab" : "";
        if (coverDoc.body.hasPointerCapture(e.pointerId)) coverDoc.body.releasePointerCapture(e.pointerId);
    }
    for (const event of ["pointerup", "pointercancel", "lostpointercapture"]) coverDoc.addEventListener(event, finishRotation);
    coverDoc.addEventListener("pointerup", finishDrag);
    coverDoc.addEventListener("pointercancel", finishDrag);
    const observer = new ResizeObserver(showView);
    observer.observe(dialog.querySelector(".bd-frames"));
    async function recoverDesign() {
        const rows = await listDesignRecovery(key);
        if(localBackup) rows.unshift({key:"Device copy at opening",design:localBackup});
        if(cloudBackup) rows.unshift({key:"Cloud copy at opening",design:cloudBackup});
        const current=structuredClone(d);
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
                const next=Object.assign(defaults(book,author),structuredClone(v));
                const old=(next.outline||[]).filter(item=>byId.has(item.id)), known=new Set(old.map(item=>item.id));
                next.outline=[...old,...chapters.filter(ch=>!known.has(ch.id)).map(ch=>({id:ch.id,included:true,heading:"",ornaments:""}))];
                const doc=frame.contentDocument;doc.head.replaceChildren();const style=doc.createElement("style");style.textContent=interiorStyles(next);doc.head.append(style);
                if(next.fontFile){const font=new FontFace("Uploaded font",'url("'+next.fontFile+'")');await font.load();doc.fonts.add(font);}
                await doc.fonts.ready;
                const proof=paginate(doc,editionSections(chapters,next),next);
                const page=Number(recovery.querySelector("input").value);
                const target=doc.body.children[page-1];if(!target)throw Error("Page not present. Edition has "+proof.count+" pages.");
                target.scrollIntoView();result.textContent=proof.count+" pages. "+(proof.issues.join(" ")||"Compare the selected page with your printed copy.");
                candidate=next;previewed=Number(select.value);restore.disabled=false;
            }catch(err){result.textContent=err.message;}
        };
        restore.onclick=async()=>{
            if(!candidate||previewed!==Number(select.value)||!confirm("Restore this saved design? Your current design will be backed up first."))return;
            try{
                await saveDesign(key+":recovery:"+Date.now(),current);
                const missing=(rows[previewed].design.outline||[]).filter(item=>!byId.has(item.id));
                for(const k of Object.keys(d))delete d[k];Object.assign(d,candidate);unavailableOutline=missing;
                await installFont();showPanel();render();await persist();recovery.close();
            }catch(err){result.textContent=err.message;}
        };
        recovery.querySelector("[data-cancel]").onclick=()=>recovery.close();
        recovery.addEventListener("close",()=>recovery.remove(),{once:true});
    }

    async function choosePrintPages(mode="pages"){
        view="interior";render(true);
        if(blocked)throw new Error("Resolve the interior layout or missing-image issues before printing.");
        const doc=interior.contentDocument;
        const pages=[...doc.body.querySelectorAll(":scope > .page")];
        if(!pages.length)throw new Error("No pages available to print.");
        const signatureMode=mode!=="pages",whole=mode==="signature-batches",size=Number(d.signaturePages);
        const entries=whole?Array.from({length:Math.ceil(pages.length/size)},(_,i)=>({name:"Signature "+(i+1),excerpt:"Book pages "+(i*size+1)+"–"+Math.min((i+1)*size,pages.length)+" · "+Math.ceil(Math.min(size,pages.length-i*size)/4)+" folded sheets"})):pages.map((page,i)=>({name:"Page "+(i+1),excerpt:(page.querySelector(".body>h1")?.textContent||page.querySelector(".body")?.textContent||"Blank page").replace(/\s+/g," ").trim().slice(0,100)||"Blank page"}));
        const picker=document.createElement("dialog");
        picker.className="bd-print-picker";
        picker.setAttribute("aria-label","Select pages to print");
        picker.innerHTML='<header><h2>Choose pages to print</h2><button type="button" data-cancel>Cancel</button></header><p>Uncheck pages to skip. This is temporary and does not change your book. Original page numbers and left/right margins are preserved.</p><div class="bd-print-actions"><button type="button" data-all>Select all</button><button type="button" data-none>Clear all</button><button type="button" data-odd>Odd pages</button><button type="button" data-even>Even pages</button></div><form><label>Page ranges (optional)<input type="text" data-range placeholder="1-5, 8, 12-15"></label><button type="submit">Select range</button></form><p role="status" data-count></p><div data-pages></div><footer><button type="button" data-print>Print selected / Save PDF</button></footer>';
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
            let frame;
            try{
                if(signatureMode){
                    await printSignatures(doc,d,whole?{signatureIndices:[...selected]}:{pageIndices:[...selected]});
                    picker.close();return;
                }
                // Print a separate copy: never delete or reflow the live proof.
                frame=document.createElement("iframe");frame.title="Selected pages print copy";
                Object.assign(frame.style,{position:"fixed",left:"-100000px",top:"0",width:"1200px",height:"1200px",border:"0"});
                document.body.append(frame);
                const target=frame.contentDocument;
                target.title=doc.title+" — selected pages";
                const style=target.createElement("style");
                style.textContent=interiorStyles(d)+"\n@media print{.page:last-child{break-after:auto}}";
                target.head.append(style);
                if(doc.documentElement.lang)target.documentElement.lang=doc.documentElement.lang;
                for(const [i,page] of pages.entries()){
                    if(!selected.has(i))continue;
                    const clone=target.importNode(page,true);
                    // Preserve original physical page parity even after skipped pages.
                    clone.style.paddingLeft=(i%2?d.outside:d.inside)+"in";
                    clone.style.paddingRight=(i%2?d.inside:d.outside)+"in";
                    for(const [key,cls] of [["runningAlign","running"],["folioAlign","folio"]]){
                        const align=d[key],el=clone.querySelector("."+cls);
                        if(!el||!["left","right","inside","outside"].includes(align))continue;
                        el.style.left=(i%2?d.outside:d.inside)+"in";el.style.right=(i%2?d.inside:d.outside)+"in";
                        el.style.textAlign=align==="outside"?(i%2?"left":"right"):align==="inside"?(i%2?"right":"left"):align;
                    }
                    target.body.append(clone);
                }
                await target.fonts.ready;
                await Promise.all([...target.images].map(img=>img.decode()));
                const win=frame.contentWindow;
                win.addEventListener("afterprint",()=>frame?.remove(),{once:true});
                win.focus();win.print();
                picker.close();
                // Fallback cleanup for browsers that do not dispatch afterprint.
                setTimeout(()=>frame?.remove(),600000);
            }catch(err){frame?.remove();summary.textContent=err.message||"Could not print selected pages.";}
            finally{printing=false;print.disabled=!selected.size;picker.querySelector("[data-cancel]").disabled=false;}
        };
        document.body.append(picker);picker.showModal();update();
    }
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
        if(mobile.matches&&dialog.dataset.mobileTools==="open"){mobileTools(false);return;}
        void close();
    });
    dialog.addEventListener("click", async (e) => {
        const btn = e.target.closest("[data-action]");
        if (!btn || busy) return;
        const a = btn.dataset.action;
        error.textContent = "";
        if (a === "close") return close();
        if (["print-selected","signature-pages","signature-batches"].includes(a)) { try { await choosePrintPages(a==="print-selected"?"pages":a); } catch(err) { error.textContent=err.message; } return; }
        if (a === "museum-browser") { openMuseumBrowser(); return; }
        if (a === "reset-page-furniture") { Object.assign(d, pageFurnitureDefaults); changed(true); return; }
        if (a === "reset-advanced-interior") { Object.assign(d, advancedInteriorDefaults); changed(true); return; }
        if (a === "make-main-cover") {
            busy = true; btn.disabled = true;
            const feedback = fieldPane.querySelector("[data-main-cover-status]");
            try {
                await saveQueue;
                // Retry cloud synchronization explicitly, using the current revision.
                if (cloud && !cloudReady) {
                    try {
                        const {data,error:readError}=await cloud.from("book_designer_designs").select("design,revision").eq("user_id",owner).eq("book_key",bookKey).maybeSingle();
                        if(readError) throw readError;
                        if(data?.design) await saveDesign(key+":recovery:"+Date.now(),data.design);
                        revision=data?.revision ?? null; cloudReady=true;
                    } catch { cloudReady=false; }
                }
                d.mainVersionAt = Date.now();
                const snapshot=structuredClone(d); snapshot.outline.push(...unavailableOutline);
                await saveDesign(key+":recovery:"+d.mainVersionAt,snapshot);
                const ok=await persist();
                feedback.textContent=ok && (!cloud || cloudReady) ? "MAIN version saved successfully." : "Main version saved as a device recovery copy; account sync not confirmed.";
            } catch(err) { feedback.textContent="Could not save MAIN version: "+(err.message||"Storage unavailable."); }
            finally { busy=false; btn.disabled=false; }
            return;
        }
        if (a === "load-new-pages") {
            busy = true;
            btn.disabled = true;
            const feedback = dialog.querySelector("[data-refresh-status]");
            feedback.textContent = "Loading manuscript…";
            try {
                const previousCount = count;
                if (!options.loadBook) throw new Error("Reopen Book Designer from the editor to enable manuscript refresh.");
                const latest = await options.loadBook();
                if (!latest) throw new Error("Manuscript not found.");
                const fresh = readChapters(latest);
                const seen = new Set(byId.keys());
                const additions = fresh.filter(ch => !seen.has(ch.id));
                const edits = fresh.filter(ch => { const old = byId.get(ch.id); return old && (old.html !== ch.html || old.title !== ch.title || old.section !== ch.section); });
                // Refresh existing manuscript text without replacing edition settings or order.
                const incoming = new Map(fresh.map(ch => [ch.id, ch]));
                const merged = [...chapters.map(ch => incoming.get(ch.id) || ch), ...additions];
                const warnings = await prepareImages(merged);
                if (!dialog.open) return;
                chapters.splice(0, chapters.length, ...merged);
                byId.clear();
                for (const ch of chapters) byId.set(ch.id, ch);
                const known = new Set(d.outline.map(item => item.id));
                for (const ch of additions) {
                    if (known.has(ch.id)) continue;
                    const remembered = unavailableOutline.find(item => item.id === ch.id);
                    d.outline.push(remembered || {id: ch.id, included: true, heading: "", ornaments: ""});
                    known.add(ch.id);
                }
                unavailableOutline = unavailableOutline.filter(item => !byId.has(item.id));
                imageWarnings = warnings;
                interiorKey = null;
                changed(true);
                render(true);
                const delta = count - previousCount;
                feedback.textContent = `Manuscript refreshed: ${count} pages (${delta >= 0 ? "+" : ""}${delta}); ${additions.length} new, ${edits.length} updated chapters.`;
            } catch (err) {
                feedback.textContent = "Could not refresh manuscript.";
                error.textContent = err.message || "Try again.";
            } finally {
                busy = false;
                btn.disabled = false;
            }
            return;
        }
        if (a === "recover-design") {try{await recoverDesign();}catch(err){error.textContent=err.message;}return;}
        if (["Structure", "Interior", "Cover", "Export"].includes(a)) {
            const invalid = fieldPane.querySelector(":invalid");
            if (invalid) return invalid.reportValidity();
            tab = a;
            if (a === "Cover") view = "cover";
            if (a === "Structure" || a === "Interior") view = "interior";
            showPanel();
            render();
            return;
        }
        if (a === "sync-spine-font") { const text=[...d.layers].reverse().find(l=>l.kind==="text"&&l.face==="front"); d.spineFont=text?.font||d.coverFont||d.font; changed(true); return; }
        if (a === "edit-artwork") { await editArtwork(); return; }
        if (a === "restore-artwork") { if(d.originalFrontArtwork && confirm("Restore original artwork?")) {d.artworkProject=null;d.frontArtwork=d.originalFrontArtwork; changed(true);} return; }
        if (a === "reset-front-position") { d.frontX=d.frontY=0; d.frontZoom=100; d.frontFit="Fill"; changed(true); return; }
        if (a === "clear-back-artwork") {d.backArtwork="";changed(true);return;}
        if (a === "clear-front") { d.artworkProject = null; d.frontArtwork = ""; changed(true); return; }
        if (a === "reset-palette") { d.autoCoverPalette=false; d.matchingColor = d.coverColor; d.matchingInk = d.ink; changed(true); return; }
        if (a === "match-palette") {
            const front = [...d.layers].reverse().find(l => l.kind === "image" && l.face === "front");
            if (!front && !d.frontArtwork) { error.textContent = "Add front-cover artwork first."; return; }
            try { const image = new Image(); image.src = d.frontArtwork || front.src; await image.decode(); matchPalette(image); changed(true); } catch(err) { error.textContent = err.message; }
            return;
        }
        if(a==="apply-cover-layout"){
            const patch=layoutPatch(d.coverLayout,d);
            if(!patch)return;
            if(d.frontArtwork||d.jacket||d.backArtwork){error.textContent="This edition uses uploaded cover artwork. Create a separate edition or remove that artwork before applying a typography layout.";return;}
            if(!confirm("Apply this cover layout? Current cover styling and layers will be replaced. A device recovery copy will be saved first."))return;
            busy=true;
            try{await saveQueue;const snapshot=structuredClone(d);snapshot.outline.push(...unavailableOutline);await saveDesign(key+":recovery:"+Date.now(),snapshot);Object.assign(d,patch);changed(true);}
            catch(err){error.textContent="Layout not applied: "+(err.message||"Recovery copy failed.");}
            finally{busy=false;}
            return;
        }
        if(a.startsWith("ornament:")){
            const name=a.slice(9);
            if(!Object.hasOwn(ornaments,name))return;
            d.layers.push({...layer("ornament"),ornament:name,vectorStroke:1.4,vectorFill:false,x:35,y:12,width:30,height:20,opacity:100});
            changed(true);
            const item=fieldPane.querySelector('[data-layer="'+(d.layers.length-1)+'"]');if(item){item.open=true;item.parentElement.closest("details")?.setAttribute("open","");item.scrollIntoView({block:"nearest"});}
            return;
        }
        const [list, index] = group(btn);
        if(a==="duplicate-layer"&&list===d.layers){const copy=structuredClone(list[index]);copy.x=Math.min(100,Number(copy.x)+3);copy.y=Math.min(100,Number(copy.y)+3);copy.locked=false;list.splice(index+1,0,copy);}
        else if (a === "remove") list.splice(index, 1);
        else if (a === "up" && index > 0) [list[index - 1], list[index]] = [list[index], list[index - 1]];
        else if (a === "down" && index < list.length - 1)
            [list[index + 1], list[index]] = [list[index], list[index + 1]];
        else if (a === "page") d.pages.push({ title: "Custom page", text: "", before: "" });
        else if(a==="back-text"){d.layers.push({...layer("text"),face:"back"});}
        else if(a==="spine-text"){d.layers.push({...layer("text"),face:"spine",text:"Author name",x:0,y:70,width:100,size:14,font:d.spineFont||d.coverFont||d.font});}
        else if (a === "text" || a === "shape") d.layers.push(layer(a));
        else if (a === "clear-illustration") delete list[index].image;
        else if (a === "clear-jacket") d.jacket = "";
        else if (["print", "wrap", "epub", "docx", "signatures"].includes(a)) {
            busy = true;
            btn.disabled = true;
            try {
                render(a==="signatures");
                const sections = editionSections(chapters, d);
                if (!sections.length) throw new Error("Add a chapter or custom page first.");
                if (a === "epub") await exportEpub(sections, d);
                else if (a === "docx") await exportWord(sections, d);
                else {
                    if (blocked)
                        throw new Error(
                            "Resolve the interior layout or missing-image issues before printing.",
                        );
                    if(a === "signatures"){const screenCss = comfortStyle.textContent, spreadCss = spreadStyle.textContent; comfortStyle.textContent = ""; spreadStyle.textContent = ""; try { await printSignatures(interior.contentDocument,d); } finally { comfortStyle.textContent = screenCss; spreadStyle.textContent = spreadCss; } return;}
                    if(d.publisher === "Barnes & Noble Press" && a === "wrap") throw new Error("Use the exact B&N Press cover template for your binding. Generic wrap export is not validated for B&N Press.");
                    if(d.publisher === "Barnes & Noble Press" && (count < 18 || count > (d.width===11&&d.height===8.5?400:800) || !bnTrims.includes([d.width,d.height].join(",")))) throw new Error("Check B&N Press trim size and page count.");
                    view = a === "print" ? "interior" : "cover";
                    render();
                    const frame = a === "print" ? interior : cover;
                    await Promise.all([...frame.contentDocument.images].map((img) => img.decode()));
                    frame.contentWindow.focus();
                    frame.contentWindow.print();
                }
            } catch (err) {
                error.textContent = err.message || "Export failed.";
            } finally {
                busy = false;
                btn.disabled = false;
            }
            return;
        }
        changed(true);
        if(["spine-text","back-text","text","shape"].includes(a)){const el=fieldPane.querySelector(`[data-layer="${d.layers.length-1}"]`);if(el){el.open=true;el.closest("details[data-section]:not([data-layer])")?.setAttribute("open","");el.scrollIntoView({block:"nearest"});}}
    });
    await installFont();
    showPanel();
    render();
}
