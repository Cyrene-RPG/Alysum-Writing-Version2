const DEFAULTS = [
    ['Crimson', '#b4233a'],
    ['Ultramarine', '#2f5da8'],
    ['Sap', '#3f7a45'],
    ['Ochre', '#c4842a'],
    ['Violet', '#6b3d8f'],
];

export function mountSkinSwatches({
    host,
    storageKey,
    label = 'Pigment',
    presets = DEFAULTS,
    fallback = DEFAULTS[0][1],
    onColor,
}) {
    if (!host) return { setEnabled() {}, getColor: () => fallback };
    const trigger = document.createElement('button');
    trigger.type = 'button';
    trigger.className = 'quote-button skin-swatch-trigger';
    trigger.textContent = label;
    trigger.setAttribute('aria-haspopup', 'dialog');
    trigger.setAttribute('aria-expanded', 'false');
    host.append(trigger);
    const panel = document.createElement('div');
    panel.className = 'quill-color-panel';
    panel.hidden = true;
    panel.setAttribute('role', 'dialog');
    panel.setAttribute('aria-label', label);
    const title = document.createElement('strong');
    title.textContent = label;
    const swatches = document.createElement('div');
    swatches.className = 'quill-color-swatches';
    const close = document.createElement('button');
    close.type = 'button';
    close.className = 'quote-button';
    close.textContent = 'Done';
    panel.append(title, swatches, close);
    document.body.append(panel);
    let color = fallback;
    let savedRange;

    function apply(value, persist = true) {
        if (!/^#[a-f\d]{6}$/i.test(value)) return;
        color = value.toLowerCase();
        trigger.style.setProperty('--feather-color', color);
        swatches.querySelectorAll('button').forEach(el => el.setAttribute('aria-pressed', String(el.dataset.color === color)));
        onColor?.(color);
        if (persist) try { localStorage.setItem(storageKey, color); } catch { /* Optional. */ }
    }
    for (const [name, value] of presets) {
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
        if (restoreFocus && savedRange?.startContainer.isConnected) {
            const node = savedRange.startContainer;
            (node.nodeType === Node.ELEMENT_NODE ? node : node.parentElement).closest('[contenteditable="true"]')?.focus({ preventScroll: true });
            const selection = document.getSelection();
            selection.removeAllRanges();
            selection.addRange(savedRange);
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
    });
    close.addEventListener('click', () => dismiss(true));
    document.addEventListener('pointerdown', event => {
        if (!panel.contains(event.target) && !trigger.contains(event.target)) dismiss();
    });
    try { color = localStorage.getItem(storageKey) || color; } catch { /* fallback */ }
    apply(/^#[a-f\d]{6}$/i.test(color) ? color : fallback, false);
    return {
        setEnabled(on) { trigger.hidden = !on; if (!on) dismiss(); },
        getColor: () => color,
    };
}
