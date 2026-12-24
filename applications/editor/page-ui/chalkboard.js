import { createSkinOverlay, mountWritingSkin, placeSkinTool, skinPhoto } from './writing-skin.js';
import { mountSkinSound } from './writing-skin-sound.js';
import { playChalkboard } from './writing-skin-voices.js';

export function mountChalkboard({ pageEl, mode, host }) {
    const overlay = createSkinOverlay('writer-chalkboard', `
        <span class="writer-chalkboard-stick">${skinPhoto('/applications/editor/assets/skins/chalk-stick.png')}</span>
        <span class="writer-chalkboard-eraser">${skinPhoto('/applications/editor/assets/skins/chalk-eraser.png')}</span>
        <span class="writer-chalkboard-dust"></span>`);
    mountWritingSkin({
        pageEl,
        mode,
        id: 'chalkboard',
        overlay,
        onCaret(rect, { scale, lastX }) {
            placeSkinTool(overlay, rect, { scale, lastX, leanVar: '--chalk-lean', lean: 0.2, leanMax: 10 });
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
