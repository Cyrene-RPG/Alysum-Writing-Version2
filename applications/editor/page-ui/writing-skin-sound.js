import { isQuillDeletion } from './quill-actions.js';
import { isReturnInput, isTypingInput } from './writing-skin.js';

export function noiseBuffer(context, seconds, decay = 18) {
    const rate = context.sampleRate;
    const buffer = context.createBuffer(1, Math.max(1, Math.ceil(rate * seconds)), rate);
    const samples = buffer.getChannelData(0);
    for (let i = 0; i < samples.length; i++) {
        samples[i] = (Math.random() * 2 - 1) * Math.exp(-(i / rate) * decay);
    }
    return buffer;
}

export function playTone(context, { frequency = 440, duration = 0.08, type = 'sine', gain = 0.12, slide } = {}) {
    const now = context.currentTime;
    const osc = context.createOscillator();
    const amp = context.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(frequency, now);
    if (slide) osc.frequency.exponentialRampToValueAtTime(Math.max(40, slide), now + duration);
    amp.gain.setValueAtTime(0, now);
    amp.gain.linearRampToValueAtTime(gain, now + 0.008);
    amp.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    osc.connect(amp);
    amp.connect(context.destination);
    osc.start(now);
    osc.stop(now + duration + 0.02);
}

export function playNoise(context, buffer, { gain = 0.2, rate = 1, filterType, frequency = 1800 } = {}) {
    const source = context.createBufferSource();
    const amp = context.createGain();
    source.buffer = buffer;
    source.playbackRate.value = rate;
    amp.gain.value = gain;
    source.connect(amp);
    if (filterType) {
        const filter = context.createBiquadFilter();
        filter.type = filterType;
        filter.frequency.value = frequency;
        amp.connect(filter);
        filter.connect(context.destination);
    } else amp.connect(context.destination);
    source.start();
}

export function mountSkinSound({
    pageEl,
    mode,
    host,
    id,
    label,
    preference,
    play,
    startAmbient,
    stopAmbient,
}) {
    const doc = pageEl?.ownerDocument;
    const Audio = doc?.defaultView.AudioContext || doc?.defaultView.webkitAudioContext;
    if (!Audio || !host || !id) return;
    const toggle = doc.createElement('button');
    toggle.type = 'button';
    toggle.className = 'quote-button';
    toggle.setAttribute('aria-label', label);
    host.append(toggle);
    let enabled = false;
    let active = false;
    let context;
    let isPasting = false;
    try { enabled = doc.defaultView.localStorage.getItem(preference) === 'on'; } catch { /* Session only. */ }

    function paint() {
        toggle.hidden = !active;
        toggle.setAttribute('aria-pressed', String(enabled));
        toggle.textContent = `${label} · ${enabled ? 'On' : 'Off'}`;
    }
    function stop() {
        stopAmbient?.(context);
        context?.close().catch(() => {});
        context = null;
    }
    function prepare() {
        if (!active || !enabled || doc.hidden) return null;
        try {
            if (!context || context.state === 'closed') {
                context = new Audio({ latencyHint: 'interactive' });
            }
            if (context.state !== 'running') context.resume().catch(() => {});
            startAmbient?.(context);
            return context;
        } catch {
            stop();
            return null;
        }
    }
    function kindFor(event) {
        if (isQuillDeletion(event.inputType)) return 'delete';
        if (isReturnInput(event)) return 'return';
        if (isTypingInput(event)) return 'type';
        return '';
    }
    toggle.addEventListener('click', () => {
        enabled = !enabled;
        try { doc.defaultView.localStorage.setItem(preference, enabled ? 'on' : 'off'); } catch { /* Session only. */ }
        paint();
        if (enabled) prepare();
        else stop();
    });
    pageEl.addEventListener('paste', () => {
        isPasting = true;
        queueMicrotask(() => { isPasting = false; });
    }, true);
    pageEl.addEventListener('pointerdown', prepare);
    pageEl.addEventListener('keydown', prepare);
    pageEl.addEventListener('input', event => {
        if (isPasting) return;
        const kind = kindFor(event);
        if (!kind) return;
        const audio = prepare();
        if (!audio) return;
        try { play?.(audio, { kind, event }); } catch { stop(); }
    });
    pageEl.addEventListener('blur', stop);
    doc.addEventListener('visibilitychange', () => { if (doc.hidden) stop(); });
    doc.defaultView.addEventListener('pagehide', stop);
    mode.subscribe(value => {
        active = value === id;
        if (!active) stop();
        paint();
    });
}
