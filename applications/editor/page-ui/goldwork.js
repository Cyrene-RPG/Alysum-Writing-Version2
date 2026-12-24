import { createSkinDock, createSkinOverlay, mountWritingSkin } from './writing-skin.js';
import { mountSkinSound, noiseBuffer, playNoise, playTone } from './writing-skin-sound.js';

const HOOP = `
<div class="writer-goldwork-ring"></div>
<div class="writer-goldwork-linen"></div>`;

export function mountGoldwork({ pageEl, mode, host }) {
    const overlay = createSkinOverlay('writer-goldwork', `
        <span class="writer-goldwork-needle"></span>
        <span class="writer-goldwork-thread"></span>
        <span class="writer-goldwork-snip"></span>`);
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
    const pop = new WeakMap();
    mountSkinSound({
        pageEl,
        mode,
        host,
        id: 'goldwork',
        label: 'Gold thread',
        preference: 'alysum:editor:goldwork-sound',
        play(context, { kind }) {
            if (!pop.get(context)) pop.set(context, noiseBuffer(context, 0.1, 30));
            if (kind === 'delete') playNoise(context, pop.get(context), { gain: 0.18, filterType: 'highpass', frequency: 2200 });
            else {
                playTone(context, { frequency: kind === 'return' ? 480 : 920, duration: 0.06, gain: 0.05 });
                playNoise(context, pop.get(context), { gain: 0.08, filterType: 'bandpass', frequency: 1400 });
            }
        },
    });
}
