import { createSkinOverlay, joltPage, mountWritingSkin } from './writing-skin.js';
import { mountSkinSound } from './writing-skin-sound.js';
import { playClay } from './writing-skin-voices.js';

const STYLUS = `
<svg viewBox="0 0 28 148" aria-hidden="true" focusable="false">
  <defs>
    <linearGradient id="clay-reed" x2="1">
      <stop stop-color="#6a4a28"/>
      <stop offset=".25" stop-color="#d8c09a"/>
      <stop offset=".55" stop-color="#8a6a40"/>
      <stop offset=".85" stop-color="#e8d2a8"/>
      <stop offset="1" stop-color="#5a3a1c"/>
    </linearGradient>
  </defs>
  <rect x="10" y="2" width="8" height="104" rx="2" fill="url(#clay-reed)" stroke="#4a3018"/>
  <path d="M10 28h8M10 56h8M10 84h8" stroke="#4a301866" stroke-width="2"/>
  <path d="M6 106 L14 146 L22 106 Z" fill="#6a5040" stroke="#3a2a1c"/>
  <path d="M10 110 L14 138 L18 110 Z" fill="#8a6a50"/>
</svg>`;

export function mountClay({ pageEl, mode, host }) {
    const overlay = createSkinOverlay('writer-clay', STYLUS);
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
