import { createSkinOverlay, joltPage, mountWritingSkin, skinPhoto } from './writing-skin.js';
import { mountSkinSound } from './writing-skin-sound.js';
import { playClay } from './writing-skin-voices.js';

export function mountClay({ pageEl, mode, host }) {
    const overlay = createSkinOverlay('writer-clay', `<div class="writer-clay-stylus">${skinPhoto('/applications/editor/assets/skins/clay-stylus.png')}</div>`);
    mountWritingSkin({
        pageEl,
        mode,
        id: 'clay',
        overlay,
        onCaret(rect, { scale, lastX }) {
            if (!rect) return;
            overlay.style.left = `${rect.left}px`;
            overlay.style.top = `${rect.bottom}px`;
            overlay.style.setProperty('--skin-scale', scale);
            overlay.style.setProperty('--clay-lean', `${Math.max(-6, Math.min(6, (rect.left - (lastX ?? rect.left)) * 0.12))}deg`);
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
