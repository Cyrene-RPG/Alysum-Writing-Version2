const validId = value => typeof value === 'string' && /^[a-zA-Z0-9_-]{1,80}$/.test(value);
const now = () => new Date().toISOString();
const uid = () => globalThis.crypto.randomUUID();

/** A readable mirror keeps notebook text usable in older backups and clients. */
export function flattenNotes(pages) {
    if (pages.length === 1 && !pages[0].archived) return pages[0].text;
    return pages.map(page => `## ${page.title.trim() || 'Untitled note'}${page.archived ? ' [Archived]' : ''}\n\n${page.text}`).join('\n\n---\n\n');
}

/** Store each note's text once, with precise ranges into the readable legacy field. */
export function packNotebook(document) {
    if (!Array.isArray(document.notePages)) return document;
    let notes='';
    const notePages=document.notePages.map((page,index)=>{
        notes+=(index?'\n\n---\n\n':'')+(document.notePages.length===1&&!page.archived?'':`## ${page.title.trim() || 'Untitled note'}${page.archived?' [Archived]':''}\n\n`);
        const start=notes.length;notes+=page.text;
        const {text,...metadata}=page;
        return {...metadata,start,end:notes.length};
    });
    return {...document,notes,notePages};
}

export function normalizeNotebook(value) {
    const legacy = value.notes ?? '';
    if (typeof legacy !== 'string') throw Error('The saved notes are not valid. Keep the original backup.');
    if (value.notePages != null && !Array.isArray(value.notePages)) throw Error('The notebook pages are not valid. Keep the original backup.');
    const ids = new Set();
    const pages = (value.notePages || []).map(page => {
        if (!page || typeof page !== 'object' || Array.isArray(page) || !validId(page.id) || ids.has(page.id)) throw Error('A note has an invalid or repeated ID. Keep the original backup.');
        const hasRange=Number.isInteger(page.start)&&Number.isInteger(page.end)&&page.start>=0&&page.end>=page.start&&page.end<=legacy.length;
        const text=typeof page.text==='string'?page.text:hasRange?legacy.slice(page.start,page.end):null;
        if (typeof page.title !== 'string' || page.title.length > 200 || typeof text !== 'string' || text.length > 200000) throw Error('A note exceeds the supported length or has invalid text. Your original content has not been replaced.');
        ids.add(page.id);
        return {id:page.id, title:page.title, text, pinned:page.pinned === true, archived:page.archived === true,
            createdAt:typeof page.createdAt === 'string' ? page.createdAt : '', updatedAt:typeof page.updatedAt === 'string' ? page.updatedAt : ''};
    });
    if (legacy && !pages.length) pages.push({id:'legacy-note',title:'Free notes',text:legacy,pinned:false,archived:false,createdAt:'',updatedAt:''});
    else if (legacy && legacy !== flattenNotes(pages) && !pages.some(page => page.text === legacy)) {
        // An inconsistent imported/older copy must not discard either version.
        let id='recovered-note', suffix=1;while(ids.has(id))id='recovered-note-'+suffix++;
        pages.push({id,title:'Recovered free notes',text:legacy,pinned:false,archived:false,createdAt:'',updatedAt:''});
    }
    const notes = flattenNotes(pages);
    if (notes.length > 200000) throw Error('This notebook exceeds the 200,000-character save limit. Download a backup before moving notes to another system.');
    const activeNoteId = pages.some(page => page.id === value.activeNoteId) ? value.activeNoteId : (pages.find(page => !page.archived) || pages[0])?.id || '';
    return {notes,notePages:pages,activeNoteId};
}

function withPages(document, pages, activeNoteId = document.activeNoteId) {
    return {...document,notePages:pages,notes:flattenNotes(pages),activeNoteId};
}
export function createNote(document, {id = uid(), title = 'Untitled note', text = '', timestamp = now()} = {}) {
    const page = {id,title,text,pinned:false,archived:false,createdAt:timestamp,updatedAt:timestamp};
    return withPages(document,[...(document.notePages || []),page],id);
}
export function updateNote(document, id, changes, timestamp = now()) {
    const allowed = Object.fromEntries(['title','text','pinned','archived'].filter(key => Object.hasOwn(changes,key)).map(key => [key,changes[key]]));
    return withPages(document,document.notePages.map(page => page.id === id ? {...page,...allowed,updatedAt:timestamp} : page));
}
export function duplicateNote(document, id, options = {}) {
    const page = document.notePages.find(page => page.id === id);
    return page ? createNote(document,{title:(page.title.trim() || 'Untitled note').slice(0,193)+' (copy)',text:page.text,...options}) : document;
}
export function selectNote(document, id) {
    return document.notePages.some(page => page.id === id) ? {...document,activeNoteId:id} : document;
}
export function listNotes(document, {search = '', filter = 'all'} = {}) {
    const term = search.trim().toLocaleLowerCase();
    return document.notePages.filter(page => filter === 'archived' ? page.archived : !page.archived && (filter !== 'pinned' || page.pinned))
        .filter(page => !term || (page.title+'\n'+page.text).toLocaleLowerCase().includes(term))
        .sort((a,b) => Number(b.pinned)-Number(a.pinned) || b.updatedAt.localeCompare(a.updatedAt) || a.id.localeCompare(b.id));
}
export function exportNote(document, id) {
    const page = document.notePages.find(page => page.id === id);
    if (!page) throw Error('Choose a note to download.');
    return `# ${page.title.trim() || 'Untitled note'}\n\n${page.text}\n`;
}
