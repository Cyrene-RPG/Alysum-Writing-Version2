import { walkBookChapters } from "../../../core/writing-engine/outline.js";
import { appendFormattedChildren, applyInlineFormat, inlineFormat } from "./book-interior-markup.js";

export function escapeText(value) {
    return String(value ?? "").replace(
        /[&<>"']/g,
        (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c],
    );
}

const allowed = new Set(
    "p div span a h1 h2 h3 h4 h5 h6 b strong i em u s sub sup ol ul li blockquote pre br hr img figure figcaption table tbody thead tr th td".split(
        " ",
    ),
);

function clean(node, target) {
    if (node.nodeType === 3) return target.append(node.textContent);
    if (node.nodeType !== 1 || node.matches("script,style,template,noscript")) return;
    let tag = node.localName;
    if (node.matches(".scene-break,.scene-spacer")) tag = "hr";
    if (
        tag === "img" &&
        !/^(https?:\/\/|data:image\/(png|jpeg|webp|gif);base64,|\/(?!\/))/i.test(
            node.getAttribute("src") || "",
        )
    ) {
        throw new Error(
            "A chapter image uses an unsupported source. Replace it before formatting this edition.",
        );
    }
    if (node.matches("video,audio,iframe,svg,canvas,object"))
        throw new Error("This edition contains media that cannot be laid out for print.");
    if (allowed.has(tag)) {
        const el = document.createElement(tag);
        if (tag === "img") {
            el.src = node.getAttribute("src");
            el.alt = node.getAttribute("alt") || "";
            if (node.width) el.width = node.width;
        }
        for (const attr of node.attributes) {
            if (attr.name.startsWith("data-")) el.setAttribute(attr.name, attr.value);
        }
        if (node.getAttribute("style")) {
            el.style.cssText = node.style.cssText;
            for (const prop of ["background", "background-color", "background-image", "color"]) el.style.removeProperty(prop);
        }
        applyInlineFormat(el, inlineFormat(node), tag);
        if (!el.getAttribute("style")) el.removeAttribute("style");
        target.append(el);
        target = el;
        if (tag !== "hr") node.childNodes.forEach((child) => clean(child, target));
        return;
    }
    if (tag !== "hr") appendFormattedChildren(node, target, clean);
}

export function normalizePrintHtml(html) {
    const template = document.createElement("template");
    template.innerHTML = String(html || "");
    const container = document.createElement("div");
    template.content.childNodes.forEach((child) => clean(child, container));
    for (const el of [...container.querySelectorAll("p")]) {
        const text = el.textContent.replace(/\s+/g, " ").trim();
        if (/^[\w .,'’:-]+\d+:\d+(?:[-–]\d+)?\s+\([^)]+\)$/.test(text)) el.remove();
    }
    return container.innerHTML;
}

function dropRepeatedHeading(html, title) {
    const heading = String(title || "").replace(/\s+/g, " ").trim();
    if (!heading) return html;
    const template = document.createElement("template");
    template.innerHTML = String(html || "");
    const first = [...template.content.childNodes].find((node) => node.nodeType === 1 || (node.nodeType === 3 && node.textContent.trim()));
    if (first?.textContent.replace(/\s+/g, " ").trim() === heading) first.remove();
    return template.innerHTML;
}

export function readChapters(book) {
    return ["front", "body", "back"].flatMap((section) =>
        walkBookChapters(book.sections?.[section]).map((chapter, index) => {
            const template = document.createElement("template");
            template.innerHTML = chapter.content || "";
            const container = document.createElement("div");
            template.content.childNodes.forEach((child) => clean(child, container));
            // Editor versions can store all the paragraphs inside a wrapper.
            while (
                container.children.length === 1 &&
                container.firstElementChild.matches("div") &&
                container.firstElementChild.querySelector("p,div") &&
                !Array.from(container.childNodes).some((n) => n.nodeType === 3 && n.textContent.trim())
            ) {
                container.firstElementChild.replaceWith(...container.firstElementChild.childNodes);
            }
            // Manuscripts often keep a blank paragraph between blocks. In a book those become empty gaps.
            for (const el of [...container.querySelectorAll("p,div")]) {
                if (el.querySelector("img,table,figure,hr")) continue;
                if (el.textContent.replace(/\u00a0/g, " ").trim()) continue;
                el.remove();
            }
            return {
                id: String(chapter.id || section + index),
                section,
                title: chapter.title || "Untitled",
                breaks: container.querySelectorAll("hr").length,
                html: container.innerHTML,
            };
        }),
    );
}

function illustratedChapter(chapter, illustrations) {
    const additions = illustrations.filter((i) => i.chapter === chapter.id && i.image);
    if (!additions.length) return chapter.html;
    const body = document.createElement("div");
    body.innerHTML = chapter.html;
    const paragraphs = [...body.querySelectorAll("p")];
    for (const i of additions.slice().reverse()) {
        const figure = document.createElement("figure");
        figure.style.width = i.width + "%";
        figure.style.marginLeft = i.align === "left" ? "0" : "auto";
        figure.style.marginRight = i.align === "right" ? "0" : "auto";
        const img = document.createElement("img");
        img.src = i.image;
        img.alt = i.caption;
        img.width = i.pixels;
        img.dataset.pixels = i.pixels;
        Object.assign(img.style, {
            width: "100%",
            aspectRatio: i.ratio === "Original" ? i.aspect : i.ratio,
            objectFit: "cover",
            objectPosition: i.x + "% " + i.y + "%",
        });
        figure.append(img);
        if (i.caption) {
            const caption = document.createElement("figcaption");
            caption.textContent = i.caption;
            figure.append(caption);
        }
        const anchor = paragraphs[Math.min(i.paragraph, paragraphs.length) - 1];
        if (anchor) anchor.after(figure);
        else body.prepend(figure);
    }
    return body.innerHTML;
}

export function editionSections(chapters, design) {
    const sections = [];
    function addText(title, value, type = "matter") {
        sections.push({
            title,
            type,
            html: String(value)
                .split(/\r?\n/)
                .map((line) => "<p>" + escapeText(line) + "</p>")
                .join(""),
        });
    }
    if (design.titlePage) addText(design.title, design.author, "title");
    if (design.copyright) addText("Copyright", design.copyright);
    if (design.dedication) addText("Dedication", design.dedication);
    if (design.contents) sections.push({ title: "Contents", type: "contents", html: "" });
    function addPage(page) {
        addText(page.title || "Untitled page", page.text);
        if (page.image)
            sections.at(-1).html +=
                '<figure><img src="' +
                escapeText(page.image) +
                '" alt="' +
                escapeText(page.caption) +
                '" data-pixels="' +
                Number(page.pixels || 0) +
                '" style="aspect-ratio:' +
                escapeText(page.aspect || "auto") +
                ";width:" +
                Number(page.scale || 100) +
                '%"><figcaption>' +
                escapeText(page.caption) +
                "</figcaption></figure>";
    }
    function insertCustom(anchor) {
        design.pages.filter((page) => page.before === anchor).forEach(addPage);
    }
    const sources = new Map(chapters.map((ch) => [ch.id, ch]));
    for (const item of design.outline) {
        const chapter = sources.get(item.id);
        insertCustom(chapter.id);
        if (item.included && (chapter.section === "body" || design[chapter.section])) {
            const title = item.heading || chapter.title;
            sections.push({
                ...chapter,
                title,
                ornaments: (item.ornaments || "").split("\n"),
                html: dropRepeatedHeading(normalizePrintHtml(illustratedChapter(chapter, design.illustrations || [])), title),
                type: chapter.section,
            });
        }
    }
    insertCustom("");
    for (const page of design.pages.filter((p) => p.before && !chapters.some((c) => c.id === p.before)))
        addPage(page);
    if (design.acknowledgments) addText("Acknowledgments", design.acknowledgments);
    const contents = sections.find((s) => s.type === "contents");
    if (contents)
        contents.html = sections
            .flatMap((s, index) =>
                ["body", "back", "matter"].includes(s.type) && index > sections.indexOf(contents)
                    ? [
                          '<p class="entry"><a href="section' +
                              index +
                              '.xhtml">' +
                              escapeText(s.title) +
                              '</a><span data-destination="' +
                              index +
                              '"></span></p>',
                      ]
                    : [],
            )
            .join("");
    return sections;
}

export const themes = {
    Literary: ["Georgia", 11, 1.45, "⁂"],
    Classic: ["Times New Roman", 12, 1.4, "* * *"],
    Modern: ["Arial", 10.5, 1.55, "—"],
    Memoir: ["Palatino", 11.5, 1.5, "◇"],
    Compact: ["Georgia", 10, 1.3, "•"],
    Spacious: ["Georgia", 12, 1.65, "❦"],
};

export function fontStyle(d) {
    return d.font === "Uploaded font" && d.fontFile
        ? '@font-face{font-family:"Uploaded font";src:url("' + d.fontFile + '")}'
        : "";
}


/** Additive print typography controls. Missing values retain the legacy CSS exactly. */
export const advancedInteriorDefaults = Object.freeze({
    dropScale: 3, dropGap: .07, dropColor: "", dropOffset: 0,
    sceneAbove: .6, sceneBelow: .6, sceneWidth: 100, sceneStyle: "symbol",
    chapterAlign: "center", hyphenation: false,
});
export const pageFurnitureDefaults = Object.freeze({
    chapterHeadingScale: 2, chapterHeadingTop: .7, chapterHeadingBottom: 1.1,
    chapterHeadingWeight: "normal", chapterHeadingItalic: false, openingNoIndent: false,
    runningMode: "custom", runningAlign: "center", runningSize: 9,
    folioAlign: "center", folioSize: 9, hideOpeningFolios: false,
});
export function pageFurnitureStyles(d) {
    const n = (key,min,max) => typeof d[key]==="number" && Number.isFinite(d[key])
        ? Math.min(max,Math.max(min,d[key])) : pageFurnitureDefaults[key];
    const rules=[], heading=[];
    for(const [key,prop,min,max] of [["chapterHeadingScale","font-size",1,3.5],["chapterHeadingTop","margin-top",0,5],["chapterHeadingBottom","margin-bottom",0,4]]) {
        const v=n(key,min,max); if(v!==pageFurnitureDefaults[key])heading.push(prop+":"+v+"em");
    }
    if(d.chapterHeadingWeight==="bold")heading.push("font-weight:bold");
    if(d.chapterHeadingItalic===true)heading.push("font-style:italic");
    if(heading.length)rules.push(".body[data-chapter-opening]>h1:first-child{"+heading.join(";")+"}");
    if(d.openingNoIndent===true)rules.push(".body [data-opening-paragraph]{text-indent:0!important}");
    for(const [cls,key,sizeKey] of [["running","runningAlign","runningSize"],["folio","folioAlign","folioSize"]]){
        const size=n(sizeKey,6,14), align=d[key];
        if(size!==9)rules.push("."+cls+"{font-size:"+size+"pt}");
        if(["left","right","outside","inside"].includes(align)){
            rules.push("."+cls+"{left:"+Number(d.inside)+"in;right:"+Number(d.outside)+"in;text-align:"+(align==="outside"?"right":align==="inside"?"left":align)+"}");
            rules.push(".page:nth-child(even) ."+cls+"{left:"+Number(d.outside)+"in;right:"+Number(d.inside)+"in"+(align==="outside"?";text-align:left":align==="inside"?";text-align:right":"")+"}");
        }
    }
    return rules.join("\n");
}
export function runningHeaderText(d, section, pageNumber) {
    switch(d.runningMode){
        case "none": return "";
        case "title": return d.title || "";
        case "author": return d.author || "";
        case "chapter": return section?.title || "";
        case "alternate": return pageNumber%2 ? (section?.title || d.title || "") : (d.author || d.title || "");
        default: return d.header || "";
    }
}
export function advancedInteriorStyles(d) {
    const n = (key, min, max) => {
        const value = d[key];
        return typeof value === "number" && Number.isFinite(value)
            ? Math.min(max, Math.max(min, value)) : advancedInteriorDefaults[key];
    };
    const rules = [];
    const drop = [];
    const size = n("dropScale", 2, 5), gap = n("dropGap", 0, 1), offset = n("dropOffset", -.25, .5);
    if (size !== 3) drop.push("font-size:" + size + "em");
    if (gap !== .07) drop.push("margin-right:" + gap + "em");
    if (/^#[0-9a-f]{6}$/i.test(d.dropColor || "")) drop.push("color:" + d.dropColor);
    if (offset !== 0) drop.push("margin-top:" + offset + "em");
    if (drop.length) rules.push(".body .drop::first-letter{" + drop.join(";") + "}");
    const above = n("sceneAbove", 0, 4), below = n("sceneBelow", 0, 4), width = n("sceneWidth", 10, 100);
    const scene = [];
    if (above !== .6) scene.push("margin-top:" + above + "em!important");
    if (below !== .6) scene.push("margin-bottom:" + below + "em!important");
    if (width !== 100) scene.push("width:" + width + "%", "margin-left:auto!important", "margin-right:auto!important");
    if (scene.length) rules.push(".body .scene{" + scene.join(";") + "}");
    // Visual rule/blank alternatives preserve the original ornament text and individual overrides.
    if (d.sceneStyle === "rule") rules.push(".body .scene:not([data-custom-ornament]){font-size:0;min-height:0;border-top:1px solid currentColor;width:" + (width === 100 ? 35 : width) + "%;margin:" + above + "rem auto " + below + "rem!important}");
    if (d.sceneStyle === "blank") rules.push(".body .scene:not([data-custom-ornament]){color:transparent!important}");
    if (["left","right"].includes(d.chapterAlign)) rules.push(".body.body.body>h1:first-child{text-align:" + d.chapterAlign + "}");
    if (d.hyphenation === true) rules.push(".body.body p:not(.scene),.body.body div:not(.scene){hyphens:auto}");
    return rules.join("\n");
}

export function interiorStyles(d) {
    return `
    ${fontStyle(d)}
    *{box-sizing:border-box}body{margin:0;color:#211e1c;background:#3f3c38}
    .page{width:${d.width}in;height:${d.height}in;background:#fffdf8;margin:18px auto;padding:${d.top}in ${d.outside}in ${d.bottom}in ${d.inside}in;position:relative;break-after:page;box-shadow:0 12px 28px #0006}
    .page:nth-child(even){padding-left:${d.outside}in;padding-right:${d.inside}in}
    .body{height:100%;display:flow-root;overflow:hidden;font:${d.size}pt/${d.leading} "${d.font}",serif;text-align:${d.align};overflow-wrap:break-word;hyphens:auto}
    .body p,.body div{margin:0 0 ${d.spacing}pt;text-indent:${d.indent}em;text-align-last:start;text-wrap:pretty}
    .body [data-short-paragraph]{text-align:left;text-align-last:left;hyphens:manual}
    .body sup{font-size:.62em;line-height:0;vertical-align:super;font-weight:700;margin-right:.08em}
    .body p:has(>sup:first-child),.body div:has(>sup:first-child){text-indent:0}
    .body i,.body em{font-style:italic!important}.body b,.body strong{font-weight:700!important;font-synthesis:weight}.body u{text-decoration:underline!important}.body span[style*="small-caps"]{font-variant:small-caps}
    h1{font:normal 2em/1.15 "${d.font}",serif;margin:.7em 0 1.1em;text-align:center}
    .body[data-chapter-opening]{padding-top:16%}
    .body[data-chapter-opening]>h1:first-child{margin-top:0}
    .body>h1+p,.body>h1+div{text-indent:0}
    .title{display:flex;flex-direction:column;justify-content:center;align-items:center;text-align:center}
    .title h1{margin:0 0 .55em}.title p{text-align:center;text-indent:0;margin:0;letter-spacing:.03em}
    .drop::first-letter{float:left;font-size:3em;line-height:.9;margin-right:.07em}
    img{display:block;max-width:100%;max-height:${Math.max(1, d.height - d.top - d.bottom - 0.8)}in;object-fit:contain;margin:auto}figure{margin:1em 0}table{max-width:100%;border-collapse:collapse}
    .scene{text-indent:0!important;text-align:center;margin:.6em 0!important}
    .entry{display:flex;justify-content:space-between;gap:1em;text-indent:0!important}.entry a{color:inherit;text-decoration:none}.entry span{min-width:3ch;text-align:right}figcaption{text-align:center;font-size:.9em}
    .continued{text-indent:0!important}.folio,.running{position:absolute;left:0;right:0;text-align:center;font:9pt Georgia,serif}.folio{bottom:${d.bottom / 2}in}.running{top:${d.top / 2}in}
    ${advancedInteriorStyles(d)}
    ${pageFurnitureStyles(d)}
    @page{size:${d.width}in ${d.height}in;margin:0}
    @media print{body{background:white;zoom:1!important}.page{margin:0;break-inside:avoid;box-shadow:none;background:white}.page:last-child{break-after:auto}}
    `;
}

// Find the longest prefix that fits the actual typeset page, retaining inline markup.
function splitParagraph(el, area) {
    const doc = area.ownerDocument;
    const walker = doc.createTreeWalker(el, NodeFilter.SHOW_TEXT);
    const ends = [];
    while (walker.nextNode()) {
        const node = walker.currentNode;
        for (const match of node.data.matchAll(/\S+\s*/gu)) ends.push([node, match.index + match[0].length]);
    }
    if (ends.length < 2) return null;
    const prefix = el.cloneNode(false);
    el.replaceWith(prefix);
    const range = doc.createRange();
    range.selectNodeContents(el);
    function render(count) {
        range.setEnd(...ends[count - 1]);
        prefix.replaceChildren(range.cloneContents());
    }
    let low = 0,
        high = ends.length - 1;
    while (low < high) {
        const mid = Math.ceil((low + high) / 2);
        render(mid);
        if (area.scrollHeight <= area.clientHeight + 1) low = mid;
        else high = mid - 1;
    }
    if (!low) {
        prefix.replaceWith(el);
        return null;
    }
    render(low);
    range.deleteContents();
    el.classList.remove("drop");
    el.classList.add("continued");
    return el;
}

export function paginate(doc, sections, d) {
    doc.body.replaceChildren();
    if (d.hyphenation === true && /^[a-zA-Z]{2,8}(?:-[a-zA-Z0-9]{1,8})*$/.test(d.language || "")) doc.documentElement.lang = d.language;
    else doc.documentElement.removeAttribute("lang");
    const issues = new Set();
    let area, currentSection;
    function newPage(type = "", opening = false) {
        const page = doc.createElement("article");
        page.className = "page";
        area = doc.createElement("div");
        area.className = "body " + type;
        if (opening && type === "body") area.dataset.chapterOpening = "";
        page.append(area);
        doc.body.append(page);
        function label(cls, value) {
            const span = doc.createElement("span");
            span.className = cls;
            span.textContent = value;
            page.append(span);
        }
        const pageNumber = doc.body.childElementCount;
        const running = !opening ? runningHeaderText(d,currentSection,pageNumber) : "";
        if (running) label("running",running);
        if (d.folios && type !== "title" && type !== "blank" && !(d.hideOpeningFolios === true && opening && type === "body")) label("folio",pageNumber);
    }
    const starts = [];
    const normalizeText = value => value.replace(/\s+/gu, " ").trim();
    for (const section of sections) {
        currentSection = section;
        if (d.recto && section.type === "body" && doc.body.childElementCount % 2) newPage("blank", true);
        newPage(section.type, true);
        starts.push(doc.body.childElementCount);
        const heading = doc.createElement("h1");
        heading.textContent = section.title;
        area.append(heading);
        const template = doc.createElement("template");
        template.innerHTML = section.html;
        for (const [index, rule] of [...template.content.querySelectorAll("hr")].entries()) {
            const ornament = doc.createElement("p");
            ornament.className = "scene";
            if (section.ornaments?.[index]) ornament.dataset.customOrnament = "";
            ornament.textContent = section.ornaments?.[index] || d.ornament || "\u00a0";
            rule.replaceWith(ornament);
        }
        if (section.type === "body" && d.drop) template.content.querySelector("p,div")?.classList.add("drop");
        if (section.type === "body" && d.openingNoIndent === true) { const first=template.content.querySelector("p:not(.scene),div"); if(first)first.dataset.openingParagraph=""; }
        const expectedText = normalizeText(template.content.textContent);
        const firstPage = doc.body.childElementCount - 1;
        for (let node of [...template.content.childNodes]) {
            if (node.nodeType !== 1 && (node.nodeType !== 3 || !node.textContent.trim())) continue;
            if (node.nodeType === 3) {
                const paragraph = doc.createElement("p");
                paragraph.append(node);
                node = paragraph;
            }
            if (node.matches?.("p,div") && !node.querySelector("img,table,figure") && node.textContent.trim().length < 90)
                node.dataset.shortParagraph = "";
            while (true) {
                const hadContent = area.hasChildNodes();
                area.append(node);
                if (area.scrollHeight <= area.clientHeight + 1) break;
                const tail =
                    node.matches?.("p,div,blockquote,pre") &&
                    !node.querySelector("img,table,figure") &&
                    splitParagraph(node, area);
                if (!tail && !hadContent) {
                    issues.add(
                        "A block exceeds a page. Reduce its size or increase the usable page area before printing.",
                    );
                    break;
                }
                if (tail) node = tail;
                else node.remove();
                newPage();
            }
        }
        if (area.scrollHeight > area.clientHeight + 1) issues.add("Content overflows a page.");
        const parts=[];for(let n=firstPage;n<doc.body.childElementCount;n++){const body=doc.body.children[n].querySelector(".body");for(const node of body.childNodes)if(node!==heading)parts.push(node.textContent);}const actualText=normalizeText(parts.join(" "));
        if (actualText !== expectedText && actualText.replace(/\s/gu,"") !== expectedText.replace(/\s/gu,"")) issues.add("Manuscript text verification failed in " + section.title + ". Check the preview before printing.");
    }
    for (const el of doc.querySelectorAll("[data-destination]")) {
        el.textContent = starts[Number(el.dataset.destination)];
        el.previousElementSibling?.removeAttribute("href");
    }
    return { count: doc.body.childElementCount, issues: [...issues] };
}
