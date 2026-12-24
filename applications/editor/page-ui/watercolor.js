import { createSkinOverlay, mountWritingSkin } from './writing-skin.js';
import { mountSkinSound, noiseBuffer, playNoise, playTone } from './writing-skin-sound.js';
import { mountSkinSwatches } from './skin-swatches.js';

const BRUSH = `
<svg viewBox="0 0 40 190" aria-hidden="true" focusable="false">
  <rect x="16" y="0" width="8" height="108" rx="3" fill="#d8c09a"/>
  <rect x="14" y="100" width="12" height="14" rx="2" fill="#6a5040"/>
  <path d="M10 114 Q20 186 30 114 Z" fill="var(--watercolor-pigment, #2f5da8)"/>
  <path d="M14 116 Q20 160 26 116 Z" fill="#fff6"/>
</svg>`;

export function mountWatercolor({ pageEl, mode, host }) {
    const overlay = createSkinOverlay('writer-watercolor', `<div class="writer-watercolor-brush">${BRUSH}</div>`);
    const panel = host?.closest('.writer-mode-panel');
    const swatches = mountSkinSwatches({
        host: panel,
        storageKey: 'alysum:editor:watercolor:pigment',
        label: 'Pigment',
        onColor(color) {
            pageEl.style.setProperty('--watercolor-pigment', color);
            document.documentElement.style.setProperty('--watercolor-pigment', color);
        },
    });
    mountWritingSkin({
        pageEl,
        mode,
        id: 'watercolor',
        overlay,
        hideNativeCaret: false,
        onEnabled(on) { swatches.setEnabled(on); if (!on) pageEl.style.removeProperty('--watercolor-pigment'); },
        onCaret(rect, { scale }) {
            if (!rect) return;
            overlay.style.left = `${rect.left}px`;
            overlay.style.top = `${rect.bottom}px`;
            overlay.style.setProperty('--skin-scale', scale);
        },
        onInput(event, { flash, isTyping }) {
            if (isTyping) flash('alysum-watercolor-bloom', 720);
        },
    });
    const swirl = new WeakMap();
    mountSkinSound({
        pageEl,
        mode,
        host,
        id: 'watercolor',
        label: 'Watercolor swirl',
        preference: 'alysum:editor:watercolor-sound',
        play(context, { kind }) {
            if (!swirl.get(context)) swirl.set(context, noiseBuffer(context, 0.24, 10));
            if (kind === 'return') {
                playTone(context, { frequency: 980, duration: 0.08, gain: 0.05, slide: 320 });
                playTone(context, { frequency: 520, duration: 0.1, gain: 0.04 });
            } else playNoise(context, swirl.get(context), { gain: 0.12, filterType: 'lowpass', frequency: 1200 });
        },
    });
}
