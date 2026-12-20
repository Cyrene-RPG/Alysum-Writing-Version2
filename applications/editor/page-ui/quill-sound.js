const PREFERENCE = 'alysum:editor:quill-sound';

// Short filtered-noise strokes: the dry rasp of a nib moving across paper.
function makeScratch(context) {
    const length = Math.ceil(context.sampleRate * 0.18);
    const buffer = context.createBuffer(1, length, context.sampleRate);
    const samples = buffer.getChannelData(0);
    let previous = 0;
    for (let i = 0; i < length; i++) {
        const noise = Math.random() * 2 - 1;
        previous = previous * 0.32 + noise * 0.68;
        const grain = 0.55 + 0.45 * Math.sin(i / context.sampleRate * 2 * Math.PI * 83);
        samples[i] = previous * grain;
    }
    return buffer;
}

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
    let filter;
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
        context = buffer = filter = master = null;
        lastStroke = -Infinity;
    }
    function prepare() {
        if (!active || !enabled || doc.hidden) return false;
        try {
            if (!context || context.state === 'closed') {
                context = new Audio({ latencyHint: 'interactive' });
                buffer = makeScratch(context);
                filter = context.createBiquadFilter();
                filter.type = 'bandpass';
                filter.frequency.value = 2300;
                filter.Q.value = 0.65;
                master = context.createGain();
                master.gain.value = 0.22;
                filter.connect(master);
                master.connect(context.destination);
            }
            if (context.state !== 'running') context.resume().catch(() => {});
            return true;
        } catch { stop(); return false; }
    }
    function stroke(event) {
        if (isPasting) return;
        if (!['insertText', 'insertCompositionText', 'insertReplacementText'].includes(event.inputType) || !event.data?.trim()) return;
        if (!pageEl.isContentEditable || !prepare()) return;
        const now = context.currentTime;
        if (now - lastStroke < 0.035 || voices.size >= 3) return;
        lastStroke = now;
        try {
            const source = context.createBufferSource();
            const gain = context.createGain();
            const duration = 0.065 + Math.random() * 0.055;
            source.buffer = buffer;
            source.playbackRate.value = 0.85 + Math.random() * 0.35;
            gain.gain.setValueAtTime(0, now);
            gain.gain.linearRampToValueAtTime(0.7, now + 0.008);
            gain.gain.exponentialRampToValueAtTime(0.001, now + duration);
            source.connect(gain);
            gain.connect(filter);
            voices.add(source);
            source.onended = () => { voices.delete(source); source.disconnect(); gain.disconnect(); };
            source.start(now, Math.random() * 0.02);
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
