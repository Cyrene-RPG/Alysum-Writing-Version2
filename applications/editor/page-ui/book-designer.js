import {
    themes,
    readChapters,
    editionSections,
    interiorStyles,
    paginate,
    escapeText as esc,
} from "./book-interior.js";
import { printSignatures } from "./book-signatures.js";
const bnTrims = ["4,6","4.25,7","4.37,7","5,8","5.06,7.81","5.25,8","5.5,8.25","5.5,8.5","5.83,8.27","6,9","6.14,9.21","7,10","7.5,9.25","8,8","8,10","8.25,11","8.268,11.693","8.5,8.5","8.5,11","11,8.5"];
import { drawCover, coverSize, proofCover } from "./book-cover.js?v=20261206retouch2";
import { exportEpub, exportWord } from "./book-files.js";
import { readDesign, saveDesign } from "./book-storage.js";

const jackets = {
    Botanical: ["#1d3934", "#fff4d7", "#395f4a", "center", 38, 27],
    Noir: ["#151826", "#ffe5cc", "#582c46", "left", 48, 18],
    Linen: ["#f5ebda", "#3a2c22", "#e5d4b9", "center", 32, 35],
    Ocean: ["#193c64", "#f9f5dd", "#23959a", "left", 42, 23],
};
function defaults(book, author) {
    return {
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
        spineLabel: book.title || "",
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
            '<details><summary>Chapter order and headings</summary><div class="bd-fields">' +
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
    if (name === "Cover")
        return [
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
            select("coverAlign", "Title alignment", ["left", "center", "right"]),
            num("titleSize", "Title size (pt)", 12, 88, 1),
            num("titleY", "Title position from top (%)", 0, 80, 1),
            area("blurb", "Back cover copy"),
            input("spineLabel", "Spine lettering"),
            num("bleed", "Bleed on each edge (in)", 0, 0.5, 0.001),
            num("caliper", "Printer’s spine factor (in per page)", 0.0001, 0.02, 0.00001),
            check("manualSpine", "Use printer-supplied spine width"),
            ...(d.manualSpine ? [num("spine", "Spine width (in)", 0, 4, 0.001)] : []),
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
            "<h3>Cover layers</h3>",
            ...d.layers.map((layer, i) => {
                const f = fields(layer);
                return `<div class="bd-item" data-layer="${i}"><strong>${esc(layer.kind)}</strong>${f.select("face", "Panel", ["front", "back"])}${layer.kind === "text" ? f.area("text", "Text") + f.num("size", "Type size (pt)", 6, 100, 1) + f.select("font", "Typeface", ["Georgia","Arial","Times New Roman","Verdana","Courier New",d.font]) + f.select("weight","Weight",["normal","bold"]) + f.num("spacing","Letter spacing (pt)",-3,20,.1) + f.select("align","Alignment",["left","center","right"]) + f.num("outline","Outline (px)",0,5,.5) + f.input("outlineColor","Outline color","color") + f.num("shadow","Shadow (px)",0,20,1) : ""}${layer.kind !== "image" ? f.input("color", "Color", "color") : ""}${f.num("x", "Left (%)", -50, 100, 1)}${f.num("y", "Top (%)", -50, 100, 1)}${f.num("width", "Width (%)", 1, 150, 1)}${layer.kind === "shape" ? f.num("height", "Height (%)", 1, 150, 1) : ""}${f.num("angle", "Rotation (degrees)", -180, 180, 1)}${button("up", "Move behind previous layer")}${button("remove", "Remove layer")}</div>`;
            }),
            button("text", "Add text"),
            button("sync-spine-font", "Match spine to front text font"),
            button("shape", "Add shape"),
            upload("layer", "Add image layer — drop here or browse"),
        ].join("");
    return `<h3>Print check</h3><div data-report>${report}</div>${button("print", "Print interior / Save PDF", true)}${button("wrap", "Print cover / Save PDF")}<p>In the print dialog, use 100% scale, enable background graphics and disable browser headers and footers. Confirm the paper size matches the proof.</p><h3>Home bookbinding signatures</h3>${select("signaturePages","Pages per signature",["4","8","12","16","20","24","32"])}${select("sheet","Paper sheet",["Letter","A4","Legal","Tabloid","A3"])}${button("signatures","Print folded signatures / Save PDF")}<p>Print landscape, actual size, duplex short-edge. Pages are imposed in pairs with blank padding. Do not upload signatures to a publishing service.</p><h3>Digital editions</h3>${button("epub", "Download EPUB")}${button("docx", "Download Word document")}<p>EPUB reflows to the reader’s screen. Word uses editable paragraphs and chapter headings.</p>`;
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
    const d = Object.assign(defaults(book, author), saved);
    d.matchingColor ||= d.coverColor;
    d.matchingInk ||= d.ink;
    const byId = new Map(chapters.map((ch) => [ch.id, ch]));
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
    const imageWarnings = await prepareImages(chapters);
    const dialog = document.createElement("dialog");
    dialog.className = "book-designer";
    dialog.setAttribute("aria-labelledby", "bd-title");
    dialog.innerHTML = `<header class="bd-header"><div><h2 id="bd-title">Book Designer</h2><small data-save role="status"></small></div>${button("close", options.returnLabel || "Back to manuscript")}</header><div class="bd-main"><aside class="bd-tools"><nav aria-label="Designer tools" class="bd-tabs">${["Structure", "Interior", "Cover", "Export"].map((n) => button(n, n)).join("")}</nav><div class="bd-fields"></div><p class="bd-error" role="alert"></p></aside><section class="bd-preview"><div class="bd-proofbar"><label>Proof <select data-view><option value="interior">Single pages</option><option value="spread">Facing pages (book spread)</option><option value="cover">Full cover</option><option value="bound">3D book cover</option></select></label><label data-turn hidden>Rotate 3D cover (or drag) <input type="range" min="-180" max="180" value="-28" data-angle></label><span data-count></span><label title="Screen only; exports retain original colors">Preview appearance <select data-appearance><option value="original">Original paper</option><option value="cream">Soft cream</option><option value="dim">Dim</option><option value="dark">Dark</option></select></label><label>Zoom <select data-zoom><option value="fit">Fit width</option><option value=".5">50%</option><option value=".75">75%</option><option value="1">100%</option></select></label></div><div class="bd-frames"><iframe title="Interior page proof"></iframe><iframe title="Wraparound cover proof" hidden></iframe></div></section></div>`;
    document.body.append(dialog);
    dialog.showModal();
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
    status.textContent = storageIssue || "Design saves on this device";
    function showPanel() {
        d.trim = bnTrims.includes([d.width, d.height].join(","))
            ? [d.width, d.height].join(",")
            : "custom";
        fieldPane.innerHTML = panel(tab, d, chapters, report);
        dialog
            .querySelectorAll(".bd-tabs button")
            .forEach((b) => b.setAttribute("aria-pressed", b.dataset.action === tab));
    }
    const spreadStyle = interior.contentDocument.createElement("style");
    interior.contentDocument.head.append(spreadStyle);
    function showView() {
        const isCover = view !== "interior" && view !== "spread";
        spreadStyle.textContent = view === "spread" ? `@media screen {
            body { display:grid; grid-template-columns:repeat(2, ${d.width}in); gap: 12px 0; justify-content:center; align-content:start; padding:12px; min-width: max-content; }
            .page { margin:0 !important; }
            .page:first-child { grid-column:2; }
        }` : "";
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
    function render() {
        clearTimeout(timer);
        const sections = editionSections(chapters, d);
        const warnings = [...imageWarnings],
            hard = [];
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
    async function persist() {
        const version = ++generation;
        status.textContent = "Saving design…";
        try {
            await saveDesign(key, d);
            if (version === generation) status.textContent = "Design saved on this device";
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
            size: 18, font:d.font, weight:"normal", spacing:0, align:"center", outline:0, outlineColor:"#000000", shadow:0,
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
        const img=new Image(); img.src=d.frontArtwork;
        try { await img.decode(); } catch { error.textContent="Could not open artwork."; return; }
        const modal=document.createElement("dialog");
        modal.style.cssText="width:96vw;max-width:1600px;height:94vh;max-height:94vh;overflow:auto;background:var(--panel,#252525);color:var(--text,#eee);border:1px solid var(--border,#777);padding:16px";
        modal.innerHTML=`<style>
        .art-shell{display:grid;grid-template-columns:150px minmax(0,1fr) 245px;gap:12px;height:calc(100% - 90px);min-height:350px}
        .art-tools,.art-properties{background:var(--alysum-ui-panel,#222);border:1px solid var(--border,#555);border-radius:8px;padding:12px;overflow:auto}
        .art-tools button,.art-properties button{display:block;width:100%;margin:5px 0;text-align:left}
        .art-tools button[aria-pressed=true]{outline:2px solid var(--accent,#6abaff)}
        .art-properties label{display:block;margin:8px 0}.art-properties input:not([type=color]){width:100%}
        .art-stage{overflow:auto;background:#29292d;display:flex;align-items:flex-start;justify-content:center;padding:24px}
        .art-paper{position:relative;flex:none;line-height:0}.art-paper canvas{display:block;width:100%;height:auto;touch-action:none;cursor:crosshair}
        .art-paper [data-overlay]{position:absolute;inset:0;pointer-events:none!important;z-index:2}
        .art-paper canvas:first-child{pointer-events:auto!important}
        .art-top{display:flex;align-items:center;gap:10px;flex-wrap:wrap;margin-bottom:12px}.art-top h2{margin:0 auto 0 0}
        @media(max-width:800px){.art-shell{grid-template-columns:100px minmax(0,1fr);height:auto}.art-properties{grid-column:1/-1}.art-stage{height:55vh}}
        </style><div class="art-top"><h2>Cover artwork editor</h2><button data-undo>Undo</button><button data-redo>Redo</button><button data-apply>Apply changes</button><button data-cancel>Cancel</button></div>
        <div class="art-shell"><aside class="art-tools"><strong>Tools</strong><select data-tool hidden><option>Lettering</option><option>Transform</option><option>Mask add</option><option>Mask subtract</option><option>Rectangle</option><option>Lasso</option><option>Color selection</option><option>Paint</option><option>Color picker</option><option>Clone source</option><option>Clone stamp</option><option>Eraser</option><option>Pan</option></select>
        ${["Lettering","Transform","Mask add","Mask subtract","Rectangle","Lasso","Color selection","Paint","Color picker","Clone source","Clone stamp","Eraser","Pan"].map(t=>'<button data-mode="'+t+'">'+t+'</button>').join("")}
        <p>Selection tools isolate pixels, not editable fonts.</p></aside><div class="art-stage"><div class="art-paper"><canvas></canvas><canvas data-overlay></canvas></div></div>
        <aside class="art-properties"><strong>Selection &amp; transform</strong><p data-hint>Drag a tight box around lettering, then click a letter to sample its color.</p><label>Contour sensitivity / color tolerance <input data-tolerance type="range" min="0" max="150" value="45"></label><button data-extract>Copy selected pixels</button><button data-clear-selection>Clear selection</button><label>Horizontal offset (px)<input data-x type="number" value="0"></label><label>Vertical offset (px)<input data-y type="number" value="0"></label><label>Width (%)<input data-w type="number" min="1" max="500" value="100"></label><label>Height (%)<input data-h type="number" min="1" max="500" value="100"></label><label>Rotation (°)<input data-rotate type="number" value="0"></label><button data-place>Place transformed copy</button><hr><strong>Retouch</strong><label>Color <input type="color" value="#000000"></label><label>Brush size <input data-brush type="range" min="2" max="250" value="30"></label><label>Opacity <input data-opacity type="range" min="1" max="100" value="100"></label><hr><label>Canvas zoom <input data-zoom type="range" min="25" max="250" value="100"></label><button data-fit>Fit canvas</button><p>Repair original lettering with clone or paint before placing the transformed copy.</p></aside></div>`;
        dialog.append(modal);
        const canvas=modal.querySelector("canvas"),ctx=canvas.getContext("2d",{willReadFrequently:true});
        canvas.width=img.naturalWidth;canvas.height=img.naturalHeight;ctx.drawImage(img,0,0);
        const tool=modal.querySelector("[data-tool]"),color=modal.querySelector('input[type=color]'),brush=modal.querySelector('[data-brush]'),hint=modal.querySelector("[data-hint]");
        const overlay=modal.querySelector("[data-overlay]"),oc=overlay.getContext("2d"),paper=modal.querySelector(".art-paper"),stage=modal.querySelector(".art-stage");
        overlay.width=canvas.width;overlay.height=canvas.height;
        let selection=null,copy=null,selectDrag=null,pan=null,transformDrag=null,maskDrag=null,raw=null,samples=[];
        const get=k=>modal.querySelector("[data-"+k+"]"), val=k=>Number(get(k).value)||0;
        function fit(){paper.style.width=Math.max(100,Math.min(stage.clientWidth-48,(stage.clientHeight-48)*canvas.width/canvas.height))+"px";get("zoom").value=100;}
        let fitWidth=0;get("zoom").oninput=()=>{paper.style.width=(fitWidth||paper.clientWidth)*val("zoom")/100+"px";};get("fit").onclick=()=>{fit();fitWidth=paper.clientWidth;};
        function mode(m){tool.value=m;modal.querySelectorAll("[data-mode]").forEach(b=>b.setAttribute("aria-pressed",String(b.dataset.mode===m)));outline();}
        modal.querySelectorAll("[data-mode]").forEach(b=>b.onclick=()=>mode(b.dataset.mode));mode("Lettering");
        function selectionOutline(){oc.clearRect(0,0,overlay.width,overlay.height);if(!selection)return;oc.save();oc.strokeStyle="#fff";oc.lineWidth=Math.max(2,canvas.width/500);oc.setLineDash([12,8]);oc.strokeRect(selection.x,selection.y,selection.w,selection.h);if(selection.path){oc.beginPath();selection.path.forEach((p,i)=>i?oc.lineTo(p.x,p.y):oc.moveTo(p.x,p.y));oc.closePath();oc.stroke();}oc.restore();}
        function geometry(){const w=copy.width*Math.max(1,val("w"))/100,h=copy.height*Math.max(1,val("h"))/100;return {w,h,cx:copy.origin.x+copy.width/2+val("x"),cy:copy.origin.y+copy.height/2+val("y"),angle:val("rotate")*Math.PI/180};}
        function outline(){selectionOutline();if(!copy)return;const g=geometry(),k=Math.max(5,9*canvas.width/canvas.getBoundingClientRect().width);oc.clearRect(0,0,overlay.width,overlay.height);oc.save();if(tool.value==="Transform"||tool.value.startsWith("Mask")){oc.fillStyle="rgba(0,0,0,.35)";oc.fillRect(0,0,overlay.width,overlay.height);}oc.translate(g.cx,g.cy);oc.rotate(g.angle);oc.drawImage(copy,-g.w/2,-g.h/2,g.w,g.h);oc.strokeStyle="#59baff";oc.lineWidth=k/5;oc.strokeRect(-g.w/2,-g.h/2,g.w,g.h);for(const x of [-g.w/2,g.w/2])for(const y of [-g.h/2,g.h/2]){oc.fillStyle="#fff";oc.fillRect(x-k/2,y-k/2,k,k);oc.strokeRect(x-k/2,y-k/2,k,k);}oc.restore();}
        function rebuildMask(){if(!raw||!copy)return;const cc=copy.getContext("2d"),data=raw.getContext("2d").getImageData(0,0,raw.width,raw.height),w=raw.width,h=raw.height,n=w*h,mask=new Uint8Array(n),edge=new Uint8Array(n),outside=new Uint8Array(n),queue=new Int32Array(n);const tolerance=val("tolerance"),threshold=Math.max(12,85-tolerance*.5),pixels=data.data;
        // Detect RGB boundaries, including dark bevels, rather than thresholding brightness.
        for(let y=1;y<h-1;y++)for(let x=1;x<w-1;x++){const i=y*w+x,k=i*4;let g=0;for(let c=0;c<3;c++)g+=Math.abs(pixels[k+4+c]-pixels[k-4+c])+Math.abs(pixels[k+w*4+c]-pixels[k-w*4+c]);if(g/3>threshold)edge[i]=1;}
        // Close small gaps in outlines, then flood the exterior from the crop border.
        const dilated=new Uint8Array(n);for(let y=1;y<h-1;y++)for(let x=1;x<w-1;x++){const i=y*w+x;if(edge[i]||edge[i-1]||edge[i+1]||edge[i-w]||edge[i+w])dilated[i]=1;}
        for(let y=1;y<h-1;y++)for(let x=1;x<w-1;x++){const i=y*w+x;mask[i]=edge[i]||(dilated[i]&&dilated[i-1]&&dilated[i+1]&&dilated[i-w]&&dilated[i+w])?1:0;}
        let head=0,tail=0;function visit(i){if(!outside[i]&&!mask[i]){outside[i]=1;queue[tail++]=i;}}for(let x=0;x<w;x++){visit(x);visit((h-1)*w+x);}for(let y=0;y<h;y++){visit(y*w);visit(y*w+w-1);}while(head<tail){const i=queue[head++],x=i%w;if(x>0)visit(i-1);if(x<w-1)visit(i+1);if(i>=w)visit(i-w);if(i<n-w)visit(i+w);}
        // Retain enclosed contours connected to sampled lettering colors. Preserve original RGB and alpha.
        const seen=new Uint8Array(n);for(let i=0;i<n;i++){if(outside[i]||seen[i])continue;head=0;tail=0;queue[tail++]=i;seen[i]=1;let match=false;while(head<tail){const j=queue[head++],k=j*4,x=j%w;if(samples.some(rgb=>Math.hypot(pixels[k]-rgb[0],pixels[k+1]-rgb[1],pixels[k+2]-rgb[2])<=tolerance))match=true;for(const q of [x>0?j-1:-1,x<w-1?j+1:-1,j-w,j+w])if(q>=0&&q<n&&!outside[q]&&!seen[q]){seen[q]=1;queue[tail++]=q;}}if(match)for(let j=0;j<tail;j++)edge[queue[j]]=2;}
        for(let i=0;i<n;i++){const k=i*4;if(edge[i]!==2&&!samples.some(rgb=>Math.hypot(pixels[k]-rgb[0],pixels[k+1]-rgb[1],pixels[k+2]-rgb[2])<=tolerance))pixels[k+3]=0;}cc.putImageData(data,0,0);outline();}
        function sampleLetter(p){if(!selection)return;const x=Math.floor(p.x-selection.x),y=Math.floor(p.y-selection.y);if(x<0||y<0||x>=selection.w||y>=selection.h)return;if(!raw){raw=document.createElement("canvas");raw.width=selection.w;raw.height=selection.h;raw.getContext("2d").drawImage(canvas,selection.x,selection.y,selection.w,selection.h,0,0,selection.w,selection.h);copy=document.createElement("canvas");copy.width=raw.width;copy.height=raw.height;copy.origin={x:selection.x,y:selection.y};}samples.push(raw.getContext("2d").getImageData(x,y,1,1).data);rebuildMask();hint.textContent="Click more lettering colors to include them, or choose Transform and drag a corner. Retouch the original before placing.";}
        for(const k of ["x","y","w","h","rotate"])get(k).oninput=outline;
        get("tolerance").oninput=rebuildMask;
        function localPoint(p,g){const x=p.x-g.cx,y=p.y-g.cy;return{x:x*Math.cos(g.angle)+y*Math.sin(g.angle),y:-x*Math.sin(g.angle)+y*Math.cos(g.angle)};}
        function refine(p,add){if(!raw||!copy)return;const g=geometry(),l=localPoint(p,g),x=(l.x/g.w+.5)*copy.width,y=(l.y/g.h+.5)*copy.height,r=Math.max(1,val("brush")*copy.width/g.w/2);const cc=copy.getContext("2d");cc.save();cc.beginPath();cc.arc(x,y,r,0,Math.PI*2);cc.clip();if(add)cc.drawImage(raw,0,0);else cc.clearRect(0,0,copy.width,copy.height);cc.restore();outline();}
        function bounds(points){const xs=points.map(p=>p.x),ys=points.map(p=>p.y),x=Math.floor(Math.min(...xs)),y=Math.floor(Math.min(...ys));return{x,y,w:Math.max(1,Math.ceil(Math.max(...xs))-x),h:Math.max(1,Math.ceil(Math.max(...ys))-y)};}
        get("clear-selection").onclick=()=>{selection=null;copy=null;raw=null;samples=[];outline();};
        get("extract").onclick=()=>{if(!selection){hint.textContent="Select pixels first.";return;}const {x,y,w,h,path,rgb}=selection;copy=document.createElement("canvas");copy.width=w;copy.height=h;const cc=copy.getContext("2d");if(path){cc.beginPath();path.forEach((p,i)=>i?cc.lineTo(p.x-x,p.y-y):cc.moveTo(p.x-x,p.y-y));cc.closePath();cc.clip();}cc.drawImage(canvas,x,y,w,h,0,0,w,h);if(rgb){const data=cc.getImageData(0,0,w,h);for(let i=0;i<data.data.length;i+=4){if(Math.hypot(data.data[i]-rgb[0],data.data[i+1]-rgb[1],data.data[i+2]-rgb[2])>val("tolerance"))data.data[i+3]=0;}cc.putImageData(data,0,0);}copy.origin={x,y};raw=null;samples=[];mode("Transform");outline();hint.textContent="Pixels copied. Retouch the original area, then adjust transform and place the copy.";};
        get("place").onclick=()=>{if(!copy){hint.textContent="Copy selected pixels first.";return;}remember();ctx.save();ctx.translate(copy.origin.x+copy.width/2+val("x"),copy.origin.y+copy.height/2+val("y"));ctx.rotate(val("rotate")*Math.PI/180);const w=copy.width*Math.max(1,val("w"))/100,h=copy.height*Math.max(1,val("h"))/100;ctx.drawImage(copy,-w/2,-h/2,w,h);ctx.restore();copy=null;raw=null;samples=[];selection=null;outline();hint.textContent="Transformed copy placed. Undo to adjust again.";};
        const undo=[],redo=[]; let source=null,stroke=null;
        const snapshot=()=>ctx.getImageData(0,0,canvas.width,canvas.height);
        const remember=()=>{undo.push(snapshot());if(undo.length>Math.max(1,Math.min(12,Math.floor(96000000/(canvas.width*canvas.height*4)))))undo.shift();redo.length=0;};
        const point=e=>{const r=canvas.getBoundingClientRect();return {x:Math.max(0,Math.min(canvas.width-1,(e.clientX-r.left)*canvas.width/r.width)),y:Math.max(0,Math.min(canvas.height-1,(e.clientY-r.top)*canvas.height/r.height))};};
        function dab(p){const radius=Number(brush.value)/2;ctx.save();ctx.globalAlpha=val("opacity")/100;if(stroke.mode==="Eraser")ctx.globalCompositeOperation="destination-out";ctx.beginPath();ctx.arc(p.x,p.y,radius,0,Math.PI*2);ctx.clip();if(stroke.mode==="Clone stamp"){ctx.drawImage(stroke.copy,p.x+stroke.dx-radius,p.y+stroke.dy-radius,radius*2,radius*2,p.x-radius,p.y-radius,radius*2,radius*2);}else{ctx.fillStyle=color.value;ctx.fillRect(p.x-radius,p.y-radius,radius*2,radius*2);}ctx.restore();}
        canvas.addEventListener("pointerdown",e=>{if(e.button!==0||stroke)return;e.preventDefault();const p=point(e);if(tool.value==="Transform"&&!copy){hint.textContent="Select lettering first.";return;}if(tool.value==="Transform"&&copy){const g=geometry(),l=localPoint(p,g),k=18*canvas.width/canvas.getBoundingClientRect().width;const corner=Math.abs(Math.abs(l.x)-g.w/2)<k&&Math.abs(Math.abs(l.y)-g.h/2)<k;transformDrag={id:e.pointerId,p,g,corner,x:val("x"),y:val("y")};canvas.setPointerCapture(e.pointerId);return;}if(["Mask add","Mask subtract"].includes(tool.value)&&copy){maskDrag={id:e.pointerId,add:tool.value==="Mask add"};canvas.setPointerCapture(e.pointerId);refine(p,maskDrag.add);return;}if(tool.value==="Lettering"&&selection&&p.x>=selection.x&&p.x<=selection.x+selection.w&&p.y>=selection.y&&p.y<=selection.y+selection.h){sampleLetter(p);return;}if(tool.value==="Pan"){pan={id:e.pointerId,x:e.clientX,y:e.clientY,left:stage.scrollLeft,top:stage.scrollTop};canvas.setPointerCapture(e.pointerId);return;}if(["Lettering","Rectangle","Lasso","Color selection"].includes(tool.value)){selectDrag={id:e.pointerId,start:p,points:[p],mode:tool.value};canvas.setPointerCapture(e.pointerId);return;}if(tool.value==="Color picker"){const rgb=ctx.getImageData(Math.floor(p.x),Math.floor(p.y),1,1).data;color.value="#"+Array.from(rgb.slice(0,3),v=>v.toString(16).padStart(2,"0")).join("");mode("Paint");return;}if(tool.value==="Clone source"){source=p;mode("Clone stamp");hint.textContent="Clone source selected. Paint over the lettering.";return;}if(tool.value==="Clone stamp"&&!source){hint.textContent="Select Clone source first.";return;}remember();stroke={id:e.pointerId,mode:tool.value,last:p};if(source&&tool.value==="Clone stamp"){stroke.dx=source.x-p.x;stroke.dy=source.y-p.y;stroke.copy=document.createElement("canvas");stroke.copy.width=canvas.width;stroke.copy.height=canvas.height;stroke.copy.getContext("2d").drawImage(canvas,0,0);}canvas.setPointerCapture(e.pointerId);dab(p);});
        canvas.addEventListener("pointermove",e=>{if(transformDrag&&transformDrag.id===e.pointerId){const a=transformDrag,p=point(e);if(a.corner){const l=localPoint(p,a.g),scale=Math.max(.01,Math.min(5,Math.max(Math.abs(l.x)*2/a.g.w,Math.abs(l.y)*2/a.g.h)));get("w").value=Math.round(a.g.w*scale/copy.width*100);get("h").value=Math.round(a.g.h*scale/copy.height*100);}else{get("x").value=Math.round(a.x+p.x-a.p.x);get("y").value=Math.round(a.y+p.y-a.p.y);}outline();return;}if(maskDrag&&maskDrag.id===e.pointerId){refine(point(e),maskDrag.add);return;}if(pan&&pan.id===e.pointerId){stage.scrollLeft=pan.left+pan.x-e.clientX;stage.scrollTop=pan.top+pan.y-e.clientY;return;}if(selectDrag&&selectDrag.id===e.pointerId){const p=point(e),a=selectDrag;if(a.mode==="Lasso")a.points.push(p);selection=bounds(a.mode==="Lasso"?a.points:[a.start,p]);if(a.mode==="Lasso")selection.path=a.points;outline();return;}if(!stroke||stroke.id!==e.pointerId)return;const p=point(e),a=stroke.last,n=Math.max(1,Math.ceil(Math.hypot(p.x-a.x,p.y-a.y)/Math.max(1,Number(brush.value)/4)));for(let i=1;i<=n;i++)dab({x:a.x+(p.x-a.x)*i/n,y:a.y+(p.y-a.y)*i/n});stroke.last=p;});
        for(const event of ["pointerup","pointercancel","lostpointercapture"])canvas.addEventListener(event,e=>{if(selectDrag&&selectDrag.id===e.pointerId){const a=selectDrag;selectDrag=null;const p=point(e);if(a.mode==="Color selection"){const rgb=ctx.getImageData(Math.floor(a.start.x),Math.floor(a.start.y),1,1).data;selection=bounds([a.start,p]);if(selection.w<3&&selection.h<3)selection={x:0,y:0,w:canvas.width,h:canvas.height};selection.rgb=rgb;}else if(a.mode==="Rectangle"||a.mode==="Lettering"){selection=bounds([a.start,p]);copy=null;raw=null;samples=[];if(a.mode==="Lettering"){hint.textContent="Click a bright letter to sample its color, then choose Transform."; if(selection.w>3&&selection.h>3){const data=ctx.getImageData(selection.x,selection.y,selection.w,selection.h).data;let best=-1,bx=0,by=0;for(let i=0;i<data.length;i+=4){const lum=.2126*data[i]+.7152*data[i+1]+.0722*data[i+2];if(lum>best){best=lum;bx=(i/4)%selection.w;by=Math.floor(i/4/selection.w);}}sampleLetter({x:selection.x+bx,y:selection.y+by});mode("Transform");hint.textContent="Letter contours selected. Drag a white corner to resize. Sample additional letters or refine the mask.";} }}outline();}pan=null;stroke=null;transformDrag=null;maskDrag=null;});
        modal.querySelector("[data-undo]").onclick=()=>{if(undo.length){redo.push(snapshot());ctx.putImageData(undo.pop(),0,0);}};
        modal.querySelector("[data-redo]").onclick=()=>{if(redo.length){undo.push(snapshot());ctx.putImageData(redo.pop(),0,0);}};
        modal.querySelector("[data-apply]").onclick=()=>{try{if(copy){hint.textContent="Place the transformed copy or clear selection before applying.";return;}const result=canvas.toDataURL("image/png");d.originalFrontArtwork ||= d.frontArtwork;d.frontArtwork=result;modal.close();changed(true);}catch(err){hint.textContent=err.message;}};
        modal.querySelector("[data-cancel]").onclick=()=>modal.close();
        modal.addEventListener("close",()=>modal.remove(),{once:true});modal.showModal();fit();fitWidth=paper.clientWidth;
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
            const weight=x<10||x>53||y<10||y>53?3:1;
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
            } else if (el.dataset.upload === "front-cover") {
                d.originalFrontArtwork = src;
                d.frontArtwork = src;
                d.frontX = d.frontY = 0; d.frontZoom = 100; d.frontFit = "Fill";
                d.frontArtworkPixels = test.naturalWidth;
                d.jacket = "";
                if (d.autoCoverPalette) { try { matchPalette(test); } catch {} }
            } else if (el.dataset.upload === "layer") {
                d.layers.push({ ...layer("image"), ...placement, src, pixels: test.naturalWidth });
                if (d.autoCoverPalette && (!placement || placement.face === "front")) matchPalette(test);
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
                d.frontArtwork = "";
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
        return e.target.closest("label")?.querySelector('input[data-upload="front-cover"],input[data-upload="jacket"],input[data-upload="layer"]');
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
        void close();
    });
    dialog.addEventListener("click", async (e) => {
        const btn = e.target.closest("[data-action]");
        if (!btn || busy) return;
        const a = btn.dataset.action;
        error.textContent = "";
        if (a === "close") return close();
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
        if (a === "sync-spine-font") { const text=[...d.layers].reverse().find(l=>l.kind==="text"&&l.face==="front"); d.spineFont=text?.font||d.font; changed(true); return; }
        if (a === "edit-artwork") { await editArtwork(); return; }
        if (a === "restore-artwork") { if(d.originalFrontArtwork && confirm("Restore original artwork?")) {d.frontArtwork=d.originalFrontArtwork; changed(true);} return; }
        if (a === "reset-front-position") { d.frontX=d.frontY=0; d.frontZoom=100; d.frontFit="Fill"; changed(true); return; }
        if (a === "clear-front") { d.frontArtwork = ""; changed(true); return; }
        if (a === "reset-palette") { d.matchingColor = d.coverColor; d.matchingInk = d.ink; changed(true); return; }
        if (a === "match-palette") {
            const front = [...d.layers].reverse().find(l => l.kind === "image" && l.face === "front");
            if (!front && !d.frontArtwork) { error.textContent = "Add front-cover artwork first."; return; }
            try { const image = new Image(); image.src = d.frontArtwork || front.src; await image.decode(); matchPalette(image); changed(true); } catch(err) { error.textContent = err.message; }
            return;
        }
        const [list, index] = group(btn);
        if (a === "remove") list.splice(index, 1);
        else if (a === "up" && index > 0) [list[index - 1], list[index]] = [list[index], list[index - 1]];
        else if (a === "down" && index < list.length - 1)
            [list[index + 1], list[index]] = [list[index], list[index + 1]];
        else if (a === "page") d.pages.push({ title: "Custom page", text: "", before: "" });
        else if (a === "text" || a === "shape") d.layers.push(layer(a));
        else if (a === "clear-illustration") delete list[index].image;
        else if (a === "clear-jacket") d.jacket = "";
        else if (["print", "wrap", "epub", "docx", "signatures"].includes(a)) {
            busy = true;
            btn.disabled = true;
            try {
                render();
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
    });
    await installFont();
    showPanel();
    render();
}
