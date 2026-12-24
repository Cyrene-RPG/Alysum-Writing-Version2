import { writingModeFor } from './writing-mode-state.js';
const preferenceKey = 'alysum-typewriter-sounds';

// A short hammer strike followed by the softer rebound of the key.
function makeStrike(context, carriage) {
    const rate = context.sampleRate;
    const buffer = context.createBuffer(1, Math.ceil(rate * (carriage ? 0.72 : 0.09)), rate);
    const samples = buffer.getChannelData(0);
    const turn = 2 * Math.PI;
    for (let i = 0; i < samples.length; i++) {
        const t = i / rate;
        const noise = Math.random() * 2 - 1;
        const impact = noise * 0.28 + Math.sin(turn * 340 * t) * 0.13 + Math.sin(turn * 1350 * t) * 0.08;
        samples[i] = 1.8 * impact * Math.exp(-t * 105);
        if (t > 0.022) samples[i] += noise * 0.22 * Math.exp(-(t - 0.022) * 130);
        // Let the mechanical click land before the bell rings.
        const ring = t - 0.035;
        if (carriage && ring > 0) {
            const tone = Math.sin(turn * 1260 * ring) + 0.35 * Math.sin(turn * 2670 * ring);
            samples[i] += tone * 0.27 * Math.exp(-ring * 7) * Math.min(1, ring * 500);
        }
    }
    return buffer;
}

export function mountTypewriterSound(editor) {
    const root = editor.ownerDocument;
    const Audio = root.defaultView.AudioContext || root.defaultView.webkitAudioContext;
    const companion = root.getElementById('writing-companion');
    if (!Audio || !companion) return;

    const toggle = root.createElement('button');
    toggle.type = 'button';
    toggle.className = 'quote-button';
    toggle.setAttribute('aria-label', 'Typewriter sounds');
    let enabled = false;
    try { enabled = root.defaultView.localStorage.getItem(preferenceKey) === 'on'; } catch { /* Session only. */ }
    function paint() {
        toggle.setAttribute('aria-pressed', String(enabled));
        toggle.textContent = enabled ? 'Typewriter sounds · On' : 'Typewriter sounds · Off';
    }
    paint();
    const soundSlot = root.querySelector('.writer-mode-sound');
    if (soundSlot) soundSlot.append(toggle);
    else companion.after(toggle);

    let context;
    let strike;
    let bell;
    function stop() {
        context?.close().catch(() => {});
        context = strike = bell = null;
    }
    function showsTypewriterSound(value) {
        return value === 'regular' || value === 'typewriter';
    }
    writingModeFor(editor).subscribe(value => {
        toggle.hidden = !showsTypewriterSound(value);
        if (toggle.hidden) stop();
    });
    function prepareAudio() {
        if (!enabled || !showsTypewriterSound(writingModeFor(editor).getMode())) return;
        try {
            if (!context || context.state === 'closed') {
                context = new Audio({ latencyHint: 'interactive' });
                strike = makeStrike(context, false);
                bell = makeStrike(context, true);
            }
            if (context.state !== 'running') context.resume().catch(() => {});
        } catch {
            stop();
        }
    }
    // A restored preference may need a fresh tap before mobile browsers allow audio.
    editor.addEventListener('click', prepareAudio);
    function play(carriage, speed) {
        if (!showsTypewriterSound(writingModeFor(editor).getMode())) return;
        prepareAudio();
        if (!context) return;
        try {
            const source = context.createBufferSource();
            source.buffer = carriage ? bell : strike;
            source.playbackRate.value = speed;
            source.connect(context.destination);
            source.start();
        } catch {
            stop();
        }
    }
    toggle.addEventListener('click', () => {
        enabled = !enabled;
        paint();
        try { root.defaultView.localStorage.setItem(preferenceKey, enabled ? 'on' : 'off'); } catch { /* Session only. */ }
        if (enabled) play(true, 1);
        else stop();
    });
    // A physical Return may be handled by the editor itself. Virtual keyboards
    // can send only beforeinput or input, sometimes as a literal newline.
    let returnPhase = null;
    function isReturn(event) {
        return event.inputType === 'insertParagraph' || event.inputType === 'insertLineBreak'
            || (['insertText', 'insertCompositionText', 'insertReplacementText'].includes(event.inputType)
                && ['\n', '\r', '\r\n'].includes(event.data));
    }
    editor.addEventListener('keydown', event => {
        returnPhase = null;
        if (!enabled || !editor.isContentEditable || event.key !== 'Enter' || event.isComposing
            || event.ctrlKey || event.metaKey || event.altKey) return;
        play(true, 1);
        returnPhase = 'keydown';
    });
    editor.addEventListener('keyup', () => { returnPhase = null; });
    editor.addEventListener('blur', () => { returnPhase = null; });
    editor.addEventListener('beforeinput', event => {
        if (!enabled || !isReturn(event)) {
            returnPhase = null;
            return;
        }
        if (returnPhase !== 'keydown') play(true, 1);
        returnPhase = 'beforeinput';
    });
    function onTyping(event) {
        const alreadyRang = returnPhase !== null;
        returnPhase = null;
        if (enabled && isReturn(event)) {
            if (!alreadyRang) play(true, 1);
            return;
        }
        if (!enabled) return;
        switch (event.inputType) {
            case 'insertCompositionText':
            case 'insertReplacementText':
            case 'insertText':
                play(false, event.data === ' ' ? 0.68 : 0.95 + Math.random() * 0.1);
                break;
            case 'deleteContentBackward':
            case 'deleteContentForward':
                play(false, 0.8);
                break;
        }
    }
    editor.addEventListener('input', onTyping);
}
