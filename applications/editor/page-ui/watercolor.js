import { createSkinOverlay, mountWritingSkin } from './writing-skin.js';
import { INK_PEN_RECORDING, mountSkinSound } from './writing-skin-sound.js';
import { playWatercolor } from './writing-skin-voices.js';
import { mountSkinSwatches } from './skin-swatches.js';

const BRUSH = `
<svg viewBox="0 0 64 248" aria-hidden="true" focusable="false">
  <defs>
    <linearGradient id="wc-handle" x2="1">
      <stop stop-color="#6a5040"/>
      <stop offset=".18" stop-color="#e8d2b0"/>
      <stop offset=".5" stop-color="#c4a078"/>
      <stop offset=".82" stop-color="#f0e0c4"/>
      <stop offset="1" stop-color="#6a5040"/>
    </linearGradient>
    <linearGradient id="wc-ferrule" x2="0" y2="1">
      <stop stop-color="#f0eee6"/>
      <stop offset=".35" stop-color="#9aa0a4"/>
      <stop offset=".7" stop-color="#d8d4cc"/>
      <stop offset="1" stop-color="#4a4e50"/>
    </linearGradient>
  </defs>
  <rect x="24" y="2" width="16" height="132" rx="4" fill="url(#wc-handle)" stroke="#5a4030"/>
  <path d="M25 18h14" stroke="#fff6"/>
  <rect x="21" y="128" width="22" height="28" rx="2" fill="url(#wc-ferrule)" stroke="#3a3e40"/>
  <path d="M23 136h18M23 144h18" stroke="#6a6e70" stroke-width=".8"/>
  <path d="M18 156 Q32 244 46 156 Z" fill="var(--watercolor-pigment, #2f5da8)"/>
  <path d="M24 158 Q32 214 40 158 Z" fill="#fff6"/>
  <path d="M28 198 Q32 240 36 198" fill="none" stroke="#1a120c55" stroke-width="1"/>
</svg>`;

export function mountWatercolor({ pageEl, mode, host }) {
    const overlay = createSkinOverlay('writer-watercolor', `<div class="writer-watercolor-brush">${BRUSH}</div>`);
    const panel = host?.closest('.writer-mode-panel');
    const swatches = mountSkinSwatches({
        host: panel,
        storageKey: 'alysum:editor:watercolor:pigment',
        label: 'Pigment',
        onColor(color) {
            pageEl.style.setProperty('--watercolor-pigment', color);
            document.documentElement.style.setProperty('--watercolor-pigment', color);
        },
    });
    mountWritingSkin({
        pageEl,
        mode,
        id: 'watercolor',
        overlay,
        hideNativeCaret: false,
        onEnabled(on) { swatches.setEnabled(on); if (!on) pageEl.style.removeProperty('--watercolor-pigment'); },
        onCaret(rect, { scale }) {
            if (!rect) return;
            overlay.style.left = `${rect.left}px`;
            overlay.style.top = `${rect.bottom}px`;
            overlay.style.setProperty('--skin-scale', scale);
        },
        onInput(event, { flash, isTyping }) {
            if (isTyping) flash('alysum-watercolor-bloom', 720);
        },
    });
    mountSkinSound({
        pageEl,
        mode,
        host,
        id: 'watercolor',
        label: 'Watercolor swirl',
        preference: 'alysum:editor:watercolor-sound',
        sample: INK_PEN_RECORDING,
        gap: 0.045,
        play: playWatercolor,
    });
}
