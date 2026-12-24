import { createSkinDock, createSkinOverlay, mountWritingSkin } from './writing-skin.js';
import { mountSkinSound, noiseBuffer, playNoise, playTone } from './writing-skin-sound.js';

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
    const pins = new WeakMap();
    mountSkinSound({
        pageEl,
        mode,
        host,
        id: 'dotmatrix',
        label: 'Print-head buzz',
        preference: 'alysum:editor:dotmatrix-sound',
        play(context, { kind }) {
            if (!pins.get(context)) pins.set(context, noiseBuffer(context, 0.08, 40));
            if (kind === 'return') {
                playTone(context, { frequency: 140, duration: 0.12, type: 'sawtooth', gain: 0.08 });
                playNoise(context, pins.get(context), { gain: 0.2, rate: 0.5, filterType: 'lowpass', frequency: 600 });
            } else {
                playNoise(context, pins.get(context), { gain: 0.16, filterType: 'bandpass', frequency: 2400 });
                playTone(context, { frequency: 1900, duration: 0.03, type: 'square', gain: 0.04 });
            }
        },
    });
}
