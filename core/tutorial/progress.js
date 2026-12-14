const VERSION = 1;
export const WRITING_TUTORIAL_LAST_STEP = 6;
const STATUSES = new Set(["active", "paused", "completed", "dismissed"]);

function parseProgress(raw) {
    try {
        const value = JSON.parse(raw);
        if (value?.version !== VERSION || !STATUSES.has(value.status)) return null;
        if (!Number.isInteger(value.step) || value.step < 0 || value.step > WRITING_TUTORIAL_LAST_STEP) return null;
        if (typeof value.bookId !== "string" || (value.step >= 2 && !value.bookId)) return null;
        if (value.status === "completed" && value.step !== WRITING_TUTORIAL_LAST_STEP) return null;
        return { version: VERSION, status: value.status, step: value.step, bookId: value.bookId };
    } catch {
        return null;
    }
}

/** Account-scoped, device-local progress. Storage failure never blocks writing. */
export function createTutorialProgress({ userId, storage } = {}) {
    const key = `alysum:tutorial:writing:${encodeURIComponent(userId || "guest")}`;
    let current = null;
    try {
        storage ??= globalThis.localStorage;
        current = parseProgress(storage?.getItem(key));
    } catch { /* Continue in memory when storage is unavailable. */ }

    const read = () => current ? { ...current } : null;
    function write(next) {
        current = { ...next, version: VERSION };
        try { storage?.setItem(key, JSON.stringify(current)); } catch { /* Best effort. */ }
        return read();
    }
    return {
        read,
        start: () => write({ status: "active", step: 0, bookId: "" }),
        move(step) {
            if (current?.status !== "active" || !Number.isInteger(step)) return read();
            if (step < 0 || step > WRITING_TUTORIAL_LAST_STEP || (step >= 2 && !current.bookId)) return read();
            return write({ ...current, step });
        },
        attachBook(bookId) {
            if (current?.status !== "active" || current.step !== 1 || !bookId) return read();
            return write({ ...current, bookId: String(bookId), step: 2 });
        },
        pause() {
            return current?.status === "active" ? write({ ...current, status: "paused" }) : read();
        },
        resume() {
            return current?.status === "paused" ? write({ ...current, status: "active" }) : read();
        },
        complete() {
            return current?.status === "active" && current.step === WRITING_TUTORIAL_LAST_STEP
                ? write({ ...current, status: "completed" }) : read();
        },
        dismiss: () => write({ status: "dismissed", step: 0, bookId: "" }),
    };
}
