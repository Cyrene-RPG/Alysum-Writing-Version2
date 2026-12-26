import { addBlankChapter, addPastedText, plainTextFromHtml, removeImportedChapter } from "./book-designer-import.js";
import { moveOutlineChapter, orderedImportedChapters } from "./book-designer-order.js";
import { applyEditorFormat, htmlFromClipboard, insertPastedHtml } from "./book-designer-format.js";
import {
    chapterEditorHtml,
    editorHtmlFromNode,
    ensureEditorBody,
    insertVerseNumber,
    nextVerseNumber,
    repairVerseMarks,
    shrinkNumberAtPoint,
    versePadButtons,
} from "./book-designer-verse.js";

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
        <section><label>Chapter title<input data-title></label><div class="bd-verse-bar"><div class="bd-format-bar"><button type="button" data-format="bold" title="Bold (Ctrl+B)"><b>B</b></button><button type="button" data-format="italic" title="Italic (Ctrl+I)"><i>I</i></button><button type="button" data-format="underline" title="Underline (Ctrl+U)"><u>U</u></button></div><p>Verse numbers</p><div class="bd-verse-pad">${versePadButtons()}<button type="button" data-verse-next>Next</button></div><p>Click a number to drop it in. Click a number already in the chapter to shrink it. Paste from Bible.com to keep italics, bold, small caps, and verse numbers.</p></div><div data-body contenteditable="true" role="textbox" aria-multiline="true" aria-label="Chapter text" data-placeholder="Paste or write this chapter…"></div><footer><span data-words></span><button type="button" data-remove>Remove chapter</button></footer></section></div>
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
    let selected = orderedImportedChapters(ctx.d).find((chapter) => chapter.id === chapterId) || orderedImportedChapters(ctx.d)[0];
    let loaded = false;
    let timer;
    let savedRange = null;
    function refreshProof() {
        ctx.interiorKey = null;
        ctx.changed();
        ctx.render(true);
    }
    function rememberRange() {
        const selection = document.getSelection();
        if (!selection?.rangeCount || !body.contains(selection.anchorNode)) return;
        savedRange = selection.getRangeAt(0).cloneRange();
    }
    function writeCurrent() {
        if (!selected) return;
        selected.title = title.value.trim() || "Untitled";
        repairVerseMarks(body);
        selected.html = editorHtmlFromNode(body);
        selected.text = plainTextFromHtml(selected.html);
        selected.editable = true;
        const live = ctx.byId.get(selected.id);
        if (live) {
            live.title = selected.title;
            live.html = selected.html;
        }
    }
    function paintWords() {
        const count = wordCount(body.textContent);
        words.textContent = count + (count === 1 ? " word" : " words");
    }
    function paintList() {
        nav.replaceChildren();
        const chapters = orderedImportedChapters(ctx.d);
        chapters.forEach((chapter, index) => {
            const row = document.createElement("div");
            row.className = "bd-editor-chapter";
            const button = document.createElement("button");
            button.type = "button";
            button.textContent = chapter.title || "Untitled";
            button.setAttribute("aria-pressed", String(chapter.id === selected?.id));
            button.addEventListener("click", () => select(chapter.id));
            row.append(button);
            if (index) row.append(moveButton(chapter.id, -1, "Move earlier"));
            if (index < chapters.length - 1) row.append(moveButton(chapter.id, 1, "Move later"));
            nav.append(row);
        });
    }
    function moveButton(id, delta, label) {
        const button = document.createElement("button");
        button.type = "button";
        button.dataset.move = String(delta);
        button.setAttribute("aria-label", label);
        button.title = label;
        button.textContent = delta < 0 ? "↑" : "↓";
        button.addEventListener("click", () => {
            writeCurrent();
            moveOutlineChapter(ctx, id, delta);
            paintList();
            status.textContent = "Chapter order updated.";
        });
        return button;
    }
    function select(id) {
        if (loaded) writeCurrent();
        selected = orderedImportedChapters(ctx.d).find((chapter) => chapter.id === id) || orderedImportedChapters(ctx.d)[0];
        title.value = selected?.title || "";
        body.innerHTML = selected ? chapterEditorHtml(selected) : "";
        repairVerseMarks(body);
        ensureEditorBody(body);
        paintList();
        paintWords();
        loaded = true;
        savedRange = null;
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
    function dropVerse(number) {
        savedRange = insertVerseNumber(body, number, savedRange);
        schedule();
        body.focus();
    }
    title.addEventListener("input", schedule);
    body.addEventListener("input", () => {
        repairVerseMarks(body);
        schedule();
    });
    body.addEventListener("keyup", rememberRange);
    body.addEventListener("mouseup", rememberRange);
    body.addEventListener("focus", rememberRange);
    body.addEventListener("paste", (event) => {
        event.preventDefault();
        const pasted = htmlFromClipboard(event.clipboardData?.getData("text/html"), event.clipboardData?.getData("text/plain"));
        if (!pasted.html) return;
        if (pasted.title && /^(Chapter \d+|Untitled)$/i.test(title.value.trim())) title.value = pasted.title;
        savedRange = insertPastedHtml(body, pasted.html, savedRange);
        repairVerseMarks(body);
        ensureEditorBody(body);
        schedule();
    });
    body.addEventListener("keydown", (event) => {
        const key = event.key.toLowerCase();
        if ((event.ctrlKey || event.metaKey) && ["b", "i", "u"].includes(key)) {
            event.preventDefault();
            savedRange = applyEditorFormat(body, key === "b" ? "bold" : key === "i" ? "italic" : "underline", savedRange);
            schedule();
            return;
        }
        if (event.key !== "Enter") return;
        event.preventDefault();
        document.execCommand("insertParagraph");
        schedule();
    });
    body.addEventListener("click", (event) => {
        const verse = event.target.closest?.("sup");
        if (verse && body.contains(verse)) {
            const range = document.createRange();
            range.setStartAfter(verse.nextSibling || verse);
            range.collapse(true);
            const selection = document.getSelection();
            selection.removeAllRanges();
            selection.addRange(range);
            rememberRange();
            return;
        }
        if (!shrinkNumberAtPoint(body, event.clientX, event.clientY)) {
            rememberRange();
            return;
        }
        rememberRange();
        schedule();
    });
    editor.querySelector(".bd-verse-bar").addEventListener("mousedown", (event) => {
        if (event.target.closest("button")) event.preventDefault();
    });
    editor.querySelector(".bd-format-bar").addEventListener("click", (event) => {
        const button = event.target.closest("[data-format]");
        if (!button) return;
        savedRange = applyEditorFormat(body, button.dataset.format, savedRange);
        schedule();
        body.focus();
    });
    editor.querySelector(".bd-verse-pad").addEventListener("click", (event) => {
        const button = event.target.closest("button");
        if (!button) return;
        dropVerse(button.hasAttribute("data-verse-next") ? nextVerseNumber(body) : button.dataset.verse);
    });
    editor.querySelector("[data-add]").addEventListener("click", () => {
        addBlankChapter(ctx);
        select(orderedImportedChapters(ctx.d).at(-1).id);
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
            select(orderedImportedChapters(ctx.d).at(-1).id);
            status.textContent = count + (count === 1 ? " chapter added." : " chapters added.");
        } catch (error) {
            status.textContent = error.message || "Could not add that text.";
        }
    });
    editor.querySelector("[data-remove]").addEventListener("click", () => {
        if (!selected) return;
        const id = selected.id;
        const index = orderedImportedChapters(ctx.d).findIndex((chapter) => chapter.id === id);
        removeImportedChapter(ctx, id);
        if (!ctx.d.importedChapters.length) addBlankChapter(ctx);
        const remaining = orderedImportedChapters(ctx.d);
        select(remaining[Math.min(Math.max(index, 0), remaining.length - 1)].id);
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
