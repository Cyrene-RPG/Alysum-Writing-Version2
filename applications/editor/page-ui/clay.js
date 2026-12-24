import { createSkinOverlay, joltPage, mountWritingSkin } from './writing-skin.js';
import { mountSkinSound, noiseBuffer, playNoise } from './writing-skin-sound.js';

export function mountClay({ pageEl, mode, host }) {
    const overlay = createSkinOverlay('writer-clay', `
        <span class="writer-clay-shaft"></span>
        <span class="writer-clay-wedge"></span>`);
    mountWritingSkin({
        pageEl,
        mode,
        id: 'clay',
        overlay,
        onCaret(rect, { scale }) {
            if (!rect) return;
            overlay.style.left = `${rect.left}px`;
            overlay.style.top = `${rect.bottom}px`;
            overlay.style.setProperty('--skin-scale', scale);
        },
        onInput(event, { flash, isTyping, isReturn, reducedMotion, pageEl: page }) {
            if (isTyping) flash('alysum-clay-wedge', 300);
            if (isTyping || isReturn) joltPage(page, reducedMotion, isReturn);
        },
    });
    const grit = new WeakMap();
    mountSkinSound({
        pageEl,
        mode,
        host,
        id: 'clay',
        label: 'Clay scrape',
        preference: 'alysum:editor:clay-sound',
        play(context, { kind }) {
            if (!grit.get(context)) grit.set(context, noiseBuffer(context, 0.18, 20));
            playNoise(context, grit.get(context), {
                gain: 0.2,
                rate: kind === 'return' ? 0.45 : 0.85,
                filterType: 'lowpass',
                frequency: kind === 'delete' ? 500 : 1100,
            });
        },
    });
}
