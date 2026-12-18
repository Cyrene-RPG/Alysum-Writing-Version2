const PRESETS = [
    ['Ivory', '#f5f0e5'], ['Raven', '#383440'], ['Burgundy', '#9f3c53'],
    ['Forest', '#497b64'], ['Midnight blue', '#4d6f9f'], ['Plum', '#8962a5'],
];
export const DEFAULT_FEATHER_COLOR = PRESETS[0][1];

export function mountQuillColors({ button, storageKey, onColor }) {
    const trigger = document.createElement('button');
    trigger.type = 'button';
    trigger.className = 'quote-button quill-color-trigger';
    trigger.textContent = 'Feather color';
    trigger.setAttribute('aria-haspopup', 'dialog');
    trigger.setAttribute('aria-expanded', 'false');
    const modePanel = button.closest('.writer-mode-panel');
    if (modePanel) modePanel.append(trigger);
    else button.after(trigger);
    const panel = document.createElement('div');
    panel.className = 'quill-color-panel';
    panel.id = 'quillColorPanel';
    panel.hidden = true;
    panel.setAttribute('role', 'dialog');
    panel.setAttribute('aria-label', 'Feather color');
    trigger.setAttribute('aria-controls', panel.id);
    const title = document.createElement('strong');
    title.textContent = 'Feather color';
    const swatches = document.createElement('div');
    swatches.className = 'quill-color-swatches';
    const label = document.createElement('label');
    label.textContent = 'Custom color';
    const input = document.createElement('input');
    input.type = 'color';
    input.setAttribute('aria-label', 'Custom feather color');
    label.append(input);
    const close = document.createElement('button');
    close.type = 'button';
    close.className = 'quote-button';
    close.textContent = 'Done';
    panel.append(title, swatches, label, close);
    document.body.append(panel);
    let savedRange;
    let color = DEFAULT_FEATHER_COLOR;

    function apply(value, persist = true) {
        if (!/^#[a-f\d]{6}$/i.test(value)) return;
        color = value.toLowerCase();
        input.value = color;
        trigger.style.setProperty('--feather-color', color);
        swatches.querySelectorAll('button').forEach(el => el.setAttribute('aria-pressed', String(el.dataset.color === color)));
        onColor(color);
        if (persist) try { localStorage.setItem(storageKey, color); } catch { /* Optional preference. */ }
    }
    for (const [name, value] of PRESETS) {
        const swatch = document.createElement('button');
        swatch.type = 'button';
        swatch.title = name;
        swatch.setAttribute('aria-label', name);
        swatch.dataset.color = value;
        swatch.style.setProperty('--feather-color', value);
        swatch.addEventListener('click', () => apply(value));
        swatches.append(swatch);
    }
    function position() {
        const rect = trigger.getBoundingClientRect();
        panel.style.left = `${Math.max(8, Math.min(rect.left, innerWidth - panel.offsetWidth - 8))}px`;
        panel.style.top = `${Math.max(8, Math.min(rect.bottom + 8, innerHeight - panel.offsetHeight - 8))}px`;
    }
    function dismiss(restoreFocus = false) {
        panel.hidden = true;
        trigger.setAttribute('aria-expanded', 'false');
        if (restoreFocus) {
            if (savedRange?.startContainer.isConnected) {
                const node = savedRange.startContainer;
                (node.nodeType === Node.ELEMENT_NODE ? node : node.parentElement).closest('[contenteditable="true"]')?.focus({ preventScroll: true });
                const selection = document.getSelection();
                selection.removeAllRanges();
                selection.addRange(savedRange);
            } else trigger.focus({ preventScroll: true });
        }
    }
    trigger.addEventListener('mousedown', event => event.preventDefault());
    trigger.addEventListener('click', () => {
        if (!panel.hidden) { dismiss(true); return; }
        const selection = document.getSelection();
        savedRange = selection?.rangeCount ? selection.getRangeAt(0).cloneRange() : null;
        panel.hidden = false;
        trigger.setAttribute('aria-expanded', 'true');
        position();
        swatches.firstElementChild.focus({ preventScroll: true });
    });
    input.addEventListener('input', () => apply(input.value));
    input.addEventListener('change', () => apply(input.value));
    close.addEventListener('click', () => dismiss(true));
    document.addEventListener('pointerdown', event => {
        if (!panel.contains(event.target) && !trigger.contains(event.target)) dismiss();
    });
    panel.addEventListener('keydown', event => {
        if (event.key === 'Escape') { event.preventDefault(); event.stopPropagation(); dismiss(true); }
    });
    window.addEventListener('resize', () => { if (!panel.hidden) position(); });
    try { color = localStorage.getItem(storageKey) || color; } catch { /* Use ivory. */ }
    apply(/^#[a-f\d]{6}$/i.test(color) ? color : DEFAULT_FEATHER_COLOR, false);
    return { setEnabled(on) { trigger.hidden = !on; if (!on) dismiss(); } };
}
