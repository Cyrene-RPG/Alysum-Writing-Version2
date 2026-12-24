import { writingCaretRect } from './writing-caret.js';
import { editorScroller } from './page/typing-position.js';
import { isQuillDeletion } from './quill-actions.js';

export { isQuillDeletion as isSkinDeletion };

export function isReturnInput(event) {
    return ['insertParagraph', 'insertLineBreak'].includes(event.inputType) ||
        (['insertText', 'insertCompositionText', 'insertReplacementText'].includes(event.inputType) && /^[\r\n]+$/.test(event.data || ''));
}

export function isTypingInput(event) {
    return ['insertText', 'insertCompositionText', 'insertReplacementText'].includes(event.inputType)
        && event.data && !/^[\r\n]+$/.test(event.data);
}

export function skinPhoto(src) {
    return `<img class="writer-skin-photo" src="${src}" alt="" draggable="false">`;
}

export function placeSkinTool(overlay, rect, { scale, leanVar, lastX, lean = 0.12, leanMax = 8 } = {}) {
    if (!overlay || !rect) return;
    overlay.style.left = `${rect.left}px`;
    overlay.style.top = `${rect.bottom - rect.height * 0.18}px`;
    overlay.style.setProperty('--skin-scale', scale);
    if (leanVar) {
        const deg = Math.max(-leanMax, Math.min(leanMax, (rect.left - (lastX ?? rect.left)) * lean));
        overlay.style.setProperty(leanVar, `${deg}deg`);
    }
}

export function createSkinOverlay(className, html = '') {
    const el = document.createElement('div');
    el.className = `writer-skin-tool ${className}`;
    el.hidden = true;
    el.setAttribute('aria-hidden', 'true');
    if (html) el.innerHTML = html;
    return el;
}

export function createSkinDock(className, html = '') {
    const el = document.createElement('div');
    el.className = `writer-skin-dock ${className}`;
    el.hidden = true;
    el.setAttribute('aria-hidden', 'true');
    if (html) el.innerHTML = html;
    return el;
}

export function joltPage(pageEl, reduced, isReturn) {
    if (reduced) return;
    pageEl.animate([
        { transform: `translateY(${isReturn ? '-2.4' : '.4'}px)` },
        { transform: 'translateY(0)' },
    ], { duration: isReturn ? 140 : 70, easing: 'ease-out' }).finished.catch(() => {});
}

function flashHighlight(pageEl, event, name, duration) {
    if (!event.data || !CSS.highlights || typeof Highlight === 'undefined') return () => {};
    const selection = document.getSelection();
    const node = selection?.focusNode;
    if (!selection?.isCollapsed || node?.nodeType !== Node.TEXT_NODE || !pageEl.contains(node)) return () => {};
    const range = document.createRange();
    range.setStart(node, Math.max(0, selection.focusOffset - event.data.length));
    range.setEnd(node, selection.focusOffset);
    CSS.highlights.set(name, new Highlight(range));
    const timer = setTimeout(() => CSS.highlights.delete(name), duration);
    return () => { clearTimeout(timer); CSS.highlights.delete(name); };
}

export function mountWritingSkin({
    pageEl,
    mode,
    id,
    overlay,
    dock,
    hideNativeCaret = true,
    onCaret,
    onInput,
    onEnabled,
}) {
    if (!pageEl || !mode || !id) return;
    const root = document.documentElement;
    const pageClass = `is-${id}-page`;
    const htmlClass = `is-${id}-mode`;
    if (overlay) document.body.append(overlay);
    const pane = pageEl.closest('.writer-main');
    if (dock && pane) pane.append(dock);
    const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
    let enabled = false;
    let frame = 0;
    let lastInput = 0;
    let lastX = null;
    let lastY = null;
    let isComposing = false;
    let retries = 0;
    let clearInk = () => {};
    const observer = new MutationObserver(records => {
        if (records.some(record => record.target !== pageEl || record.attributeName !== 'data-skin-caret')) schedule();
    });
    const resize = new ResizeObserver(() => schedule());

    function hide() {
        if (overlay) {
            overlay.hidden = true;
            overlay.classList.remove('is-writing', 'is-returning', 'is-erasing');
        }
        lastX = lastY = null;
        if (hideNativeCaret) pageEl.removeAttribute('data-skin-caret');
        onCaret?.(null, { overlay, dock, pageEl, enabled: false });
    }

    function update() {
        frame = 0;
        const selection = document.getSelection();
        if (!enabled || !pageEl.contains(document.activeElement) || !pageEl.getClientRects().length) {
            hide();
            return;
        }
        if (!selection?.rangeCount || !pageEl.contains(selection.focusNode)) {
            if (retries++ < 6) schedule();
            return;
        }
        if (!selection.isCollapsed && !isComposing) { hide(); return; }
        const rect = writingCaretRect(pageEl, selection);
        const viewport = window.visualViewport;
        const box = editorScroller(pageEl)?.getBoundingClientRect() || pageEl.getBoundingClientRect();
        const top = Math.max(box.top, viewport?.offsetTop || 0);
        const bottom = Math.min(box.bottom, (viewport?.offsetTop || 0) + (viewport?.height || innerHeight));
        if (!rect || !Number.isFinite(rect.left + rect.bottom)) {
            if (retries++ < 6) schedule();
            return;
        }
        if (rect.bottom < top - rect.height || rect.top > bottom + rect.height || rect.left < box.left - 8 || rect.left > box.right + 8) {
            if (performance.now() - lastInput < 220) { schedule(); return; }
            hide();
            return;
        }
        retries = 0;
        const isWriting = performance.now() - lastInput < 160;
        const isLineReturn = lastY !== null && Math.abs(rect.bottom - lastY) > rect.height * 0.7;
        if (overlay) {
            overlay.classList.toggle('is-writing', isWriting && !reducedMotion.matches);
            overlay.classList.toggle('is-returning', isLineReturn && !reducedMotion.matches);
            overlay.hidden = false;
        }
        if (hideNativeCaret) pageEl.dataset.skinCaret = '1';
        onCaret?.(rect, {
            overlay,
            dock,
            pageEl,
            reducedMotion: reducedMotion.matches,
            isWriting,
            isLineReturn,
            lastX,
            lastY,
            scale: innerWidth <= 720 ? 0.63 : 0.88,
        });
        lastX = rect.left;
        lastY = rect.bottom;
    }

    function schedule() {
        if (enabled && !frame) frame = requestAnimationFrame(update);
    }

    function applyEnabled(on) {
        enabled = on;
        pageEl.classList.toggle(pageClass, on);
        root.classList.toggle(htmlClass, on);
        if (dock) dock.hidden = !on;
        onEnabled?.(on, { overlay, dock, pageEl, root });
        if (on) {
            observer.observe(pageEl, { childList: true, subtree: true, attributes: true });
            observer.observe(root, { attributes: true, attributeFilter: ['class'] });
            resize.observe(pageEl);
            schedule();
        } else {
            observer.disconnect();
            resize.disconnect();
            cancelAnimationFrame(frame);
            frame = 0;
            hide();
            clearInk();
        }
    }

    pageEl.addEventListener('input', event => {
        if (!enabled) return;
        lastInput = performance.now();
        const isReturn = isReturnInput(event);
        const isDelete = isQuillDeletion(event.inputType);
        if (overlay) overlay.classList.toggle('is-erasing', isDelete);
        if (!event.isComposing) {
            onInput?.(event, {
                overlay,
                dock,
                pageEl,
                reducedMotion: reducedMotion.matches,
                isReturn,
                isDelete,
                isTyping: isTypingInput(event),
                flash(name, duration = 420) {
                    clearInk();
                    clearInk = flashHighlight(pageEl, event, name, duration);
                },
            });
        }
        schedule();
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
    mode.subscribe(value => applyEnabled(value === id));
    return { schedule, hide };
}
