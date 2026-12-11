const preferenceKey = 'alysum-typewriter-sounds';

// A short hammer strike followed by the softer rebound of the key.
function makeStrike(context, carriage) {
    const rate = context.sampleRate;
    const buffer = context.createBuffer(1, Math.ceil(rate * (carriage ? 0.36 : 0.09)), rate);
    const samples = buffer.getChannelData(0);
    const turn = 2 * Math.PI;
    for (let i = 0; i < samples.length; i++) {
        const t = i / rate;
        const noise = Math.random() * 2 - 1;
        const impact = noise * 0.28 + Math.sin(turn * 340 * t) * 0.13 + Math.sin(turn * 1350 * t) * 0.08;
        samples[i] = 1.8 * impact * Math.exp(-t * 105);
        if (t > 0.022) samples[i] += noise * 0.22 * Math.exp(-(t - 0.022) * 130);
        if (carriage) {
            const bell = Math.sin(turn * 1480 * t) + 0.3 * Math.sin(turn * 3220 * t);
            samples[i] += bell * 0.095 * Math.exp(-t * 16);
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
    companion.after(toggle);

    let context;
    let strike;
    let bell;
    function stop() {
        context?.close().catch(() => {});
        context = strike = bell = null;
    }
    function prepareAudio() {
        if (!enabled) return;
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
    function onTyping(event) {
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
            case 'insertParagraph':
            case 'insertLineBreak':
                play(true, 1);
                break;
        }
    }
    editor.addEventListener('input', onTyping);
}
