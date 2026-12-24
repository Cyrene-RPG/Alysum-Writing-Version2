import { createSkinOverlay, mountWritingSkin } from './writing-skin.js';
import { mountSkinSound, noiseBuffer, playNoise } from './writing-skin-sound.js';

export function mountChalkboard({ pageEl, mode, host }) {
    const overlay = createSkinOverlay('writer-chalkboard', `
        <span class="writer-chalkboard-stick"></span>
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
    const dust = new WeakMap();
    mountSkinSound({
        pageEl,
        mode,
        host,
        id: 'chalkboard',
        label: 'Chalk squeak',
        preference: 'alysum:editor:chalkboard-sound',
        play(context, { kind }) {
            if (!dust.get(context)) dust.set(context, noiseBuffer(context, 0.16, 16));
            playNoise(context, dust.get(context), {
                gain: kind === 'delete' ? 0.22 : 0.14,
                rate: kind === 'delete' ? 0.7 : 1.35,
                filterType: 'bandpass',
                frequency: kind === 'delete' ? 700 : 2600,
            });
        },
    });
}
