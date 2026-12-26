import { coverSize } from "./book-cover.js";

const SHEETS = {
    Letter: { width: 8.5, height: 11, css: "letter" },
    A4: { width: 8.27, height: 11.69, css: "A4" },
    Legal: { width: 8.5, height: 14, css: "legal" },
    Tabloid: { width: 11, height: 17, css: "tabloid" },
    A3: { width: 11.69, height: 16.54, css: "A3" },
};

export function homeSheet(design) {
    return SHEETS[design.sheet] || SHEETS.Letter;
}

function sheetScale(sheet, width, height) {
    return Math.min(1, (sheet.width - 0.4) / width, (sheet.height - 0.4) / height);
}

function replacePageRules(target) {
    for (const style of target.querySelectorAll("style")) {
        style.textContent = style.textContent.replace(/@page\s*\{[^}]*\}/g, "");
    }
}

function homeSheetStyles(sheet, scale) {
    return `
    @page{size:${sheet.css};margin:0}
    html,body{margin:0!important;background:white!important}
    .home-sheet{width:${sheet.width}in;height:${sheet.height}in;display:flex;align-items:center;justify-content:center;break-after:page;break-inside:avoid;background:white;overflow:hidden}
    .home-sheet:last-child{break-after:auto}
    .home-sheet>.page,.home-sheet>.wrap,.home-sheet>.home-face{margin:0!important;box-shadow:none!important;break-after:auto!important;transform:scale(${scale});transform-origin:center center}
    .home-face{overflow:hidden;position:relative;background:white}
    @media print{html,body{background:white!important}.home-sheet{box-shadow:none}}
    `;
}

function appendSheet(target, content) {
    const sheet = target.createElement("section");
    sheet.className = "home-sheet";
    sheet.append(content);
    target.body.append(sheet);
    return sheet;
}

/** Place each trim-size interior page on a printer paper size such as Letter. */
export function imposeInteriorOnHomeSheet(target, design) {
    const pages = [...target.body.querySelectorAll(":scope > .page")];
    if (!pages.length) throw new Error("No interior pages to print.");
    const sheet = homeSheet(design);
    replacePageRules(target);
    const style = target.createElement("style");
    style.textContent = homeSheetStyles(sheet, sheetScale(sheet, design.width, design.height));
    target.head.append(style);
    target.body.replaceChildren();
    for (const page of pages) appendSheet(target, page);
}

function coverFace(target, wrap, design, side) {
    const face = target.createElement("div");
    face.className = "home-face";
    face.style.width = design.width + "in";
    face.style.height = design.height + "in";
    const clone = target.importNode(wrap, true);
    clone.style.margin = "0";
    clone.style.position = "absolute";
    clone.style.top = -(design.bleed || 0) + "in";
    clone.style.boxShadow = "none";
    if (side === "front") clone.style.right = -(design.bleed || 0) + "in";
    else clone.style.left = -(design.bleed || 0) + "in";
    face.append(clone);
    return face;
}

/** Print a cover on home paper: full wrap when it fits, otherwise front and back. */
export function imposeCoverOnHomeSheet(source, target, design, count) {
    const wrap = source.querySelector(".wrap");
    if (!wrap) throw new Error("The cover proof is not ready to print.");
    const size = coverSize(design, count);
    const sheet = homeSheet(design);
    const fits = size.width <= sheet.width - 0.4 && size.height <= sheet.height - 0.4;
    replacePageRules(target);
    const style = target.createElement("style");
    style.textContent = homeSheetStyles(sheet, fits ? sheetScale(sheet, size.width, size.height) : sheetScale(sheet, design.width, design.height));
    target.head.append(style);
    target.body.replaceChildren();
    if (fits) {
        appendSheet(target, target.importNode(wrap, true));
        return;
    }
    appendSheet(target, coverFace(target, wrap, design, "back"));
    appendSheet(target, coverFace(target, wrap, design, "front"));
}
