import { createSkinOverlay, mountWritingSkin, placeSkinTool, skinPhoto } from './writing-skin.js';
import { mountSkinSound } from './writing-skin-sound.js';
import { playArcane } from './writing-skin-voices.js';

export function mountArcane({ pageEl, mode, host }) {
    const overlay = createSkinOverlay('writer-arcane', `<div class="writer-arcane-sigil">${skinPhoto('/applications/editor/assets/skins/arcane-stamp.png')}</div>
        <span class="writer-arcane-sparks"></span>`);
    mountWritingSkin({
        pageEl,
        mode,
        id: 'arcane',
        overlay,
        onCaret(rect, { scale }) {
            placeSkinTool(overlay, rect, { scale });
        },
        onInput(event, { flash, isTyping, isDelete }) {
            if (isTyping) flash('alysum-arcane-flare', 520);
            if (isDelete) flash('alysum-arcane-flare', 240);
        },
    });
    mountSkinSound({
        pageEl,
        mode,
        host,
        id: 'arcane',
        label: 'Ember crackle',
        preference: 'alysum:editor:arcane-sound',
        play: playArcane,
    });
}
