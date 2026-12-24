import { createSkinOverlay, mountWritingSkin } from './writing-skin.js';
import { mountSkinSound } from './writing-skin-sound.js';
import { playChalkboard } from './writing-skin-voices.js';

const STICK = `
<svg viewBox="0 0 88 28" aria-hidden="true" focusable="false">
  <defs>
    <linearGradient id="chalk-body" x2="0" y2="1">
      <stop stop-color="#fffaf0"/>
      <stop offset=".35" stop-color="#e8deca"/>
      <stop offset=".7" stop-color="#cfc4aa"/>
      <stop offset="1" stop-color="#b8ac92"/>
    </linearGradient>
  </defs>
  <path d="M6 10 L74 6 Q82 8 84 14 Q82 20 74 22 L6 18 Q2 14 6 10 Z" fill="url(#chalk-body)" stroke="#9a8e78"/>
  <path d="M10 11 L72 8" stroke="#fff8" stroke-width="1.4"/>
  <path d="M4 13 L8 16 L4 17 Z" fill="#e8deca" stroke="#8a7e6a"/>
  <circle cx="22" cy="14" r="1.2" fill="#fff9"/>
  <circle cx="48" cy="12" r=".8" fill="#d0c4b0"/>
</svg>`;

export function mountChalkboard({ pageEl, mode, host }) {
    const overlay = createSkinOverlay('writer-chalkboard', `
        <span class="writer-chalkboard-stick">${STICK}</span>
        <span class="writer-chalkboard-eraser"></span>
        <span class="writer-chalkboard-dust"></span>`);
    mountWritingSkin({
        pageEl,
        mode,
        id: 'chalkboard',
        overlay,
        onCaret(rect, { scale, lastX }) {
            if (!rect) return;
            overlay.style.left = `${rect.left}px`;
            overlay.style.top = `${rect.bottom}px`;
            overlay.style.setProperty('--skin-scale', scale);
            overlay.style.setProperty('--chalk-lean', `${Math.max(-10, Math.min(10, (rect.left - (lastX ?? rect.left)) * 0.2))}deg`);
        },
        onInput(event, { flash, isTyping, isDelete }) {
            if (isTyping) flash('alysum-chalkboard-mark', 200);
            if (isDelete) flash('alysum-chalkboard-mark', 160);
        },
    });
    mountSkinSound({
        pageEl,
        mode,
        host,
        id: 'chalkboard',
        label: 'Chalk squeak',
        preference: 'alysum:editor:chalkboard-sound',
        gap: 0.032,
        play: playChalkboard,
    });
}
