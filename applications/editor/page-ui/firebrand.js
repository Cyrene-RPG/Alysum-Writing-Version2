import { createSkinOverlay, mountWritingSkin, skinPhoto } from './writing-skin.js';
import { mountSkinSound } from './writing-skin-sound.js';
import { playFirebrand } from './writing-skin-voices.js';

export function mountFirebrand({ pageEl, mode, host }) {
    const overlay = createSkinOverlay('writer-firebrand', `
        <div class="writer-firebrand-iron">${skinPhoto('/applications/editor/assets/skins/firebrand-iron.png')}</div>
        <span class="writer-firebrand-smoke"></span>`);
    mountWritingSkin({
        pageEl,
        mode,
        id: 'firebrand',
        overlay,
        onCaret(rect, { scale }) {
            if (!rect) return;
            overlay.style.left = `${rect.left}px`;
            overlay.style.top = `${rect.bottom}px`;
            overlay.style.setProperty('--skin-scale', scale);
        },
        onInput(event, { flash, isTyping, isDelete }) {
            if (isTyping) flash('alysum-firebrand-char', 480);
            if (isDelete) flash('alysum-firebrand-char', 220);
        },
    });
    mountSkinSound({
        pageEl,
        mode,
        host,
        id: 'firebrand',
        label: 'Ember hiss',
        preference: 'alysum:editor:firebrand-sound',
        play: playFirebrand,
    });
}
