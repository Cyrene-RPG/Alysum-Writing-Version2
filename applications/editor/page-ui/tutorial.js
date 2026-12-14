import { createTutorialProgress } from "/core/tutorial/progress.js";
import { mountTutorial } from "/site-appearance/components/tutorial.js";

export function resetMissingTutorialBook({ userId, bookId }) {
    const progress = createTutorialProgress({ userId });
    const state = progress.read();
    if (state?.bookId !== bookId || !["active", "paused"].includes(state.status)) return;
    progress.start(); progress.move(1);
}

export function mountEditorTutorial({ userId, bookId, mode, saveCurrent, getSaveStatus, prepareEditor, navigate = url => window.location.assign(url) }) {
    const progress = createTutorialProgress({ userId });
    const help = document.getElementById("editor-tutorial-start");
    const view = mountTutorial({ onPause() { progress.pause(); refresh(); } });

    function refresh() {
        const state = progress.read();
        if (help) help.textContent = state?.status === "paused" && state.bookId === bookId ? "Resume tutorial" : "Editor tutorial";
    }
    function move(step) { progress.move(step); showStep(); }
    function showStep() {
        const state = progress.read();
        if (state?.status !== "active" || state.bookId !== bookId || state.step < 2) return;
        prepareEditor?.();
        const steps = {
            2: {
                heading: "Give your book a name",
                body: "Edit the book title at the top of the writing area. A working title is enough; you can change it later.",
                target: "#bookTitle",
                onNext() {
                    if (!document.getElementById("bookTitle")?.value.trim()) throw new Error("Enter a book title to continue.");
                    move(3);
                },
            },
            3: {
                heading: "Name your first chapter",
                body: "The chapter title sits below the book title. Rename it here. The Chapters sidebar keeps your chapters in order; CH+ adds another chapter when you need one.",
                target: "#chapterTitle",
                onNext() {
                    if (!document.getElementById("chapterTitle")?.value.trim()) throw new Error("Enter a chapter title to continue.");
                    move(4);
                },
            },
            4: {
                heading: "Write a few lines",
                body: "Click the page and start your story. A sentence or two is enough. Select text to use the formatting toolbar, then continue when you're ready.",
                target: "#pageEditor",
                nextLabel: "I've written a little",
                onNext() {
                    const page = document.getElementById("pageEditor");
                    if (!page?.textContent.replace(/\s|\u200b/g, "")) throw new Error("Write a few words on the chapter page to continue.");
                    move(5);
                },
            },
            5: {
                heading: "Check that your writing is saved",
                body: mode === "cloud"
                    ? "Edits save automatically. Choose Check save to confirm this chapter is saved to your account. If saving needs attention, stay in the editor and use Retry save or Download backup."
                    : "Edits save automatically on this device. Choose Check save to confirm your chapter is saved. Local drafts stay in this browser, so keep a separate export of work you want to keep.",
                target: "#writerMobileTitlebar",
                nextLabel: "Check save",
                async onNext() {
                    const result = await saveCurrent();
                    if (result !== "saved" || getSaveStatus() !== "saved") {
                        throw new Error("Saving isn't confirmed yet. Keep this tab open, check the save message, and retry or download a backup. You can check again here when it's resolved.");
                    }
                    move(6);
                },
            },
            6: {
                heading: "Your chapter is saved",
                body: `You've named a book and chapter, written some prose, and checked the save${mode === "cloud" ? " to your account" : " on this device"}. Keep writing, add more chapters, or return to Studio. Publishing is a separate step; the guide explains what comes next.`,
                nextLabel: "Keep writing",
                secondaryLabel: mode === "cloud" ? "Learn to publish" : null,
                async onSecondary() {
                    if (await saveCurrent() !== "saved" || getSaveStatus() !== "saved") throw new Error("Confirm your save before leaving the editor.");
                    progress.complete(); view.hide();
                    navigate(`/publish?book=${encodeURIComponent(bookId)}&tutorial=publishing`);
                },
                onNext() { progress.complete(); view.hide(); refresh(); document.getElementById("pageEditor")?.focus(); },
            },
        };
        view.show({ step: state.step, ...steps[state.step], onBack: state.step > 2 ? () => move(state.step - 1) : null });
        refresh();
    }
    help?.addEventListener("click", () => {
        const state = progress.read();
        if (state?.bookId === bookId && state.status === "paused") progress.resume();
        else if (state?.bookId !== bookId || state.status !== "active") {
            progress.start(); progress.move(1); progress.attachBook(bookId);
        }
        showStep();
    });
    refresh();
    showStep();
}
