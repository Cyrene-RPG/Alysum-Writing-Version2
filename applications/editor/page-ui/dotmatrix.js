import { createSkinDock, createSkinOverlay, mountWritingSkin, skinPhoto } from './writing-skin.js';
import { mountSkinSound } from './writing-skin-sound.js';
import { playDotmatrix } from './writing-skin-voices.js';

const RAIL = `
<svg viewBox="0 0 900 88" aria-hidden="true" focusable="false">
  <defs>
    <linearGradient id="dm-steel" x2="0" y2="1">
      <stop stop-color="#f1f0e8"/>
      <stop offset=".18" stop-color="#d4d6cf"/>
      <stop offset=".38" stop-color="#6a706c"/>
      <stop offset=".58" stop-color="#f7f4e6"/>
      <stop offset=".82" stop-color="#3a403c"/>
      <stop offset="1" stop-color="#141816"/>
    </linearGradient>
    <linearGradient id="dm-frame" x2="0" y2="1">
      <stop stop-color="#6a726c"/>
      <stop offset=".4" stop-color="#2a322c"/>
      <stop offset="1" stop-color="#0c100e"/>
    </linearGradient>
  </defs>
  <rect x="8" y="28" width="884" height="36" rx="6" fill="url(#dm-frame)"/>
  <rect x="28" y="38" width="844" height="14" rx="7" fill="url(#dm-steel)" stroke="#0e100e"/>
  <rect x="28" y="41" width="844" height="3" fill="#fff4"/>
  <rect x="8" y="22" width="22" height="48" rx="4" fill="url(#dm-steel)" stroke="#1a1c1a"/>
  <rect x="870" y="22" width="22" height="48" rx="4" fill="url(#dm-steel)" stroke="#1a1c1a"/>
</svg>
<div class="writer-dotmatrix-rail">
  <span class="writer-dotmatrix-head">${skinPhoto('/applications/editor/assets/skins/dotmatrix-head.png')}</span>
</div>`;

export function mountDotmatrix({ pageEl, mode, host }) {
    const overlay = createSkinOverlay('writer-dotmatrix-caret');
    const dock = createSkinDock('writer-dotmatrix', RAIL);
    const head = dock.querySelector('.writer-dotmatrix-head');
    mountWritingSkin({
        pageEl,
        mode,
        id: 'dotmatrix',
        overlay,
        dock,
        onCaret(rect, { pageEl: page }) {
            if (!rect) return;
            overlay.style.left = `${rect.left}px`;
            overlay.style.top = `${rect.top}px`;
            overlay.style.height = `${rect.height}px`;
            const box = page.getBoundingClientRect();
            const pane = page.closest('.writer-main')?.getBoundingClientRect();
            if (!pane) return;
            const progress = Math.max(0, Math.min(1, (rect.left - box.left) / Math.max(1, box.width)));
            head.style.left = `${10 + progress * 80}%`;
        },
        onInput(event, { flash, isTyping, isReturn, dock: rail, reducedMotion }) {
            if (isTyping) flash('alysum-dotmatrix-strike', 140);
            if (isReturn && !reducedMotion) {
                rail.classList.remove('is-feeding');
                void rail.offsetWidth;
                rail.classList.add('is-feeding');
            }
        },
    });
    mountSkinSound({
        pageEl,
        mode,
        host,
        id: 'dotmatrix',
        label: 'Print-head buzz',
        preference: 'alysum:editor:dotmatrix-sound',
        gap: 0.018,
        play: playDotmatrix,
    });
}
