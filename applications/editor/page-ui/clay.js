import { createSkinOverlay, joltPage, mountWritingSkin } from './writing-skin.js';
import { mountSkinSound } from './writing-skin-sound.js';
import { playClay } from './writing-skin-voices.js';

export function mountClay({ pageEl, mode, host }) {
    const overlay = createSkinOverlay('writer-clay', `
        <span class="writer-clay-shaft"></span>
        <span class="writer-clay-wedge"></span>`);
    mountWritingSkin({
        pageEl,
        mode,
        id: 'clay',
        overlay,
        onCaret(rect, { scale }) {
            if (!rect) return;
            overlay.style.left = `${rect.left}px`;
            overlay.style.top = `${rect.bottom}px`;
            overlay.style.setProperty('--skin-scale', scale);
        },
        onInput(event, { flash, isTyping, isReturn, reducedMotion, pageEl: page }) {
            if (isTyping) flash('alysum-clay-wedge', 300);
            if (isTyping || isReturn) joltPage(page, reducedMotion, isReturn);
        },
    });
    mountSkinSound({
        pageEl,
        mode,
        host,
        id: 'clay',
        label: 'Clay scrape',
        preference: 'alysum:editor:clay-sound',
        play: playClay,
    });
}
