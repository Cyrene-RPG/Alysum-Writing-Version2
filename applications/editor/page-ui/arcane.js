import { createSkinOverlay, mountWritingSkin } from './writing-skin.js';
import { mountSkinSound } from './writing-skin-sound.js';
import { playArcane } from './writing-skin-voices.js';

const SIGIL = `
<svg viewBox="0 0 72 72" aria-hidden="true" focusable="false">
  <circle cx="36" cy="36" r="30" fill="none" stroke="#e8c37a" stroke-width="1.6"/>
  <circle cx="36" cy="36" r="18" fill="none" stroke="#f3dc9a" stroke-width="0.8"/>
  <path d="M36 8 L40 28 L60 36 L40 44 L36 64 L32 44 L12 36 L32 28 Z" fill="none" stroke="#ffd978" stroke-width="1.2"/>
  <circle cx="36" cy="36" r="3" fill="#ffefc0"/>
</svg>`;

export function mountArcane({ pageEl, mode, host }) {
    const overlay = createSkinOverlay('writer-arcane', `<div class="writer-arcane-sigil">${SIGIL}</div>
        <span class="writer-arcane-sparks"></span>`);
    mountWritingSkin({
        pageEl,
        mode,
        id: 'arcane',
        overlay,
        onCaret(rect, { scale }) {
            if (!rect) return;
            overlay.style.left = `${rect.left}px`;
            overlay.style.top = `${rect.top + rect.height * 0.15}px`;
            overlay.style.setProperty('--skin-scale', scale);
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
