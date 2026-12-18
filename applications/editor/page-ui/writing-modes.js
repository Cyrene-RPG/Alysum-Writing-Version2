import { writingModeFor } from './writing-mode-state.js';
import { mountTypewriterPaper } from './typewriter-paper.js';

export function mountWritingModes({ pageEl, quillButton, userId = 'device' }) {
    if (!pageEl || !quillButton) return;
    const mode = writingModeFor(pageEl, userId);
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
    typewriter.textContent = 'Typewriter mode';
    typewriter.id = 'typewriterMode';
    quillButton.before(group);
    group.append(regular, quillButton, typewriter);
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
        typewriter.textContent = value === 'typewriter' ? 'Typewriter mode: On' : 'Typewriter mode';
    });
    mountTypewriterPaper({ pageEl, mode });
    return mode;
}

const pageEl = document.getElementById('pageEditor');
const quillButton = document.getElementById('quillMode');
if (pageEl && quillButton) mountWritingModes({ pageEl, quillButton });
