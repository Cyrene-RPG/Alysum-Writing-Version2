import { escapeText as esc } from "./book-interior.js";

const VERSE_DIGITS = /^\d{1,3}$/;

export function verseMarkup(number) {
    const digits = String(number ?? "").replace(/\D/g, "");
    if (!VERSE_DIGITS.test(digits)) return "";
    return '<sup class="verse" contenteditable="false">' + esc(digits) + "</sup>";
}

function inlineHtml(node) {
    if (node.nodeType === 3) return esc(node.textContent);
    if (node.nodeType !== 1) return "";
    const tag = node.localName;
    if (tag === "br") return "";
    if (tag === "sup") {
        const digits = node.textContent.replace(/\D/g, "");
        return VERSE_DIGITS.test(digits) && node.textContent.trim() === digits ? verseMarkup(digits) : esc(node.textContent);
    }
    const inner = [...node.childNodes].map(inlineHtml).join("");
    if (!inner) return "";
    const italic = tag === "i" || tag === "em" || node.style.fontStyle === "italic";
    const bold = tag === "b" || tag === "strong" || ["bold", "700"].includes(node.style.fontWeight);
    const underline = tag === "u" || String(node.style.textDecoration || "").includes("underline");
    const smallCaps = node.style.fontVariant === "small-caps";
    let html = inner;
    if (smallCaps) html = '<span style="font-variant:small-caps">' + html + "</span>";
    if (underline) html = "<u>" + html + "</u>";
    if (italic) html = "<i>" + html + "</i>";
    if (bold) html = "<b>" + html + "</b>";
    return html;
}

function paragraphHtml(node) {
    const inner = inlineHtml(node).replace(/\u00a0/g, " ").trim();
    return inner ? "<p>" + inner + "</p>" : "";
}

export function sanitizeChapterHtml(html) {
    const template = document.createElement("template");
    template.innerHTML = String(html || "");
    const parts = [];
    for (const node of template.content.childNodes) {
        if (node.nodeType === 3) {
            const text = node.textContent.replace(/\s+/g, " ").trim();
            if (text) parts.push("<p>" + esc(text) + "</p>");
            continue;
        }
        if (node.nodeType !== 1) continue;
        if (node.matches("p,div,h1,h2,h3,h4,h5,h6,li,blockquote")) {
            const block = paragraphHtml(node);
            if (block) parts.push(block);
            continue;
        }
        const block = paragraphHtml(node);
        if (block) parts.push(block);
    }
    return parts.join("");
}

export function chapterEditorHtml(chapter) {
    const html = sanitizeChapterHtml(chapter?.html);
    if (html) return html;
    return String(chapter?.text || "")
        .replace(/\r\n?/g, "\n")
        .split(/\n+/)
        .map((line) => line.trim())
        .filter(Boolean)
        .map((line) => "<p>" + esc(line) + "</p>")
        .join("");
}

export function editorHtmlFromNode(root) {
    const parts = [];
    for (const node of root.childNodes) {
        if (node.nodeType === 3) {
            const text = node.textContent.replace(/\s+/g, " ").trim();
            if (text) parts.push("<p>" + esc(text) + "</p>");
            continue;
        }
        if (node.nodeType !== 1) continue;
        const block = paragraphHtml(node);
        if (block) parts.push(block);
    }
    return parts.join("");
}

export function repairVerseMarks(root) {
    for (const sup of [...root.querySelectorAll("sup")]) {
        const text = sup.textContent;
        const trimmed = text.trim();
        if (VERSE_DIGITS.test(trimmed)) {
            sup.className = "verse";
            sup.setAttribute("contenteditable", "false");
            sup.textContent = trimmed;
            const next = sup.nextSibling;
            if (next?.nodeType === 3 && /^[A-Za-z“"']/.test(next.data)) next.data = " " + next.data;
            else if (next?.nodeType === 1) sup.after(root.ownerDocument.createTextNode(" "));
            continue;
        }
        const match = text.match(/^(\d{1,3})([\s\S]+)$/);
        if (match) {
            sup.className = "verse";
            sup.setAttribute("contenteditable", "false");
            sup.textContent = match[1];
            sup.after(root.ownerDocument.createTextNode(match[2]));
            continue;
        }
        sup.replaceWith(root.ownerDocument.createTextNode(text));
    }
}

export function ensureEditorBody(root) {
    const loose = [...root.childNodes].filter((node) => node.nodeType === 3 || (node.nodeType === 1 && node.localName !== "p"));
    if (loose.length) {
        let paragraph = root.querySelector("p");
        if (!paragraph) {
            paragraph = root.ownerDocument.createElement("p");
            root.append(paragraph);
        }
        for (const node of loose) paragraph.append(node);
    }
    if (root.querySelector("p")) return;
    const paragraph = root.ownerDocument.createElement("p");
    paragraph.append(root.ownerDocument.createElement("br"));
    root.replaceChildren(paragraph);
}

function paragraphFor(root, node) {
    if (!node) return root.querySelector("p:last-child");
    if (node === root) return root.querySelector("p:last-child");
    const element = node.nodeType === 1 ? node : node.parentElement;
    return element?.closest?.("p") || root.querySelector("p:last-child");
}

function liveRange(root, range) {
    const doc = root.ownerDocument;
    const selection = doc.getSelection();
    let next = range && root.contains(range.commonAncestorContainer) ? range : null;
    if (!next || next.startContainer === root || !paragraphFor(root, next.startContainer)) {
        const paragraph = paragraphFor(root, next?.startContainer) || root.querySelector("p:last-child");
        next = doc.createRange();
        next.selectNodeContents(paragraph);
        next.collapse(false);
    }
    selection.removeAllRanges();
    selection.addRange(next);
    return next;
}

export function insertVerseNumber(root, number, range) {
    const markup = verseMarkup(number);
    if (!markup) return null;
    ensureEditorBody(root);
    root.focus();
    const next = liveRange(root, range);
    const paragraph = paragraphFor(root, next.startContainer);
    if (paragraph && next.startContainer === root) {
        next.selectNodeContents(paragraph);
        next.collapse(false);
    }
    next.deleteContents();
    const holder = root.ownerDocument.createElement("span");
    holder.innerHTML = markup;
    const verse = holder.firstElementChild;
    verse.setAttribute("contenteditable", "false");
    const space = root.ownerDocument.createTextNode(" ");
    next.insertNode(space);
    next.insertNode(verse);
    next.setStartAfter(space);
    next.collapse(true);
    const selection = root.ownerDocument.getSelection();
    selection.removeAllRanges();
    selection.addRange(next);
    return next.cloneRange();
}

export function nextVerseNumber(root) {
    const numbers = [...root.querySelectorAll("sup")]
        .map((node) => Number(node.textContent.replace(/\D/g, "")))
        .filter((value) => value > 0);
    return (numbers.length ? Math.max(...numbers) : 0) + 1;
}

function digitBounds(text, offset) {
    if (!text) return null;
    let index = offset;
    if (index >= text.length) index = text.length - 1;
    if (index < 0) return null;
    if (!/\d/.test(text[index]) && index > 0 && /\d/.test(text[index - 1])) index -= 1;
    if (!/\d/.test(text[index])) return null;
    let start = index;
    let end = index + 1;
    while (start > 0 && /\d/.test(text[start - 1])) start -= 1;
    while (end < text.length && /\d/.test(text[end])) end += 1;
    const digits = text.slice(start, end);
    if (!VERSE_DIGITS.test(digits)) return null;
    const before = text[start - 1];
    const after = text[end];
    if (before && /[A-Za-z0-9]/.test(before)) return null;
    if (after && /[A-Za-z0-9]/.test(after)) return null;
    return { start, end, digits };
}

export function shrinkNumberAtPoint(root, clientX, clientY) {
    const doc = root.ownerDocument;
    const caret = doc.caretRangeFromPoint?.(clientX, clientY);
    if (!caret || !root.contains(caret.startContainer)) return false;
    if (caret.startContainer.nodeType !== 3) return false;
    if (caret.startContainer.parentElement?.closest("sup")) return false;
    const bounds = digitBounds(caret.startContainer.data, caret.startOffset);
    if (!bounds) return false;
    const range = doc.createRange();
    range.setStart(caret.startContainer, bounds.start);
    range.setEnd(caret.startContainer, bounds.end);
    range.deleteContents();
    const holder = doc.createElement("span");
    holder.innerHTML = verseMarkup(bounds.digits);
    const verse = holder.firstElementChild;
    range.insertNode(verse);
    const after = verse.nextSibling;
    if (!after || after.nodeType !== 3 || !/^\s/.test(after.data)) verse.after(doc.createTextNode(" "));
    const selection = doc.getSelection();
    const next = doc.createRange();
    next.setStartAfter(verse.nextSibling || verse);
    next.collapse(true);
    selection.removeAllRanges();
    selection.addRange(next);
    return true;
}

export function versePadButtons() {
    return Array.from({ length: 20 }, (_, index) => {
        const number = index + 1;
        return `<button type="button" data-verse="${number}" aria-label="Insert verse ${number}">${number}</button>`;
    }).join("");
}
