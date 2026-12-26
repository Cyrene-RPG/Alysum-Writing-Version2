import { coverFontChoices } from "./book-cover-fonts.js";
import {
    themes,
    advancedInteriorDefaults,
    pageFurnitureDefaults,
    escapeText as esc,
} from "./book-interior.js";
import { ornaments, textures, coverLayouts } from "./book-cover-assets.js";
import { plainTextFromHtml } from "./book-designer-import.js";

export const bnTrims = ["4,6","4.25,7","4.37,7","5,8","5.06,7.81","5.25,8","5.5,8.25","5.5,8.5","5.83,8.27","6,9","6.14,9.21","7,10","7.5,9.25","8,8","8,10","8.25,11","8.268,11.693","8.5,8.5","8.5,11","11,8.5"];

export const jackets = {
    Botanical: ["#1d3934", "#fff4d7", "#395f4a", "center", 38, 27],
    Noir: ["#151826", "#ffe5cc", "#582c46", "left", 48, 18],
    Linen: ["#f5ebda", "#3a2c22", "#e5d4b9", "center", 32, 35],
    Ocean: ["#193c64", "#f9f5dd", "#23959a", "left", 42, 23],
};
export function defaults(book, author) {
    return {
        ...advancedInteriorDefaults,
        ...pageFurnitureDefaults,
        openingNoIndent: true,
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
        spacing: 0,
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

export function button(action, label, primary = false) {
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
    return `<label class="bd-upload">${label}<input type="file" data-upload="${key}" accept="image/jpeg,image/png,image/webp"></label>`;
}
export function panel(name, d, chapters, report) {
    const { input, num, check, area, select } = fields(d);
    if (name === "Structure")
        return [
            input("title", "Book title", "text", "required"),
            input("author", "Author"),
            "<h3>Add chapters</h3>",
            "<p>Paste text into a blank chapter, bring in parts of other books, or upload a manuscript file. Added chapters stay with this edition.</p>",
            '<label>Paste text<textarea data-paste-box class="bd-paste" placeholder="Paste a chapter, or a whole manuscript with chapter titles…"></textarea></label>',
            button("add-pasted-text", "Add pasted text"),
            button("add-blank-chapter", "Add blank chapter"),
            button("import-chapters", "Add chapters from another book"),
            button("import-file", "Upload chapters from a file"),
            ...(d.importedChapters || []).map((chapter) => chapter.editable
                ? `<div class="bd-item" data-import="${esc(chapter.id)}"><label>Chapter title<input data-import-field="title" value="${esc(chapter.title)}"></label><label>Paste chapter text<textarea data-import-field="text" class="bd-paste" placeholder="Paste this chapter here…">${esc(chapter.text || plainTextFromHtml(chapter.html))}</textarea></label>${button("remove-import", "Remove from edition")}</div>`
                : `<div class="bd-item" data-import="${esc(chapter.id)}"><strong>${esc(chapter.title)}</strong><p>${esc(chapter.sourceLabel || "Added chapter")}</p>${button("remove-import", "Remove from edition")}</div>`),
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
                        if (!chapter) return "";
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
