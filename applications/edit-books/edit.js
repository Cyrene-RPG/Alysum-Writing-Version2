import { supabase } from '/core/authentication/client.js';
import { requireStudioSession } from '/core/desktop/studio-session.js';
import { createBooksApi } from '/core/synchronization-engine/books.js?v=15';
import { walkBookChapters } from '/core/writing-engine/outline.js?v=4';
import { safeCoverUrl } from '/core/publishing/cover-upload.js?v=5';
import { sanitizeBackupHtml } from '/applications/studio/page-ui/manuscript-reader.js';
import { editStore } from './store.js?v=2';
import { createParagraphArrows, arrowLabel } from './paragraph-arrows.js?v=1';
import { rewriteBesideEditsUrl } from '/core/writing-engine/edit-draft-reference.js';

const $ = id => document.getElementById(id);
const paper = $('paper');
const composer = $('composer');
const readOnlyReference = new URLSearchParams(location.search).get('reference') === '1';
if (readOnlyReference) {
    for (const link of document.querySelectorAll('#recovery a')) { link.target = '_blank'; link.rel = 'noopener'; }
    document.querySelector('.guide p').textContent = 'This is your marked-up reference. Tap marked text or an arrow to read its linked comments. Your rewrite is saved in the writing pane.';
}
let store, book, draft, revision, active, selection, pending, headerReady, saving = false;
const arrows = createParagraphArrows({
    paper, host: $('manuscriptBody'), button: $('arrowTool'), prompt: $('arrowPrompt'),
    onCreate: compose, onSelect: id => { arrows.stop(); highlight(id, false); }, onMessage: message
});
const workspaceNav = document.querySelector('.wd-nav-wrap');
const editTools = document.querySelector('.tools');
const updateStickySpace = () => {
    document.documentElement.style.setProperty('--edit-nav-height', workspaceNav.getBoundingClientRect().height + 'px');
    document.documentElement.style.setProperty('--edit-tools-height', editTools.getBoundingClientRect().height + 'px');
};
const stickySizes = new ResizeObserver(updateStickySpace);
stickySizes.observe(workspaceNav);
stickySizes.observe(editTools);
updateStickySpace();

function element(tag, text, className) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text != null) node.textContent = text;
    return node;
}

function message(text = '') {
    $('message').textContent = text;
    $('message').hidden = !text;
}

function chapters(source) {
    return ['front', 'body', 'back'].flatMap(section =>
        walkBookChapters(source.sections?.[section]).map(item => ({
            section, title: item.title, html: item.content || '', entries: []
        }))
    );
}

async function mountStudioHeader(session) {
    const [shell, profiles] = await Promise.all([
        import('/applications/studio/page-ui/shell.js?v=13'),
        import('/core/account/workspace-profile.js')
    ]);
    const paint = profile => shell.initWorkspaceShell({
        lead: 'Writing ', accent: 'Studio', name: profile.name, imageUrl: profile.imageUrl
    });
    paint(profiles.peekWorkspaceProfile(session));
    void profiles.loadWorkspaceProfile(supabase, session).then(paint).catch(error => {
        console.warn('Could not refresh the workspace profile', error);
    });
}

function showBooks(books, ids) {
    $('picker').hidden = false;
    $('books').replaceChildren();
    for (const source of books) {
        const card = element('button');
        const meta = source.publish_meta || {};
        const url = safeCoverUrl(meta.cover_url || meta.coverUrl);
        const cover = element(url ? 'img' : 'span', null, 'cover');
        if (url) {
            cover.alt = '';
            cover.loading = 'lazy';
            cover.src = url;
        } else cover.textContent = source.title.slice(0, 1);
        const info = element('span');
        info.append(element('b', source.title, 'studio-book-title'),
            element('span', (source.draft_label ? source.draft_label + ' · ' : '') +
                (ids.has(source.id) ? 'Continue editing →' : 'Start edit draft →'), 'edit-book-status'));
        card.append(cover, info);
        card.onclick = () => location.assign('/edit-books?book=' + encodeURIComponent(source.id));
        $('books').append(card);
    }
    if (!books.length) message('Create a manuscript in Studio first.');
}

async function boot() {
    $('recovery').hidden = true;
    $('loadState').hidden = false;
    $('loadState').setAttribute('aria-busy', 'true');
    $('loadingTitle').textContent = 'Your editing desk';
    $('saved').textContent = 'Opening…';
    message('Loading your books…');
    const session = await requireStudioSession(supabase, location.pathname + location.search);
    if (!session) return;
    // Account controls load independently of manuscript and draft requests.
    if (!readOnlyReference) headerReady ||= mountStudioHeader(session).catch(error => console.warn('Could not load workspace controls', error));
    const api = createBooksApi(session, supabase);
    const id = new URLSearchParams(location.search).get('book');
    if (readOnlyReference && !id) throw new Error('Choose a marked-up book in Drafts / Reference.');
    const [storage, source] = await Promise.all([
        editStore(session, supabase), id ? (readOnlyReference && api.peekBook?.(id)) || api.getBook(id, {refresh:true}) : api.listBooks()
    ]);
    store = storage;
    $('saved').textContent = 'Opening · ' + store.label;
    const eligible = row => row && (session.mode === 'local' || row.user_id === session.user.id)
        && !row.publish_meta?.epubEdition;
    if (!id) {
        showBooks(source.filter(eligible), new Set(await store.list()));
        $('saved').textContent = store.label;
        $('loadState').hidden = true;
        $('picker').prepend($('message'));
        if (source.filter(eligible).length) message();
        return;
    }
    if (!eligible(source)) throw new Error('This manuscript is unavailable. Choose one of your own books in Studio.');
    book = source;
    $('loadingTitle').textContent = source.title;
    message('Opening your saved edits…');
    const saved = await store.read(id);
    if (readOnlyReference && !saved?.document) throw new Error('No saved edit draft is available for this book. Open Edit books to prepare one first.');
    draft = saved?.document || { chapters: chapters(source) };
    if (!draft.chapters.length) throw new Error('Add a chapter in the writing editor first.');
    revision = saved?.revision;
    if (!revision && !readOnlyReference) {
        message('Preparing your edit copy…');
        revision = await store.write(book.id, draft, undefined);
    }
    $('saved').textContent = (readOnlyReference ? 'Read-only · ' : 'Saved · ') + store.label;
    $('title').textContent = source.title;
    $('workspace').hidden = false;
    $('rewrite').href = rewriteBesideEditsUrl(book.id, location.origin);
    $('chapter').replaceChildren();
    draft.chapters.forEach((chapter, i) => {
        const prefix = chapter.section === 'body' ? '' : chapter.section === 'front' ? 'Front · ' : 'Back · ';
        $('chapter').add(new Option(prefix + chapter.title, String(i)));
    });
    document.querySelector(".tools").append($("message"));
    showChapter(Math.max(0, draft.chapters.findIndex(chapter => chapter.section === 'body')));
    $('loadState').hidden = true;
}

async function openDesk() {
    $('retry').disabled = true;
    try {
        await boot();
    } catch (error) {
        $('saved').textContent = 'Could not open';
        $('loadState').hidden = false;
        $('loadState').setAttribute('aria-busy', 'false');
        $('loadingTitle').textContent = 'Let’s get your book open';
        $('loadState').insertBefore($('message'), $('recovery'));
        message(error.message || 'Could not load your books. Please try again.');
        $('recovery').hidden = false;
    } finally {
        $('retry').disabled = false;
    }
}

function showChapter(index) {
    active = draft.chapters[index];
    $('chapter').value = String(index);
    $('chapterName').textContent = active.title;
    message();
    render();
}

// Anchors always address the original chapter text. Insertions never shift them.
function render() {
    selection = null;
    paper.innerHTML = sanitizeBackupHtml(active.html);
    arrows.prepare();
    for (const link of paper.querySelectorAll('a')) link.removeAttribute('href');
    const walker = document.createTreeWalker(paper, NodeFilter.SHOW_TEXT);
    const nodes = [];
    let length = 0;
    while (walker.nextNode()) {
        const node = walker.currentNode;
        nodes.push({node, start:length, end:length + node.length});
        length += node.length;
    }
    const entries = active.entries;
    const textEntries = entries.filter(entry => entry.change !== 'Arrow');
    const inserts = textEntries.filter(entry => entry.replacement);
    function addInsert(parent, offset) {
        for (const entry of inserts) {
            if (entry.end !== offset) continue;
            const added = element('ins', entry.replacement);
            added.dataset.link = entry.id;
            parent.append(added);
        }
    }
    for (const {node, start, end} of nodes) {
        const touched = textEntries.filter(entry => entry.start < end && entry.end > start ||
            entry.replacement && entry.end >= start && entry.end <= end);
        if (!touched.length) continue;
        const cuts = new Set([start, end]);
        for (const entry of touched) {
            if (entry.start > start && entry.start < end) cuts.add(entry.start);
            if (entry.end > start && entry.end < end) cuts.add(entry.end);
        }
        const fragment = document.createDocumentFragment();
        if (start === 0) addInsert(fragment, 0);
        let left = start;
        for (const right of [...cuts].sort((a,b) => a-b).slice(1)) {
            let part = document.createTextNode(node.data.slice(left - start, right - start));
            for (const entry of touched) {
                if (entry.start > left || entry.end < right) continue;
                const wrap = element(entry.change ? 's' : 'span');
                wrap.dataset.link = entry.id;
                if (entry.kind === 'Note') wrap.dataset.note = '';
                wrap.append(part);
                part = wrap;
            }
            fragment.append(part);
            addInsert(fragment, right);
            left = right;
        }
        node.replaceWith(fragment);
    }
    if (!length) addInsert(paper, 0);
    arrows.render(entries);
    $('cards').replaceChildren();
    $('reviewCount').textContent = entries.length;
    $('entries').setAttribute('aria-label', 'Review ' + entries.length + ' changes, notes and comments');
    if (!entries.length) {
        const empty = element('div', null, 'review-empty');
        empty.append(element('strong', 'A fresh pair of eyes'), element('p', 'Select a passage to make your first revision or leave a thought for later.'));
        $('cards').append(empty);
    }
    for (const entry of entries) {
        const arrow = entry.change === 'Arrow';
        const card = element('div', null, 'card');
        card.dataset.id = entry.id;
        card.dataset.kind = entry.change ? 'revision' : entry.kind.toLowerCase();
        const label = arrow ? entry.arrow.action === 'swap' ? 'Paragraph switch' : 'Paragraph move'
            : entry.change ? entry.replacement ? 'Revision' : 'Strike' : entry.kind;
        card.append(element('strong', label + (entry.change && entry.body ? ' · ' + entry.kind : ''), 'entry-label'));
        if (arrow) {
            card.append(element('small', arrowLabel(entry)), element('p', entry.quote.slice(0, 160) + (entry.quote.length > 160 ? '…' : ''), 'arrow-excerpt'));
            card.append(element('p', entry.arrow.to.quote.slice(0, 160) + (entry.arrow.to.quote.length > 160 ? '…' : ''), 'arrow-excerpt'));
        } else if (entry.quote) card.append(element(entry.change ? 's' : 'small', entry.quote));
        if (entry.replacement) card.append(' ', element('ins', entry.replacement));
        if (entry.body) card.append(element('p', entry.body));
        const actions = element('div');
        if (entry.quote || entry.replacement) {
            const jump = element('button', 'Show text');
            jump.onclick = () => highlight(entry.id, true);
            actions.append(jump);
        }
        if (!readOnlyReference) {
            const edit = element('button', 'Edit');
            edit.onclick = () => compose(entry);
            actions.append(edit);
        }
        card.append(actions);
        $('cards').append(card);
    }
}

function highlight(id, toText) {
    let target;
    for (const node of document.querySelectorAll('#paper [data-link], .paragraph-connector[data-link], .card[data-id]')) {
        const matches = (node.dataset.link || node.dataset.id) === id;
        node.classList.toggle('selected', matches);
        if (matches && toText === node.hasAttribute('data-link')) target ||= node;
    }
    if (arrows.highlight(id, toText) && toText) return;
    target?.scrollIntoView({block:'center'});
}

function offset(container, position) {
    const prefix = document.createRange();
    prefix.selectNodeContents(paper);
    prefix.setEnd(container, position);
    const copy = prefix.cloneContents();
    copy.querySelectorAll('ins[data-link]').forEach(node => node.remove());
    return copy.textContent.length;
}

function rememberRange(range) {
    if (!paper.contains(range.commonAncestorContainer)) return;
    for (const node of [range.startContainer, range.endContainer]) {
        if ((node.parentElement?.closest("ins[data-link]"))) {
            selection = null;
            message("Use Edit in Review to change added text.");
            return;
        }
    }
    const start = offset(range.startContainer, range.startOffset);
    const end = offset(range.endContainer, range.endOffset);
    const copy = range.cloneContents();
    copy.querySelectorAll('ins[data-link]').forEach(node => node.remove());
    selection = {start, end, quote:copy.textContent};
}

document.addEventListener('selectionchange', () => {
    const selected = window.getSelection();
    if (selected.rangeCount && !selected.isCollapsed) rememberRange(selected.getRangeAt(0));
});
paper.addEventListener('click', event => {
    if (arrows.pick(event)) return;
    const selected = window.getSelection();
    if (selected.rangeCount && !selected.isCollapsed) return rememberRange(selected.getRangeAt(0));
    const link = event.target.closest('[data-link]');
    if (link) {
        selection = null;
        highlight(link.dataset.link, false);
        return;
    }
    const caret = document.caretPositionFromPoint?.(event.clientX, event.clientY);
    const range = caret ? document.createRange() : document.caretRangeFromPoint?.(event.clientX, event.clientY);
    if (caret) {
        range.setStart(caret.offsetNode, caret.offset);
        range.collapse(true);
    }
    if (range) rememberRange(range);
});

function compose(entry) {
    if (readOnlyReference) return;
    arrows.stop();
    pending = entry;
    const revise = entry.change === 'Revise';
    const arrow = entry.change === 'Arrow';
    $('dialogTitle').textContent = arrow ? 'Paragraph arrow' : entry.change || entry.kind;
    $('arrowOptions').hidden = !arrow;
    $('targetQuote').hidden = !arrow;
    if (arrow) {
        $('arrowAction').value = entry.arrow.action;
        $('arrowSummary').textContent = arrowLabel(entry);
        $('targetQuote').textContent = entry.arrow.to.quote;
    }
    $('quote').hidden = !entry.quote;
    $('quote').textContent = entry.quote;
    $('replacement').hidden = !revise;
    $('writing').required = revise;
    $('writing').value = entry.replacement || '';
    $('kindLabel').hidden = !entry.change;
    $('kind').value = entry.kind;
    $('bodyTitle').textContent = entry.change ? 'Message (optional)' : entry.kind;
    $('body').required = !entry.change;
    $('body').value = entry.body || '';
    $('remove').hidden = !entry.id;
    $('apply').textContent = entry.change === 'Strike' ? 'Apply strike' : 'Save';
    $('error').textContent = '';
    composer.showModal();
    (revise ? $('writing') : $('body')).focus();
}

for (const button of document.querySelectorAll('[data-tool]')) {
    button.onclick = () => {
        const tool = button.dataset.tool;
        const change = ['Strike','Revise'].includes(tool) ? tool : null;
        const anchor = selection || {start:0, end:0, quote:''};
        if ((tool === 'Strike' || tool === 'Comment') && !anchor.quote.trim()) {
            message('Select the words in the manuscript first.');
            return;
        }
        if (change && active.entries.some(row => row.change && row.change !== 'Arrow' && row.start < anchor.end && row.end > anchor.start)) {
            message('Open the existing red change in Review to edit or remove it.');
            return;
        }
        if (tool === 'Revise' && !selection && paper.textContent.trim()) {
            message('Select text to replace, or tap the spot where you want to insert text.');
            return;
        }
        message();
        compose({...anchor, change, kind:tool === 'Note' ? 'Note' : 'Comment'});
    };
}

async function commit(remove) {
    if (saving || readOnlyReference) return;
    const entry = {...pending, body:$('body').value.trim(), kind:$('kind').value,
        replacement:pending.change === 'Revise' ? $('writing').value : ''};
    if (entry.arrow) entry.arrow = {...entry.arrow, action: $('arrowAction').value};
    if (!remove && ((!entry.change && !entry.body) || (entry.change === 'Revise' && !entry.replacement.trim()))) {
        $('error').textContent = 'Enter text before saving.';
        return;
    }
    const entries = active.entries.filter(row => row.id !== entry.id);
    if (!remove) {
        entry.id ||= crypto.randomUUID();
        entries.push(entry);
    }
    const next = {...draft, chapters:draft.chapters.map(row => row === active ? {...row, entries} : row)};
    saving = true;
    $('form').querySelectorAll('button,textarea,select').forEach(node => node.disabled = true);
    $('saved').textContent = 'Saving…';
    try {
        revision = await store.write(book.id, next, revision);
        draft = next;
        active = draft.chapters[Number($('chapter').value)];
        composer.close();
        render();
        $('saved').textContent = 'Saved · ' + store.label;
        if (!remove && (entry.quote || entry.replacement)) highlight(entry.id, true);
    } catch (error) {
        $('error').textContent = error.message || 'Save failed. Retry before closing.';
        $('saved').textContent = 'Not saved';
    } finally {
        saving = false;
        $('form').querySelectorAll('button,textarea,select').forEach(node => node.disabled = false);
    }
}

$('form').onsubmit = event => { event.preventDefault(); void commit(false); };
$('remove').onclick = () => void commit(true);
$('cancel').onclick = () => composer.close();
composer.oncancel = event => { if (saving) event.preventDefault(); };
$('entries').onclick = () => $('review').scrollIntoView({block:'start'});
$('chapter').onchange = () => showChapter(Number($('chapter').value));
$('arrowTool').onclick = () => { if (!readOnlyReference) arrows.start(); };
$('arrowAction').onchange = () => {
    $('arrowSummary').textContent = arrowLabel({...pending, arrow: {...pending.arrow, action: $('arrowAction').value}});
};
$('retry').onclick = () => void openDesk();
void openDesk();
