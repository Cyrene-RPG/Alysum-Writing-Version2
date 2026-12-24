import { createSkinOverlay, joltPage, mountWritingSkin } from './writing-skin.js';
import { mountSkinSound } from './writing-skin-sound.js';
import { playLetterpress } from './writing-skin-voices.js';

const SLUG = `
<svg viewBox="0 0 90 120" aria-hidden="true" focusable="false">
  <defs>
    <linearGradient id="lp-wood" x2="1">
      <stop stop-color="#3a1e0c"/>
      <stop offset=".08" stop-color="#8a5428"/>
      <stop offset=".2" stop-color="#c4894a"/>
      <stop offset=".38" stop-color="#6b3a16"/>
      <stop offset=".55" stop-color="#a66a32"/>
      <stop offset=".72" stop-color="#5a2e12"/>
      <stop offset=".88" stop-color="#b07840"/>
      <stop offset="1" stop-color="#3a1c0a"/>
    </linearGradient>
    <linearGradient id="lp-steel" x2="0" y2="1">
      <stop stop-color="#d8d6cf"/>
      <stop offset=".22" stop-color="#8a8e90"/>
      <stop offset=".48" stop-color="#f2f0e6"/>
      <stop offset=".7" stop-color="#5a5e62"/>
      <stop offset="1" stop-color="#2a2c2e"/>
    </linearGradient>
    <filter id="lp-grain" color-interpolation-filters="sRGB">
      <feTurbulence type="fractalNoise" baseFrequency=".9" numOctaves="3"/>
      <feColorMatrix type="saturate" values="0"/>
      <feComponentTransfer><feFuncA type="linear" slope=".28"/></feComponentTransfer>
      <feBlend in="SourceGraphic" mode="multiply"/>
    </filter>
  </defs>
  <rect x="18" y="6" width="54" height="74" rx="3" fill="url(#lp-wood)" filter="url(#lp-grain)" stroke="#2a1408" stroke-width="1.4"/>
  <path d="M20 8h50v7H20z" fill="#fff3"/>
  <path d="M22 18h10M38 22h16M24 40h8M48 36h12" stroke="#2a140866" stroke-width="1.2"/>
  <rect x="16" y="4" width="6" height="78" rx="1" fill="url(#lp-steel)" stroke="#1a1c1e"/>
  <rect x="68" y="4" width="6" height="78" rx="1" fill="url(#lp-steel)" stroke="#1a1c1e"/>
  <rect x="26" y="78" width="38" height="34" rx="1.5" fill="url(#lp-steel)" stroke="#141618"/>
  <path d="M30 84h30M32 92h26M34 100h22" stroke="#1a120c" stroke-width="3.2" stroke-linecap="square"/>
  <path d="M30 83h30M32 91h26M34 99h22" stroke="#c9a06a55" stroke-width="1"/>
  <rect x="28" y="108" width="34" height="7" fill="#1a120c"/>
  <rect x="30" y="109" width="30" height="2" fill="#3a2a18" opacity=".5"/>
</svg>`;

function placeSlug(overlay, rect, scale) {
    overlay.style.left = `${rect.left}px`;
    overlay.style.top = `${rect.bottom}px`;
    overlay.style.setProperty('--skin-scale', scale);
}

export function mountLetterpress({ pageEl, mode, host }) {
    const overlay = createSkinOverlay('writer-letterpress', `
        <div class="writer-letterpress-slug">${SLUG}</div>`);
    mountWritingSkin({
        pageEl,
        mode,
        id: 'letterpress',
        overlay,
        onCaret(rect, { scale }) {
            if (rect) placeSlug(overlay, rect, scale);
        },
        onInput(event, { flash, isReturn, isTyping, reducedMotion, pageEl: page }) {
            if (isTyping) flash('alysum-letterpress-impression', 260);
            if (isTyping || isReturn) joltPage(page, reducedMotion, isReturn);
        },
    });
    mountSkinSound({
        pageEl,
        mode,
        host,
        id: 'letterpress',
        label: 'Letterpress clank',
        preference: 'alysum:editor:letterpress-sound',
        gap: 0.02,
        play: playLetterpress,
    });
}
