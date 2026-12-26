import { escapeText as esc } from "./book-interior.js";
import { classTokens, hasClassSuffix, inlineFormat, wrapInlineFormat } from "./book-interior-markup.js";
import { verseMarkup } from "./book-designer-verse.js";

function isNote(node) {
    return hasClassSuffix(node, "note") || hasClassSuffix(node, "x") || hasClassSuffix(node, "f");
}

function isVerseUsfm(value) {
    return /\.\d{1,3}\.\d{1,3}(?:\D|$)/.test(String(value || ""));
}

function isVerseLabel(node) {
    return hasClassSuffix(node, "label") && /^\d{1,3}$/.test(node.textContent.trim()) && isVerseNode(node.parentElement);
}

function isChapterLabel(node) {
    return hasClassSuffix(node, "label") && /^\d{1,3}$/.test(node.textContent.trim()) && !isVerseLabel(node);
}

function isHeading(node) {
    return hasClassSuffix(node, "heading") || hasClassSuffix(node, "s") || /^h[1-6]$/.test(node.localName);
}

function isCopyright(node) {
    const text = node.textContent.replace(/\s+/g, " ").trim();
    return hasClassSuffix(node, "version-copyright") || /^The Holy Bible,/i.test(text);
}

function styleFlags(node) {
    return inlineFormat(node);
}

function wrapFlags(inner, flags) {
    return wrapInlineFormat(inner, flags);
}

function isCitation(text) {
    return /^[\w .,'’:-]+\d+:[\d,+\-–\s]+\s+\([^)]+\)$/.test(String(text || "").trim());
}

function verseNumberFromNode(node) {
    const usfm = String(node?.getAttribute?.("data-usfm") || "");
    const fromUsfm = usfm.match(/\.(\d{1,3})$/);
    if (fromUsfm) return fromUsfm[1];
    const token = classTokens(node).find((part) => /^v\d{1,3}$/.test(part));
    return token ? token.slice(1) : "";
}

function isVerseNode(node) {
    return node?.nodeType === 1 && (isVerseUsfm(node.getAttribute?.("data-usfm")) || classTokens(node).includes("verse") || hasClassSuffix(node, "verse"));
}

function containsVerses(node) {
    return Boolean(node.querySelector?.("[data-usfm], [class~='verse'], [class*='_verse']"));
}

function isVerseLine(node) {
    if (node?.nodeType !== 1 || isVerseNode(node) || isHeading(node) || isNote(node)) return false;
    const kids = [...node.childNodes].filter((child) => child.nodeType === 1 || (child.nodeType === 3 && child.textContent.trim()));
    return kids.length > 0 && kids.every((child) => child.nodeType === 1 && (isVerseNode(child) || child.localName === "br" || isVerseLine(child)));
}

function flattenVerseLines(nodes) {
    const flat = [];
    for (const node of nodes) {
        if (isVerseLine(node)) flat.push(...flattenVerseLines([...node.childNodes]));
        else flat.push(node);
    }
    return flat;
}

function plainTextLength(value) {
    return String(value || "")
        .replace(/<[^>]+>/g, " ")
        .replace(/\s+/g, " ")
        .trim().length;
}

function htmlFromPlain(plain) {
    return String(plain || "")
        .replace(/\r\n?/g, "\n")
        .split(/\n+/)
        .map((line) => line.trim())
        .filter((line) => line && !isCitation(line))
        .map((line) => "<p>" + esc(line) + "</p>")
        .join("");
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
    return wrapFlags(inner, styleFlags(node));
}

function paragraphFromNode(node) {
    const inner = inlineFromNode(node).replace(/\u00a0/g, " ").replace(/\s+/g, " ").trim();
    return inner ? "<p>" + inner + "</p>" : "";
}

function collectBlocks(root) {
    const blocks = [];
    let title = "";
    const collectFromNodes = (sourceNodes) => {
        const nodes = flattenVerseLines(sourceNodes);
        for (let index = 0; index < nodes.length; index += 1) {
            const node = nodes[index];
            if (!isVerseNode(node)) {
                walk(node);
                continue;
            }
            const key = node.getAttribute("data-usfm") || verseNumberFromNode(node);
            const parts = [node];
            while (index + 1 < nodes.length) {
                let look = index + 1;
                while (look < nodes.length && ((nodes[look].nodeType === 3 && !nodes[look].textContent.trim()) || (nodes[look].nodeType === 1 && nodes[look].localName === "br"))) look += 1;
                if (look >= nodes.length || !isVerseNode(nodes[look])) break;
                const nextKey = nodes[look].getAttribute("data-usfm") || verseNumberFromNode(nodes[look]);
                if (nextKey !== key) break;
                parts.push(nodes[look]);
                index = look;
            }
            const inner = parts
                .map((part) => inlineFromNode(part))
                .join(" ")
                .replace(/\u00a0/g, " ")
                .replace(/\s+/g, " ")
                .trim();
            if (!inner) continue;
            const number = verseNumberFromNode(parts.find((part) => verseNumberFromNode(part)) || node);
            const marked = /<sup[\s>]/.test(inner) ? inner : (number ? verseMarkup(number) + " " : "") + inner;
            blocks.push("<p>" + marked + "</p>");
        }
    };
    const walk = (node) => {
        if (node.nodeType === 3) {
            const text = node.textContent.replace(/\s+/g, " ").trim();
            if (text && !isCitation(text)) blocks.push("<p>" + esc(text) + "</p>");
            return;
        }
        if (node.nodeType !== 1 || node.matches("script,style,template,noscript") || isNote(node) || isCopyright(node) || isChapterLabel(node)) return;
        if (isCitation(node.textContent)) return;
        if (isHeading(node)) {
            const text = node.textContent.replace(/\s+/g, " ").trim();
            if (text && !title) title = text;
            if (text) blocks.push("<p><b>" + esc(text) + "</b></p>");
            return;
        }
        if (containsVerses(node) || node.querySelector?.("[class*='_heading'], [class$='_s'], [class*='_p'], h1, h2, h3, p")) {
            collectFromNodes([...node.childNodes]);
            return;
        }
        if (hasClassSuffix(node, "p") || node.matches("p,li,blockquote,h1,h2,h3,h4,h5,h6")) {
            const block = paragraphFromNode(node);
            if (block) blocks.push(block);
            return;
        }
        const block = paragraphFromNode(node);
        if (block) blocks.push(block);
    };
    collectFromNodes([...root.childNodes]);
    return { html: blocks.join(""), title };
}

export function htmlFromClipboard(html, plain) {
    const source = String(html || "").trim();
    const fallback = htmlFromPlain(plain);
    if (source) {
        const doc = new DOMParser().parseFromString(source, "text/html");
        const collected = collectBlocks(doc.body);
        const collectedLen = plainTextLength(collected.html);
        const plainLen = plainTextLength(plain);
        if (collected.html && (!plainLen || collectedLen >= plainLen * 0.6)) return collected;
        if (fallback && plainLen > collectedLen) return { html: fallback, title: collected.title };
        if (collected.html) return collected;
    }
    return { html: fallback, title: "" };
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
