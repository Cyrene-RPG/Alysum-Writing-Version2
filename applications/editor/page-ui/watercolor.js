import { createSkinOverlay, mountWritingSkin, skinPhoto } from './writing-skin.js';
import { INK_PEN_RECORDING, mountSkinSound } from './writing-skin-sound.js';
import { playWatercolor } from './writing-skin-voices.js';
import { mountSkinSwatches } from './skin-swatches.js';

export function mountWatercolor({ pageEl, mode, host }) {
    const overlay = createSkinOverlay('writer-watercolor', `<div class="writer-watercolor-brush">${skinPhoto('/applications/editor/assets/skins/watercolor-brush.png')}</div>`);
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
    mountSkinSound({
        pageEl,
        mode,
        host,
        id: 'watercolor',
        label: 'Watercolor swirl',
        preference: 'alysum:editor:watercolor-sound',
        sample: INK_PEN_RECORDING,
        gap: 0.045,
        play: playWatercolor,
    });
}
