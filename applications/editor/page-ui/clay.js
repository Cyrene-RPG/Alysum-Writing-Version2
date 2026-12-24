import { createSkinOverlay, joltPage, mountWritingSkin, placeSkinTool, skinPhoto } from './writing-skin.js';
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
            placeSkinTool(overlay, rect, { scale, lastX, leanVar: '--clay-lean', leanMax: 6 });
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
