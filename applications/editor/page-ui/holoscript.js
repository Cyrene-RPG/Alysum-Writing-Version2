import { createSkinDock, createSkinOverlay, mountWritingSkin } from './writing-skin.js';
import { mountSkinSound } from './writing-skin-sound.js';
import { playHoloscript } from './writing-skin-voices.js';

export function mountHoloscript({ pageEl, mode, host }) {
    const overlay = createSkinOverlay('writer-holoscript-bar');
    const dock = createSkinDock('writer-holoscript-stage');
    mountWritingSkin({
        pageEl,
        mode,
        id: 'holoscript',
        overlay,
        dock,
        onCaret(rect) {
            if (!rect) return;
            overlay.style.left = `${rect.left - 2}px`;
            overlay.style.top = `${rect.top}px`;
            overlay.style.height = `${rect.height}px`;
        },
        onInput(event, { flash, isTyping, isDelete }) {
            if (isTyping) flash('alysum-holoscript-scan', 280);
            if (isDelete) flash('alysum-holoscript-scan', 160);
        },
    });
    mountSkinSound({
        pageEl,
        mode,
        host,
        id: 'holoscript',
        label: 'Holo tick',
        preference: 'alysum:editor:holoscript-sound',
        play: playHoloscript,
    });
}
