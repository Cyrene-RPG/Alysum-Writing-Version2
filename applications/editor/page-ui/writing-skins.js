import { writingModeFor } from './writing-mode-state.js';
import { mountLetterpress } from './letterpress.js';
import { mountSumi } from './sumi.js';
import { mountArcane } from './arcane.js';
import { mountDotmatrix } from './dotmatrix.js';
import { mountChalkboard } from './chalkboard.js';
import { mountWatercolor } from './watercolor.js';
import { mountPhosphor } from './phosphor.js';
import { mountFirebrand } from './firebrand.js';
import { mountClay } from './clay.js';
import { mountGoldwork } from './goldwork.js';
import { mountHoloscript } from './holoscript.js';
import { mountPapyrus } from './papyrus.js';

export function mountWritingSkins({ pageEl, mode, host }) {
    if (!pageEl || !mode) return;
    mountLetterpress({ pageEl, mode, host });
    mountSumi({ pageEl, mode, host });
    mountArcane({ pageEl, mode, host });
    mountDotmatrix({ pageEl, mode, host });
    mountChalkboard({ pageEl, mode, host });
    mountWatercolor({ pageEl, mode, host });
    mountPhosphor({ pageEl, mode, host });
    mountFirebrand({ pageEl, mode, host });
    mountClay({ pageEl, mode, host });
    mountGoldwork({ pageEl, mode, host });
    mountHoloscript({ pageEl, mode, host });
    mountPapyrus({ pageEl, mode, host });
}

const pageEl = document.getElementById('pageEditor');
if (pageEl) {
    mountWritingSkins({
        pageEl,
        mode: writingModeFor(pageEl),
        host: document.querySelector('.writer-mode-sound'),
    });
}
