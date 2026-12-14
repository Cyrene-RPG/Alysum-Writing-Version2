import { createTutorialProgress } from "/core/tutorial/progress.js";
import { MIN_PUBLISH_WORDS } from "/core/publishing/chapter-length.js";
import { mountTutorial } from "/site-appearance/components/tutorial.js";

function consumeStartLink() {
    const url = new URL(window.location.href);
    if (url.searchParams.get("tutorial") !== "publishing") return false;
    url.searchParams.delete("tutorial");
    history.replaceState(history.state, "", url);
    return true;
}

export function mountStudioPublishingTutorial({ userId, onStart, onWriting, navigate = url => window.location.assign(url) }) {
    const progress = createTutorialProgress({ userId, track: "publishing" });
    const help = document.getElementById("publishing-tutorial-start");
    let view;
    function refresh() {
        if (help) help.textContent = progress.read()?.status === "paused" ? "Resume publishing tutorial" : "Publishing tutorial";
        view?.refresh();
    }
    function pause() { progress.pause(); view?.hide(); refresh(); }
    function show() {
        onStart?.();
        view ||= mountTutorial({ label: "PUBLISHING", guideUrl: "/tutorial#publishing", onPause: pause });
        view.show({
            step: 0, heading: "Choose a book to publish",
            body: "In Studio, open Book options (the gear) on your written book, choose Publish, then confirm Publish to open the form. This opens setup; your book goes live only when you choose Post work on that form. Need a draft first? Start the writing tutorial.",
            target: "[data-book-gear]", nextLabel: null,
            secondaryLabel: "Writing tutorial",
            onSecondary() { pause(); onWriting?.(); },
        });
        refresh();
    }
    help?.addEventListener("click", () => {
        let state = progress.read();
        if (state?.status === "paused") state = progress.resume();
        else if (state?.status !== "active") state = progress.start();
        onStart?.();
        if (state.bookId) { navigate(`/publish?book=${encodeURIComponent(state.bookId)}`); return; }
        show();
    });
    if (consumeStartLink()) { progress.start(); show(); }
    else if (progress.read()?.status === "active") {
        if (progress.read().bookId) progress.pause();
        else show();
    }
    refresh();
    return { refresh, pause };
}

/** Explain the real form; tutorial navigation never saves or posts a listing. */
export function mountPublishingTutorial({ userId, bookId, mode, listed }) {
    const progress = createTutorialProgress({ userId, track: "publishing" });
    const help = document.getElementById("publishing-tutorial-start");
    let view;
    function refresh() {
        if (help) help.textContent = progress.read()?.status === "paused" && progress.read().bookId === bookId ? "Resume publishing tutorial" : "Publishing tutorial";
    }
    function pause() { progress.pause(); view?.hide(); refresh(); }
    const steps = [
        {heading:"Before you publish", target:".pub-header", body:`This is the form opened from Studio → Book options → Publish. Choose Original work or Fan fiction at the top. Posting needs an online author account and at least one chapter of ${MIN_PUBLISH_WORDS} words. ${mode === "cloud" ? "You can prepare the listing without posting it." : "This book is local; save it to your online account before posting."}`},
        {heading:"Describe your story", target:"#storySection", body:"Open Story details. Check the title, write a summary for readers, and add optional notes. Choose work in progress or complete to describe your book's status. Your manuscript stays in the editor."},
        {heading:"Add reader information", target:"#tagsSection", body:"Choose a main genre and up to two more, a rating, and review Content warnings. Select the warnings that apply, or explicitly confirm none apply. Fan fiction also requires a fandom; characters, relationships, and other tags help readers find it."},
        {heading:"Choose chapters and reader access", target:"#accessSection", body:`Under Manuscript → Chapters to post, select at least one chapter with ${MIN_PUBLISH_WORDS} words or more. New chapters posted here are free; earlier paid chapters keep their protection. For original works, Manage passes & codes handles new paid access separately. Calculator estimates do not set checkout prices. Fan fiction stays free.`},
        {heading:"Set the listing appearance", target:"#appearanceSection", body:"A cover and custom listing colors are optional. Upload a cover, check its Library and Mini crops, and set the Library crop if you use a wide banner. These appearance controls affect the book's listing, not chapter text."},
        {heading:"Preview your listing and chapters", target:"#previewSection", body:"Expand Preview and Chapter preview. Select chapters to check their text, and review the rating, genres, chapter count, and status in the summary. Return to any section to make changes before posting."},
        {heading:"Save a draft or post your work", target:"#publicationActions", body:listed
            ? "Save without posting keeps your settings without updating the public listing. Update applies your changes to the live listing and returns to the book page. Review the selected chapters carefully. Finishing this tutorial does not click either action."
            : "Save without posting keeps your settings and returns to Studio without publishing. Post work makes the selected chapters available and opens the book page after a successful save. Missing required information is shown on the form. Finishing this tutorial does not post anything."},
    ];
    function show() {
        const state = progress.read();
        if (state?.status !== "active" || state.bookId !== bookId) return;
        view ||= mountTutorial({ label: "PUBLISHING", guideUrl: "/tutorial#publishing", onPause: pause });
        const step = steps[state.step];
        const section = document.querySelector(step.target);
        if (section?.tagName === "DETAILS") section.open = true;
        if (state.step === 3) document.getElementById("chapterDetails").open = true;
        if (state.step === 5) document.getElementById("manuscriptPreview").open = true;
        section?.scrollIntoView({ block: "start", behavior: "instant" });
        view.show({ step: state.step, ...step, scrollTarget: false,
            nextLabel: state.step === 6 ? "Finish tutorial" : "Next",
            onNext() {
                if (state.step === 6) { progress.complete(); view.hide(); refresh(); help?.focus(); }
                else { progress.move(state.step + 1); show(); }
            },
            onBack: state.step > 0 ? () => { progress.move(state.step - 1); show(); } : null,
        });
        refresh();
    }
    help?.addEventListener("click", () => {
        const state = progress.read();
        if (state?.bookId === bookId && state.status === "paused") progress.resume();
        else if (state?.bookId !== bookId || state.status !== "active") progress.start(bookId);
        show();
    });
    if (consumeStartLink()) progress.start(bookId);
    else if (progress.read()?.status === "active" && !progress.read().bookId) progress.start(bookId);
    refresh(); show();
}
