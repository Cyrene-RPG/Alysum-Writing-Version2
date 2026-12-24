import { createSkinOverlay, mountWritingSkin } from './writing-skin.js';
import { INK_PEN_RECORDING, mountSkinSound } from './writing-skin-sound.js';
import { playSumi } from './writing-skin-voices.js';

const BRUSH = `
<svg viewBox="0 0 72 268" aria-hidden="true" focusable="false">
  <defs>
    <linearGradient id="sumi-bamboo" x2="1">
      <stop stop-color="#5a3416"/>
      <stop offset=".2" stop-color="#c4894a"/>
      <stop offset=".45" stop-color="#8a5428"/>
      <stop offset=".7" stop-color="#e0b06a"/>
      <stop offset="1" stop-color="#4a2810"/>
    </linearGradient>
    <linearGradient id="sumi-hair" x2="0" y2="1">
      <stop stop-color="#2a2420"/>
      <stop offset=".55" stop-color="#16110e"/>
      <stop offset="1" stop-color="#0a0807"/>
    </linearGradient>
    <filter id="sumi-grain" color-interpolation-filters="sRGB">
      <feTurbulence type="fractalNoise" baseFrequency=".8" numOctaves="2"/>
      <feColorMatrix type="saturate" values="0"/>
      <feComponentTransfer><feFuncA type="linear" slope=".22"/></feComponentTransfer>
      <feBlend in="SourceGraphic" mode="multiply"/>
    </filter>
  </defs>
  <rect x="28" y="4" width="16" height="148" rx="3" fill="url(#sumi-bamboo)" filter="url(#sumi-grain)" stroke="#3a1e0c"/>
  <path d="M28 36h16M28 72h16M28 108h16" stroke="#2a140866" stroke-width="2.4"/>
  <path d="M29 35h14M29 71h14" stroke="#f0d2a844" stroke-width="1"/>
  <rect x="25" y="144" width="22" height="22" rx="3" fill="#2a1810" stroke="#120c08"/>
  <path d="M27 148h18" stroke="#c9a06a55"/>
  <path d="M22 166 Q36 262 50 166 Z" fill="url(#sumi-hair)"/>
  <path d="M26 168 Q36 236 46 168 Z" fill="#3a322c"/>
  <path d="M32 200 Q36 258 40 200" fill="none" stroke="#0a0807" stroke-width="1.2"/>
</svg>`;

export function mountSumi({ pageEl, mode, host }) {
    const overlay = createSkinOverlay('writer-sumi', `<div class="writer-sumi-brush">${BRUSH}</div>
        <span class="writer-sumi-wash"></span>`);
    mountWritingSkin({
        pageEl,
        mode,
        id: 'sumi',
        overlay,
        onCaret(rect, { scale, lastX }) {
            if (!rect) return;
            overlay.style.left = `${rect.left}px`;
            overlay.style.top = `${rect.bottom - rect.height * 0.18}px`;
            overlay.style.setProperty('--skin-scale', scale);
            overlay.style.setProperty('--sumi-lean', `${Math.max(-8, Math.min(8, (rect.left - (lastX ?? rect.left)) * 0.14))}deg`);
        },
        onInput(event, { flash, isTyping, isDelete }) {
            if (isTyping) flash('alysum-sumi-bloom', 640);
            if (isDelete) flash('alysum-sumi-bloom', 280);
        },
    });
    mountSkinSound({
        pageEl,
        mode,
        host,
        id: 'sumi',
        label: 'Sumi water',
        preference: 'alysum:editor:sumi-sound',
        sample: INK_PEN_RECORDING,
        gap: 0.04,
        play: playSumi,
    });
}
