// Keep private review documents separate from manuscript and publishing data.
function deviceStore(owner) {
    const opened = new Promise((resolve, reject) => {
        const request = indexedDB.open('alysum-edit-shelf', 1);
        request.onupgradeneeded = () => {
            request.result.createObjectStore('drafts', { keyPath: ['owner_id', 'book_id'] });
        };
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error);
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
    const {data, error} = await table().select('book_id').eq('owner_id', owner).order('updated_at', {ascending:false});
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
            const result = await table().select('document,revision').eq('owner_id', owner).eq('book_id', id).maybeSingle();
            if (result.error) throw result.error;
            return result.data;
        },
        async write(id, document, previous) {
            const revision = crypto.randomUUID();
            const patch = {document, revision, updated_at:new Date().toISOString()};
            const request = previous
                ? table().update(patch).eq('owner_id', owner).eq('book_id', id).eq('revision', previous)
                : table().insert({...patch, owner_id:owner, book_id:id});
            const result = await request.select('revision').maybeSingle();
            if (result.error && result.error.code !== '23505') throw result.error;
            if (!result.data) throw new Error('Another session saved changes. Reopen this draft before editing.');
            ids.add(id);
            return revision;
        }
    };
}
