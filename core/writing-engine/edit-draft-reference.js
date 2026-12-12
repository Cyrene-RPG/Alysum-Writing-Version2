import { referenceSnapshot } from './draft-revisions.js';

export const EDIT_DRAFT_VERSION = 'edit-books';

// Keep the source chapter structure available for a new, empty writing draft.
export function editDraftReference(book, document) {
    if (!Array.isArray(document?.chapters) || !document.chapters.length) {
        throw new Error('This book has no saved edit draft. Open Edit books to prepare one first.');
    }
    const sections = {front: [], body: [], back: []};
    document.chapters.forEach((chapter, index) => {
        const section = Object.hasOwn(sections, chapter.section) ? chapter.section : 'body';
        sections[section].push({id: 'edit-chapter-' + index, kind: 'chapter',
            title: chapter.title || 'Untitled chapter', content: chapter.html || ''});
    });
    return {...referenceSnapshot(book), sections, versionId: EDIT_DRAFT_VERSION,
        label: 'Edit books · marked-up draft', editDraft: true};
}

export function rewriteBesideEditsUrl(bookId, origin) {
    const url = new URL('/editor', origin);
    url.searchParams.set('book', bookId);
    url.searchParams.set('referenceBook', bookId);
    url.searchParams.set('referenceVersion', EDIT_DRAFT_VERSION);
    url.searchParams.set('startRewrite', '1');
    return url.href;
}
