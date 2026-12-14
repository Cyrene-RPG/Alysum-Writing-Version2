import test from "node:test";
import assert from "node:assert/strict";
import vm from "node:vm";
import { readFile } from "node:fs/promises";
const { JSDOM } = await import(process.env.JSDOM_MODULE || "jsdom");
const root = new URL("../../../", import.meta.url);
const progressKey = "alysum:tutorial:writing:writer";
const tick = () => new Promise(setImmediate);

async function fixture(page, stored) {
    const path = page === "studio" ? "applications/studio/pages/studio.html" : "applications/editor/pages/editor.html";
    const dom = new JSDOM(await readFile(new URL(path, root), "utf8"), { url: `https://example.test/${page}` });
    const { window } = dom;
    if (page === "studio") window.document.getElementById("studioCreateActions").innerHTML = '<button type="button" id="newBookCard">New book</button>';
    if (stored) window.localStorage.setItem(progressKey, JSON.stringify(stored));
    window.HTMLElement.prototype.scrollIntoView = () => {};
    window.HTMLDialogElement.prototype.showModal = function () { this.open = true; };
    window.HTMLDialogElement.prototype.close = function () { this.open = false; this.dispatchEvent(new window.Event("close")); };
    const context = vm.createContext({ window, document: window.document, localStorage: window.localStorage, history: window.history, URL: window.URL, URLSearchParams: window.URLSearchParams, console });
    const cache = new Map();
    async function load(pathname) {
        const path = new URL(pathname.replace(/^\//, ""), root);
        if (cache.has(path.href)) return cache.get(path.href);
        const module = new vm.SourceTextModule(await readFile(path, "utf8"), { context, identifier: path.href });
        cache.set(path.href, module);
        await module.link(specifier => load(specifier));
        return module;
    }
    const module = await load(`/applications/${page}/page-ui/tutorial.js`);
    await module.evaluate();
    return {
        dom, window, document: window.document, module: module.namespace, load,
        state: () => JSON.parse(window.localStorage.getItem(progressKey)),
        title: () => window.document.getElementById("tutorial-title").textContent,
        card: () => window.document.querySelector(".tutorial-card"),
        async next() { window.document.querySelector(".tutorial-next").click(); await tick(); },
    };
}

test("empty Studio invites users without opening a tour, and dismissal survives a reload", async () => {
    const f = await fixture("studio");
    try {
        f.module.mountStudioTutorial({ userId: "writer", hasBooks: false });
        assert.equal(f.document.getElementById("tutorial-welcome").hidden, false);
        assert.equal(f.card().hidden, true);
        assert.equal(f.state(), null);
        f.document.getElementById("tutorial-dismiss").click();
        assert.equal(f.state().status, "dismissed");
        assert.equal(f.document.getElementById("tutorial-welcome").hidden, true);
        const reloaded = await fixture("studio", f.state());
        try {
            reloaded.module.mountStudioTutorial({ userId: "writer", hasBooks: false });
            assert.equal(reloaded.card().hidden, true);
            assert.equal(reloaded.document.getElementById("tutorial-welcome").hidden, true);
        } finally { reloaded.window.close(); }
    } finally { f.window.close(); }
});

test("the real format picker creates a book only after selection and carries the tour into the editor", async () => {
    const f = await fixture("studio");
    try {
        let created = 0, destination, shouldFail = true;
        const tutorial = f.module.mountStudioTutorial({ userId: "writer", hasBooks: false });
        const formatModule = await f.load("/applications/studio/page-ui/book-format-choice.js");
        await formatModule.evaluate();
        const formats = formatModule.namespace.mountBookFormatChoice({
            session: {mode:"local",user:{id:"writer"}}, getBooks: () => [],
            async createWritten() { if (shouldFail) throw Error("Try again"); created++; tutorial.created("first-book"); return {id:"first-book"}; },
            onOpen: (dialog, entry) => tutorial.showFormat(dialog, entry), navigate: url => { destination = url; },
        });
        f.document.getElementById("newBookCard").addEventListener("click", event => formats.open("new", event.currentTarget));
        f.document.querySelector("[data-start-writing-tutorial]").click();
        assert.equal(created, 0);
        await f.next(); await f.next();
        assert.equal(f.title(), "Choose Written book");
        assert.equal(f.card().parentElement.tagName, "DIALOG", "tutorial stays usable in the native modal");
        assert.equal(created, 0);
        f.document.querySelector('[data-format="written"]').click(); await tick();
        assert.equal(f.state().step, 1, "creation failure must not advance the tutorial");
        assert.equal(destination, undefined);
        shouldFail = false;
        f.document.querySelector('[data-format="written"]').click(); await tick();
        assert.equal(created, 1);
        assert.equal(destination, "/editor?book=first-book");
        assert.equal(f.state().step, 2);
        assert.equal(f.state().bookId, "first-book");
        assert.equal(f.card().hidden, true);
    } finally { f.window.close(); }
});

test("editor requires writing and a confirmed save before completing; completion persists", async () => {
    const f = await fixture("editor", {version:1,status:"active",step:2,bookId:"first-book"});
    try {
        let status = "error", saves = 0;
        f.module.mountEditorTutorial({ userId: "writer", bookId: "first-book", mode: "cloud", saveCurrent: async () => { saves++; return status; }, getSaveStatus: () => status });
        assert.equal(f.title(), "Give your book a name");
        await f.next();
        assert.equal(f.state().step, 2);
        assert.match(f.document.querySelector(".tutorial-error").textContent, /book title/);
        f.document.getElementById("bookTitle").value = "A new story";
        await f.next();
        f.document.getElementById("chapterTitle").value = "The beginning";
        await f.next(); await f.next();
        assert.equal(f.state().step, 4);
        assert.match(f.document.querySelector(".tutorial-error").textContent, /few words/);
        f.document.getElementById("pageEditor").textContent = "A letter arrived at dawn.";
        await f.next(); await f.next();
        assert.equal(f.state().step, 5);
        assert.equal(saves, 1);
        assert.match(f.document.querySelector(".tutorial-error").textContent, /isn't confirmed/);
        status = "saved";
        await f.next();
        assert.equal(f.title(), "Your chapter is saved");
        await f.next();
        assert.equal(f.state().status, "completed");
        assert.equal(f.card().hidden, true);
    } finally { f.window.close(); }
});

test("Escape pauses without changing writing, and resume is bound to the same book", async () => {
    const f = await fixture("editor", {version:1,status:"active",step:4,bookId:"first-book"});
    try {
        const page = f.document.getElementById("pageEditor");
        page.textContent = "Keep this sentence.";
        const options = {userId:"writer",bookId:"first-book",mode:"local",saveCurrent:async()=>"saved",getSaveStatus:()=>"saved"};
        f.module.mountEditorTutorial(options);
        f.document.dispatchEvent(new f.window.KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true }));
        assert.equal(f.state().status, "paused");
        assert.equal(f.card().hidden, true);
        assert.equal(page.textContent, "Keep this sentence.");
        const reloaded = await fixture("editor", f.state());
        try {
            reloaded.module.mountEditorTutorial(options);
            assert.equal(reloaded.card().hidden, true);
            reloaded.document.getElementById("editor-tutorial-start").click();
            assert.equal(reloaded.state().step, 4);
            assert.equal(reloaded.card().hidden, false);
        } finally { reloaded.window.close(); }
        const otherBook = await fixture("editor", {version:1,status:"active",step:4,bookId:"first-book"});
        try {
            otherBook.module.mountEditorTutorial({...options,bookId:"another-book"});
            assert.equal(otherBook.card().hidden, true);
        } finally { otherBook.window.close(); }
    } finally { f.window.close(); }
});

test("the written guide works without JavaScript and all hosting routes agree", async () => {
    const html = await readFile(new URL("applications/tutorial/pages/guide.html", root), "utf8");
    const dom = new JSDOM(html, {url:"https://example.test/tutorial"});
    try {
        const document = dom.window.document;
        assert.equal(document.querySelectorAll("article section").length, 6);
        for (const link of document.querySelectorAll('a[href^="#"]')) assert.ok(document.querySelector(link.getAttribute("href")), link.textContent);
        assert.ok(document.querySelector('a[href="/studio?tutorial=writing"]'));
        const vercel = JSON.parse(await readFile(new URL("vercel.json", root), "utf8"));
        const firebase = JSON.parse(await readFile(new URL("firebase.json", root), "utf8"));
        const destination = "/applications/tutorial/pages/guide.html";
        assert.equal(vercel.rewrites.find(route => route.source === "/tutorial").destination, destination);
        assert.equal(firebase.hosting.rewrites.find(route => route.source === "/tutorial").destination, destination);
        const cloudflare = await readFile(new URL("_redirects", root), "utf8");
        assert.match(cloudflare, /^\/tutorial\s+\/applications\/tutorial\/pages\/guide\s+200$/m);
        const server = await readFile(new URL("core/server/dev.py", root), "utf8");
        assert.ok(server.includes('"/tutorial": "applications/tutorial/pages/guide.html"'));
        for (const sheet of document.querySelectorAll('link[rel="stylesheet"]')) {
            const href = sheet.getAttribute("href");
            const path = href.startsWith("/css/") ? `applications/main-site/pages-css/${href.slice(5)}` : href.slice(1);
            await readFile(new URL(path, root));
        }
    } finally { dom.window.close(); }
});

test("a slow bookshelf does not invite an existing writer, and an empty loaded shelf does", async () => {
    const f = await fixture("studio");
    try {
        let isReady = false, hasBooks = false;
        const tutorial = f.module.mountStudioTutorial({userId:"writer",hasBooks:()=>hasBooks,isReady:()=>isReady});
        assert.equal(f.document.getElementById("tutorial-welcome").hidden, true);
        isReady = true; hasBooks = true; tutorial.refresh();
        assert.equal(f.document.getElementById("tutorial-welcome").hidden, true);
        hasBooks = false; tutorial.refresh();
        assert.equal(f.document.getElementById("tutorial-welcome").hidden, false);
    } finally { f.window.close(); }
});

test("resuming a deleted tutorial book returns to book creation instead of a redirect loop", async () => {
    const f = await fixture("editor", {version:1,status:"active",step:4,bookId:"deleted-book"});
    try {
        f.module.resetMissingTutorialBook({userId:"writer",bookId:"another-book"});
        assert.equal(f.state().step, 4);
        f.module.resetMissingTutorialBook({userId:"writer",bookId:"deleted-book"});
        assert.equal(f.state().step, 1);
        assert.equal(f.state().bookId, "");
        const studio = await fixture("studio", f.state());
        try {
            studio.module.mountStudioTutorial({userId:"writer",hasBooks:false});
            assert.equal(studio.title(), "Create a written book");
        } finally { studio.window.close(); }
    } finally { f.window.close(); }
});

test("a walkthrough link survives sign-in routing, starts afresh, and is removed from reloads", async () => {
    const f = await fixture("studio", {version:1,status:"completed",step:6,bookId:"old-book"});
    try {
        f.window.history.replaceState(null, "", "/studio?tutorial=writing&keep=1");
        f.module.mountStudioTutorial({userId:"writer",hasBooks:true});
        assert.equal(f.state().step, 0);
        assert.equal(f.state().bookId, "");
        assert.equal(f.window.location.search, "?keep=1");
        const source = await readFile(new URL("applications/studio/page-ui/page.js", root), "utf8");
        assert.match(source, /requireStudioSession\(supabase, window\.location\.pathname \+ window\.location\.search\)/);
    } finally { f.window.close(); }
});
