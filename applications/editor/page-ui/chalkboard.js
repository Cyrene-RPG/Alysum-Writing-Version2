import { createSkinOverlay, mountWritingSkin } from './writing-skin.js';
import { mountSkinSound } from './writing-skin-sound.js';
import { playChalkboard } from './writing-skin-voices.js';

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
    mountSkinSound({
        pageEl,
        mode,
        host,
        id: 'chalkboard',
        label: 'Chalk squeak',
        preference: 'alysum:editor:chalkboard-sound',
        gap: 0.032,
        play: playChalkboard,
    });
}
