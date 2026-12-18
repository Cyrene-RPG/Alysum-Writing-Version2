export function writingCaretRect(pageEl, selection = document.getSelection()) {
    if (!selection?.rangeCount || !pageEl.contains(selection.focusNode)) return null;
    const range = document.createRange();
    range.setStart(selection.focusNode, selection.focusOffset);
    range.collapse(true);
    let rect = range.getClientRects()[0];
    if (rect?.height) return rect;
    // Empty paragraphs have no collapsed range box. A neighbouring glyph
    // gives the correct edge without inserting measurement nodes into the draft.
    const node = selection.focusNode;
    const offset = selection.focusOffset;
    if (node.nodeType === Node.TEXT_NODE && node.length) {
        range.setStart(node, Math.max(0, offset - 1));
        range.setEnd(node, Math.min(node.length, offset || 1));
        rect = range.getBoundingClientRect();
        return { left: offset ? rect.right : rect.left, top: rect.top, bottom: rect.bottom, height: rect.height };
    }
    const block = (node.nodeType === Node.ELEMENT_NODE ? node : node.parentElement).closest('p,li,h1,h2,h3,blockquote') || pageEl;
    rect = block.getBoundingClientRect();
    const style = getComputedStyle(block);
    const inset = block === pageEl ? parseFloat(style.paddingLeft) : parseFloat(style.textIndent) || 0;
    const top = rect.top + (block === pageEl ? parseFloat(style.paddingTop) : 0);
    const height = parseFloat(style.lineHeight) || parseFloat(style.fontSize) * 1.65 || 32;
    return { left: rect.left + inset, top, bottom: top + height, height };
}
