import { createSkinOverlay, joltPage, mountWritingSkin } from './writing-skin.js';
import { mountSkinSound } from './writing-skin-sound.js';
import { playLetterpress } from './writing-skin-voices.js';

function placeSlug(overlay, rect, scale) {
    overlay.style.left = `${rect.left}px`;
    overlay.style.top = `${rect.bottom}px`;
    overlay.style.setProperty('--skin-scale', scale);
}

export function mountLetterpress({ pageEl, mode, host }) {
    const overlay = createSkinOverlay('writer-letterpress', `
        <div class="writer-letterpress-slug">
            <span class="writer-letterpress-wood"></span>
            <span class="writer-letterpress-type"></span>
        </div>`);
    mountWritingSkin({
        pageEl,
        mode,
        id: 'letterpress',
        overlay,
        onCaret(rect, { scale }) {
            if (rect) placeSlug(overlay, rect, scale);
        },
        onInput(event, { flash, isReturn, isTyping, reducedMotion, pageEl: page }) {
            if (isTyping) flash('alysum-letterpress-impression', 260);
            if (isTyping || isReturn) joltPage(page, reducedMotion, isReturn);
        },
    });
    mountSkinSound({
        pageEl,
        mode,
        host,
        id: 'letterpress',
        label: 'Letterpress clank',
        preference: 'alysum:editor:letterpress-sound',
        gap: 0.02,
        play: playLetterpress,
    });
}
