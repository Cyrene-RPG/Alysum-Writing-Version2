import { createSkinOverlay, mountWritingSkin } from './writing-skin.js';
import { mountSkinSound, noiseBuffer, playNoise, playTone } from './writing-skin-sound.js';

const BRUSH = `
<svg viewBox="0 0 48 200" aria-hidden="true" focusable="false">
  <rect x="20" y="0" width="8" height="118" rx="2" fill="#6a4324"/>
  <rect x="18" y="108" width="12" height="16" rx="2" fill="#2c1810"/>
  <path d="M14 124 Q24 198 34 124 Z" fill="#16110e"/>
  <path d="M18 126 Q24 176 30 126 Z" fill="#2b2420"/>
</svg>`;

export function mountSumi({ pageEl, mode, host }) {
    const overlay = createSkinOverlay('writer-sumi', `<div class="writer-sumi-brush">${BRUSH}</div>
        <span class="writer-sumi-wash"></span>`);
    mountWritingSkin({
        pageEl,
        mode,
        id: 'sumi',
        overlay,
        onCaret(rect, { scale, lastX }) {
            if (!rect) return;
            overlay.style.left = `${rect.left}px`;
            overlay.style.top = `${rect.bottom - rect.height * 0.18}px`;
            overlay.style.setProperty('--skin-scale', scale);
            overlay.style.setProperty('--sumi-lean', `${Math.max(-8, Math.min(8, (rect.left - (lastX ?? rect.left)) * 0.14))}deg`);
        },
        onInput(event, { flash, isTyping, isDelete }) {
            if (isTyping) flash('alysum-sumi-bloom', 640);
            if (isDelete) flash('alysum-sumi-bloom', 280);
        },
    });
    const water = new WeakMap();
    mountSkinSound({
        pageEl,
        mode,
        host,
        id: 'sumi',
        label: 'Sumi water',
        preference: 'alysum:editor:sumi-sound',
        play(context, { kind }) {
            if (!water.get(context)) water.set(context, noiseBuffer(context, 0.22, 14));
            if (kind === 'return') playTone(context, { frequency: 680, duration: 0.09, type: 'sine', gain: 0.07, slide: 220 });
            else if (kind === 'delete') playNoise(context, water.get(context), { gain: 0.16, rate: 0.55, filterType: 'lowpass', frequency: 900 });
            else {
                playNoise(context, water.get(context), { gain: 0.14, filterType: 'highpass', frequency: 1400 });
                playTone(context, { frequency: 240, duration: 0.05, gain: 0.03 });
            }
        },
    });
}
