import { createSkinOverlay, mountWritingSkin } from './writing-skin.js';
import { mountSkinSound, noiseBuffer, playNoise, playTone } from './writing-skin-sound.js';

export function mountFirebrand({ pageEl, mode, host }) {
    const overlay = createSkinOverlay('writer-firebrand', `
        <span class="writer-firebrand-iron"></span>
        <span class="writer-firebrand-ember"></span>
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
    const hiss = new WeakMap();
    mountSkinSound({
        pageEl,
        mode,
        host,
        id: 'firebrand',
        label: 'Ember hiss',
        preference: 'alysum:editor:firebrand-sound',
        play(context, { kind }) {
            if (!hiss.get(context)) hiss.set(context, noiseBuffer(context, 0.2, 12));
            playNoise(context, hiss.get(context), {
                gain: kind === 'return' ? 0.22 : 0.16,
                filterType: 'highpass',
                frequency: kind === 'delete' ? 400 : 900,
            });
            if (kind === 'type') playTone(context, { frequency: 180, duration: 0.05, type: 'sawtooth', gain: 0.04 });
        },
    });
}
