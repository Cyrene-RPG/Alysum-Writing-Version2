// Local listing cache shared by publishing and book deletion.
const KEY = 'alysum:library:local-listings';

export function readLocalListings() {
    try {
        const rows = JSON.parse(localStorage.getItem(KEY) || '[]');
        return Array.isArray(rows) ? rows : [];
    } catch { return []; }
}

export function writeLocalListings(rows) {
    try { localStorage.setItem(KEY, JSON.stringify(rows)); } catch { /* Storage may be unavailable. */ }
}

export function removeLocalListing(id) {
    const bookId = String(id || '');
    if (bookId) writeLocalListings(readLocalListings().filter(row => String(row.id) !== bookId));
}
