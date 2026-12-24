import { createSkinDock, createSkinOverlay, mountWritingSkin } from './writing-skin.js';
import { mountSkinSound } from './writing-skin-sound.js';
import { playPhosphor, startPhosphorDrone } from './writing-skin-voices.js';

export function mountPhosphor({ pageEl, mode, host }) {
    const overlay = createSkinOverlay('writer-phosphor-caret');
    const dock = createSkinDock('writer-phosphor-glass');
    mountWritingSkin({
        pageEl,
        mode,
        id: 'phosphor',
        overlay,
        dock,
        onCaret(rect) {
            if (!rect) return;
            overlay.style.left = `${rect.left}px`;
            overlay.style.top = `${rect.top}px`;
            overlay.style.height = `${rect.height}px`;
            overlay.style.width = `${Math.max(8, rect.height * 0.45)}px`;
        },
        onInput(event, { flash, isTyping }) {
            if (isTyping) flash('alysum-phosphor-bloom', 380);
        },
    });
    mountSkinSound({
        pageEl,
        mode,
        host,
        id: 'phosphor',
        label: 'CRT whine',
        preference: 'alysum:editor:phosphor-sound',
        gap: 0.024,
        startAmbient: startPhosphorDrone,
        play: playPhosphor,
    });
}
