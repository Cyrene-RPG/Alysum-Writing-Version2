import { splitStudioBooks } from "/core/collaboration/studio-books.js";
import { listDesignKeys, readDesign } from "/applications/editor/page-ui/book-storage.js";

const BLANK_BOOK_PREFIX = "designer-blank-";

function bookDisplayTitle(book) {
    return String(book?.title || "").trim() || "Untitled Book";
}

function hasManuscript(book) {
    return Boolean(book?.sections && (book.sections.body || book.sections.front || book.sections.back));
}

function isBlankBookId(id) {
    return String(id || "").startsWith(BLANK_BOOK_PREFIX);
}

function blankDesignerBook(id, title = "Untitled Book") {
    return { id, title, sections: { front: [], body: [], back: [] }, updated: Date.now() };
}

function ownerId(session) {
    return session.user?.id || "guest";
}

function designKey(session, bookId) {
    return JSON.stringify([ownerId(session), bookId]);
}

async function readManuscript(api, id) {
    const book = await (api.getDesignerManuscript ? api.getDesignerManuscript(id) : api.getBook(id, { refresh: true }));
    if (!book) throw new Error("Manuscript not found.");
    return book;
}

async function listBlankEditions(session) {
    const owner = ownerId(session);
    const editions = [];
    try {
        for (const key of await listDesignKeys()) {
            let parsed;
            try {
                parsed = JSON.parse(key);
            } catch {
                continue;
            }
            if (!Array.isArray(parsed) || String(parsed[0]) !== String(owner) || !isBlankBookId(parsed[1])) continue;
            const design = await readDesign(key);
            editions.push({
                id: parsed[1],
                title: String(design?.title || "").trim() || "Untitled Book",
            });
        }
    } catch {
        return [];
    }
    return editions;
}

export async function mountBookDesignerLaunch({ api, session, supabase, profile, loading, initWorkspaceShell }) {
    document.title = "Book Designer — Alysum";
    initWorkspaceShell({ lead: "Book ", accent: "Designer", name: profile.name, imageUrl: profile.imageUrl });
    document.querySelector('.wd-nav a[href="/studio"]')?.classList.remove("is-active");
    const navLink = document.querySelector('.wd-nav a[href="/studio?view=book-designer"]');
    navLink?.classList.add("is-active");
    navLink?.setAttribute("aria-current", "page");
    const picker = document.createElement("section");
    picker.className = "bd-launch";
    picker.innerHTML = `<header class="bd-launch-intro"><span class="bd-launch-kicker">Publishing &amp; bookbinding</span><h1>Book Designer</h1><p>Turn your manuscript into a beautifully formatted book, ready for print or digital export.</p></header>
        <div class="bd-launch-grid"><section class="bd-launch-card" aria-labelledby="bd-launch-title"><h2 id="bd-launch-title">Choose a manuscript</h2><p>Open a Studio book, or start a blank edition and write or paste chapters in the book editor.</p><label for="designerBook">Your manuscript</label><select id="designerBook" disabled><option value="">Loading manuscripts…</option></select><div class="bd-launch-actions"><button type="button" id="designerOpen" disabled>Open Book Designer <span aria-hidden="true">→</span></button><button type="button" id="designerBlank" class="bd-launch-secondary">Start a blank book</button><a href="/studio">Back to Studio</a></div><div class="bd-launch-blanks" hidden><h3>Blank editions on this device</h3><ul></ul></div><p class="bd-launch-status" role="status"></p></section>
        <aside class="bd-launch-card bd-launch-features"><h2>Design your edition</h2><div><strong>Interior layout</strong><p>Typography, trim sizes, margins and chapter styling.</p></div><div><strong>Cover design</strong><p>Front, back and spine with a bound-book preview.</p></div><div><strong>Print &amp; export</strong><p>Print-ready layout tools, folded signatures, EPUB and DOCX.</p></div></aside></div>
        <aside class="bd-launch-note"><svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true"><rect x="3" y="3" width="18" height="13" rx="2"/><path d="M12 16v5m-5 0h10"/></svg><div><strong>Best experienced on a PC or Mac</strong><p>For precise formatting, full-page previews and print settings, we recommend using a desktop or laptop. Mobile devices are supported, but the larger workspace is better suited to detailed book design.</p></div></aside>`;
    loading.after(picker);
    loading.classList.add("hidden");
    const select = picker.querySelector("select"),
        open = picker.querySelector("#designerOpen"),
        blank = picker.querySelector("#designerBlank"),
        blanks = picker.querySelector(".bd-launch-blanks"),
        blankList = blanks.querySelector("ul"),
        feedback = picker.querySelector('[role="status"]');
    feedback.textContent = "Loading manuscripts…";
    const sourceOptions = {
        async listSourceBooks() {
            return splitStudioBooks(await api.listBooks(), session.mode === "cloud" ? session.user?.id : null).owned;
        },
        loadSourceBook(id) {
            return readManuscript(api, id);
        },
    };
    async function paintBlankEditions() {
        const editions = await listBlankEditions(session);
        blankList.replaceChildren();
        blanks.hidden = !editions.length;
        for (const edition of editions) {
            const item = document.createElement("li");
            const button = document.createElement("button");
            button.type = "button";
            button.className = "bd-launch-secondary";
            button.textContent = edition.title;
            button.addEventListener("click", () => launchBlank(edition.id));
            item.append(button);
            blankList.append(item);
        }
    }
    async function openDesigner(book, { refresh = false } = {}) {
        const { openBookDesigner } = await import("/applications/editor/page-ui/book-designer.js");
        const url = new URL(location.href);
        url.searchParams.set("book", book.id);
        history.replaceState(history.state, "", url);
        await openBookDesigner(book, designKey(session, book.id), profile.name, {
            supabase: session.mode === "cloud" ? supabase : null,
            ...sourceOptions,
            async loadBook() {
                if (isBlankBookId(book.id)) {
                    const saved = await readDesign(designKey(session, book.id));
                    return blankDesignerBook(book.id, saved?.title || book.title);
                }
                const latest = await readManuscript(api, book.id);
                if (!api.getDesignerManuscript && session.mode === "cloud" && api.readFromCache?.())
                    throw new Error("Studio could not retrieve the current manuscript from your account. The displayed pages are unchanged.");
                return latest;
            },
            returnLabel: "Back to books",
            onClose() {
                const next = new URL(location.href);
                next.searchParams.delete("book");
                history.replaceState(history.state, "", next);
                void paintBlankEditions();
            },
        });
        if (refresh) {
            void readManuscript(api, book.id)
                .then((latest) => {
                    if (!latest || Number(latest.updated || 0) <= Number(book.updated || 0)) return;
                    document.querySelector('dialog.book-designer [data-action="load-new-pages"]')?.click();
                })
                .catch(() => {});
        }
    }
    async function launchBlank(id) {
        open.disabled = true;
        select.disabled = true;
        blank.disabled = true;
        feedback.textContent = "Opening designer…";
        try {
            const bookId = id || BLANK_BOOK_PREFIX + crypto.randomUUID();
            let title = "Untitled Book";
            try {
                const saved = await readDesign(designKey(session, bookId));
                if (saved?.title) title = saved.title;
            } catch {}
            await openDesigner(blankDesignerBook(bookId, title));
            feedback.textContent = "";
        } catch (error) {
            feedback.textContent = error.message || "Could not open Book Designer.";
        } finally {
            open.disabled = !select.value;
            select.disabled = !select.options.length || select.options[0].value === "";
            blank.disabled = false;
        }
    }
    try {
        const all = await api.listBooks();
        const owned = splitStudioBooks(all, session.mode === "cloud" ? session.user?.id : null).owned;
        select.replaceChildren();
        select.disabled = !owned.length;
        if (!owned.length) select.add(new Option("No manuscripts available", ""));
        for (const book of owned) {
            const option = document.createElement("option");
            option.value = book.id;
            option.textContent = bookDisplayTitle(book);
            select.append(option);
        }
        open.disabled = !owned.length;
        feedback.textContent = owned.length ? "" : "Start a blank book, or create a manuscript in Studio.";
        await paintBlankEditions();
        async function launchDesigner() {
            open.disabled = true;
            select.disabled = true;
            blank.disabled = true;
            feedback.textContent = "Opening designer…";
            try {
                const cached = api.peekBook?.(select.value);
                const book = hasManuscript(cached) ? cached : await readManuscript(api, select.value);
                if (!hasManuscript(cached) && api.readFromCache?.())
                    feedback.textContent = "Using a device copy of the manuscript; check that all chapters are present.";
                await openDesigner(book, { refresh: hasManuscript(cached) });
                feedback.textContent = "";
            } catch (error) {
                feedback.textContent = error.message || "Could not open Book Designer.";
            } finally {
                open.disabled = !owned.length;
                select.disabled = !owned.length;
                blank.disabled = false;
            }
        }
        open.addEventListener("click", launchDesigner);
        blank.addEventListener("click", () => launchBlank());
        const resume = new URLSearchParams(location.search).get("book");
        if (resume && isBlankBookId(resume)) {
            await launchBlank(resume);
        } else if (resume && owned.some((book) => String(book.id) === resume)) {
            select.value = resume;
            await launchDesigner();
        } else if (resume) feedback.textContent = "The previously selected manuscript is unavailable. Choose another book.";
    } catch (error) {
        blank.disabled = false;
        blank.addEventListener("click", () => launchBlank());
        feedback.textContent = error.message || "Could not load manuscripts. Reload to retry.";
    }
}
