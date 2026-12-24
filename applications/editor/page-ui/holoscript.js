import { createSkinDock, createSkinOverlay, mountWritingSkin } from './writing-skin.js';
import { mountSkinSound, playTone } from './writing-skin-sound.js';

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
        play(context, { kind }) {
            if (kind === 'delete') playTone(context, { frequency: 720, duration: 0.09, type: 'square', gain: 0.05, slide: 140 });
            else if (kind === 'return') playTone(context, { frequency: 240, duration: 0.1, type: 'triangle', gain: 0.06 });
            else playTone(context, { frequency: 1480, duration: 0.03, type: 'square', gain: 0.04 });
        },
    });
}
