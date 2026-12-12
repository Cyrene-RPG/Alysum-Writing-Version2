// Bound every cloud request, including reads and the initial snapshot save.
async function cloudRequest(query, writing = false) {
    const controller = new AbortController();
    let timer;
    try {
        const deadline = new Promise((_, reject) => {
            timer = setTimeout(() => {
                reject(new Error(writing
                    ? 'The save could not be confirmed. Reopen this draft to check your saved edits.'
                    : 'Your editing draft is taking too long to load. Please try again.'));
                controller.abort();
            }, writing ? 25000 : 15000);
        });
        return await Promise.race([query.abortSignal(controller.signal), deadline]);
    } finally {
        clearTimeout(timer);
    }
}

// Keep private review documents separate from manuscript and publishing data.
function deviceStore(owner) {
    const opened = new Promise((resolve, reject) => {
        const request = indexedDB.open('alysum-edit-shelf', 1);
        const timer = setTimeout(() => reject(new Error('Browser storage is unavailable. Close other Alysum tabs and try again.')), 5000);
        request.onblocked = () => { clearTimeout(timer); reject(new Error('Close other Alysum tabs and try again to open browser storage.')); };
        request.onupgradeneeded = () => {
            request.result.createObjectStore('drafts', { keyPath: ['owner_id', 'book_id'] });
        };
        request.onsuccess = () => {
            clearTimeout(timer);
            request.result.onversionchange = () => request.result.close();
            resolve(request.result);
        };
        request.onerror = () => { clearTimeout(timer); reject(request.error); };
    });
    async function transact(mode, run) {
        const db = await opened;
        return new Promise((resolve, reject) => {
            const tx = db.transaction('drafts', mode);
            const store = tx.objectStore('drafts');
            tx.onabort = () => reject(tx.error || new Error('Another tab saved changes. Reopen this draft before editing.'));
            const request = run(store, tx);
            tx.oncomplete = () => resolve(request.result);
        });
    }
    return {
        label: 'This browser',
        async list() {
            const keys = await transact('readonly', store => store.getAllKeys(IDBKeyRange.bound([owner], [owner, []])));
            return keys.map(([, id]) => id);
        },
        read: id => transact('readonly', store => store.get([owner, id])),
        async write(id, document, previous) {
            const revision = crypto.randomUUID();
            await transact('readwrite', (store, tx) => {
                const current = store.get([owner, id]);
                current.onsuccess = () => {
                    if (current.result?.revision !== previous) return tx.abort();
                    store.put({ owner_id: owner, book_id: id, document, revision });
                };
                return current;
            });
            return revision;
        }
    };
}

export async function editStore(session, client) {
    const owner = session.user.id;
    if (session.mode === 'local') return deviceStore(owner);
    const table = () => client.from('book_edit_drafts');
    const {data, error} = await cloudRequest(table().select('book_id').eq('owner_id', owner).order('updated_at', {ascending:false}));
    if (error) {
        if (['PGRST205', '42P01'].includes(error.code)) return deviceStore(owner);
        throw error;
    }
    const ids = new Set(data.map(row => row.book_id));
    // Browser drafts created before the cloud table was installed remain available.
    const device = typeof indexedDB === 'undefined' ? null : deviceStore(owner);
    const localIds = new Set(await device?.list().catch(() => []));
    return {
        label: 'Cloud',
        list: () => [...new Set([...ids, ...localIds])],
        async read(id) {
            if (!ids.has(id) && localIds.has(id)) {
                const row = await device.read(id);
                return { document: row.document, local: true };
            }
            const result = await cloudRequest(table().select('document,revision').eq('owner_id', owner).eq('book_id', id).maybeSingle());
            if (result.error) throw result.error;
            return result.data;
        },
        async write(id, document, previous) {
            const revision = crypto.randomUUID();
            const patch = {document, revision, updated_at:new Date().toISOString()};
            const request = previous
                ? table().update(patch).eq('owner_id', owner).eq('book_id', id).eq('revision', previous)
                : table().insert({...patch, owner_id:owner, book_id:id});
            const result = await cloudRequest(request.select('revision').maybeSingle(), true);
            if (result.error && result.error.code !== '23505') throw result.error;
            if (!result.data) throw new Error('Another session saved changes. Reopen this draft before editing.');
            ids.add(id);
            return revision;
        }
    };
}
