import {createId, normalizeDocument} from './model.js';

export function storageError(error) {
    if (error?.code === 'P0002') return Object.assign(Error('This system changed in another tab or device. Your answers are retained on this device. Download a backup or open your recovery copy as a new system.'), {conflict:true});
    if (['42P01', '42883', 'PGRST202', 'PGRST205'].includes(error?.code)) return Error('Account syncing is not enabled yet. Your answers are saved on this device. Download a backup before changing devices.');
    return Error(error?.message || 'Account save could not be confirmed. Your device copy is retained.');
}

/** Independent magic-system storage. No Story Bible or legacy encyclopedia access. */
export function createMagicSystemStore({userId, client = null, storage = globalThis.localStorage}) {
    if (!userId) throw Error('A user is required to open saved magic systems.');
    const prefix = `alysum:worldbuilding:v1:${encodeURIComponent(userId)}:`;
    const writerId = createId();
    const keyOf = id => prefix + 'system:' + id;
    const recoveryKey = id => prefix + 'recovery:' + id + ':' + writerId;
    function readKey(key) {
        const text = storage?.getItem(key);
        if (!text) return null;
        const row = JSON.parse(text);
        if (!row?.id || !Number.isInteger(row.version) || row.version < 0) throw Error('A saved magic system could not be read. Keep a backup of this device before clearing its storage.');
        return {...row, document:normalizeDocument(row.document)};
    }
    const read = id => readKey(keyOf(id));
    function write(key, row) {
        if (!storage) throw Error('Device storage is unavailable.');
        storage.setItem(key, JSON.stringify(row));
    }
    function cached() {
        const result = [];
        for (let index = 0; index < (storage?.length || 0); index++) {
            const key = storage.key(index);
            if (key?.startsWith(prefix + 'system:')) result.push(readKey(key));
        }
        return result;
    }
    function recoveries(id) {
        const result = [];
        for (let index = 0; index < (storage?.length || 0); index++) {
            const key = storage.key(index);
            if (key?.startsWith(prefix + 'recovery:' + id + ':')) result.push(readKey(key));
        }
        return result.sort((a,b) => b.updatedAt.localeCompare(a.updatedAt));
    }
    function stage(id, document, version = 0, requestId = createId()) {
        const row = {id, document:normalizeDocument(document), version, requestId, writerId, pending:true, updatedAt:new Date().toISOString()};
        try {
            // Separate copies prevent another open tab from erasing this tab's unsynced answers.
            write(recoveryKey(id), row);
            write(keyOf(id), row);
            return {...row, deviceSaved:true};
        } catch {
            return {...row, deviceSaved:false, deviceError:'Device storage is full or unavailable. Keep this page open and download a backup; this edit is not saved on this device.'};
        }
    }
    const fromCloud = row => ({id:row.id, document:normalizeDocument(row.document), version:row.version,
        updatedAt:row.updated_at, requestId:row.request_id, pending:false});
    async function query(builder) {
        const {data, error} = await builder;
        if (error) throw storageError(error);
        return data;
    }
    return {
        isLocal:!client, read, cached, recoveries, stage,
        async list() {
            const local = cached();
            if (!client) return local;
            const cloud = await query(client.from('magic_systems').select('*').eq('owner_id', userId).order('updated_at', {ascending:false}));
            const merged = new Map((cloud || []).map(row => [row.id, fromCloud(row)]));
            for (const row of local) if (row.pending || !merged.has(row.id)) merged.set(row.id, row);
            return [...merged.values()];
        },
        async get(id) {
            const local = read(id);
            if (!client) { if (!local) throw Error('This system is not saved on this device.'); return local; }
            let cloud;
            try { cloud = await query(client.from('magic_systems').select('*').eq('id', id).eq('owner_id', userId).maybeSingle()); }
            catch (error) { if (local) return {...local, syncError:error.message}; throw error; }
            if (!cloud) {
                if (local?.version === 0) return local;
                throw Error('This system is no longer available to your account. Your device recovery copies have been retained.');
            }
            const remote = fromCloud(cloud);
            if (local?.pending) return {...local, remoteVersion:remote.version};
            try { write(keyOf(id), remote); } catch { /* Reading remains possible when device storage is full. */ }
            return remote;
        },
        async save(snapshot) {
            let saved;
            if (client) {
                const {data, error} = await client.rpc('save_magic_system', {p_owner_id:userId, p_id:snapshot.id, p_expected_version:snapshot.version,
                    p_document:normalizeDocument(snapshot.document), p_request_id:snapshot.requestId});
                if (error) throw storageError(error);
                if (data?.id !== snapshot.id || !Number.isInteger(data?.version) || data.version < 1) throw Error('The account save could not be confirmed. Keep this page open or download a backup.');
                saved = fromCloud(data);
            } else saved = {...snapshot, version:snapshot.version + 1, pending:false};
            // Only acknowledge the exact snapshot; newer edits retain their pending state.
            try {
                if (read(snapshot.id)?.requestId === snapshot.requestId) write(keyOf(snapshot.id), saved);
                if (readKey(recoveryKey(snapshot.id))?.requestId === snapshot.requestId) write(recoveryKey(snapshot.id), saved);
            } catch { /* The confirmed cloud result is still valid; the UI reports device status separately. */ }
            return saved;
        },
    };
}
