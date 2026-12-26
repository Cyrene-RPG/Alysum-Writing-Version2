function escapeMarkup(value) {
    return String(value ?? "").replace(
        /[&<>"']/g,
        (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c],
    );
}

export function classTokens(node) {
    return String(node?.className || "")
        .split(/\s+/)
        .filter(Boolean);
}

export function hasClassSuffix(node, suffix) {
    return classTokens(node).some(
        (token) => token === suffix || token.endsWith("_" + suffix) || token.endsWith("-" + suffix),
    );
}

export function isBoldWeight(value) {
    const weight = String(value || "").trim().toLowerCase();
    if (!weight) return false;
    if (weight === "bold" || weight === "bolder") return true;
    const numeric = Number(weight);
    return Number.isFinite(numeric) && numeric >= 600;
}

export function inlineFormat(node) {
    if (!node || node.nodeType !== 1) {
        return { italic: false, bold: false, underline: false, smallCaps: false };
    }
    const tag = node.localName;
    const style = node.style || {};
    const decoration = String(style.textDecoration || style.textDecorationLine || "");
    return {
        italic: tag === "i" || tag === "em" || style.fontStyle === "italic" || hasClassSuffix(node, "it"),
        bold:
            tag === "b" ||
            tag === "strong" ||
            isBoldWeight(style.fontWeight) ||
            hasClassSuffix(node, "bd") ||
            hasClassSuffix(node, "b"),
        underline: tag === "u" || decoration.includes("underline"),
        smallCaps:
            style.fontVariant === "small-caps" ||
            String(style.fontVariantCaps || "").includes("small-caps") ||
            hasClassSuffix(node, "sc") ||
            hasClassSuffix(node, "bd"),
    };
}

export function wrapInlineFormat(inner, flags) {
    let html = inner;
    if (!html) return "";
    if (flags.smallCaps) html = '<span style="font-variant:small-caps">' + html + "</span>";
    if (flags.underline) html = "<u>" + html + "</u>";
    if (flags.italic) html = "<i>" + html + "</i>";
    if (flags.bold) html = "<b>" + html + "</b>";
    return html;
}

export function applyInlineFormat(el, flags, tag = el.localName) {
    if (flags.italic && tag !== "i" && tag !== "em") el.style.fontStyle = "italic";
    if (flags.bold && tag !== "b" && tag !== "strong") el.style.fontWeight = "bold";
    if (flags.underline && tag !== "u") el.style.textDecoration = "underline";
    if (flags.smallCaps) el.style.fontVariant = "small-caps";
}

export function appendFormattedChildren(node, target, cleanChild) {
    const flags = inlineFormat(node);
    let host = target;
    const wraps = [];
    if (flags.smallCaps) {
        const span = target.ownerDocument.createElement("span");
        span.style.fontVariant = "small-caps";
        wraps.push(span);
    }
    if (flags.underline) wraps.push(target.ownerDocument.createElement("u"));
    if (flags.italic) wraps.push(target.ownerDocument.createElement("i"));
    if (flags.bold) wraps.push(target.ownerDocument.createElement("b"));
    for (const wrap of wraps) {
        host.append(wrap);
        host = wrap;
    }
    node.childNodes.forEach((child) => cleanChild(child, host));
}

export function inlinePrintHtml(node) {
    if (node.nodeType === 3) return escapeMarkup(node.textContent);
    if (node.nodeType !== 1) return "";
    const tag = node.localName;
    if (tag === "br") return "<br>";
    const inner = [...node.childNodes].map(inlinePrintHtml).join("");
    if (!inner && tag !== "br") return "";
    if (tag === "s") return "<s>" + inner + "</s>";
    if (tag === "sup") return "<sup>" + inner + "</sup>";
    if (tag === "sub") return "<sub>" + inner + "</sub>";
    return wrapInlineFormat(inner, inlineFormat(node));
}
