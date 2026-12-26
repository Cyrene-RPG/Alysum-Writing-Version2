import { addBlankChapter, addPastedText, htmlFromPlainText, plainTextFromHtml, removeImportedChapter } from "./book-designer-import.js";

function chapterText(chapter) {
    return chapter.text || plainTextFromHtml(chapter.html);
}

function wordCount(text) {
    const words = String(text || "").trim().match(/\S+/g);
    return words ? words.length : 0;
}

export function openBookEditor(ctx, { chapterId } = {}) {
    if (document.querySelector("dialog.bd-book-editor")) return;
    ctx.d.importedChapters ||= [];
    if (!ctx.d.importedChapters.length) addBlankChapter(ctx);
    const editor = document.createElement("dialog");
    editor.className = "bd-book-editor";
    editor.setAttribute("aria-labelledby", "bd-editor-title");
    editor.innerHTML = `<header><div><h2 id="bd-editor-title">Book editor</h2><p>Write or paste chapters. The page proof updates as you go.</p></div><button type="button" data-done>Done</button></header>
        <div class="bd-editor-body"><aside><div class="bd-editor-tools"><button type="button" data-add>Add chapter</button><button type="button" data-paste-toggle>Paste manuscript</button></div><label class="bd-editor-paste" hidden>Paste a chapter or a whole manuscript<textarea data-paste></textarea><button type="button" data-paste-add>Add pasted text</button></label><nav aria-label="Chapters"></nav></aside>
        <section><label>Chapter title<input data-title></label><textarea data-body placeholder="Paste or write this chapter…"></textarea><footer><span data-words></span><button type="button" data-remove>Remove chapter</button></footer></section></div>
        <p role="status"></p>`;
    document.body.append(editor);
    editor.showModal();
    const nav = editor.querySelector("nav");
    const title = editor.querySelector("[data-title]");
    const body = editor.querySelector("[data-body]");
    const words = editor.querySelector("[data-words]");
    const status = editor.querySelector("[role=status]");
    const pasteBox = editor.querySelector("[data-paste]");
    const pastePanel = editor.querySelector(".bd-editor-paste");
    let selected = ctx.d.importedChapters.find((chapter) => chapter.id === chapterId) || ctx.d.importedChapters[0];
    let loaded = false;
    let timer;
    function refreshProof() {
        ctx.interiorKey = null;
        ctx.changed();
        ctx.render(true);
    }
    function writeCurrent() {
        if (!selected) return;
        selected.title = title.value.trim() || "Untitled";
        selected.text = body.value;
        selected.html = htmlFromPlainText(selected.text);
        selected.editable = true;
        const live = ctx.byId.get(selected.id);
        if (live) {
            live.title = selected.title;
            live.html = selected.html;
        }
    }
    function paintWords() {
        const count = wordCount(body.value);
        words.textContent = count + (count === 1 ? " word" : " words");
    }
    function paintList() {
        nav.replaceChildren();
        for (const chapter of ctx.d.importedChapters) {
            const button = document.createElement("button");
            button.type = "button";
            button.textContent = chapter.title || "Untitled";
            button.setAttribute("aria-pressed", String(chapter.id === selected?.id));
            button.addEventListener("click", () => select(chapter.id));
            nav.append(button);
        }
    }
    function select(id) {
        if (loaded) writeCurrent();
        selected = ctx.d.importedChapters.find((chapter) => chapter.id === id) || ctx.d.importedChapters[0];
        title.value = selected?.title || "";
        body.value = selected ? chapterText(selected) : "";
        paintList();
        paintWords();
        loaded = true;
        if (selected) body.focus();
    }
    function schedule() {
        writeCurrent();
        paintWords();
        const button = nav.querySelector('[aria-pressed="true"]');
        if (button && selected) button.textContent = selected.title;
        clearTimeout(timer);
        timer = setTimeout(refreshProof, 180);
    }
    title.addEventListener("input", schedule);
    body.addEventListener("input", schedule);
    editor.querySelector("[data-add]").addEventListener("click", () => {
        addBlankChapter(ctx);
        select(ctx.d.importedChapters.at(-1).id);
        title.focus();
        title.select();
    });
    editor.querySelector("[data-paste-toggle]").addEventListener("click", () => {
        pastePanel.hidden = !pastePanel.hidden;
        if (!pastePanel.hidden) pasteBox.focus();
    });
    editor.querySelector("[data-paste-add]").addEventListener("click", async () => {
        writeCurrent();
        status.textContent = "Adding pasted text…";
        try {
            const count = await addPastedText(ctx, pasteBox.value);
            pasteBox.value = "";
            pastePanel.hidden = true;
            loaded = false;
            select(ctx.d.importedChapters.at(-1).id);
            status.textContent = count + (count === 1 ? " chapter added." : " chapters added.");
        } catch (error) {
            status.textContent = error.message || "Could not add that text.";
        }
    });
    editor.querySelector("[data-remove]").addEventListener("click", () => {
        if (!selected) return;
        const id = selected.id;
        const index = ctx.d.importedChapters.findIndex((chapter) => chapter.id === id);
        removeImportedChapter(ctx, id);
        if (!ctx.d.importedChapters.length) addBlankChapter(ctx);
        select(ctx.d.importedChapters[Math.min(Math.max(index, 0), ctx.d.importedChapters.length - 1)].id);
        status.textContent = "Chapter removed.";
    });
    function finish() {
        writeCurrent();
        clearTimeout(timer);
        refreshProof();
        ctx.showPanel();
        editor.close();
    }
    editor.querySelector("[data-done]").addEventListener("click", finish);
    editor.addEventListener("cancel", (event) => {
        event.preventDefault();
        finish();
    });
    editor.addEventListener("close", () => editor.remove(), { once: true });
    select(selected.id);
}
