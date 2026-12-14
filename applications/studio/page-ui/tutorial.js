import { createTutorialProgress } from "/core/tutorial/progress.js";
import { mountTutorial } from "/site-appearance/components/tutorial.js";

export function mountStudioTutorial({ userId, hasBooks, isReady = () => true, onStart, navigate = url => window.location.assign(url) }) {
    const progress = createTutorialProgress({ userId });
    const welcome = document.getElementById("tutorial-welcome");
    const launchers = [...document.querySelectorAll("[data-start-writing-tutorial]")];
    const help = document.getElementById("writing-tutorial-start");
    const view = mountTutorial({ onPause() { progress.pause(); refresh(); } });
    const boundDialogs = new WeakSet();

    function refresh() {
        const state = progress.read();
        if (welcome) welcome.hidden = !isReady() || (typeof hasBooks === "function" ? hasBooks() : hasBooks) || Boolean(state);
        if (help) help.textContent = state?.status === "paused" ? "Resume tutorial" : "Start tutorial";
        view.refresh();
    }
    function showStudioStep() {
        const state = progress.read();
        if (state?.status !== "active" || state.step > 1) return;
        view.show(state.step === 0 ? {
            step: 0,
            heading: "Your first chapter starts here",
            body: "Let's create a written book, give it a name, and write a few lines. This will be your own draft. You can pause this tutorial at any time.",
            nextLabel: "Let's begin",
            onNext() { progress.move(1); showStudioStep(); },
        } : {
            step: 1,
            heading: "Create a written book",
            body: "Choose New book, then Written book. Already have a manuscript? Upload book is available whenever you're ready; this walkthrough starts with a blank draft.",
            target: "#newBookCard",
            nextLabel: "Open New book",
            onNext: () => document.getElementById("newBookCard")?.click(),
            onBack() { progress.move(0); showStudioStep(); },
        });
        refresh();
    }
    function launch() {
        onStart?.();
        let state = progress.read();
        if (state?.status === "paused") state = progress.resume();
        else if (state?.status !== "active") state = progress.start();
        if (state.bookId && state.step >= 2) {
            navigate(`/editor?book=${encodeURIComponent(state.bookId)}`);
            return;
        }
        showStudioStep();
    }
    launchers.forEach(button => button.addEventListener("click", launch));
    document.getElementById("tutorial-dismiss")?.addEventListener("click", () => {
        progress.dismiss(); view.hide(); refresh();
    });

    const url = new URL(window.location.href);
    if (url.searchParams.get("tutorial") === "writing") {
        progress.start();
        url.searchParams.delete("tutorial");
        history.replaceState(history.state, "", url);
    } else if (progress.read()?.status === "active" && progress.read().step >= 2) {
        // Returning to the bookshelf should leave the writer free to browse.
        progress.pause();
    }
    refresh();
    showStudioStep();

    return {
        refresh,
        pause() { progress.pause(); view.hide(); refresh(); },
        start() { onStart?.(); progress.start(); showStudioStep(); },
        showFormat(dialog, entry) {
            const state = progress.read();
            if (state?.status !== "active" || state.step > 1 || entry !== "new") return;
            progress.move(1);
            if (!boundDialogs.has(dialog)) {
                boundDialogs.add(dialog);
                dialog.addEventListener("click", event => {
                    const format = event.target.closest("[data-format]")?.dataset.format;
                    if (format && format !== "written") { progress.pause(); view.hide(); refresh(); }
                }, true);
                dialog.addEventListener("close", () => {
                    view.hide();
                    if (progress.read()?.status === "active" && progress.read().step <= 1) showStudioStep();
                });
            }
            view.show({
                step: 1,
                heading: "Choose Written book",
                body: "Select Written book above to open a blank draft in the editor. The other formats have their own workspaces.",
                target: dialog.querySelector('[data-format="written"]'),
                host: dialog,
                nextLabel: null,
                onBack() { progress.move(0); dialog.close(); },
            });
        },
        created(bookId) {
            if (progress.read()?.status !== "active" || progress.read().step > 1) return;
            progress.move(1);
            progress.attachBook(bookId);
            view.hide();
        },
    };
}
