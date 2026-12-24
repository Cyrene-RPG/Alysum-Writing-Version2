import { createSkinOverlay, mountWritingSkin } from './writing-skin.js';
import { INK_PEN_RECORDING, mountSkinSound } from './writing-skin-sound.js';
import { playPapyrus } from './writing-skin-voices.js';

const REED = `
<svg viewBox="0 0 44 240" aria-hidden="true" focusable="false">
  <defs>
    <linearGradient id="pap-reed" x2="1">
      <stop stop-color="#6a4a22"/>
      <stop offset=".22" stop-color="#e0c07a"/>
      <stop offset=".5" stop-color="#c9a36a"/>
      <stop offset=".78" stop-color="#f0dca0"/>
      <stop offset="1" stop-color="#5a3a18"/>
    </linearGradient>
  </defs>
  <rect x="16" y="2" width="12" height="168" rx="2" fill="url(#pap-reed)" stroke="#5a3a18"/>
  <path d="M16 34h12M16 70h12M16 108h12M16 144h12" stroke="#5a3a1866" stroke-width="2.4"/>
  <rect x="15" y="164" width="14" height="22" fill="#8a6232" stroke="#5a3a18"/>
  <path d="M14 186 L22 236 L30 186 Z" fill="#5a3a18"/>
  <path d="M18 190 L22 228 L26 190 Z" fill="#2a1a0c"/>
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
