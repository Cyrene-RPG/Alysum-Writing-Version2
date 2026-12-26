let connection;
function openDesigns() {
    if (!connection)
        connection = new Promise((resolve, reject) => {
            const request = indexedDB.open("alysum:book-designer", 1);
            request.onupgradeneeded = () => request.result.createObjectStore("designs");
            request.onsuccess = () => resolve(request.result);
            request.onerror = () => reject(request.error);
        }).catch((error) => {
            connection = null;
            throw error;
        });
    return connection;
}
export async function readDesign(key) {
    const db = await openDesigns();
    return new Promise((resolve, reject) => {
        const request = db.transaction("designs").objectStore("designs").get(key);
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error);
    });
}
export async function saveDesign(key, design) {
    const db = await openDesigns();
    return new Promise((resolve, reject) => {
        const tx = db.transaction("designs", "readwrite");
        tx.objectStore("designs").put(design, key);
        tx.oncomplete = resolve;
        tx.onabort = () => reject(tx.error);
    });
}

export async function listDesignKeys() {
    const db = await openDesigns();
    return new Promise((resolve, reject) => {
        const request = db.transaction("designs").objectStore("designs").getAllKeys();
        request.onsuccess = () => resolve(request.result || []);
        request.onerror = () => reject(request.error);
    });
}
export async function listDesignRecovery(key) {
    const db = await openDesigns();
    return new Promise((resolve,reject) => {
        const rows = [], request = db.transaction("designs").objectStore("designs").openCursor(IDBKeyRange.bound(key+":recovery:",key+":recovery:\uffff"));
        request.onerror = () => reject(request.error);
        request.onsuccess = () => { const cursor=request.result; if(!cursor){resolve(rows.reverse());return;} rows.push({key:cursor.key,design:cursor.value});cursor.continue(); };
    });
}
