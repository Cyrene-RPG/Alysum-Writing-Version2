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
        samples[i] = impact * Math.exp(-t * 170);
        if (t > 0.022) samples[i] += noise * 0.12 * Math.exp(-(t - 0.022) * 130);
        if (carriage) {
            const bell = Math.sin(turn * 1480 * t) + 0.3 * Math.sin(turn * 3220 * t);
            samples[i] += bell * 0.055 * Math.exp(-t * 16);
        }
    }
    return buffer;
}

export function mountTypewriterSound(root, panel, store) {
    const editor = root.getElementById('pageEditor');
    const Audio = root.defaultView.AudioContext || root.defaultView.webkitAudioContext;
    if (!editor || !Audio) return () => {};

    const label = root.createElement('label');
    label.className = 'writer-typewriter-sound';
    const toggle = root.createElement('input');
    toggle.type = 'checkbox';
    try { toggle.checked = store?.getItem(preferenceKey) === 'on'; } catch { /* Session only. */ }
    label.append(toggle, 'Typewriter sounds');
    panel.prepend(label);

    let context;
    let strike;
    let bell;
    function stop() {
        context?.close().catch(() => {});
        context = strike = bell = null;
    }
    function play(carriage, speed) {
        try {
            if (!context) {
                context = new Audio({ latencyHint: 'interactive' });
                strike = makeStrike(context, false);
                bell = makeStrike(context, true);
            }
            if (context.state === 'suspended') context.resume().catch(() => {});
            const source = context.createBufferSource();
            source.buffer = carriage ? bell : strike;
            source.playbackRate.value = speed;
            source.connect(context.destination);
            source.start();
        } catch {
            stop();
        }
    }
    toggle.addEventListener('change', () => {
        try { store?.setItem(preferenceKey, toggle.checked ? 'on' : 'off'); } catch { /* Session only. */ }
        if (toggle.checked) play(false, 1);
        else stop();
    });
    function onTyping(event) {
        if (!toggle.checked || event.isComposing || event.defaultPrevented) return;
        switch (event.inputType) {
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
    editor.addEventListener('beforeinput', onTyping);
    return () => {
        editor.removeEventListener('beforeinput', onTyping);
        label.remove();
        stop();
    };
}
