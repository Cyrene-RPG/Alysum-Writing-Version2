import { createSkinOverlay, mountWritingSkin } from './writing-skin.js';
import { mountSkinSound } from './writing-skin-sound.js';
import { playArcane } from './writing-skin-voices.js';

const SIGIL = `
<svg viewBox="0 0 86 86" aria-hidden="true" focusable="false">
  <defs>
    <radialGradient id="arc-glow" cx="50%" cy="50%">
      <stop stop-color="#fff4c8" stop-opacity=".9"/>
      <stop offset=".45" stop-color="#e8c37a" stop-opacity=".35"/>
      <stop offset="1" stop-color="#c9a227" stop-opacity="0"/>
    </radialGradient>
    <linearGradient id="arc-metal" x2="0" y2="1">
      <stop stop-color="#fff0c0"/>
      <stop offset=".4" stop-color="#c9a227"/>
      <stop offset="1" stop-color="#6a4a12"/>
    </linearGradient>
  </defs>
  <circle cx="43" cy="43" r="40" fill="url(#arc-glow)"/>
  <circle cx="43" cy="43" r="32" fill="none" stroke="url(#arc-metal)" stroke-width="2.4"/>
  <circle cx="43" cy="43" r="20" fill="none" stroke="#f3dc9a" stroke-width="1.1" opacity=".8"/>
  <path d="M43 8 L48 32 L72 43 L48 54 L43 78 L38 54 L14 43 L38 32 Z" fill="none" stroke="url(#arc-metal)" stroke-width="1.8"/>
  <circle cx="43" cy="43" r="4.5" fill="#fff4c8"/>
  <circle cx="43" cy="43" r="2" fill="#6a4a12"/>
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
