/**
 * Debounced book save. One request at a time; flush waits for the in-flight write.
 * Status is "saving" | "saved" | "error".
 */
export function createAutosave({ delay = 400, checkpointDelay = 250, checkpoint, save } = {}) {
    let timer = 0;
    let checkpointTimer = 0;
    let pending = null;
    let inFlight = null;
    let status = "saved";
    let generation = 0;

    function writeCheckpoint() {
        clearTimeout(checkpointTimer);
        checkpointTimer = 0;
        try {
            checkpoint(pending);
        } catch {
            // Leave the edit queued so the regular save can retry or report the failure.
        }
    }

    async function pump() {
        if (inFlight) return inFlight;
        const payload = pending;
        if (!payload) return status;
        if (checkpointTimer) writeCheckpoint();
        pending = null;
        const token = ++generation;
        status = "saving";
        inFlight = (async () => {
            try {
                await save(payload, token);
                if (token === generation && !pending) status = "saved";
            } catch {
                if (token === generation && !pending) {
                    pending = payload;
                    status = "error";
                    return status; // Keep the failed edit for an explicit retry, without a retry loop.
                }
            } finally {
                inFlight = null;
            }
            if (pending) return pump();
            return status;
        })();
        return inFlight;
    }

    return {
        acceptConfirmedSave() {
            if (inFlight) throw new Error("Wait for the current save before accepting a reviewed version.");
            clearTimeout(checkpointTimer);
            checkpointTimer = 0;
            clearTimeout(timer); pending = null; generation += 1; status = "saved";
        },
        getStatus() {
            return status;
        },
        schedule(book, { deferCheckpoint = false } = {}) {
            pending = book;
            status = "saving";
            if (checkpoint) {
                if (!deferCheckpoint) {
                    writeCheckpoint();
                } else if (!checkpointTimer) {
                    // Keep the timer running so continuous typing is backed up too.
                    checkpointTimer = window.setTimeout(writeCheckpoint, checkpointDelay);
                }
            }
            clearTimeout(timer);
            timer = window.setTimeout(() => {
                void pump();
            }, delay);
        },
        async flush() {
            clearTimeout(timer);
            if (checkpointTimer) writeCheckpoint();
            if (!pending && !inFlight) return status;
            return pump();
        },
    };
}
