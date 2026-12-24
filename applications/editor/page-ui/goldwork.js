import { createSkinDock, createSkinOverlay, mountWritingSkin, skinPhoto } from './writing-skin.js';
import { mountSkinSound } from './writing-skin-sound.js';
import { playGoldwork } from './writing-skin-voices.js';

const HOOP = `
<svg viewBox="0 0 640 90" aria-hidden="true" focusable="false">
  <defs>
    <linearGradient id="gw-oak" x2="0" y2="1">
      <stop stop-color="#e0b06a"/>
      <stop offset=".22" stop-color="#c4894a"/>
      <stop offset=".48" stop-color="#8a5428"/>
      <stop offset=".78" stop-color="#5a3014"/>
      <stop offset="1" stop-color="#2a1408"/>
    </linearGradient>
    <filter id="gw-grain" color-interpolation-filters="sRGB">
      <feTurbulence type="fractalNoise" baseFrequency=".9 .12" numOctaves="3"/>
      <feColorMatrix type="saturate" values="0"/>
      <feComponentTransfer><feFuncA type="linear" slope=".28"/></feComponentTransfer>
      <feBlend in="SourceGraphic" mode="multiply"/>
    </filter>
  </defs>
  <path d="M40 88 Q320 -70 600 88" fill="none" stroke="#2a1408" stroke-width="32"/>
  <path d="M40 88 Q320 -70 600 88" fill="none" stroke="url(#gw-oak)" stroke-width="24" filter="url(#gw-grain)"/>
  <path d="M52 84 Q320 -48 588 84" fill="none" stroke="#f0d8a055" stroke-width="5"/>
  <path d="M48 90 Q320 -40 592 90" fill="none" stroke="#1a0c0666" stroke-width="3"/>
  <rect x="120" y="62" width="400" height="28" fill="#efe6d2"/>
  <rect x="120" y="62" width="400" height="10" fill="#8a5a2833"/>
</svg>`;

export function mountGoldwork({ pageEl, mode, host }) {
    const overlay = createSkinOverlay('writer-goldwork', `<div class="writer-goldwork-needle">${skinPhoto('/applications/editor/assets/skins/goldwork-needle.png')}</div><span class="writer-goldwork-snip"></span>`);
    const dock = createSkinDock('writer-goldwork-hoop', HOOP);
    mountWritingSkin({
        pageEl,
        mode,
        id: 'goldwork',
        overlay,
        dock,
        onCaret(rect, { scale }) {
            if (!rect) return;
            overlay.style.left = `${rect.left}px`;
            overlay.style.top = `${rect.bottom}px`;
            overlay.style.setProperty('--skin-scale', scale);
        },
        onInput(event, { flash, isTyping, isDelete }) {
            if (isTyping) flash('alysum-goldwork-stitch', 340);
            if (isDelete) flash('alysum-goldwork-stitch', 180);
        },
    });
    mountSkinSound({
        pageEl,
        mode,
        host,
        id: 'goldwork',
        label: 'Gold thread',
        preference: 'alysum:editor:goldwork-sound',
        play: playGoldwork,
    });
}
