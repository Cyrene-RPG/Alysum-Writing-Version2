const VERSION = 1;
export const WRITING_TUTORIAL_LAST_STEP = 6;
const STATUSES = new Set(["active", "paused", "completed", "dismissed"]);
const TRACKS = { writing: { bookFrom: 2 }, publishing: { bookFrom: 1 } };

function parseProgress(raw, bookFrom) {
    try {
        const value = JSON.parse(raw);
        if (value?.version !== VERSION || !STATUSES.has(value.status)) return null;
        if (!Number.isInteger(value.step) || value.step < 0 || value.step > WRITING_TUTORIAL_LAST_STEP) return null;
        if (typeof value.bookId !== "string" || (value.step >= bookFrom && !value.bookId)) return null;
        if (value.status === "completed" && value.step !== WRITING_TUTORIAL_LAST_STEP) return null;
        return { version: VERSION, status: value.status, step: value.step, bookId: value.bookId };
    } catch {
        return null;
    }
}

/** Account-scoped, device-local progress. Storage failure never blocks writing. */
export function createTutorialProgress({ userId, storage, track = "writing" } = {}) {
    if (!Object.hasOwn(TRACKS, track)) throw new Error("Unknown tutorial track");
    const { bookFrom } = TRACKS[track];
    const key = `alysum:tutorial:${track}:${encodeURIComponent(userId || "guest")}`;
    let current = null;
    try {
        storage ??= globalThis.localStorage;
        current = parseProgress(storage?.getItem(key), bookFrom);
    } catch { /* Continue in memory when storage is unavailable. */ }

    const read = () => current ? { ...current } : null;
    function write(next) {
        current = { ...next, version: VERSION };
        try { storage?.setItem(key, JSON.stringify(current)); } catch { /* Best effort. */ }
        return read();
    }
    return {
        read,
        start: (bookId = "") => write({ status: "active", step: 0, bookId: String(bookId) }),
        move(step) {
            if (current?.status !== "active" || !Number.isInteger(step)) return read();
            if (step < 0 || step > WRITING_TUTORIAL_LAST_STEP || (step >= bookFrom && !current.bookId)) return read();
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
