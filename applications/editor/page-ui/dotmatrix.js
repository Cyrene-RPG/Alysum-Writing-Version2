import { createSkinDock, createSkinOverlay, mountWritingSkin } from './writing-skin.js';
import { mountSkinSound } from './writing-skin-sound.js';
import { playDotmatrix } from './writing-skin-voices.js';

const RAIL = `
<svg viewBox="0 0 900 52" aria-hidden="true" focusable="false">
  <defs>
    <linearGradient id="dm-steel" x2="0" y2="1">
      <stop stop-color="#d4d6cf"/>
      <stop offset=".28" stop-color="#6a706c"/>
      <stop offset=".55" stop-color="#f1f0df"/>
      <stop offset="1" stop-color="#242b2b"/>
    </linearGradient>
    <linearGradient id="dm-frame" x2="0" y2="1">
      <stop stop-color="#4a524c"/>
      <stop offset="1" stop-color="#121614"/>
    </linearGradient>
  </defs>
  <rect x="20" y="18" width="860" height="16" rx="8" fill="url(#dm-steel)" stroke="#0e100e"/>
  <rect x="20" y="22" width="860" height="3" fill="#fff3"/>
  <rect x="8" y="12" width="18" height="28" rx="3" fill="url(#dm-frame)"/>
  <rect x="874" y="12" width="18" height="28" rx="3" fill="url(#dm-frame)"/>
</svg>
<div class="writer-dotmatrix-rail">
  <span class="writer-dotmatrix-head">
    <svg viewBox="0 0 54 36" aria-hidden="true" focusable="false">
      <defs>
        <linearGradient id="dm-head" x2="0" y2="1">
          <stop stop-color="#e8ece6"/>
          <stop offset=".4" stop-color="#8a9088"/>
          <stop offset="1" stop-color="#3a3e3a"/>
        </linearGradient>
      </defs>
      <rect x="4" y="4" width="46" height="28" rx="3" fill="url(#dm-head)" stroke="#1a1c1a"/>
      <rect x="10" y="10" width="34" height="10" rx="1" fill="#1a2218"/>
      <g fill="#c9d4c4">
        <circle cx="16" cy="15" r="1.2"/><circle cx="22" cy="15" r="1.2"/>
        <circle cx="28" cy="15" r="1.2"/><circle cx="34" cy="15" r="1.2"/>
        <circle cx="40" cy="15" r="1.2"/>
      </g>
      <rect x="18" y="22" width="18" height="6" rx="1" fill="#6a3020"/>
    </svg>
  </span>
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
            head.style.left = `${8 + progress * 84}%`;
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
