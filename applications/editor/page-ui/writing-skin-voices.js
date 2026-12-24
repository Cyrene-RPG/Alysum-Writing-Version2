import { playBuffer, playSample } from './writing-skin-sound.js';

const TAU = 2 * Math.PI;
const caches = new WeakMap();

function voiceBuffer(context, seconds, write) {
    const rate = context.sampleRate;
    const buffer = context.createBuffer(1, Math.max(1, Math.ceil(rate * seconds)), rate);
    const out = buffer.getChannelData(0);
    write(out, rate);
    for (let i = 0; i < out.length; i++) out[i] = Math.tanh(out[i]);
    return buffer;
}

function noise(color, state) {
    const white = Math.random() * 2 - 1;
    if (color === 'white') return white;
    if (color === 'brown') {
        state.b = (state.b + white * 0.02) * 0.996;
        return state.b * 3.4;
    }
    state.b0 = 0.99886 * state.b0 + white * 0.0555179;
    state.b1 = 0.99332 * state.b1 + white * 0.0750759;
    state.b2 = 0.969 * state.b2 + white * 0.153852;
    state.b3 = 0.8665 * state.b3 + white * 0.3104856;
    state.b4 = 0.55 * state.b4 + white * 0.5329522;
    state.b5 = -0.7616 * state.b5 - white * 0.016898;
    const pink = state.b0 + state.b1 + state.b2 + state.b3 + state.b4 + state.b5 + state.b6 + white * 0.5362;
    state.b6 = white * 0.115926;
    return pink * 0.11;
}

function paint(out, rate, { at = 0, until, amp, decay, color = 'white', hold } = {}) {
    const i0 = Math.max(0, Math.floor(at * rate));
    const i1 = Math.min(out.length, Math.floor((until ?? out.length / rate) * rate));
    const state = { b: 0, b0: 0, b1: 0, b2: 0, b3: 0, b4: 0, b5: 0, b6: 0 };
    for (let i = i0; i < i1; i++) {
        const t = (i - i0) / rate;
        const grain = hold ? (i % hold === 0 ? (state.held = noise(color, state)) : state.held) : noise(color, state);
        out[i] += grain * amp * Math.exp(-t * decay);
    }
}

function ring(out, rate, { at = 0, freq, slide, amp, decay, shape = 'sine' }) {
    let phase = 0;
    const i0 = Math.max(0, Math.floor(at * rate));
    for (let i = i0; i < out.length; i++) {
        const t = (i - i0) / rate;
        const f = slide == null ? freq : freq + (slide - freq) * (1 - Math.exp(-t * 10));
        phase += TAU * Math.max(18, f) / rate;
        let s = Math.sin(phase);
        if (shape === 'square') s = s > 0 ? 1 : -1;
        else if (shape === 'triangle') s = (2 / Math.PI) * Math.asin(Math.sin(phase));
        else if (shape === 'saw') s = 2 * ((phase / TAU) % 1) - 1;
        out[i] += s * amp * Math.exp(-t * decay);
    }
}

function cached(context, id, kind, build) {
    let pack = caches.get(context);
    if (!pack) {
        pack = {};
        caches.set(context, pack);
    }
    const key = `${id}:${kind}`;
    if (!pack[key]) pack[key] = build();
    return pack[key];
}

function hit(context, id, kind, destination, rate, gain) {
    playBuffer(context, cached(context, id, kind, () => make[id](context, kind)), {
        destination,
        rate: rate ?? (kind === 'type' ? 0.94 + Math.random() * 0.1 : 1),
        gain: gain ?? 0.62,
    });
}

const make = {
    letterpress(context, kind) {
        const heft = kind === 'return' ? 0.28 : kind === 'delete' ? 0.14 : 0.1;
        return voiceBuffer(context, heft, (out, rate) => {
            ring(out, rate, { freq: kind === 'return' ? 62 : 88, amp: 0.42, decay: 18 });
            ring(out, rate, { freq: 176, amp: 0.18, decay: 24 });
            if (kind !== 'delete') {
                ring(out, rate, { freq: 840, amp: 0.16, decay: 70 });
                ring(out, rate, { freq: 2140, amp: 0.09, decay: 110 });
                paint(out, rate, { amp: 0.34, decay: 95 });
                paint(out, rate, { at: 0.012, amp: 0.28, decay: 26, color: 'brown' });
            } else paint(out, rate, { amp: 0.22, decay: 22, color: 'brown' });
            if (kind === 'return') {
                ring(out, rate, { at: 0.05, freq: 54, amp: 0.38, decay: 12 });
                paint(out, rate, { at: 0.048, amp: 0.3, decay: 16, color: 'brown' });
            }
        });
    },
    sumi(context, kind) {
        return voiceBuffer(context, kind === 'delete' ? 0.28 : 0.18, (out, rate) => {
            paint(out, rate, { amp: kind === 'delete' ? 0.28 : 0.16, decay: kind === 'delete' ? 8 : 18, color: 'pink' });
            if (kind === 'return') {
                ring(out, rate, { freq: 980, slide: 240, amp: 0.28, decay: 14 });
                ring(out, rate, { at: 0.07, freq: 640, slide: 180, amp: 0.18, decay: 16 });
            } else if (kind === 'type') {
                paint(out, rate, { amp: 0.12, decay: 40 });
                ring(out, rate, { freq: 210, amp: 0.08, decay: 22 });
            }
        });
    },
    arcane(context, kind) {
        return voiceBuffer(context, 0.22, (out, rate) => {
            paint(out, rate, { amp: 0.22, decay: 9, color: 'brown' });
            ring(out, rate, { freq: 92, amp: 0.16, decay: 10 });
            const sparks = kind === 'delete' ? 3 : 7;
            for (let i = 0; i < sparks; i++) {
                const at = Math.random() * 0.14;
                paint(out, rate, { at, amp: 0.28, decay: 240 });
                ring(out, rate, { at, freq: 1600 + Math.random() * 2800, amp: 0.12, decay: 80 });
            }
            if (kind === 'type') ring(out, rate, { at: 0.008, freq: 2480, amp: 0.1, decay: 50 });
        });
    },
    dotmatrix(context, kind) {
        return voiceBuffer(context, kind === 'return' ? 0.22 : 0.09, (out, rate) => {
            if (kind === 'return') {
                ring(out, rate, { freq: 380, slide: 110, amp: 0.16, decay: 9, shape: 'saw' });
                for (let i = 0; i < 4; i++) {
                    const at = i * 0.042;
                    paint(out, rate, { at, amp: 0.32, decay: 70, color: 'brown' });
                    ring(out, rate, { at, freq: 140, amp: 0.22, decay: 28 });
                }
                return;
            }
            for (let p = 0; p < 11; p++) {
                const at = p * 0.0016;
                paint(out, rate, { at, amp: 0.42, decay: 320 });
                ring(out, rate, { at, freq: 2680 + p * 70, amp: 0.07, decay: 240 });
            }
            ring(out, rate, { freq: 186, amp: 0.08, decay: 36, shape: 'square' });
        });
    },
    chalkboard(context, kind) {
        return voiceBuffer(context, kind === 'delete' ? 0.2 : 0.16, (out, rate) => {
            let phase = 0;
            let phase2 = 0;
            const center = kind === 'delete' ? 980 : 2680;
            for (let i = 0; i < out.length; i++) {
                const t = i / rate;
                const wobble = 1 + 0.07 * Math.sin(TAU * 16 * t) + 0.03 * Math.sin(TAU * 3.4 * t);
                phase += TAU * center * wobble / rate;
                phase2 += TAU * center * 1.99 * wobble / rate;
                const env = Math.exp(-t * (kind === 'delete' ? 13 : 10));
                const dust = (Math.random() * 2 - 1) * (kind === 'delete' ? 0.22 : 0.1);
                out[i] += (Math.sin(phase) * 0.46 + Math.sin(phase2) * 0.14 + dust) * env;
            }
            paint(out, rate, { amp: 0.12, decay: 40, color: 'pink' });
        });
    },
    watercolor(context, kind) {
        return voiceBuffer(context, kind === 'return' ? 0.28 : 0.22, (out, rate) => {
            paint(out, rate, { amp: 0.2, decay: 7, color: 'pink' });
            if (kind === 'return') {
                ring(out, rate, { freq: 1180, slide: 280, amp: 0.22, decay: 12 });
                ring(out, rate, { at: 0.09, freq: 760, slide: 210, amp: 0.16, decay: 14 });
                paint(out, rate, { amp: 0.16, decay: 10, color: 'brown' });
            } else {
                for (let i = 0; i < out.length; i++) {
                    const t = i / rate;
                    out[i] *= 0.7 + 0.3 * Math.sin(TAU * 5.5 * t);
                }
                ring(out, rate, { freq: 180, amp: 0.06, decay: 10 });
            }
        });
    },
    phosphor(context, kind) {
        return voiceBuffer(context, kind === 'return' ? 0.22 : 0.07, (out, rate) => {
            if (kind === 'return') {
                ring(out, rate, { freq: 1568, amp: 0.22, decay: 18, shape: 'square' });
                ring(out, rate, { at: 0.09, freq: 1174, amp: 0.2, decay: 16, shape: 'square' });
                return;
            }
            if (kind === 'delete') {
                ring(out, rate, { freq: 240, slide: 90, amp: 0.2, decay: 16, shape: 'square' });
                return;
            }
            ring(out, rate, { freq: 980, amp: 0.18, decay: 42, shape: 'square' });
            ring(out, rate, { freq: 1960, amp: 0.05, decay: 70 });
            paint(out, rate, { amp: 0.08, decay: 90 });
        });
    },
    firebrand(context, kind) {
        return voiceBuffer(context, kind === 'return' ? 0.26 : 0.16, (out, rate) => {
            paint(out, rate, { amp: 0.3, decay: kind === 'delete' ? 10 : 14 });
            paint(out, rate, { amp: 0.18, decay: 8, color: 'brown' });
            if (kind !== 'delete') {
                ring(out, rate, { freq: 170, amp: 0.16, decay: 22 });
                ring(out, rate, { freq: 88, amp: 0.12, decay: 14 });
                paint(out, rate, { at: 0.02 + Math.random() * 0.04, amp: 0.34, decay: 180 });
            }
        });
    },
    clay(context, kind) {
        return voiceBuffer(context, kind === 'return' ? 0.2 : 0.12, (out, rate) => {
            paint(out, rate, { amp: 0.3, decay: 16, color: 'brown', hold: 9 });
            ring(out, rate, { freq: 72, amp: 0.28, decay: 18 });
            ring(out, rate, { freq: 148, amp: 0.1, decay: 26 });
            if (kind === 'return') {
                paint(out, rate, { at: 0.07, amp: 0.26, decay: 14, color: 'brown', hold: 11 });
                ring(out, rate, { at: 0.068, freq: 58, amp: 0.24, decay: 12 });
            }
        });
    },
    goldwork(context, kind) {
        return voiceBuffer(context, kind === 'delete' ? 0.12 : 0.14, (out, rate) => {
            if (kind === 'delete') {
                paint(out, rate, { amp: 0.36, decay: 90 });
                ring(out, rate, { freq: 4200, amp: 0.14, decay: 70 });
                paint(out, rate, { at: 0.03, amp: 0.32, decay: 90 });
                ring(out, rate, { at: 0.03, freq: 3100, amp: 0.12, decay: 70 });
                return;
            }
            paint(out, rate, { amp: 0.16, decay: 14, color: 'pink' });
            ring(out, rate, { freq: kind === 'return' ? 480 : 920, slide: kind === 'return' ? 240 : 1480, amp: 0.14, decay: 16 });
            paint(out, rate, { at: 0.05, amp: 0.2, decay: 80 });
        });
    },
    holoscript(context, kind) {
        return voiceBuffer(context, kind === 'delete' ? 0.16 : 0.08, (out, rate) => {
            if (kind === 'delete') {
                let held = 0;
                for (let i = 0; i < out.length; i++) {
                    if (i % 11 === 0) held = Math.random() * 2 - 1;
                    const t = i / rate;
                    out[i] += held * 0.38 * Math.exp(-t * 14);
                }
                for (let i = 0; i < 6; i++) paint(out, rate, { at: Math.random() * 0.1, amp: 0.24, decay: 160 });
                return;
            }
            if (kind === 'return') {
                paint(out, rate, { amp: 0.2, decay: 12, color: 'pink' });
                ring(out, rate, { freq: 640, slide: 180, amp: 0.16, decay: 10, shape: 'triangle' });
                return;
            }
            ring(out, rate, { freq: 1480, amp: 0.18, decay: 48, shape: 'square' });
            ring(out, rate, { freq: 220, amp: 0.05, decay: 30, shape: 'saw' });
            paint(out, rate, { amp: 0.06, decay: 70 });
        });
    },
    papyrus(context, kind) {
        return voiceBuffer(context, kind === 'return' ? 0.18 : 0.14, (out, rate) => {
            paint(out, rate, { amp: 0.22, decay: 14, color: 'brown', hold: 7 });
            paint(out, rate, { amp: 0.1, decay: 22, color: 'pink' });
            if (kind === 'return') {
                for (let i = 0; i < 5; i++) {
                    const at = i * 0.028;
                    paint(out, rate, { at, amp: 0.28, decay: 90, color: 'brown' });
                    ring(out, rate, { at, freq: 150, amp: 0.16, decay: 36 });
                }
            } else ring(out, rate, { freq: 240, amp: 0.06, decay: 20 });
        });
    },
};

function inkStroke(context, { kind, sample, destination, rate, duration, filterType, frequency, layerGain }) {
    if (sample) {
        playSample(context, sample, {
            destination,
            gain: kind === 'delete' ? 0.34 : 0.5,
            rate,
            duration,
            filterType,
            frequency,
        });
    }
    hit(context, layerGain.id, kind, destination, undefined, layerGain.gain);
}

export function playLetterpress(context, { kind, destination }) {
    hit(context, 'letterpress', kind, destination, kind === 'type' ? 0.92 + Math.random() * 0.12 : 1, 0.7);
}

export function playSumi(context, { kind, destination, sample }) {
    inkStroke(context, {
        kind, sample, destination,
        rate: (kind === 'delete' ? 0.64 : 0.8) + Math.random() * 0.06,
        duration: kind === 'return' ? 0.2 : 0.17,
        filterType: kind === 'delete' ? 'lowpass' : 'highpass',
        frequency: kind === 'delete' ? 1400 : 1100,
        layerGain: { id: 'sumi', gain: sample ? 0.42 : 0.64 },
    });
}

export function playArcane(context, { kind, destination }) {
    hit(context, 'arcane', kind, destination, 0.9 + Math.random() * 0.16, 0.58);
}

export function playDotmatrix(context, { kind, destination }) {
    hit(context, 'dotmatrix', kind, destination, kind === 'type' ? 0.96 + Math.random() * 0.08 : 1, 0.6);
}

export function playChalkboard(context, { kind, destination }) {
    hit(context, 'chalkboard', kind, destination, kind === 'type' ? 0.9 + Math.random() * 0.18 : 0.86, 0.55);
}

export function playWatercolor(context, { kind, destination, sample }) {
    inkStroke(context, {
        kind, sample, destination,
        rate: (kind === 'delete' ? 0.48 : 0.54) + Math.random() * 0.06,
        duration: kind === 'return' ? 0.24 : 0.2,
        filterType: 'lowpass',
        frequency: kind === 'return' ? 2200 : 1600,
        layerGain: { id: 'watercolor', gain: sample ? 0.4 : 0.6 },
    });
}

export function playPhosphor(context, { kind, destination }) {
    hit(context, 'phosphor', kind, destination, 1, 0.5);
}

export function playFirebrand(context, { kind, destination }) {
    hit(context, 'firebrand', kind, destination, 0.92 + Math.random() * 0.12, 0.58);
}

export function playClay(context, { kind, destination }) {
    hit(context, 'clay', kind, destination, kind === 'type' ? 0.88 + Math.random() * 0.1 : 0.82, 0.64);
}

export function playGoldwork(context, { kind, destination }) {
    hit(context, 'goldwork', kind, destination, 0.94 + Math.random() * 0.1, 0.52);
}

export function playHoloscript(context, { kind, destination }) {
    hit(context, 'holoscript', kind, destination, 0.96 + Math.random() * 0.08, 0.48);
}

export function playPapyrus(context, { kind, destination, sample }) {
    inkStroke(context, {
        kind, sample, destination,
        rate: (kind === 'delete' ? 1.05 : 1.18) + Math.random() * 0.08,
        duration: 0.14,
        filterType: 'highpass',
        frequency: 900,
        layerGain: { id: 'papyrus', gain: sample ? 0.44 : 0.62 },
    });
}

export function startPhosphorDrone(context, destination) {
    if (!context || !destination) return () => {};
    const nodes = [];
    function hum(freq, gain, type = 'sine') {
        const osc = context.createOscillator();
        const amp = context.createGain();
        osc.type = type;
        osc.frequency.value = freq;
        amp.gain.value = gain;
        osc.connect(amp);
        amp.connect(destination);
        osc.start();
        nodes.push(osc);
    }
    hum(60, 0.014);
    hum(120, 0.006);
    hum(180, 0.0024);
    hum(15734, 0.0016);
    const hiss = context.createBufferSource();
    const buffer = context.createBuffer(1, context.sampleRate, context.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    hiss.buffer = buffer;
    hiss.loop = true;
    const filter = context.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 8600;
    filter.Q.value = 0.55;
    const amp = context.createGain();
    amp.gain.value = 0.01;
    hiss.connect(filter);
    filter.connect(amp);
    amp.connect(destination);
    hiss.start();
    nodes.push(hiss);
    return () => {
        for (const node of nodes) {
            try { node.stop(); } catch { /* already ended */ }
            try { node.disconnect(); } catch { /* already ended */ }
        }
    };
}
