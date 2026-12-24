const states = new WeakMap();
export const WRITING_MODES = [
    'regular', 'quill', 'typewriter',
    'letterpress', 'sumi', 'arcane', 'dotmatrix',
    'chalkboard', 'watercolor', 'phosphor', 'firebrand',
    'clay', 'goldwork', 'holoscript', 'papyrus',
];
const modes = new Set(WRITING_MODES);

// One state owns the visual mode. Sound and saved chapter typography are separate.
export function writingModeFor(pageEl, userId = 'device') {
    if (states.has(pageEl)) return states.get(pageEl);
    const key = `alysum:editor:writing-mode:${userId}`;
    let mode = 'regular';
    try {
        const stored = localStorage.getItem(key);
        if (modes.has(stored)) mode = stored;
        else if (localStorage.getItem(`alysum:editor:quill:${userId}`) === '1') mode = 'quill';
    } catch { /* The mode still works without preference storage. */ }
    const listeners = new Set();
    function apply(next) {
        if (!modes.has(next) || mode === next) return;
        mode = next;
        listeners.forEach(listener => listener(mode));
    }
    const state = {
        getMode: () => mode,
        setMode(next) {
            if (!modes.has(next)) return;
            apply(next);
            try { localStorage.setItem(key, mode); } catch { /* Session only. */ }
        },
        subscribe(listener) {
            listeners.add(listener);
            listener(mode);
            return () => listeners.delete(listener);
        },
    };
    window.addEventListener('storage', event => {
        if (event.key === key) apply(modes.has(event.newValue) ? event.newValue : 'regular');
    });
    states.set(pageEl, state);
    return state;
}
