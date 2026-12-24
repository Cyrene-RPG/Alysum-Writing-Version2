import { isQuillDeletion } from './quill-actions.js';
import { isReturnInput, isTypingInput } from './writing-skin.js';

export const INK_PEN_RECORDING = new URL('../assets/quill/ink-pen.mp3', import.meta.url);

export function playBuffer(context, buffer, {
    destination,
    gain = 0.55,
    rate = 1,
    offset = 0,
    duration,
    filterType,
    frequency = 1800,
    Q = 1,
} = {}) {
    if (!context || !buffer) return;
    const now = context.currentTime;
    const source = context.createBufferSource();
    const amp = context.createGain();
    source.buffer = buffer;
    source.playbackRate.value = rate;
    const hold = duration ?? Math.max(0.03, buffer.duration / Math.max(0.2, rate));
    amp.gain.setValueAtTime(0, now);
    amp.gain.linearRampToValueAtTime(gain, now + 0.004);
    amp.gain.setValueAtTime(gain, now + Math.max(0.012, hold - 0.024));
    amp.gain.linearRampToValueAtTime(0, now + hold);
    source.connect(amp);
    let tail = amp;
    if (filterType) {
        const filter = context.createBiquadFilter();
        filter.type = filterType;
        filter.frequency.value = frequency;
        filter.Q.value = Q;
        amp.connect(filter);
        tail = filter;
    }
    tail.connect(destination || context.destination);
    source.start(now, Math.min(offset, Math.max(0, buffer.duration - 0.01)));
    source.stop(now + hold);
}

export function playSample(context, buffer, options = {}) {
    if (!buffer) return;
    const duration = options.duration ?? 0.16;
    const span = Math.max(0, buffer.duration - duration * 1.04);
    playBuffer(context, buffer, {
        ...options,
        duration,
        offset: span > 0 ? Math.random() * span : 0,
    });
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
    sample,
    gap = 0.028,
    maxVoices = 4,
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
    let master;
    let decoded;
    let loading;
    let ambientStop;
    let lastStroke = -Infinity;
    let isPasting = false;
    let liveVoices = 0;
    try { enabled = doc.defaultView.localStorage.getItem(preference) === 'on'; } catch { /* Session only. */ }

    function paint() {
        toggle.hidden = !active;
        toggle.setAttribute('aria-pressed', String(enabled));
        toggle.textContent = `${label} · ${enabled ? 'On' : 'Off'}`;
    }
    function stop() {
        ambientStop?.();
        ambientStop = null;
        stopAmbient?.(context);
        context?.close().catch(() => {});
        context = master = null;
        lastStroke = -Infinity;
        liveVoices = 0;
    }
    function loadSample(audio) {
        if (!sample || decoded || loading) return;
        const decoder = audio;
        loading = fetch(sample).then(response => {
            if (!response.ok) throw new Error('Skin recording unavailable');
            return response.arrayBuffer();
        }).then(bytes => decoder.decodeAudioData(bytes)).then(buffer => {
            decoded = buffer;
        }).catch(() => { /* A later gesture retries; writing stays available. */ })
            .finally(() => { loading = null; });
    }
    function prepare() {
        if (!active || !enabled || doc.hidden) return null;
        try {
            if (!context || context.state === 'closed') {
                context = new Audio({ latencyHint: 'interactive' });
                master = context.createGain();
                master.gain.value = 0.7;
                master.connect(context.destination);
                ambientStop = null;
            }
            if (context.state !== 'running') context.resume().catch(() => {});
            loadSample(context);
            if (!ambientStop && startAmbient) ambientStop = startAmbient(context, master) || null;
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
    function strike(kind) {
        const audio = prepare();
        if (!audio || !master) return;
        const now = audio.currentTime;
        if (kind === 'type' && (now - lastStroke < gap || liveVoices >= maxVoices)) return;
        lastStroke = now;
        liveVoices += 1;
        try {
            play?.(audio, { kind, sample: decoded, destination: master });
        } catch {
            stop();
            return;
        }
        doc.defaultView.setTimeout(() => { liveVoices = Math.max(0, liveVoices - 1); }, 180);
    }
    toggle.addEventListener('click', () => {
        enabled = !enabled;
        try { doc.defaultView.localStorage.setItem(preference, enabled ? 'on' : 'off'); } catch { /* Session only. */ }
        paint();
        if (enabled) strike('type');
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
        if (kind) strike(kind);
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
