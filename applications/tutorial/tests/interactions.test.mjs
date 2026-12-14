import test from "node:test";
import assert from "node:assert/strict";
import vm from "node:vm";
import { readFile } from "node:fs/promises";
const { JSDOM } = await import(process.env.JSDOM_MODULE || "jsdom");
const root = new URL("../../../", import.meta.url);
const progressKey = "alysum:tutorial:writing:writer";
const tick = () => new Promise(setImmediate);

async function fixture(page, stored) {
    const path = page === "publish" ? "applications/studio/pages/publish.html" : page === "studio" ? "applications/studio/pages/studio.html" : "applications/editor/pages/editor.html";
    const key = page === "publish" ? "alysum:tutorial:publishing:writer" : progressKey;
    const dom = new JSDOM(await readFile(new URL(path, root), "utf8"), { url: `https://example.test/${page}` });
    const { window } = dom;
    if (page === "studio") window.document.getElementById("studioCreateActions").innerHTML = '<button type="button" id="newBookCard">New book</button>';
    if (stored) window.localStorage.setItem(key, JSON.stringify(stored));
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
        await module.link(specifier => load(specifier.startsWith("/") ? specifier : new URL(specifier, path).pathname.replace(root.pathname, "")));
        return module;
    }
    const module = await load(page === "publish" ? "/applications/studio/page-ui/publishing-tutorial.js" : `/applications/${page}/page-ui/tutorial.js`);
    await module.evaluate();
    return {
        dom, window, document: window.document, module: module.namespace, load,
        state: () => JSON.parse(window.localStorage.getItem(key)),
        title: () => (window.document.querySelector(".tutorial-card:not([hidden])") || window.document.querySelector(".tutorial-card")).querySelector("h2").textContent,
        card: () => window.document.querySelector(".tutorial-card:not([hidden])") || window.document.querySelector(".tutorial-card"),
        async next() { window.document.querySelector(".tutorial-card:not([hidden]) .tutorial-next").click(); await tick(); },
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
        assert.equal(document.querySelectorAll("article section").length, 7);
        assert.ok(document.querySelector('a[href="/studio?tutorial=publishing"]'));
        assert.match(document.getElementById("publishing").textContent, /500 words/);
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

test("publishing walks through the actual sections without changing fields or pressing save/post", async () => {
    const f = await fixture("publish");
    try {
        f.window.history.replaceState(null, "", "/publish?book=first-book&tutorial=publishing");
        f.document.getElementById("workTitle").value = "Keep my title";
        let posts = 0, saves = 0;
        f.document.getElementById("postBtn").addEventListener("click", () => posts++);
        f.document.getElementById("saveDraftBtn").addEventListener("click", () => saves++);
        f.module.mountPublishingTutorial({userId:"writer",bookId:"first-book",mode:"cloud",listed:false});
        assert.equal(f.title(), "Before you publish");
        assert.equal(f.window.location.search, "?book=first-book");
        assert.equal(f.state().bookId, "first-book");
        await f.next(); assert.equal(f.document.getElementById("storySection").open, true);
        await f.next(); assert.equal(f.document.getElementById("tagsSection").open, true);
        await f.next(); assert.equal(f.document.getElementById("chapterDetails").open, true);
        assert.match(f.card().textContent, /500 words/);
        await f.next(); assert.equal(f.document.getElementById("appearanceSection").open, true);
        await f.next(); assert.equal(f.document.getElementById("manuscriptPreview").open, true);
        await f.next(); assert.match(f.card().textContent, /Post work/);
        await f.next();
        assert.equal(f.state().status, "completed");
        assert.equal(f.card().hidden, true);
        assert.equal(f.document.getElementById("workTitle").value, "Keep my title");
        assert.equal(posts, 0); assert.equal(saves, 0);
    } finally { f.window.close(); }
});

test("publishing resumes its step for the same book, explains updates, and can replay independently", async () => {
    const f = await fixture("publish", {version:1,status:"paused",step:6,bookId:"first-book"});
    try {
        f.module.mountPublishingTutorial({userId:"writer",bookId:"first-book",mode:"cloud",listed:true});
        assert.equal(f.card(), null);
        f.document.getElementById("publishing-tutorial-start").click();
        assert.match(f.card().textContent, /Update applies/);
        f.document.dispatchEvent(new f.window.KeyboardEvent("keydown", {key:"Escape",bubbles:true,cancelable:true}));
        assert.equal(f.state().status, "paused");
        f.document.getElementById("publishing-tutorial-start").click(); await f.next();
        assert.equal(f.state().status, "completed");
        f.document.getElementById("publishing-tutorial-start").click();
        assert.equal(f.state().step, 0);
    } finally { f.window.close(); }
});

test("Studio hands off the selected book and pauses the writing tour when publishing starts", async () => {
    const f = await fixture("studio");
    try {
        const writing = f.module.mountStudioTutorial({userId:"writer",hasBooks:true});
        writing.start();
        const mod = await f.load("/applications/studio/page-ui/publishing-tutorial.js"); await mod.evaluate();
        f.window.history.replaceState(null, "", "/studio?tutorial=publishing");
        mod.namespace.mountStudioPublishingTutorial({userId:"writer",onStart:()=>writing.pause(),onWriting:()=>writing.start()});
        assert.equal(f.state().status, "paused");
        assert.equal(f.document.querySelectorAll(".tutorial-card:not([hidden])").length, 1);
        assert.equal(f.title(), "Choose a book to publish");
        const ids = [...f.document.querySelectorAll("[id]")].map(node => node.id);
        assert.equal(ids.length, new Set(ids).size, "multiple tutorial instances need unique accessible labels");
        const selected = await fixture("publish");
        try {
            selected.window.localStorage.setItem("alysum:tutorial:publishing:writer", f.window.localStorage.getItem("alysum:tutorial:publishing:writer"));
            selected.module.mountPublishingTutorial({userId:"writer",bookId:"chosen-book",mode:"cloud",listed:false});
            assert.equal(selected.state().bookId, "chosen-book");
            assert.equal(selected.title(), "Before you publish");
        } finally { selected.window.close(); }
    } finally { f.window.close(); }
});

test("Learn to publish saves first and only navigates after a confirmed editor save", async () => {
    const f = await fixture("editor", {version:1,status:"active",step:6,bookId:"first-book"});
    try {
        let status = "error", destination;
        f.module.mountEditorTutorial({userId:"writer",bookId:"first-book",mode:"cloud",saveCurrent:async()=>status,getSaveStatus:()=>status,navigate:url=>{destination=url;}});
        f.document.querySelector(".tutorial-secondary").click(); await tick();
        assert.equal(destination, undefined); assert.equal(f.state().status, "active");
        status = "saved";
        f.document.querySelector(".tutorial-secondary").click(); await tick();
        assert.equal(destination, "/publish?book=first-book&tutorial=publishing");
        assert.equal(f.state().status, "completed");
    } finally { f.window.close(); }
});
