import {createId} from './model.js';

/** Serialize saves and retain the latest edit while an earlier save is in flight. */
export function createAutosave({store, row, onStatus = () => {}, onSaved = () => {}, delay = 650}) {
    let document = row.document, version = row.version, snapshot = row.pending ? row : null;
    let timer, running, stopped = false, conflict = false, validationError = '';
    const status = (state, message) => onStatus({state, message});
    function announce(snapshot) {
        if (!snapshot.deviceSaved && snapshot.deviceError) status('error', snapshot.deviceError);
        else status('pending', store.isLocal ? 'Saved on this device.' : 'Saved on this device. Waiting for account sync…');
    }
    function schedule() { clearTimeout(timer); if (!stopped && !conflict) timer = setTimeout(() => void flush(), delay); }
    function change(next) {
        document = next;
        try {snapshot = store.stage(row.id, next, version); validationError = '';}
        catch (error) {validationError=error.message; status('error',error.message); return;}
        announce(snapshot);
        schedule();
    }
    async function flush() {
        clearTimeout(timer);
        if (running) return running;
        if (stopped || conflict || validationError || !snapshot) return;
        running = (async () => {
            while (snapshot && !stopped && !conflict) {
                const saving = snapshot;
                if (store.isLocal && saving.deviceSaved === false) { announce(saving); break; }
                if (!store.isLocal) status('saving', 'Saving to your account…');
                try {
                    const saved = await store.save(saving);
                    version = saved.version;
                    if (validationError) {snapshot=null; status('error',validationError); break;}
                    if (snapshot.requestId === saving.requestId) {
                        snapshot = null;
                        status('saved', store.isLocal ? 'Saved on this device.' : 'Saved to your account.');
                    } else {
                        snapshot = store.stage(row.id, document, version, createId());
                        announce(snapshot);
                    }
                    onSaved({...saved, document, pending:!!snapshot});
                } catch (error) {
                    conflict = !!error.conflict;
                    const deviceMessage = saving.deviceSaved === false ? saving.deviceError : 'Saved on this device.';
                    status(conflict ? 'conflict' : 'error', `${deviceMessage} ${error.message}`);
                    break;
                }
            }
        })().finally(() => { running = null; });
        return running;
    }
    if (snapshot) { announce(snapshot); schedule(); }
    else status('saved', row.syncError || (store.isLocal ? 'Saved on this device.' : 'Saved to your account.'));
    return {change, flush, get document() { return document; }, get hasPending() { return !!snapshot || !!validationError; },
        get hasUnsavedDevice() {return !!validationError || snapshot?.deviceSaved === false;},
        stop() {stopped = true; clearTimeout(timer);},
    };
}
