import { isQuillDeletion } from './quill-actions.js';

const PREFERENCE = 'alysum:editor:quill-sound';

const RECORDING = new URL('../assets/quill/ink-pen.mp3', import.meta.url);

export function mountQuillSound({ pageEl, mode, host }) {
    const doc = pageEl.ownerDocument;
    const Audio = doc.defaultView.AudioContext || doc.defaultView.webkitAudioContext;
    if (!Audio || !host) return;
    const toggle = doc.createElement('button');
    toggle.type = 'button';
    toggle.className = 'quote-button';
    toggle.setAttribute('aria-label', 'Quill scratching sound');
    host.append(toggle);
    let enabled = false;
    let active = false;
    let context;
    let buffer;
    let loading;
    let master;
    let lastStroke = -Infinity;
    let isPasting = false;
    const voices = new Set();
    try { enabled = doc.defaultView.localStorage.getItem(PREFERENCE) === 'on'; } catch { /* Session only. */ }
    function paint() {
        toggle.hidden = !active;
        toggle.setAttribute('aria-pressed', String(enabled));
        toggle.textContent = `Quill scratching · ${enabled ? 'On' : 'Off'}`;
    }
    function stop() {
        for (const source of voices) { try { source.stop(); } catch { /* Already ended. */ } }
        voices.clear();
        context?.close().catch(() => {});
        context = master = null;
        lastStroke = -Infinity;
    }
    function prepare() {
        if (!active || !enabled || doc.hidden) return false;
        try {
            if (!context || context.state === 'closed') {
                context = new Audio({ latencyHint: 'interactive' });
                master = context.createGain();
                master.gain.value = 0.65;
                master.connect(context.destination);
            }
            if (context.state !== 'running') context.resume().catch(() => {});
            if (!buffer && !loading) {
                const decoder = context;
                loading = fetch(RECORDING).then(response => {
                    if (!response.ok) throw new Error('Pen recording unavailable');
                    return response.arrayBuffer();
                }).then(bytes => decoder.decodeAudioData(bytes)).then(decoded => {
                    buffer = decoded;
                }).catch(() => { /* A later gesture retries; writing stays available. */ })
                    .finally(() => { loading = null; });
            }
            return Boolean(buffer);
        } catch { stop(); return false; }
    }
    function stroke(event) {
        if (isPasting) return;
        const erasing = isQuillDeletion(event.inputType);
        if (!erasing && (!['insertText', 'insertCompositionText', 'insertReplacementText'].includes(event.inputType) || !event.data?.trim())) return;
        if (!pageEl.isContentEditable || !prepare()) return;
        const now = context.currentTime;
        if (now - lastStroke < 0.035 || voices.size >= 3) return;
        lastStroke = now;
        try {
            const source = context.createBufferSource();
            const gain = context.createGain();
            const duration = (erasing ? 0.17 : 0.13) + Math.random() * 0.08;
            const level = erasing ? 0.4 : 0.7;
            source.buffer = buffer;
            // Slower, muffled paper friction accompanies the eraser.
            source.playbackRate.value = (erasing ? 0.68 : 0.97) + Math.random() * 0.06;
            gain.gain.setValueAtTime(0, now);
            gain.gain.linearRampToValueAtTime(level, now + 0.012);
            gain.gain.setValueAtTime(level, now + duration - 0.045);
            gain.gain.linearRampToValueAtTime(0, now + duration);
            source.connect(gain);
            const filter = erasing ? context.createBiquadFilter() : null;
            if (filter) {
                filter.type = 'lowpass';
                filter.frequency.value = 1400;
                gain.connect(filter);
                filter.connect(master);
            } else gain.connect(master);
            voices.add(source);
            source.onended = () => { voices.delete(source); source.disconnect(); gain.disconnect(); filter?.disconnect(); };
            source.start(now, Math.random() * Math.max(0, buffer.duration - duration * 1.04));
            source.stop(now + duration);
        } catch { stop(); }
    }
    toggle.addEventListener('click', () => {
        enabled = !enabled;
        try { doc.defaultView.localStorage.setItem(PREFERENCE, enabled ? 'on' : 'off'); } catch { /* Session only. */ }
        paint();
        if (enabled) prepare(); else stop();
    });
    pageEl.addEventListener('paste', () => {
        isPasting = true;
        queueMicrotask(() => { isPasting = false; });
    }, true);
    pageEl.addEventListener('pointerdown', prepare);
    pageEl.addEventListener('keydown', prepare);
    pageEl.addEventListener('input', stroke);
    pageEl.addEventListener('blur', stop);
    doc.addEventListener('visibilitychange', () => { if (doc.hidden) stop(); });
    doc.defaultView.addEventListener('pagehide', stop);
    mode.subscribe(value => { active = value === 'quill'; if (!active) stop(); paint(); });
}
