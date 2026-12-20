import { mountQuillSound } from './quill-sound.js';
import { writingModeFor } from './writing-mode-state.js';
import { mountTypewriterPaper } from './typewriter-paper.js';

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
    const regular = document.createElement('button');
    regular.type = 'button';
    regular.className = 'quote-button';
    regular.textContent = 'Regular';
    const typewriter = document.createElement('button');
    typewriter.type = 'button';
    typewriter.className = 'quote-button';
    typewriter.textContent = 'Typewriter';
    typewriter.setAttribute('aria-label', 'Typewriter mode');
    typewriter.id = 'typewriterMode';
    quillButton.before(panel);
    panel.append(heading, group, soundSlot);
    group.append(regular, quillButton, typewriter);
    quillButton.setAttribute('aria-label', 'Quill mode');
    if (sound) soundSlot.append(sound);
    if (colors) panel.append(colors);
    for (const [button, value] of [[regular, 'regular'], [typewriter, 'typewriter']]) {
        button.addEventListener('mousedown', event => event.preventDefault());
        button.addEventListener('click', () => {
            mode.setMode(value);
            pageEl.focus({ preventScroll: true });
        });
    }
    mode.subscribe(value => {
        regular.setAttribute('aria-pressed', String(value === 'regular'));
        typewriter.setAttribute('aria-pressed', String(value === 'typewriter'));
        quillButton.textContent = 'Quill';
        typewriter.textContent = 'Typewriter';
    });
    mountTypewriterPaper({ pageEl, mode });
    mountQuillSound({ pageEl, mode, host: soundSlot });
    return mode;
}

const pageEl = document.getElementById('pageEditor');
const quillButton = document.getElementById('quillMode');
if (pageEl && quillButton) mountWritingModes({ pageEl, quillButton });
