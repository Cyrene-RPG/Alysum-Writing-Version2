import { createSkinOverlay, mountWritingSkin, placeSkinTool, skinPhoto } from './writing-skin.js';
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
            placeSkinTool(overlay, rect, { scale, lastX, leanVar: '--sumi-lean', lean: 0.14 });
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
