// Native keyboard/mobile editing events, excluding cut, drag, undo and redo.
export function isQuillDeletion(inputType = '') {
    return /^delete(?:Content|Word|SoftLine|HardLine|EntireSoftLine)/.test(inputType);
}
