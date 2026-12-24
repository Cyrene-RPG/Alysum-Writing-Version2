import { createSkinOverlay, mountWritingSkin, skinPhoto } from './writing-skin.js';
import { INK_PEN_RECORDING, mountSkinSound } from './writing-skin-sound.js';
import { playSumi } from './writing-skin-voices.js';

export function mountSumi({ pageEl, mode, host }) {
    const overlay = createSkinOverlay('writer-sumi', `<div class="writer-sumi-brush">${skinPhoto('/applications/editor/assets/skins/sumi-brush.png')}</div>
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
    mountSkinSound({
        pageEl,
        mode,
        host,
        id: 'sumi',
        label: 'Sumi water',
        preference: 'alysum:editor:sumi-sound',
        sample: INK_PEN_RECORDING,
        gap: 0.04,
        play: playSumi,
    });
}
