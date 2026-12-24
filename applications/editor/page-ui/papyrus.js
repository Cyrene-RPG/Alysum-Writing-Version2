import { createSkinOverlay, mountWritingSkin, skinPhoto } from './writing-skin.js';
import { INK_PEN_RECORDING, mountSkinSound } from './writing-skin-sound.js';
import { playPapyrus } from './writing-skin-voices.js';

export function mountPapyrus({ pageEl, mode, host }) {
    const overlay = createSkinOverlay('writer-papyrus', `<div class="writer-papyrus-reed">${skinPhoto('/applications/editor/assets/skins/papyrus-reed.png')}</div>`);
    let ratchet;
    mountWritingSkin({
        pageEl,
        mode,
        id: 'papyrus',
        overlay,
        onEnabled(on, { pageEl: page }) {
            if (!on) {
                clearTimeout(ratchet);
                page.classList.remove('is-ratcheting');
            }
        },
        onCaret(rect, { scale }) {
            if (!rect) return;
            overlay.style.left = `${rect.left}px`;
            overlay.style.top = `${rect.bottom}px`;
            overlay.style.setProperty('--skin-scale', scale);
        },
        onInput(event, { flash, isTyping, isReturn, reducedMotion, pageEl: page }) {
            if (isTyping) flash('alysum-papyrus-grit', 360);
            if (isReturn && !reducedMotion) {
                clearTimeout(ratchet);
                page.classList.remove('is-ratcheting');
                void page.offsetWidth;
                page.classList.add('is-ratcheting');
                ratchet = setTimeout(() => page.classList.remove('is-ratcheting'), 200);
            }
        },
    });
    mountSkinSound({
        pageEl,
        mode,
        host,
        id: 'papyrus',
        label: 'Reed grit',
        preference: 'alysum:editor:papyrus-sound',
        sample: INK_PEN_RECORDING,
        play: playPapyrus,
    });
}
