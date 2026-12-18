const SVG_NS = 'http://www.w3.org/2000/svg';
let nextId = 0;

// Only the paper transport: roller, knobs, guide and carriage rail. No keyboard.
export function mountTypewriterCarriage({ pageEl }) {
    const pane = pageEl.closest('.writer-main');
    if (!pane) return { setEnabled() {}, sync() {}, advance() {} };
    const dock = document.createElement('div');
    dock.className = 'writer-carriage';
    dock.hidden = true;
    dock.setAttribute('aria-hidden', 'true');
    const id = `carriage-${++nextId}`;
    dock.innerHTML = `<div class="writer-carriage-paper"></div>
<svg viewBox="0 0 900 104" focusable="false" aria-hidden="true">
<defs>
 <linearGradient id="${id}-steel" x2="0" y2="1"><stop stop-color="#343b3d"/><stop offset=".18" stop-color="#d4d6cf"/><stop offset=".36" stop-color="#656c6a"/><stop offset=".52" stop-color="#f1f0df"/><stop offset=".67" stop-color="#626866"/><stop offset="1" stop-color="#242b2b"/></linearGradient>
 <linearGradient id="${id}-rubber" x2="0" y2="1"><stop stop-color="#080b0c"/><stop offset=".24" stop-color="#363c3c"/><stop offset=".45" stop-color="#161c1d"/><stop offset=".85" stop-color="#080b0c"/><stop offset="1" stop-color="#353938"/></linearGradient>
 <linearGradient id="${id}-frame" x2="0" y2="1"><stop stop-color="#3e4846"/><stop offset=".25" stop-color="#1d2926"/><stop offset="1" stop-color="#0c1412"/></linearGradient>
</defs>
<path d="M70 79 H830 L851 100 H49 Z" fill="url(#${id}-frame)" stroke="#718078" stroke-opacity=".4"/>
<rect x="55" y="82" width="790" height="7" rx="3" fill="url(#${id}-steel)"/>
<g class="writer-carriage-track">
 <path d="M20 29 H67 Q79 29 88 47" fill="none" stroke="#111817" stroke-width="10" stroke-linecap="round"/>
 <path d="M20 26 H67 Q79 26 88 44" fill="none" stroke="url(#${id}-steel)" stroke-width="6" stroke-linecap="round"/>
 <rect x="84" y="35" width="732" height="44" rx="20" fill="url(#${id}-rubber)" stroke="#050808" stroke-width="2"/>
 <path d="M104 43 H796" stroke="#66706b" stroke-opacity=".35"/>
 <rect x="84" y="38" width="9" height="37" rx="3" fill="url(#${id}-steel)"/>
 <rect x="807" y="38" width="9" height="37" rx="3" fill="url(#${id}-steel)"/>
 <ellipse cx="63" cy="58" rx="27" ry="29" fill="url(#${id}-rubber)" stroke="#535b57" stroke-width="2"/>
 <ellipse cx="837" cy="58" rx="27" ry="29" fill="url(#${id}-rubber)" stroke="#535b57" stroke-width="2"/>
 <ellipse cx="58" cy="58" rx="15" ry="23" fill="none" stroke="#6b7369" stroke-opacity=".45"/>
 <ellipse cx="842" cy="58" rx="15" ry="23" fill="none" stroke="#6b7369" stroke-opacity=".45"/>
 <path d="M104 56 V28 Q104 22 112 22 H788 Q796 22 796 28 V56" fill="none" stroke="#080b0b" stroke-width="8"/>
 <path d="M104 54 V26 Q104 20 112 20 H788 Q796 20 796 26 V54" fill="none" stroke="url(#${id}-steel)" stroke-width="5"/>
 <rect x="180" y="13" width="12" height="17" rx="4" fill="url(#${id}-rubber)" stroke="#777f72"/>
 <rect x="708" y="13" width="12" height="17" rx="4" fill="url(#${id}-rubber)" stroke="#777f72"/>
 <rect x="120" y="66" width="660" height="13" rx="2" fill="#b6b3a0" stroke="#484e47"/>
 <g class="writer-carriage-ticks" stroke="#343c37" stroke-width="1"></g>
</g>
<path d="M433 82 L438 39 L446 30 H454 L462 39 L467 82" fill="none" stroke="#080c0c" stroke-width="8"/>
<path d="M433 80 L438 37 L446 28 H454 L462 37 L467 80" fill="none" stroke="url(#${id}-steel)" stroke-width="4"/>
<path d="M446 33 L450 28 L454 33" fill="none" stroke="#a35a3c" stroke-width="2"/>
</svg>`;
    const ticks = dock.querySelector('.writer-carriage-ticks');
    for (let i = 0; i <= 66; i++) {
        const line = document.createElementNS(SVG_NS, 'path');
        const x = 120 + i * 10;
        line.setAttribute('d', `M${x} 67 v${i % 5 === 0 ? 9 : 5}`);
        ticks.append(line);
    }
    pane.append(dock);
    const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
    let enabled = false;
    const phone = matchMedia('(max-width: 720px)');
    const toolbar = pane.querySelector('#writerToolbar');
    const toolbarAnchor = toolbar ? document.createComment('Formatting toolbar position') : null;
    toolbar?.before(toolbarAnchor);
    function placeToolbar() {
        if (!toolbar) return;
        if (enabled && phone.matches && !dock.hidden) {
            // Keep the live toolbar node, with its formatting and overflow handlers.
            if (pane.lastElementChild !== toolbar) pane.append(toolbar);
        } else if (toolbarAnchor?.parentNode && toolbar.parentNode !== toolbarAnchor.parentNode) {
            toolbarAnchor.after(toolbar);
        }
    }
    phone.addEventListener('change', () => sync());
    let timer;
    function sync(rect) {
        dock.hidden = !enabled || !pageEl.getClientRects().length;
        placeToolbar();
        if (dock.hidden || !rect) return;
        const page = pageEl.getBoundingClientRect();
        const progress = Math.max(0, Math.min(1, (rect.left - page.left) / page.width));
        const travel = Math.min(26, pane.clientWidth * 0.028);
        dock.style.setProperty('--carriage-shift', `${(0.5 - progress) * travel}px`);
    }
    return {
        setEnabled(on) { enabled = on; sync(); },
        sync,
        advance(isReturn) {
            if (!enabled || reducedMotion.matches || !isReturn) return;
            clearTimeout(timer);
            dock.classList.remove('is-returning');
            // Flush the previous return so consecutive virtual-keyboard Returns animate.
            void dock.offsetWidth;
            dock.classList.add('is-returning');
            timer = setTimeout(() => dock.classList.remove('is-returning'), 240);
        },
    };
}
