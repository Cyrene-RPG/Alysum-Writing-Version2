import { escapeText as esc } from "./book-interior.js";
import { verseMarkup } from "./book-designer-verse.js";

function classTokens(node) {
    return String(node?.className || "")
        .split(/\s+/)
        .filter(Boolean);
}

function hasClassSuffix(node, suffix) {
    return classTokens(node).some((token) => token === suffix || token.endsWith("_" + suffix) || token.endsWith("-" + suffix));
}

function isNote(node) {
    return hasClassSuffix(node, "note") || hasClassSuffix(node, "x") || hasClassSuffix(node, "f");
}

function isVerseLabel(node) {
    return hasClassSuffix(node, "label") && /^\d{1,3}$/.test(node.textContent.trim());
}

function isHeading(node) {
    return hasClassSuffix(node, "heading") || hasClassSuffix(node, "s") || /^h[1-6]$/.test(node.localName);
}

function isCopyright(node) {
    const text = node.textContent.replace(/\s+/g, " ").trim();
    return hasClassSuffix(node, "version-copyright") || /^The Holy Bible,/i.test(text);
}

function styleFlags(node) {
    const style = node.style || {};
    return {
        italic: style.fontStyle === "italic" || hasClassSuffix(node, "it"),
        bold: ["bold", "700"].includes(style.fontWeight) || hasClassSuffix(node, "bd") || hasClassSuffix(node, "b"),
        smallCaps: style.fontVariant === "small-caps" || hasClassSuffix(node, "sc") || hasClassSuffix(node, "bd"),
        underline: style.textDecoration?.includes("underline") || node.localName === "u",
    };
}

function wrapFlags(inner, flags) {
    let html = inner;
    if (!html) return "";
    if (flags.smallCaps) html = '<span style="font-variant:small-caps">' + html + "</span>";
    if (flags.underline) html = "<u>" + html + "</u>";
    if (flags.italic) html = "<i>" + html + "</i>";
    if (flags.bold) html = "<b>" + html + "</b>";
    return html;
}

function inlineFromNode(node) {
    if (node.nodeType === 3) return esc(node.textContent.replace(/\s+/g, " "));
    if (node.nodeType !== 1) return "";
    if (node.matches("script,style,template,noscript") || isNote(node) || isCopyright(node)) return "";
        if (isVerseLabel(node)) return verseMarkup(node.textContent.trim()) + " ";
    if (node.localName === "br") return " ";
    if (node.localName === "sup") {
        const digits = node.textContent.replace(/\D/g, "");
        return /^\d{1,3}$/.test(digits) ? verseMarkup(digits) : esc(node.textContent);
    }
    const inner = [...node.childNodes].map(inlineFromNode).join("");
    if (!inner) return "";
    if (node.localName === "b" || node.localName === "strong") return wrapFlags(inner, { ...styleFlags(node), bold: true });
    if (node.localName === "i" || node.localName === "em") return wrapFlags(inner, { ...styleFlags(node), italic: true });
    if (node.localName === "u") return wrapFlags(inner, { ...styleFlags(node), underline: true });
    return wrapFlags(inner, styleFlags(node));
}

function paragraphFromNode(node) {
    const inner = inlineFromNode(node).replace(/\u00a0/g, " ").replace(/\s+/g, " ").trim();
    return inner ? "<p>" + inner + "</p>" : "";
}

function collectBlocks(root) {
    const blocks = [];
    let title = "";
    const walk = (node) => {
        if (node.nodeType === 3) {
            const text = node.textContent.replace(/\s+/g, " ").trim();
            if (text) blocks.push("<p>" + esc(text) + "</p>");
            return;
        }
        if (node.nodeType !== 1 || node.matches("script,style,template,noscript") || isNote(node) || isCopyright(node)) return;
        if (isHeading(node)) {
            const text = node.textContent.replace(/\s+/g, " ").trim();
            if (text && !title) title = text;
            if (text) blocks.push("<p><b>" + esc(text) + "</b></p>");
            return;
        }
        if (node.querySelector?.("[class*='_heading'], [class$='_s'], h1, h2, h3")) {
            [...node.childNodes].forEach(walk);
            return;
        }
        if (hasClassSuffix(node, "p") || node.matches("p,li,blockquote,h1,h2,h3,h4,h5,h6")) {
            const block = paragraphFromNode(node);
            if (block) blocks.push(block);
            return;
        }
        if (node.querySelector?.("[data-usfm], [class*='_verse'], [class*='_p'], p")) {
            [...node.childNodes].forEach(walk);
            return;
        }
        const block = paragraphFromNode(node);
        if (block) blocks.push(block);
    };
    [...root.childNodes].forEach(walk);
    return { html: blocks.join(""), title };
}

export function htmlFromClipboard(html, plain) {
    const source = String(html || "").trim();
    if (source) {
        const doc = new DOMParser().parseFromString(source, "text/html");
        const collected = collectBlocks(doc.body);
        if (collected.html) return collected;
    }
    const text = String(plain || "")
        .replace(/\r\n?/g, "\n")
        .split(/\n+/)
        .map((line) => line.trim())
        .filter(Boolean)
        .map((line) => "<p>" + esc(line) + "</p>")
        .join("");
    return { html: text, title: "" };
}

export function insertPastedHtml(root, html, range) {
    const clean = String(html || "").trim();
    if (!clean) return null;
    if (!root.textContent.trim()) {
        root.innerHTML = clean;
        const last = root.querySelector("p:last-child") || root;
        const next = root.ownerDocument.createRange();
        next.selectNodeContents(last);
        next.collapse(false);
        const selection = root.ownerDocument.getSelection();
        selection.removeAllRanges();
        selection.addRange(next);
        return next.cloneRange();
    }
    root.focus();
    const selection = root.ownerDocument.getSelection();
    let next = range && root.contains(range.commonAncestorContainer) ? range : null;
    if (!next) {
        next = root.ownerDocument.createRange();
        const paragraph = root.querySelector("p:last-child") || root;
        next.selectNodeContents(paragraph);
        next.collapse(false);
    }
    selection.removeAllRanges();
    selection.addRange(next);
    next.deleteContents();
    const holder = root.ownerDocument.createElement("div");
    holder.innerHTML = clean;
    const fragment = root.ownerDocument.createDocumentFragment();
    const blocks = [...holder.childNodes];
    if (blocks.length === 1 && blocks[0].nodeType === 1 && blocks[0].localName === "p") {
        [...blocks[0].childNodes].forEach((child) => fragment.append(child));
    } else {
        blocks.forEach((child) => fragment.append(child));
    }
    const last = fragment.lastChild;
    next.insertNode(fragment);
    if (last) {
        next.setStartAfter(last);
        next.collapse(true);
    }
    selection.removeAllRanges();
    selection.addRange(next);
    return next.cloneRange();
}

export function applyEditorFormat(root, command, range) {
    root.focus();
    const selection = root.ownerDocument.getSelection();
    if (range && root.contains(range.commonAncestorContainer)) {
        selection.removeAllRanges();
        selection.addRange(range);
    }
    document.execCommand(command, false, null);
    return selection.rangeCount ? selection.getRangeAt(0).cloneRange() : range;
}
