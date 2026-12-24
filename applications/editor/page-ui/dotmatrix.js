import { createSkinDock, createSkinOverlay, mountWritingSkin } from './writing-skin.js';
import { mountSkinSound } from './writing-skin-sound.js';
import { playDotmatrix } from './writing-skin-voices.js';

const RAIL = `
<div class="writer-dotmatrix-rail">
  <span class="writer-dotmatrix-head"></span>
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
