import { createSkinOverlay, mountWritingSkin } from './writing-skin.js';
import { INK_PEN_RECORDING, mountSkinSound } from './writing-skin-sound.js';
import { playPapyrus } from './writing-skin-voices.js';

const REED = `
<svg viewBox="0 0 28 200" aria-hidden="true" focusable="false">
  <rect x="11" y="0" width="6" height="150" rx="1" fill="#c9a36a"/>
  <rect x="10" y="140" width="8" height="18" fill="#8a6232"/>
  <path d="M8 158 L14 200 L20 158 Z" fill="#5a3a18"/>
</svg>`;

export function mountPapyrus({ pageEl, mode, host }) {
    const overlay = createSkinOverlay('writer-papyrus', `<div class="writer-papyrus-reed">${REED}</div>`);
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
