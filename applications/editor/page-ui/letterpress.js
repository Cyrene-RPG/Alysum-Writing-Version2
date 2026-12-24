import { createSkinOverlay, joltPage, mountWritingSkin } from './writing-skin.js';
import { mountSkinSound, noiseBuffer, playNoise, playTone } from './writing-skin-sound.js';

function placeSlug(overlay, rect, scale) {
    overlay.style.left = `${rect.left}px`;
    overlay.style.top = `${rect.bottom}px`;
    overlay.style.setProperty('--skin-scale', scale);
}

export function mountLetterpress({ pageEl, mode, host }) {
    const overlay = createSkinOverlay('writer-letterpress', `
        <div class="writer-letterpress-slug">
            <span class="writer-letterpress-wood"></span>
            <span class="writer-letterpress-type"></span>
        </div>`);
    mountWritingSkin({
        pageEl,
        mode,
        id: 'letterpress',
        overlay,
        onCaret(rect, { scale }) {
            if (rect) placeSlug(overlay, rect, scale);
        },
        onInput(event, { flash, isReturn, isTyping, reducedMotion, pageEl: page }) {
            if (isTyping) flash('alysum-letterpress-impression', 260);
            if (isTyping || isReturn) joltPage(page, reducedMotion, isReturn);
        },
    });
    const scratch = new WeakMap();
    mountSkinSound({
        pageEl,
        mode,
        host,
        id: 'letterpress',
        label: 'Letterpress clank',
        preference: 'alysum:editor:letterpress-sound',
        play(context, { kind }) {
            if (!scratch.get(context)) scratch.set(context, noiseBuffer(context, 0.18, 28));
            if (kind === 'return') {
                playTone(context, { frequency: 90, duration: 0.16, type: 'square', gain: 0.1 });
                playNoise(context, scratch.get(context), { gain: 0.28, filterType: 'lowpass', frequency: 700 });
            } else if (kind === 'delete') {
                playNoise(context, scratch.get(context), { gain: 0.12, rate: 0.7, filterType: 'lowpass', frequency: 900 });
            } else {
                playTone(context, { frequency: 180 + Math.random() * 40, duration: 0.05, type: 'square', gain: 0.08 });
                playNoise(context, scratch.get(context), { gain: 0.22, filterType: 'bandpass', frequency: 1100 });
            }
        },
    });
}
