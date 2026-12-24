import { createSkinDock, createSkinOverlay, mountWritingSkin } from './writing-skin.js';
import { mountSkinSound, playTone } from './writing-skin-sound.js';

let drone;

export function mountPhosphor({ pageEl, mode, host }) {
    const overlay = createSkinOverlay('writer-phosphor-caret');
    const dock = createSkinDock('writer-phosphor-glass');
    mountWritingSkin({
        pageEl,
        mode,
        id: 'phosphor',
        overlay,
        dock,
        onCaret(rect) {
            if (!rect) return;
            overlay.style.left = `${rect.left}px`;
            overlay.style.top = `${rect.top}px`;
            overlay.style.height = `${rect.height}px`;
            overlay.style.width = `${Math.max(8, rect.height * 0.45)}px`;
        },
        onInput(event, { flash, isTyping }) {
            if (isTyping) flash('alysum-phosphor-bloom', 380);
        },
    });
    mountSkinSound({
        pageEl,
        mode,
        host,
        id: 'phosphor',
        label: 'CRT whine',
        preference: 'alysum:editor:phosphor-sound',
        startAmbient(context) {
            if (drone) return;
            const osc = context.createOscillator();
            const amp = context.createGain();
            const filter = context.createBiquadFilter();
            osc.type = 'sawtooth';
            osc.frequency.value = 58;
            filter.type = 'lowpass';
            filter.frequency.value = 240;
            amp.gain.value = 0.018;
            osc.connect(filter);
            filter.connect(amp);
            amp.connect(context.destination);
            osc.start();
            drone = osc;
        },
        stopAmbient() {
            try { drone?.stop(); } catch { /* already ended */ }
            drone = null;
        },
        play(context, { kind }) {
            if (kind === 'return') playTone(context, { frequency: 880, duration: 0.12, type: 'square', gain: 0.06 });
            else if (kind === 'delete') playTone(context, { frequency: 220, duration: 0.07, type: 'square', gain: 0.05, slide: 90 });
            else playTone(context, { frequency: 1240, duration: 0.04, type: 'square', gain: 0.045 });
        },
    });
}
