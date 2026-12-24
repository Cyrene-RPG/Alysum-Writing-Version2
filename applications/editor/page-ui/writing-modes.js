import { mountQuillSound } from './quill-sound.js';
import { WRITING_MODES, writingModeFor } from './writing-mode-state.js';
import { mountTypewriterPaper } from './typewriter-paper.js';

const MODE_LABELS = {
    regular: 'Regular',
    quill: 'Quill',
    typewriter: 'Typewriter',
    letterpress: 'Letterpress',
    sumi: 'Sumi',
    arcane: 'Arcane',
    dotmatrix: 'Dot matrix',
    chalkboard: 'Chalkboard',
    watercolor: 'Watercolor',
    phosphor: 'Phosphor',
    firebrand: 'Firebrand',
    clay: 'Clay',
    goldwork: 'Goldwork',
    holoscript: 'Holoscript',
    papyrus: 'Papyrus',
};

export function mountWritingModes({ pageEl, quillButton, userId = 'device' }) {
    if (!pageEl || !quillButton) return;
    const mode = writingModeFor(pageEl, userId);
    const panel = document.createElement('section');
    panel.className = 'writer-mode-panel';
    panel.setAttribute('aria-label', 'Writing mode settings');
    const heading = document.createElement('h3');
    heading.textContent = 'Writing mode';
    const soundSlot = document.createElement('div');
    soundSlot.className = 'writer-mode-sound';
    const colors = quillButton.nextElementSibling?.matches('.quill-color-trigger') ? quillButton.nextElementSibling : null;
    const sound = document.querySelector('[aria-label="Typewriter sounds"]');
    const group = document.createElement('div');
    group.className = 'writer-mode-buttons';
    group.setAttribute('role', 'group');
    group.setAttribute('aria-label', 'Writing mode');
    quillButton.before(panel);
    panel.append(heading, group, soundSlot);
    const buttons = new Map();
    for (const id of WRITING_MODES) {
        const label = MODE_LABELS[id];
        let button = id === 'quill' ? quillButton : document.createElement('button');
        if (id !== 'quill') {
            button.type = 'button';
            button.className = 'quote-button';
            button.textContent = label;
            if (id === 'typewriter') {
                button.id = 'typewriterMode';
                button.setAttribute('aria-label', 'Typewriter mode');
            } else if (id !== 'regular') button.id = `${id}Mode`;
            button.addEventListener('mousedown', event => event.preventDefault());
            button.addEventListener('click', () => {
                mode.setMode(id);
                pageEl.focus({ preventScroll: true });
            });
        } else {
            quillButton.setAttribute('aria-label', 'Quill mode');
        }
        buttons.set(id, button);
        group.append(button);
    }
    if (sound) soundSlot.append(sound);
    if (colors) panel.append(colors);
    mode.subscribe(value => {
        for (const [id, button] of buttons) {
            button.setAttribute('aria-pressed', String(value === id));
            if (id !== 'quill') button.textContent = MODE_LABELS[id];
        }
        quillButton.textContent = 'Quill';
    });
    mountTypewriterPaper({ pageEl, mode });
    mountQuillSound({ pageEl, mode, host: soundSlot });
    return mode;
}

const pageEl = document.getElementById('pageEditor');
const quillButton = document.getElementById('quillMode');
if (pageEl && quillButton) mountWritingModes({ pageEl, quillButton });
