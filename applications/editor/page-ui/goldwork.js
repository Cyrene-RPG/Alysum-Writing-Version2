import { createSkinDock, createSkinOverlay, mountWritingSkin } from './writing-skin.js';
import { mountSkinSound } from './writing-skin-sound.js';
import { playGoldwork } from './writing-skin-voices.js';

const NEEDLE = `
<svg class="writer-goldwork-needle" viewBox="0 0 28 120" aria-hidden="true" focusable="false">
  <defs>
    <linearGradient id="gw-steel" x2="1">
      <stop stop-color="#f8f4ec"/>
      <stop offset=".4" stop-color="#9aa0a4"/>
      <stop offset="1" stop-color="#4a4e50"/>
    </linearGradient>
    <linearGradient id="gw-gold" x2="0" y2="1">
      <stop stop-color="#ffe38a"/>
      <stop offset="1" stop-color="#c9a227"/>
    </linearGradient>
  </defs>
  <path class="writer-goldwork-thread" d="M16 18 C24 40 8 70 16 118" fill="none" stroke="url(#gw-gold)" stroke-width="2.2"/>
  <rect x="12" y="14" width="4" height="92" rx="1" fill="url(#gw-steel)"/>
  <ellipse cx="14" cy="12" rx="5" ry="7" fill="none" stroke="url(#gw-steel)" stroke-width="2"/>
  <path d="M12 106 L14 118 L16 106" fill="url(#gw-steel)"/>
</svg>`;

const HOOP = `
<svg viewBox="0 0 640 90" aria-hidden="true" focusable="false">
  <defs>
    <linearGradient id="gw-oak" x2="0" y2="1">
      <stop stop-color="#c4894a"/>
      <stop offset=".4" stop-color="#8a5428"/>
      <stop offset="1" stop-color="#4a2810"/>
    </linearGradient>
  </defs>
  <path d="M40 88 Q320 -70 600 88" fill="none" stroke="#3a1e0c" stroke-width="28"/>
  <path d="M40 88 Q320 -70 600 88" fill="none" stroke="url(#gw-oak)" stroke-width="22"/>
  <path d="M48 86 Q320 -54 592 86" fill="none" stroke="#d4a056" stroke-width="4"/>
  <rect x="120" y="62" width="400" height="28" fill="#efe6d2"/>
  <rect x="120" y="62" width="400" height="10" fill="#8a5a2833"/>
</svg>`;

export function mountGoldwork({ pageEl, mode, host }) {
    const overlay = createSkinOverlay('writer-goldwork', `${NEEDLE}<span class="writer-goldwork-snip"></span>`);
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
