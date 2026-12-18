import { mountTypewriterCarriage } from './typewriter-carriage.js';
import { writingCaretRect } from './writing-caret.js';
import { editorScroller } from './page/typing-position.js';

function isReturnInput(event) {
    return ['insertParagraph', 'insertLineBreak'].includes(event.inputType) ||
        (['insertText', 'insertCompositionText', 'insertReplacementText'].includes(event.inputType) && /^[\r\n]+$/.test(event.data || ''));
}

export function mountTypewriterPaper({ pageEl, mode }) {
    const root = document.documentElement;
    const carriage = mountTypewriterCarriage({ pageEl });
    const caret = document.createElement('div');
    caret.className = 'writer-carriage-caret';
    caret.hidden = true;
    caret.setAttribute('aria-hidden', 'true');
    document.body.append(caret);
    const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
    let enabled = false;
    let frame = 0;
    let motion;
    let isComposing = false;
    let returnPending = false;
    let inkTimer;

    function hideCaret() {
        caret.hidden = true;
        pageEl.removeAttribute('data-carriage-caret');
    }
    function updateCaret() {
        frame = 0;
        carriage.sync();
        const selection = document.getSelection();
        if (!enabled || !pageEl.contains(document.activeElement) || !pageEl.getClientRects().length ||
            !selection?.rangeCount || (!selection.isCollapsed && !isComposing)) { hideCaret(); return; }
        const rect = writingCaretRect(pageEl, selection);
        const box = editorScroller(pageEl)?.getBoundingClientRect();
        const viewport = window.visualViewport;
        const top = Math.max(box?.top || 0, viewport?.offsetTop || 0);
        const bottom = Math.min(box?.bottom || innerHeight, (viewport?.offsetTop || 0) + (viewport?.height || innerHeight));
        if (!rect || !Number.isFinite(rect.left + rect.bottom) || rect.bottom < top || rect.top > bottom) { hideCaret(); return; }
        carriage.sync(rect);
        caret.style.left = `${rect.left}px`;
        caret.style.top = `${rect.bottom - 3}px`;
        caret.style.width = `${parseFloat(getComputedStyle(pageEl).fontSize) * 0.6}px`;
        caret.hidden = false;
        pageEl.dataset.carriageCaret = '1';
    }
    function schedule() {
        if (enabled && !frame) frame = requestAnimationFrame(updateCaret);
    }
    function clearInk() {
        clearTimeout(inkTimer);
        CSS.highlights?.delete('alysum-typewriter-strike');
    }
    function strikeInk(event) {
        if (!event.data || !CSS.highlights || typeof Highlight === 'undefined') return;
        const selection = document.getSelection();
        const node = selection?.focusNode;
        if (!selection?.isCollapsed || node?.nodeType !== Node.TEXT_NODE || !pageEl.contains(node)) return;
        const range = document.createRange();
        range.setStart(node, Math.max(0, selection.focusOffset - event.data.length));
        range.setEnd(node, selection.focusOffset);
        clearInk();
        CSS.highlights.set('alysum-typewriter-strike', new Highlight(range));
        inkTimer = setTimeout(clearInk, 170);
    }
    function advance(isReturn) {
        carriage.advance(isReturn);
        if (reducedMotion.matches) return;
        motion?.cancel();
        motion = pageEl.animate([
            { transform: `translateY(${isReturn ? '-2.5' : '.45'}px)` },
            { transform: 'translateY(0)' },
        ], { duration: isReturn ? 140 : 70, easing: 'ease-out' });
        motion.finished.then(schedule).catch(() => {});
    }
    pageEl.addEventListener('keydown', event => {
        returnPending = false;
        if (enabled && event.key === 'Enter' && !event.isComposing && !event.ctrlKey && !event.metaKey && !event.altKey) {
            advance(true);
            returnPending = true;
        }
    });
    pageEl.addEventListener('keyup', () => { returnPending = false; schedule(); });
    pageEl.addEventListener('input', event => {
        if (!enabled) return;
        const isReturn = isReturnInput(event);
        if (!event.isComposing) {
            if (!isReturn || !returnPending) advance(isReturn);
            strikeInk(event);
        }
        returnPending = false;
        schedule();
    });
    pageEl.addEventListener('compositionstart', () => { isComposing = true; schedule(); });
    pageEl.addEventListener('compositionupdate', schedule);
    pageEl.addEventListener('compositionend', () => { isComposing = false; schedule(); });
    pageEl.addEventListener('focus', schedule);
    pageEl.addEventListener('blur', () => { returnPending = false; hideCaret(); });
    document.addEventListener('selectionchange', schedule);
    document.addEventListener('scroll', schedule, true);
    window.addEventListener('resize', schedule);
    window.visualViewport?.addEventListener('resize', schedule);
    window.visualViewport?.addEventListener('scroll', schedule);
    document.fonts?.addEventListener('loadingdone', schedule);
    reducedMotion.addEventListener('change', () => { if (reducedMotion.matches) motion?.cancel(); });
    const observer = new MutationObserver(records => {
        if (records.some(record => record.target !== pageEl || record.attributeName !== 'data-carriage-caret')) schedule();
    });
    observer.observe(pageEl, { childList: true, subtree: true, attributes: true });
    observer.observe(root, { attributes: true, attributeFilter: ['class'] });
    new ResizeObserver(schedule).observe(pageEl);
    mode.subscribe(value => {
        enabled = value === 'typewriter';
        pageEl.classList.toggle('is-typewriter-paper', enabled);
        root.classList.toggle('has-typewriter-paper', enabled);
        carriage.setEnabled(enabled);
        if (enabled) schedule();
        else {
            cancelAnimationFrame(frame);
            frame = 0;
            motion?.cancel();
            clearInk();
            hideCaret();
        }
    });
}
