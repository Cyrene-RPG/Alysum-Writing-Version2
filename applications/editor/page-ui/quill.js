import { editorScroller } from "./page/typing-position.js";
import { createQuillFeather } from "./quill-feather.js";
import { mountQuillColors } from "./quill-colors.js";

// The feather lives outside the editable document, so it never enters a save/export.
export function mountQuill({ pageEl, button, userId = 'device' }) {
    if (!pageEl || !button) return;
    // Keep both quill controls alongside Typewriter sounds in the tools area,
    // including when this module loads before the sound button is mounted.
    const toolAnchor = document.querySelector('[aria-label="Typewriter sounds"]') || document.getElementById('writing-companion');
    if (toolAnchor) toolAnchor.after(button);
    const root = document.documentElement;
    const storageKey = `alysum:editor:quill:${userId}`;
    const feather = document.createElement('div');
    feather.className = 'writer-quill';
    feather.hidden = true;
    feather.setAttribute('aria-hidden', 'true');
    const artwork = createQuillFeather();
    feather.append(artwork.element);
    const colors = mountQuillColors({ button, storageKey: `${storageKey}:color`, onColor: artwork.setColor });
    document.body.append(feather);
    let isEnabled = false;
    let frame = 0;
    let lastInput = 0;
    let isComposing = false;
    let lastX = null;
    let lastY = null;
    let settleTimer;
    let retries = 0;
    let inkTimer;
    function clearInk() {
        clearTimeout(inkTimer);
        CSS.highlights?.delete("alysum-quill-ink");
    }
    function showFreshInk(event) {
        if (!isEnabled || !event.data || !CSS.highlights || typeof Highlight === "undefined") return;
        const selection = document.getSelection();
        const node = selection?.focusNode;
        if (!selection?.isCollapsed || node?.nodeType !== Node.TEXT_NODE || !pageEl.contains(node)) return;
        const range = document.createRange();
        range.setStart(node, Math.max(0, selection.focusOffset - event.data.length));
        range.setEnd(node, selection.focusOffset);
        clearInk();
        CSS.highlights.set("alysum-quill-ink", new Highlight(range));
        inkTimer = setTimeout(clearInk, 700);
    }
    const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');

    function hide() {
        feather.hidden = true;
        lastX = lastY = null;
    }

    function caretRect(selection) {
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

    function update() {
        frame = 0;
        const selection = document.getSelection();
        if (!isEnabled || !pageEl.contains(document.activeElement) || !pageEl.getClientRects().length) { hide(); return; }
        // IME keyboards can select the composing word, or briefly clear the
        // selection between updates. Keep the nib visible through those phases.
        if (!selection?.rangeCount || !pageEl.contains(selection.focusNode)) {
            if (retries++ < 6) schedule();
            return;
        }
        if (!selection.isCollapsed && !isComposing) { hide(); return; }
        const rect = caretRect(selection);
        const viewport = window.visualViewport;
        const pane = editorScroller(pageEl)?.getBoundingClientRect() || pageEl.getBoundingClientRect();
        const x = rect.left;
        const y = rect.bottom - rect.height * 0.22;
        const top = Math.max(pane.top, viewport?.offsetTop || 0);
        const bottom = Math.min(pane.bottom, (viewport?.offsetTop || 0) + (viewport?.height || innerHeight));
        if (!Number.isFinite(x + y)) { if (retries++ < 6) schedule(); return; }
        // A font/layout/keyboard change may precede the browser's caret scroll.
        // Retry after layout rather than making the feather blink on each input.
        if (y < top - rect.height || y > bottom + rect.height || x < pane.left - 2 || x > pane.right + 2) {
            if (performance.now() - lastInput < 220) { schedule(); return; }
            hide(); return;
        }
        retries = 0;
        const isWriting = performance.now() - lastInput < 160;
        const isLineReturn = lastY !== null && Math.abs(y - lastY) > rect.height * 0.7;
        feather.classList.toggle('is-writing', isWriting && !reducedMotion.matches);
        feather.classList.toggle('is-returning', isLineReturn && !reducedMotion.matches);
        // Immediate anchoring keeps the nib on the caret during scroll and navigation.
        feather.style.left = `${x}px`;
        feather.style.top = `${y}px`;
        const scale = innerWidth <= 720 ? 0.63 : 0.88;
        const angle = Math.max(-7, Math.min(7, (x - (lastX ?? x)) * 0.12));
        feather.style.setProperty('--quill-scale', scale);
        feather.style.setProperty('--quill-direction', x + 230 * scale > innerWidth - 8 ? -1 : 1);
        feather.style.setProperty('--quill-lean', `${isWriting ? angle : 0}deg`);
        feather.hidden = false;
        lastX = x;
        lastY = y;
    }

    function schedule() {
        if (isEnabled && !frame) frame = requestAnimationFrame(update);
    }
    function setEnabled(on, focus = false) {
        isEnabled = on;
        pageEl.classList.toggle('is-quill-page', on);
        root.classList.toggle('is-quill-mode', on);
        button.setAttribute('aria-pressed', String(on));
        colors.setEnabled(on);
        button.textContent = on ? 'Quill mode: On' : 'Quill mode';
        try { localStorage.setItem(storageKey, on ? '1' : '0'); } catch { /* Private storage may be unavailable. */ }
        if (on) {
            if (focus) pageEl.focus({ preventScroll: true });
            schedule();
        } else {
            cancelAnimationFrame(frame);
            frame = 0;
            hide();
            clearInk();
        }
    }
    // Keep the live selection when clicking the toggle with a mouse.
    button.addEventListener('mousedown', event => event.preventDefault());
    button.addEventListener('click', () => setEnabled(!isEnabled, true));
    pageEl.addEventListener('input', event => {
        lastInput = performance.now();
        if (!event.isComposing) showFreshInk(event);
        clearTimeout(settleTimer);
        schedule();
        settleTimer = setTimeout(schedule, 180);
    });
    pageEl.addEventListener('compositionstart', () => { isComposing = true; schedule(); });
    pageEl.addEventListener('compositionupdate', schedule);
    pageEl.addEventListener('compositionend', () => { isComposing = false; schedule(); });
    pageEl.addEventListener('focus', schedule);
    pageEl.addEventListener('keyup', schedule);
    pageEl.addEventListener('blur', hide);
    document.addEventListener('selectionchange', schedule);
    document.addEventListener('scroll', schedule, true);
    window.addEventListener('resize', schedule);
    window.visualViewport?.addEventListener('resize', schedule);
    window.visualViewport?.addEventListener('scroll', schedule);
    document.fonts?.addEventListener('loadingdone', schedule);
    // Chapter switches, font changes, focus mode and sidebar/reference layout changes.
    const observer = new MutationObserver(schedule);
    observer.observe(pageEl, { childList: true, subtree: true, attributes: true });
    observer.observe(root, { attributes: true, attributeFilter: ['class'] });
    const resize = new ResizeObserver(schedule);
    resize.observe(pageEl);
    let saved = false;
    try { saved = localStorage.getItem(storageKey) === '1'; } catch { /* Use default. */ }
    setEnabled(saved);
    return { setEnabled };
}

const pageEl = document.getElementById('pageEditor');
const button = document.getElementById('quillMode');
if (pageEl && button) mountQuill({ pageEl, button });
