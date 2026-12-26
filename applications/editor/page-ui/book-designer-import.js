import { readChapters, escapeText as esc } from "./book-interior.js";
import { blocksFromText, buildImportedBook, titleFromFileName } from "/core/writing-engine/manuscript-import.js";
import { restoreBookBackup } from "/core/writing-engine/book-backup.js";
import { splitStudioBooks } from "/core/collaboration/studio-books.js";

const MAX_FILE_BYTES = 60 * 1024 * 1024;
const ACCEPTED_FILES = ".docx,.html,.htm,.txt,.md,.markdown,.json,application/vnd.openxmlformats-officedocument.wordprocessingml.document,text/html,text/plain,text/markdown,application/json";
const MAMMOTH_URL = "https://esm.sh/mammoth@1.12.0";

export function normalizeImportedChapters(list) {
    if (!Array.isArray(list)) return [];
    return list
        .filter((item) => item && item.id)
        .map((item) => ({
            id: String(item.id),
            section: item.section === "front" || item.section === "back" ? item.section : "body",
            title: String(item.title || "Untitled"),
            breaks: Number(item.breaks) || 0,
            html: String(item.html || ""),
            text: item.text != null ? String(item.text) : "",
            editable: Boolean(item.editable),
            sourceLabel: String(item.sourceLabel || ""),
            sourceBookId: String(item.sourceBookId || ""),
        }));
}

export function htmlFromPlainText(text) {
    return String(text || "")
        .replace(/\r\n?/g, "\n")
        .split(/\n+/)
        .map((line) => line.trim())
        .filter(Boolean)
        .map((line) => "<p>" + esc(line) + "</p>")
        .join("");
}

export function plainTextFromHtml(html) {
    const template = document.createElement("template");
    template.innerHTML = String(html || "");
    for (const br of template.content.querySelectorAll("br")) br.replaceWith("\n");
    const blocks = [...template.content.querySelectorAll("p,h1,h2,h3,h4,h5,h6,li,blockquote")];
    if (blocks.length) return blocks.map((el) => el.textContent.replace(/\s+/g, " ").trim()).filter(Boolean).join("\n\n");
    return template.content.textContent.replace(/[ \t]+\n/g, "\n").trim();
}

function pasteChapter(title, text = "") {
    return {
        id: "import:paste:" + crypto.randomUUID(),
        section: "body",
        title,
        breaks: 0,
        text,
        html: htmlFromPlainText(text),
        editable: true,
        sourceLabel: "Pasted chapter",
        sourceBookId: "",
    };
}

export function seedBlankChapter(design) {
    design.importedChapters = normalizeImportedChapters(design.importedChapters);
    if (design.importedChapters.length) return;
    design.importedChapters.push(pasteChapter("Chapter 1"));
}

function syncLiveChapter(ctx, chapter) {
    const live = ctx.byId.get(chapter.id);
    if (!live) return;
    live.title = chapter.title;
    live.html = chapter.html;
    live.breaks = chapter.breaks || 0;
}

export function addBlankChapter(ctx) {
    ctx.d.importedChapters = normalizeImportedChapters(ctx.d.importedChapters);
    const count = ctx.chapters.filter((chapter) => chapter.section === "body").length + 1;
    ctx.d.importedChapters.push(pasteChapter("Chapter " + count));
    ctx.unavailableOutline = applySavedChapters(ctx.chapters, ctx.byId, ctx.d);
    ctx.interiorKey = null;
    ctx.changed(true);
    ctx.render(true);
}

export async function addPastedText(ctx, raw) {
    const text = String(raw || "").trim();
    if (!text) throw new Error("Paste some text first.");
    let incoming = [];
    try {
        incoming = usableChapters(readChapters(buildImportedBook(blocksFromText(text).blocks, { fallbackTitle: "Pasted text" })));
    } catch {
        incoming = [];
    }
    if (!incoming.length) {
        incoming = [{ id: "pasted", section: "body", title: "Chapter " + (ctx.chapters.filter((chapter) => chapter.section === "body").length + 1), html: htmlFromPlainText(text), breaks: 0 }];
    }
    ctx.d.importedChapters = normalizeImportedChapters(ctx.d.importedChapters);
    const empty = ctx.d.importedChapters.find((chapter) => chapter.editable && !String(chapter.text || "").trim() && !plainTextFromHtml(chapter.html));
    const rows = incoming.map((chapter, index) => {
        const body = plainTextFromHtml(chapter.html) || (index === 0 ? text : "");
        return {
            ...pasteChapter(chapter.title || "Chapter " + (index + 1), body),
            section: chapter.section === "front" || chapter.section === "back" ? chapter.section : "body",
        };
    });
    if (empty && rows.length) {
        Object.assign(empty, rows[0], { id: empty.id });
        ctx.d.importedChapters.push(...rows.slice(1));
    } else {
        ctx.d.importedChapters.push(...rows);
    }
    ctx.unavailableOutline = applySavedChapters(ctx.chapters, ctx.byId, ctx.d);
    ctx.imageWarnings = await ctx.prepareImages(ctx.chapters);
    ctx.interiorKey = null;
    ctx.changed(true);
    ctx.render(true);
    return rows.length;
}

export function bindImportedChapterEdits(ctx) {
    ctx.fieldPane.addEventListener("input", (event) => {
        const field = event.target.dataset.importField;
        const item = event.target.closest("[data-import]");
        if (!field || !item) return;
        const chapter = (ctx.d.importedChapters || []).find((row) => row.id === item.dataset.import);
        if (!chapter) return;
        if (field === "title") chapter.title = event.target.value;
        if (field === "text") {
            chapter.text = event.target.value;
            chapter.html = htmlFromPlainText(chapter.text);
        }
        chapter.editable = true;
        syncLiveChapter(ctx, chapter);
        ctx.interiorKey = null;
        ctx.changed();
    });
}

export function attachImportedChapters(chapters, imported) {
    const seen = new Set(chapters.map((chapter) => chapter.id));
    for (const item of normalizeImportedChapters(imported)) {
        if (seen.has(item.id)) continue;
        chapters.push({
            id: item.id,
            section: item.section,
            title: item.title,
            breaks: item.breaks,
            html: item.html || htmlFromPlainText(item.text),
            imported: true,
            sourceLabel: item.sourceLabel,
        });
        seen.add(item.id);
    }
}

export function restoreOutline(design, chapters, byId) {
    const unavailable = (design.outline || []).filter((item) => !byId.has(item.id));
    const remembered = (design.outline || []).filter((item) => byId.has(item.id));
    const known = new Set(remembered.map((item) => item.id));
    design.outline = [
        ...remembered,
        ...chapters.filter((chapter) => !known.has(chapter.id)).map((chapter) => ({ id: chapter.id, included: true, heading: "", ornaments: "" })),
    ];
    return unavailable;
}

export function applySavedChapters(chapters, byId, design) {
    design.importedChapters = normalizeImportedChapters(design.importedChapters);
    const manuscript = chapters.filter((chapter) => !chapter.imported);
    chapters.splice(0, chapters.length, ...manuscript);
    attachImportedChapters(chapters, design.importedChapters);
    byId.clear();
    for (const chapter of chapters) byId.set(chapter.id, chapter);
    return restoreOutline(design, chapters, byId);
}

function importedId(sourceBookId, chapterId) {
    return sourceBookId ? "import:" + sourceBookId + ":" + chapterId : "import:file:" + crypto.randomUUID();
}

export async function addImportedChapters(ctx, incoming, source = {}) {
    ctx.d.importedChapters = normalizeImportedChapters(ctx.d.importedChapters);
    const existing = new Set([...ctx.byId.keys(), ...ctx.d.importedChapters.map((chapter) => chapter.id)]);
    const added = [];
    for (const chapter of incoming) {
        const id = importedId(source.bookId, chapter.id);
        if (existing.has(id)) continue;
        const row = {
            id,
            section: chapter.section === "front" || chapter.section === "back" ? chapter.section : "body",
            title: chapter.title || "Untitled",
            breaks: chapter.breaks || 0,
            html: chapter.html || "",
            sourceLabel: source.label || "",
            sourceBookId: source.bookId || "",
        };
        ctx.d.importedChapters.push(row);
        added.push(row);
        existing.add(id);
    }
    if (!added.length) throw new Error("Those chapters are already in this edition.");
    ctx.unavailableOutline = applySavedChapters(ctx.chapters, ctx.byId, ctx.d);
    ctx.imageWarnings = await ctx.prepareImages(ctx.chapters);
    ctx.interiorKey = null;
    ctx.changed(true);
    ctx.render(true);
    return added.length;
}

export function removeImportedChapter(ctx, id) {
    ctx.d.importedChapters = normalizeImportedChapters(ctx.d.importedChapters).filter((chapter) => chapter.id !== id);
    ctx.d.outline = (ctx.d.outline || []).filter((item) => item.id !== id);
    ctx.d.illustrations = (ctx.d.illustrations || []).filter((item) => item.chapter !== id);
    ctx.unavailableOutline = applySavedChapters(ctx.chapters, ctx.byId, ctx.d);
    ctx.interiorKey = null;
    ctx.changed(true);
    ctx.render(true);
}

function sanitizeBackupHtml(html) {
    const template = document.createElement("template");
    template.innerHTML = String(html || "");
    template.content.querySelectorAll("script,style,iframe,object,embed").forEach((node) => node.remove());
    return template.innerHTML;
}

function inlineHtml(node) {
    if (node.nodeType === 3) return esc(node.textContent);
    if (node.nodeType !== 1) return "";
    const tag = node.localName;
    if (tag === "br") return "<br>";
    const inner = [...node.childNodes].map(inlineHtml).join("");
    if (tag === "b" || tag === "strong") return "<b>" + inner + "</b>";
    if (tag === "i" || tag === "em") return "<i>" + inner + "</i>";
    if (tag === "u") return "<u>" + inner + "</u>";
    if (tag === "s") return "<s>" + inner + "</s>";
    if (tag === "sup") return "<sup>" + inner + "</sup>";
    if (tag === "sub") return "<sub>" + inner + "</sub>";
    return inner;
}

function blocksFromHtml(html) {
    const doc = new DOMParser().parseFromString(String(html || ""), "text/html");
    const blocks = [];
    const walk = (node) => {
        if (node.nodeType !== 1) return;
        const tag = node.localName;
        if (["script", "style", "template", "noscript"].includes(tag)) return;
        if (/^h[1-6]$/.test(tag)) {
            const text = node.textContent.replace(/\s+/g, " ").trim();
            if (text) blocks.push({ type: "heading", level: Number(tag[1]), text, html: inlineHtml(node) });
            return;
        }
        if (tag === "hr") {
            blocks.push({ type: "break" });
            return;
        }
        if (tag === "ul" || tag === "ol") {
            const items = [...node.children].filter((child) => child.localName === "li").map((child) => inlineHtml(child));
            if (items.length) blocks.push({ type: "list", isOrdered: tag === "ol", items });
            return;
        }
        if (tag === "blockquote") {
            const paragraphs = [...node.querySelectorAll("p")].map((child) => inlineHtml(child)).filter(Boolean);
            if (!paragraphs.length && node.textContent.trim()) paragraphs.push(inlineHtml(node));
            if (paragraphs.length) blocks.push({ type: "quote", paragraphs, text: node.textContent });
            return;
        }
        if (tag === "p") {
            const text = node.textContent.replace(/\s+/g, " ").trim();
            if (text) blocks.push({ type: "paragraph", text, html: inlineHtml(node) });
            return;
        }
        if (["div", "section", "article", "main", "body", "header", "footer"].includes(tag) && node.querySelector("p,h1,h2,h3,h4,h5,h6,ul,ol,blockquote,hr,div")) {
            [...node.childNodes].forEach(walk);
            return;
        }
        const text = node.textContent.replace(/\s+/g, " ").trim();
        if (text) blocks.push({ type: "paragraph", text, html: inlineHtml(node) });
    };
    [...(doc.body?.childNodes || [])].forEach(walk);
    return { blocks, documentTitle: doc.title || "" };
}

async function readDocxHtml(file) {
    const mammoth = await import(MAMMOTH_URL);
    const result = await mammoth.convertToHtml({ arrayBuffer: await file.arrayBuffer() });
    return result.value || "";
}

export async function readDesignerManuscriptFile(file) {
    if (!file) throw new Error("Choose a file to import.");
    const name = file.name || "manuscript";
    const ext = (name.split(".").pop() || "").toLowerCase();
    if (!file.size) throw new Error("This file is empty.");
    if (file.size > MAX_FILE_BYTES) throw new Error("This file is over 60 MB. Save a smaller copy and import that.");
    const fallbackTitle = titleFromFileName(name);
    if (ext === "json") {
        const envelope = JSON.parse(await file.text());
        return restoreBookBackup(envelope, sanitizeBackupHtml);
    }
    let blocks = [];
    let title = "";
    let documentTitle = "";
    if (ext === "txt" || ext === "md" || ext === "markdown") {
        const parsed = blocksFromText(await file.text(), { markdown: ext !== "txt" });
        blocks = parsed.blocks;
        title = parsed.title;
    } else if (ext === "html" || ext === "htm") {
        const parsed = blocksFromHtml(await file.text());
        blocks = parsed.blocks;
        documentTitle = parsed.documentTitle;
    } else if (ext === "docx") {
        const parsed = blocksFromHtml(await readDocxHtml(file));
        blocks = parsed.blocks;
        documentTitle = parsed.documentTitle;
    } else {
        throw new Error("Import a Word (.docx), web page (.html), text (.txt or .md), or Alysum backup (.json) file.");
    }
    if (!blocks.length) throw new Error("No readable chapters were found in that file.");
    return buildImportedBook(blocks, { title, documentTitle, fallbackTitle });
}

async function sourceLibrary(ctx) {
    if (ctx.options.listSourceBooks && ctx.options.loadSourceBook) {
        return {
            list: ctx.options.listSourceBooks,
            load: ctx.options.loadSourceBook,
        };
    }
    const { supabase } = await import("/core/authentication/client.js");
    const { resolveStudioSession } = await import("/core/desktop/studio-session.js");
    const { createBooksApi } = await import("/core/synchronization-engine/books.js");
    const session = await resolveStudioSession(supabase);
    const api = createBooksApi(session, supabase);
    return {
        async list() {
            const books = await api.listBooks();
            return splitStudioBooks(books, session.mode === "cloud" ? session.user?.id : null).owned;
        },
        async load(id) {
            const book = await (api.getDesignerManuscript ? api.getDesignerManuscript(id) : api.getBook(id, { refresh: true }));
            if (!book) throw new Error("That book could not be opened.");
            return book;
        },
    };
}

function usableChapters(chapters) {
    return chapters.filter((chapter) => chapter.html.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim() || /<img/i.test(chapter.html));
}

function chapterChoices(chapters, selected) {
    if (!chapters.length) return "<p>No chapters found.</p>";
    return chapters
        .map((chapter) => {
            const checked = selected.has(chapter.id) ? " checked" : "";
            const matter = chapter.section === "body" ? "" : " · " + chapter.section;
            return `<label class="check"><input type="checkbox" value="${esc(chapter.id)}"${checked}>${esc(chapter.title)}${esc(matter)}</label>`;
        })
        .join("");
}

export function openChapterImport(ctx, { preferFile = false } = {}) {
    const dialog = document.createElement("dialog");
    dialog.className = "bd-import";
    dialog.setAttribute("aria-labelledby", "bd-import-title");
    dialog.innerHTML = `<header><div><h2 id="bd-import-title">Add chapters</h2><p>Bring in parts of another book, or upload a manuscript file. Added chapters stay with this edition.</p></div><button type="button" data-dismiss>Close</button></header>
        <section><h3>From another book</h3><label>Book<select data-source-book disabled><option value="">Loading books…</option></select></label><div class="bd-import-chapters" data-book-chapters></div><button type="button" data-add-book disabled>Add selected chapters</button></section>
        <section><h3>Upload a file</h3><p>Word (.docx), web page (.html), text (.txt or .md), or Alysum backup (.json).</p><label class="bd-upload">Manuscript file<input type="file" data-manuscript-file accept="${ACCEPTED_FILES}"></label><div class="bd-import-chapters" data-file-chapters></div><button type="button" data-add-file disabled>Add selected file chapters</button></section>
        <p role="status"></p>`;
    document.body.append(dialog);
    dialog.showModal();
    const status = dialog.querySelector("[role=status]");
    const bookSelect = dialog.querySelector("[data-source-book]");
    const bookChapters = dialog.querySelector("[data-book-chapters]");
    const fileChapters = dialog.querySelector("[data-file-chapters]");
    const addBook = dialog.querySelector("[data-add-book]");
    const addFile = dialog.querySelector("[data-add-file]");
    const fileInput = dialog.querySelector("[data-manuscript-file]");
    let library = null;
    let bookPreview = [];
    let filePreview = [];
    let fileLabel = "";
    dialog.querySelector("[data-dismiss]").onclick = () => dialog.close();
    dialog.addEventListener("close", () => dialog.remove(), { once: true });
    const selectedIds = (root) => new Set([...root.querySelectorAll("input:checked")].map((input) => input.value));
    async function fillBooks() {
        try {
            library = await sourceLibrary(ctx);
            const books = (await library.list()).filter((book) => String(book.id) !== String(ctx.bookKey));
            bookSelect.replaceChildren();
            if (!books.length) {
                bookSelect.add(new Option("No other books available", ""));
                bookSelect.disabled = true;
                status.textContent = "Create or upload another manuscript in Studio, or upload a file below.";
                return;
            }
            bookSelect.add(new Option("Choose a book", ""));
            for (const book of books) bookSelect.add(new Option(String(book.title || "").trim() || "Untitled Book", book.id));
            bookSelect.disabled = false;
        } catch (error) {
            bookSelect.replaceChildren(new Option("Books could not be loaded", ""));
            status.textContent = error.message || "Could not load books.";
        }
    }
    bookSelect.addEventListener("change", async () => {
        bookPreview = [];
        addBook.disabled = true;
        bookChapters.replaceChildren();
        if (!bookSelect.value || !library) return;
        status.textContent = "Loading chapters…";
        try {
            const book = await library.load(bookSelect.value);
            bookPreview = usableChapters(readChapters(book));
            bookChapters.innerHTML = chapterChoices(bookPreview, new Set(bookPreview.map((chapter) => chapter.id)));
            addBook.disabled = !bookPreview.length;
            status.textContent = bookPreview.length ? bookPreview.length + (bookPreview.length === 1 ? " chapter ready to add." : " chapters ready to add.") : "That book has no chapters yet.";
        } catch (error) {
            status.textContent = error.message || "Could not read that book.";
        }
    });
    addBook.addEventListener("click", async () => {
        const chosen = bookPreview.filter((chapter) => selectedIds(bookChapters).has(chapter.id));
        if (!chosen.length) {
            status.textContent = "Select at least one chapter.";
            return;
        }
        addBook.disabled = true;
        try {
            const count = await addImportedChapters(ctx, chosen, {
                bookId: bookSelect.value,
                label: bookSelect.selectedOptions[0]?.textContent || "Another book",
            });
            status.textContent = count + (count === 1 ? " chapter added." : " chapters added.");
            dialog.close();
        } catch (error) {
            status.textContent = error.message || "Could not add those chapters.";
            addBook.disabled = false;
        }
    });
    fileInput.addEventListener("change", async () => {
        const file = fileInput.files?.[0];
        filePreview = [];
        addFile.disabled = true;
        fileChapters.replaceChildren();
        if (!file) return;
        status.textContent = "Reading file…";
        try {
            const parsed = await readDesignerManuscriptFile(file);
            filePreview = usableChapters(readChapters(parsed));
            fileLabel = parsed.title || titleFromFileName(file.name);
            fileChapters.innerHTML = chapterChoices(filePreview, new Set(filePreview.map((chapter) => chapter.id)));
            addFile.disabled = !filePreview.length;
            status.textContent = filePreview.length ? filePreview.length + (filePreview.length === 1 ? " chapter found in “" : " chapters found in “") + fileLabel + "”." : "No chapters found in that file.";
        } catch (error) {
            status.textContent = error.message || "Could not read that file.";
        }
    });
    addFile.addEventListener("click", async () => {
        const chosen = filePreview.filter((chapter) => selectedIds(fileChapters).has(chapter.id));
        if (!chosen.length) {
            status.textContent = "Select at least one chapter.";
            return;
        }
        addFile.disabled = true;
        try {
            const count = await addImportedChapters(ctx, chosen, { label: fileLabel || "Uploaded file" });
            status.textContent = count + (count === 1 ? " chapter added." : " chapters added.");
            dialog.close();
        } catch (error) {
            status.textContent = error.message || "Could not add those chapters.";
            addFile.disabled = false;
        }
    });
    void fillBooks();
    if (preferFile) fileInput.focus();
}
