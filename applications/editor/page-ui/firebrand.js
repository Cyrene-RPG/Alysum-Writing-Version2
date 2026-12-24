import { createSkinOverlay, mountWritingSkin } from './writing-skin.js';
import { mountSkinSound } from './writing-skin-sound.js';
import { playFirebrand } from './writing-skin-voices.js';

const IRON = `
<svg viewBox="0 0 64 150" aria-hidden="true" focusable="false">
  <defs>
    <linearGradient id="fb-wood" x2="1">
      <stop stop-color="#3a2214"/>
      <stop offset=".3" stop-color="#c4894a"/>
      <stop offset=".7" stop-color="#5a3318"/>
      <stop offset="1" stop-color="#2a160c"/>
    </linearGradient>
    <linearGradient id="fb-iron" x2="0" y2="1">
      <stop stop-color="#8a8e92"/>
      <stop offset=".45" stop-color="#3a3e42"/>
      <stop offset="1" stop-color="#1a1c1e"/>
    </linearGradient>
    <radialGradient id="fb-ember" cx="50%" cy="62%">
      <stop stop-color="#fff2c8"/>
      <stop offset=".28" stop-color="#ff8a30"/>
      <stop offset=".7" stop-color="#c42808"/>
      <stop offset="1" stop-color="#3a0a04"/>
    </radialGradient>
  </defs>
  <rect x="22" y="2" width="20" height="78" rx="4" fill="url(#fb-wood)" stroke="#2a140c"/>
  <path d="M23 22h18M23 44h18M23 66h18" stroke="#2a140866" stroke-width="2.4"/>
  <rect x="24" y="76" width="16" height="22" fill="url(#fb-iron)" stroke="#0e1010"/>
  <rect x="8" y="96" width="48" height="48" rx="3" fill="url(#fb-ember)" stroke="#3a1208" stroke-width="2"/>
  <path d="M18 108h28M20 122h24M26 136h12" stroke="#1a0c08cc" stroke-width="3"/>
</svg>`;

export function mountFirebrand({ pageEl, mode, host }) {
    const overlay = createSkinOverlay('writer-firebrand', `
        <div class="writer-firebrand-iron">${IRON}</div>
        <span class="writer-firebrand-smoke"></span>`);
    mountWritingSkin({
        pageEl,
        mode,
        id: 'firebrand',
        overlay,
        onCaret(rect, { scale }) {
            if (!rect) return;
            overlay.style.left = `${rect.left}px`;
            overlay.style.top = `${rect.bottom}px`;
            overlay.style.setProperty('--skin-scale', scale);
        },
        onInput(event, { flash, isTyping, isDelete }) {
            if (isTyping) flash('alysum-firebrand-char', 480);
            if (isDelete) flash('alysum-firebrand-char', 220);
        },
    });
    mountSkinSound({
        pageEl,
        mode,
        host,
        id: 'firebrand',
        label: 'Ember hiss',
        preference: 'alysum:editor:firebrand-sound',
        play: playFirebrand,
    });
}
