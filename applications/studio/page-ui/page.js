import { splitStudioBooks, loadSharedCreators } from "/core/collaboration/studio-books.js";
import { createBookEditorsApi } from "/core/collaboration/book-editors-client.js";
import { sharedBooksSection, renderSharedBooks } from "./shared-books.js?v=3";
import { mountStudioBetaReads } from "./beta-reads-section.js?v=2";
import { mountStudioBookReminders } from "./book-reminders.js";
import { createNotificationService } from "/core/notifications/service.js";
import { mountBookReminderPopup } from "/site-appearance/js-runtime/book-reminder-popup.js";
import { createScreenplaysApi } from "/core/screenplays/client.js?v=2";
import { createAudiobooksApi } from "/core/audiobooks/client.js";
import { mountBookFormatChoice } from "./book-format-choice.js";
import { mountStudioTutorial } from "./tutorial.js";
import { mountStudioPublishingTutorial } from "./publishing-tutorial.js";
import { groupRevisionBooks } from "/core/writing-engine/draft-revisions.js";
import { supabase } from "@alysum/authentication/client.js";
import { requireStudioSession } from "@alysum/desktop/studio-session.js";
import { createBooksApi } from "@alysum/synchronization-engine/books.js?v=designer27";
import { countBookChapters, createEmptyBook } from "@alysum/writing-engine/manuscript.js";
import { countWordsInSections } from "@alysum/writing-engine/word-count.js";
import { splitStudioGroups, lastWorkedAt } from "./book-groups.js?v=3";
import { loadWorkspaceProfile, peekWorkspaceProfile } from "@alysum/account/workspace-profile.js";
import { getWritingStats } from "@alysum/account/writing-stats.js";
import { localDayKey, localMonthStartKey, localWeekStartKey } from "@alysum/writing-engine/day-stats.js";
import { isProbablyOnline, onReconnect } from "@alysum/synchronization-engine/network.js";
import {
    cropFrameStyle,
    loadDraftCover,
    safeCoverUrl,
    rememberCover,
} from "@alysum/publishing/cover-upload.js?v=5";

// Account chrome is independent of the bookshelf's initial render.
let workspaceShell, shellLoading, welcomeOptions = {};
function initWorkspaceShell(options) {
    Object.assign(welcomeOptions, options);
    if (workspaceShell) { workspaceShell.initWorkspaceShell(welcomeOptions); return; }
    shellLoading ||= import('./shell.js?v=13').then(module => {
        workspaceShell = module;
        workspaceShell.initWorkspaceShell(welcomeOptions);
    }).catch(error => { shellLoading = null; console.warn('Workspace controls could not load', error); });
}

function escapeHtml(str) {
    return String(str ?? "")
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;");
}

function formatWhen(ms) {
    const n = Number(ms);
    if (!Number.isFinite(n) || n <= 0) return "Not saved yet";
    try {
        return new Intl.DateTimeFormat(undefined, {
            month: "short",
            day: "numeric",
            hour: "numeric",
            minute: "2-digit",
        }).format(new Date(n));
    } catch {
        return "";
    }
}

function chapterCount(book) {
    return cachedBookCounts(book).chapters;
}

function validNumber(value) {
    const number = Number(value);
    return Number.isFinite(number) ? number : null;
}

function bookWordCount(book) {
    return cachedBookCounts(book).words;
}

function msUntilNextLocalMidnight(d = new Date()) {
    return new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1).getTime() - d.getTime();
}

function watchStatPeriods(onPeriodChange) {
    let day = localDayKey();
    let week = localWeekStartKey();
    let month = localMonthStartKey();
    const tick = () => {
        const nextDay = localDayKey();
        const nextWeek = localWeekStartKey();
        const nextMonth = localMonthStartKey();
        if (nextDay === day && nextWeek === week && nextMonth === month) return;
        day = nextDay;
        week = nextWeek;
        month = nextMonth;
        onPeriodChange();
    };
    const armMidnight = () => {
        window.setTimeout(() => {
            tick();
            armMidnight();
        }, msUntilNextLocalMidnight() + 50);
    };
    armMidnight();
    window.setInterval(tick, 60_000);
    document.addEventListener("visibilitychange", () => {
        if (document.visibilityState === "visible") tick();
    });
}

function renderStats(mount, books, s) {
    const totalWords = books.reduce((total, book) => total + bookWordCount(book), 0);
    const stats = [
        { value: totalWords, label: "Total words", period: "day" },
        { value: s.wordsThisMonth, label: "This month", period: "month" },
        { value: s.wordsThisWeek, label: "This week", period: "week" },
        { value: s.streak, label: "Day streak", period: "day" },
    ];
    mount.innerHTML = stats.map((stat) => `
        <a class="studio-stat" href="/applications/studio/pages/writing-history.html?period=${stat.period}" aria-label="${stat.label}, ${Number(stat.value).toLocaleString()}. View writing history">
            <span class="studio-stat-num">${Number(stat.value).toLocaleString()}</span>
            <span class="studio-stat-label">${stat.label}</span>
        </a>`).join("");
}

function renderGoal(goalMount, labelMount, fillMount, s) {
    const titleEl = document.getElementById("studioGoalTitle");
    const streakEl = document.getElementById("studioGoalStreak");
    const notchesEl = document.getElementById("studioGoalNotches");

    goalMount.classList.remove("hidden", "studio-goal--track", "studio-goal--goal", "studio-goal--pace", "has-goal-bar", "is-celebrating");
    fillMount.classList.remove("is-green", "is-yellow", "is-purple");
    if (notchesEl) notchesEl.innerHTML = "";

    // Feature switched off in Settings: keep the plain count (like a hidden goal),
    // no bar, no "goal reached".
    if (!s.enabled) {
        goalMount.classList.add("studio-goal--track");
        if (titleEl) titleEl.textContent = "Word count today";
        labelMount.textContent = `${s.wordsToday.toLocaleString()} words`;
        if (streakEl) streakEl.textContent = s.writeStreak > 0 ? `${s.writeStreak}-day run` : "";
        return;
    }

    goalMount.classList.add(`studio-goal--${s.mode}`);

    if (s.mode === "track") {
        const cp = s.checkpoint;
        const hasTargets = !!(cp && cp.list.length);
        const target = hasTargets ? cp.next : null;   // rolling goal post; null once all reached
        const reached = hasTargets && target == null;

        if (titleEl) titleEl.textContent = hasTargets ? "Word count today" : "Today's writing";

        if (!hasTargets) {
            labelMount.textContent = `${s.wordsToday.toLocaleString()} words`;
        } else if (s.goalHidden) {
            // Hidden — no bar. Plain count until reached, then a celebratory line.
            goalMount.classList.toggle("is-celebrating", reached);
            labelMount.textContent = reached
                ? `🎉 Goal reached · ${s.wordsToday.toLocaleString()} words`
                : `${s.wordsToday.toLocaleString()} words`;
        } else {
            // Shown — the bar spans 0 → final goal, with a notch at each checkpoint
            // (filled once passed). The label still names the next target.
            goalMount.classList.add("has-goal-bar");
            const finalGoal = cp.list[cp.list.length - 1] || 1;
            fillMount.style.width = `${Math.min(100, Math.round((s.wordsToday / finalGoal) * 100))}%`;
            labelMount.textContent = reached
                ? `${s.wordsToday.toLocaleString()} · done`
                : `${s.wordsToday.toLocaleString()} / ${target.toLocaleString()}`;
            if (notchesEl) {
                notchesEl.innerHTML = cp.list.slice(0, -1)
                    .map((c) => `<span class="studio-goal-notch${s.wordsToday >= c ? " is-hit" : ""}" style="left:${Math.min(100, (c / finalGoal) * 100)}%" title="${c.toLocaleString()}"></span>`)
                    .join("");
            }
        }
        if (streakEl) streakEl.textContent = s.writeStreak > 0 ? `${s.writeStreak}-day run` : "";
        return;
    }

    // pace
    if (titleEl) titleEl.innerHTML = `Your pace ~<span class="studio-goal-num">${s.paceGoal.toLocaleString()}</span>/day`;
    labelMount.textContent = `${s.wordsToday.toLocaleString()} today`;
    fillMount.style.width = `${s.goalPct}%`;
    fillMount.classList.add(`is-${s.paceState || "green"}`);
    if (streakEl) streakEl.textContent = s.paceStreak > 0 ? `${s.paceStreak}-day run` : "";
}

function sortBooksByLastWorked(books) {
    return [...books].sort((a, b) => lastWorkedAt(b) - lastWorkedAt(a));
}

function bookDisplayTitle(book) {
    return String(book?.title || "").trim() || "Untitled Book";
}

const draftCoverSrc = new Map();
const bookCounts = new WeakMap();
function cachedBookCounts(book) {
    let counts=bookCounts.get(book);
    if(!counts){counts={chapters:countBookChapters(book?.sections?.body),words:validNumber(book?.words)>0?validNumber(book.words):countWordsInSections(book?.sections)};bookCounts.set(book,counts);}
    return counts;
}

function bookCoverUrl(book) {
    const meta = book?.publish_meta && typeof book.publish_meta === "object" && !Array.isArray(book.publish_meta)
        ? book.publish_meta
        : {};
    return String(meta.cover_url || meta.coverUrl || "").trim();
}

function bookCoverSrc(book) {
    return safeCoverUrl(bookCoverUrl(book)) || draftCoverSrc.get(String(book?.id || "")) || "";
}

function bookCoverHtml(book, priority = false) {
    const src = bookCoverSrc(book);
    if (!src) return "";
    const meta = book?.publish_meta && typeof book.publish_meta === "object" ? book.publish_meta : {};
    const style = cropFrameStyle(meta.coverCrop || meta.cover_crop);
    const attr = style ? ` style="${style}"` : "";
    const loading = priority ? 'loading="eager" fetchpriority="high"' : 'loading="lazy"';
    const source = src.startsWith("blob:") ? "src" : "data-cover";
    return `<img class="studio-book-art" ${source}="${escapeHtml(src)}" alt="" ${loading} decoding="async"${attr} />`;
}

function setShelfHtml(mount, html) {
    if(mount.__studioRenderedHtml===html)return;
    mount.innerHTML=html;
    mount.__studioRenderedHtml=html;
}

function renderOtherProjects(audioBooks, scripts) {
    const other=document.getElementById("studioOtherProjects");
    other.hidden=!audioBooks.length&&!scripts.length;
    setShelfHtml(other.querySelector(".studio-list"),audioBooks.map((book,index) => `
            <a class="studio-book studio-book-${index % 5}" href="/audiobook-studio?id=${encodeURIComponent(book.id)}" data-audiobook="${escapeHtml(book.id)}">
                <h2 class="studio-book-title">${escapeHtml(book.title)}</h2>
                <p class="studio-book-meta">Audiobook · Private draft</p>
            </a>`).join("") + scripts.map((script,index)=>`<a class="studio-book studio-book-${index % 5}" href="/screenplay-studio?id=${encodeURIComponent(script.id)}" data-screenplay="${escapeHtml(script.id)}"><h2 class="studio-book-title">${escapeHtml(script.title||script.document?.title||"Untitled screenplay")}</h2><p class="studio-book-meta">Screenplay · Private draft</p></a>`).join(""));
    other.querySelector("[data-group-count]").textContent=(audioBooks.length+scripts.length)+" projects";
}

function renderBooks(mount, books) {
    const newCard = `<button type="button" class="studio-new-card" id="newBookCard"><span class="studio-plus" aria-hidden="true">+</span><span>New book</span></button>`;
    const importCard = `<button type="button" class="studio-new-card studio-import-card" id="importBookCard"><span class="studio-plus" aria-hidden="true">↥</span><span>Upload book</span></button>`;
    const groups=splitStudioGroups(groupRevisionBooks(sortBooksByLastWorked(books)));
    const renderGroup=(items, primary = false)=>items.map(({ book, drafts }, index) => {
            const words = bookWordCount(book);
            const chapters = chapterCount(book);
            const cover = bookCoverHtml(book, primary && index < 2);
            return `
                <a class="studio-book${cover ? " has-cover" : ""} studio-book-${index % 5}" href="${book.publish_meta?.epubEdition ? "/applications/studio/pages/epub-publish.html" : "/editor"}?book=${encodeURIComponent(book.id)}">
                    ${cover}
                    <button type="button" class="studio-book-gear" data-book-gear="${escapeHtml(book.id)}" aria-label="Book options">⚙</button>
                    <h2 class="studio-book-title">${escapeHtml(bookDisplayTitle(book))}</h2>
                    <p class="studio-book-meta">${book.publish_meta?.epubEdition ? "EPUB · Complete book · " : ""}${chapters} chapter${chapters === 1 ? "" : "s"} · ${words.toLocaleString()} words</p>
                    ${drafts.length > 1 ? `<p class="studio-book-meta">${drafts.length} drafts · Choose a draft in the editor</p>` : ""}
                </a>`;
        })
        .join("");
    const actions=document.getElementById("studioCreateActions");
    if(!actions.hasChildNodes())actions.innerHTML=newCard+importCard+'<a class="studio-new-card" href="/edit-books">Edit books</a>';
    setShelfHtml(mount,renderGroup(groups.ongoing, true)||'<p class="studio-shelf-empty">No unfinished books worked on in the last 30 days.</p>');
    for(const [id,items] of [["studioBackBurner",groups.backBurner],["studioCompletedBooks",groups.completed],["studioRecoveryBooks",groups.recovery]]){
        const section=document.getElementById(id);
        section.hidden=id==="studioRecoveryBooks"&&!items.length;
        section.querySelector("[data-group-count]").textContent=items.length+" book"+(items.length===1?"":"s");
        setShelfHtml(section.querySelector(".studio-list"),renderGroup(items)||'<p class="studio-shelf-empty">No books here yet.</p>');
    }
    document.getElementById("studioOngoingCount").textContent=groups.ongoing.length+" books";
}

function initShelf(shelf, dots, prev, next) {
    const getMaxScroll = () => Math.max(0, shelf.scrollWidth - shelf.clientWidth);
    const getPageWidth = () => shelf.clientWidth || 1;
    const canScroll = () => getMaxScroll() > 0;
    const visFrac = () => Math.min(1, shelf.clientWidth / (shelf.scrollWidth || 1));

    // The indicator is a draggable scrollbar: a track with a thumb sized to the
    // visible fraction of the shelf and positioned by scroll progress.
    dots.innerHTML = '<span class="studio-scroll-thumb"></span>';
    const thumb = dots.firstElementChild;

    const update = () => {
        const maxScroll = getMaxScroll();
        prev.disabled = shelf.scrollLeft <= 4;
        next.disabled = shelf.scrollLeft >= maxScroll - 4;
        dots.hidden = maxScroll <= 0;
        if (maxScroll <= 0 || !thumb) return;
        const vf = visFrac();
        const prog = shelf.scrollLeft / maxScroll;
        thumb.style.width = `${(vf * 100).toFixed(2)}%`;
        thumb.style.left = `${(prog * (1 - vf) * 100).toFixed(2)}%`;
    };

    next.addEventListener("click", () => shelf.scrollTo({ left: Math.min(shelf.scrollLeft + getPageWidth(), getMaxScroll()), behavior: "smooth" }));
    prev.addEventListener("click", () => shelf.scrollTo({ left: Math.max(shelf.scrollLeft - getPageWidth(), 0), behavior: "smooth" }));
    let updateFrame = null;
    const scheduleUpdate = () => {
        if (updateFrame !== null) return;
        updateFrame = window.requestAnimationFrame(() => { updateFrame = null; update(); });
    };
    shelf.addEventListener("scroll", scheduleUpdate, { passive: true });
    window.addEventListener("resize", scheduleUpdate);
    new MutationObserver(scheduleUpdate).observe(shelf, { childList: true });   // books re-rendered

    // Over the shelf (and it can scroll): the wheel moves it sideways, not the
    // page, and the shelf glows to show it's captured.
    shelf.addEventListener("mouseenter", () => shelf.classList.toggle("is-scroll-zone", canScroll()));
    shelf.addEventListener("mouseleave", () => shelf.classList.remove("is-scroll-zone"));
    shelf.addEventListener("wheel", (event) => {
        if (event.ctrlKey || event.deltaX !== 0 || event.deltaY === 0 || !canScroll()) return;
        if ((event.deltaY < 0 && shelf.scrollLeft <= 0) || (event.deltaY > 0 && shelf.scrollLeft >= getMaxScroll()-1)) return;
        event.preventDefault();
        shelf.scrollLeft += event.deltaY * (event.deltaMode===1?16:event.deltaMode===2?shelf.clientWidth:1);
    }, { passive: false });

    // Click or drag the scrollbar (for anyone without a wheel / the retired arrows).
    let scrubbing = false;
    const scrubTo = (clientX, smooth) => {
        const rect = dots.getBoundingClientRect();
        const max = getMaxScroll();
        if (!rect.width || max <= 0) return;
        const thumbW = visFrac() * rect.width;
        const t = (clientX - rect.left - thumbW / 2) / Math.max(1, rect.width - thumbW);
        shelf.scrollTo({ left: Math.min(1, Math.max(0, t)) * max, behavior: smooth ? "smooth" : "auto" });
    };
    dots.addEventListener("pointerdown", (event) => {
        if (!canScroll()) return;
        scrubbing = true;
        dots.classList.add("is-scrubbing");
        dots.setPointerCapture?.(event.pointerId);
        scrubTo(event.clientX, true);
    });
    dots.addEventListener("pointermove", (event) => { if (scrubbing) scrubTo(event.clientX, false); });
    const endScrub = () => { scrubbing = false; dots.classList.remove("is-scrubbing"); };
    dots.addEventListener("pointerup", endScrub);
    dots.addEventListener("pointercancel", endScrub);

    update();
    return update;
}

async function boot() {
    initWorkspaceShell({ lead: "Writing ", accent: "Studio", subtitle: "Open a book and keep writing." });
    const session = await requireStudioSession(supabase, window.location.pathname + window.location.search);
    if (!session) return;
    let profile = peekWorkspaceProfile(session);
    initWorkspaceShell({
        lead: "Writing ",
        accent: "Studio",
        subtitle: "Open a book and keep writing.",
        name: profile.name,
        imageUrl: profile.imageUrl,
    });

    const loading = document.getElementById("loadingPanel");
    const shell = document.getElementById("studioShell");
    const list = document.getElementById("bookList");
    const status = document.getElementById("studioStatus");
    const stats = document.getElementById("studioStats");
    const goal = document.getElementById("studioGoal");
    const goalLabel = document.getElementById("studioGoalLabel");
    const goalFill = document.getElementById("studioGoalFill");

    const api = createBooksApi(session, supabase);
    if (new URLSearchParams(location.search).get("view") === "book-designer") {
        document.title = "Book Designer — Alysum";
        initWorkspaceShell({lead:"Book ",accent:"Designer",name:profile.name,imageUrl:profile.imageUrl});
        document.querySelector('.wd-nav a[href="/studio"]')?.classList.remove("is-active");
        const navLink = document.querySelector('.wd-nav a[href="/studio?view=book-designer"]');
        navLink?.classList.add("is-active");
        navLink?.setAttribute("aria-current","page");
        const picker = document.createElement("section");
        picker.className = "bd-launch";
        picker.innerHTML = `<header class="bd-launch-intro"><span class="bd-launch-kicker">Publishing &amp; bookbinding</span><h1>Book Designer</h1><p>Turn your manuscript into a beautifully formatted book, ready for print or digital export.</p></header>
        <div class="bd-launch-grid"><section class="bd-launch-card" aria-labelledby="bd-launch-title"><h2 id="bd-launch-title">Choose a manuscript</h2><p>Select a book from your Studio to begin or continue its design.</p><label for="designerBook">Your manuscript</label><select id="designerBook" disabled><option value="">Loading manuscripts…</option></select><div class="bd-launch-actions"><button type="button" id="designerOpen" disabled>Open Book Designer <span aria-hidden="true">→</span></button><a href="/studio">Back to Studio</a></div><p class="bd-launch-status" role="status"></p></section>
        <aside class="bd-launch-card bd-launch-features"><h2>Design your edition</h2><div><strong>Interior layout</strong><p>Typography, trim sizes, margins and chapter styling.</p></div><div><strong>Cover design</strong><p>Front, back and spine with a bound-book preview.</p></div><div><strong>Print &amp; export</strong><p>Print-ready layout tools, folded signatures, EPUB and DOCX.</p></div></aside></div>
        <aside class="bd-launch-note"><svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true"><rect x="3" y="3" width="18" height="13" rx="2"/><path d="M12 16v5m-5 0h10"/></svg><div><strong>Best experienced on a PC or Mac</strong><p>For precise formatting, full-page previews and print settings, we recommend using a desktop or laptop. Mobile devices are supported, but the larger workspace is better suited to detailed book design.</p></div></aside>`;
        loading.after(picker);
        loading.classList.add("hidden");
        const select = picker.querySelector("select"), open = picker.querySelector("button"), feedback = picker.querySelector('[role="status"]');
        feedback.textContent = "Loading manuscripts…";
        try {
            const all = await api.listBooks();
            const owned = splitStudioBooks(all, session.mode === "cloud" ? session.user?.id : null).owned;
            select.replaceChildren();
            select.disabled = !owned.length;
            if (!owned.length) select.add(new Option("No manuscripts available", ""));
            for (const book of owned) {
                const option = document.createElement("option");
                option.value = book.id; option.textContent = bookDisplayTitle(book);
                select.append(option);
            }
            open.disabled = !owned.length;
            feedback.textContent = owned.length ? "" : "Create or upload a manuscript in Studio first.";
            async function launchDesigner() {
                open.disabled = true; select.disabled = true; feedback.textContent = "Opening designer…";
                try {
                    const book = await (api.getDesignerManuscript ? api.getDesignerManuscript(select.value) : api.getBook(select.value, { refresh: true }));
                    if (api.readFromCache?.()) feedback.textContent = "Using a device copy of the manuscript; check that all chapters are present.";
                    if (!book) throw new Error("Manuscript not found.");
                    if (!window.JSZip) await new Promise((resolve,reject) => {
                        const script = document.createElement("script");
                        script.src = "https://cdn.jsdelivr.net/npm/jszip@3.10.1/dist/jszip.min.js";
                        script.onload = resolve; script.onerror = () => reject(new Error("Export library could not load. Please retry."));
                        document.head.append(script);
                    });
                    const {openBookDesigner} = await import("/applications/editor/page-ui/book-designer.js?v=studio35");
                    const url = new URL(location.href); url.searchParams.set("book", book.id);
                    history.replaceState(history.state, "", url);
                    await openBookDesigner(book, JSON.stringify([session.user?.id || "guest", book.id]), profile.name, {
                        supabase:session.mode==="cloud"?supabase:null,
                        async loadBook() {
                            const latest = await (api.getDesignerManuscript ? api.getDesignerManuscript(book.id) : api.getBook(book.id, { refresh: true }));
                            if (!latest) throw new Error("Manuscript unavailable.");
                            if (!api.getDesignerManuscript && session.mode === "cloud" && api.readFromCache?.()) throw new Error("Studio could not retrieve the current manuscript from your account. The displayed pages are unchanged.");
                            return latest;
                        },
                        returnLabel: "Back to books",
                        onClose() { const next = new URL(location.href); next.searchParams.delete("book"); history.replaceState(history.state, "", next); }
                    });
                    feedback.textContent = "";
                } catch(error) { feedback.textContent = error.message || "Could not open Book Designer."; }
                finally { open.disabled = false; select.disabled = false; }
            }
            open.addEventListener("click", launchDesigner);
            const resume = new URLSearchParams(location.search).get("book");
            if (resume && owned.some(book => String(book.id) === resume)) { select.value = resume; await launchDesigner(); }
            else if (resume) { feedback.textContent = "The previously selected manuscript is unavailable. Choose another book."; }
        } catch(error) { feedback.textContent = error.message || "Could not load manuscripts. Reload to retry."; }
        return;
    }
    let books = api.peekBooks?.() || [];
    let booksLoaded = session.mode !== "cloud";
    let tutorial;
    let publishingTutorial;
    let audioBooks = [];
    let scripts = [];
    let audioLoadError = "";
    const sharedSection = sharedBooksSection(stats);
    mountStudioBetaReads(document.getElementById("studioRecoveryBooks") || stats, supabase, session);
    const creators = new Map();
    const editorsApi = createBookEditorsApi(supabase);
    let creatorLookupKey = '';
    let creatorLookupTurn = 0;
    const splitBooks = () => splitStudioBooks(books, session.mode === 'cloud' ? session.user?.id : null);
    let editIds = [];
    function paintEditShelf() {
        const shelf = document.getElementById("studioEditShelf");
        const owned = new Map(splitBooks().owned.map(book => [book.id, book]));
        const drafts = editIds.map(id => owned.get(id)).filter(Boolean);
        shelf.hidden = !drafts.length;
        shelf.querySelector("[data-group-count]").textContent = drafts.length + (drafts.length === 1 ? " draft" : " drafts");
        const cards = drafts.map((book, index) => {
            const art = bookCoverHtml(book);
            return `<a class="studio-book studio-book-${index % 5}${art ? " has-cover" : ""}" href="/edit-books?book=${encodeURIComponent(book.id)}">
                ${art}<h2 class="studio-book-title">${escapeHtml(book.title)}</h2>
                <p class="studio-book-meta">Edit draft${book.draft_label ? " · " + escapeHtml(book.draft_label) : ""}</p></a>`;
        });
        setShelfHtml(shelf.querySelector(".studio-list"), cards.join(""));
    }
    async function refreshEditShelf() {
        try {
            const { editStore } = await import("/applications/edit-books/store.js");
            const store = await editStore(session, supabase);
            editIds = await store.list();
            paintEditShelf();
            observeCovers();
        } catch (error) {
            console.warn("Could not load the edit shelf", error);
        }
    }
    function paintBookSections() {
        paintEditShelf();
        const { owned, shared } = splitBooks();
        renderBooks(list, owned);
        renderSharedBooks(sharedSection, sortBooksByLastWorked(shared), { creators, coverHtml: bookCoverHtml, words: bookWordCount });
        observeCovers();
    }
    async function hydrateCreators() {
        if (session.mode !== 'cloud') return;
        const key = splitBooks().shared.map(book => `${book.id}:${book.user_id}`).sort().join('|');
        if (key === creatorLookupKey) return;
        creatorLookupKey = key;
        const turn = ++creatorLookupTurn;
        const names = await loadSharedCreators(books, session.user?.id, editorsApi);
        if (turn !== creatorLookupTurn) return;
        for (const [id, name] of names) creators.set(id, name);
        paintBookSections();
        window.__alysumTextInk?.scheduleChromeInk?.();
    }

    function paintStudioStatus() {
        if (!status || session.mode !== "cloud") return;
        if (!isProbablyOnline()) {
            status.textContent = books.length
                ? "Offline — showing books on this device"
                : "Connect once to load your books";
            return;
        }
        status.textContent = audioLoadError;
    }

    // Resolve visible artwork from the offline cache before starting a download.
    async function showCover(image) {
        const url = image.dataset.cover;
        if (!url || !image.isConnected) return;
        image.removeAttribute("data-cover");
        const src = await rememberCover(url);
        if (!image.isConnected) return;
        if (src !== url) image.addEventListener("error", () => { image.src = url; }, { once: true });
        image.src = src || url;
    }
    const coverObserver = typeof IntersectionObserver === "undefined" ? null : new IntersectionObserver(entries => {
        for (const entry of entries) {
            if (!entry.isIntersecting) continue;
            coverObserver.unobserve(entry.target);
            void showCover(entry.target);
        }
    }, { rootMargin: "180px" });

    function observeCovers() {
        coverObserver?.disconnect();
        for (const image of shell.querySelectorAll("img[data-cover]")) {
            if (!coverObserver || image.loading === "eager") void showCover(image);
            else coverObserver.observe(image);
        }
    }

    const draftChecks = new Map();
    let coverPaintFrame = null;
    function scheduleCoverPaint() {
        if (coverPaintFrame !== null) return;
        coverPaintFrame = requestAnimationFrame(() => {
            coverPaintFrame = null;
            paintBookSections();
            window.__alysumTextInk?.scheduleChromeInk?.();
        });
    }
    let warmTimer;
    let cacheQueue = Promise.resolve();
    const queued = new Set();
    function hydrateCovers() {
        // Keep offline coverage for unopened shelves after the initial display.
        clearTimeout(warmTimer);
        warmTimer = setTimeout(() => {
            for (const book of books) {
                const url = safeCoverUrl(bookCoverUrl(book));
                if (!url || queued.has(url)) continue;
                queued.add(url);
                cacheQueue = cacheQueue.then(() => rememberCover(url)).catch(() => queued.delete(url));
            }
        }, 5000);
        for (const book of books) {
            const id = String(book.id || "");
            if (bookCoverUrl(book)) continue;
            if(!id||draftCoverSrc.has(id)||draftChecks.has(id))continue;
            const task=loadDraftCover(id).then(src=>{
                if(src){draftCoverSrc.set(id,src);if(books.some(row=>String(row.id)===id&&!bookCoverUrl(row)))scheduleCoverPaint();}
            }).catch(()=>{draftChecks.delete(id);});
            draftChecks.set(id,task);
        }
    }

    function paintProjects() {
        renderOtherProjects(audioBooks, scripts);
        const total = splitBooks().owned.length + audioBooks.length + scripts.length;
        document.getElementById("shelfCount").textContent = `${total} book${total === 1 ? "" : "s"}`;
        paintStudioStatus();
        tutorial?.refresh();
        publishingTutorial?.refresh();
    }

    function paintShelf() {
        paintBookSections();
        paintProjects();
        paintTotals();
        window.__alysumTextInk?.scheduleChromeInk?.();
        void hydrateCovers();
        void hydrateCreators();
    }

    loading?.classList.add("hidden");
    shell?.classList.remove("hidden");
    const paintTotals = () => {
        const writingStats = getWritingStats(profile || {}, { userId: session.user?.id });
        renderStats(stats, splitBooks().owned, writingStats);
        renderGoal(goal, goalLabel, goalFill, writingStats);
    };
    paintShelf();
    const refreshShelf = initShelf(list, document.getElementById("studioDots"), document.getElementById("prevBtn"), document.getElementById("nextBtn"));
    const extraShelves=[...document.querySelectorAll("[data-extra-shelf]")].map(section=>initShelf(section.querySelector(".studio-list"),section.querySelector(".studio-dots"),section.querySelector(".prev"),section.querySelector(".next")));
    for(const section of document.querySelectorAll("[data-extra-shelf]"))section.addEventListener("toggle",()=>extraShelves.forEach(refresh=>refresh?.()));

    // All Studio shelves are single rows, including previously stacked preferences.
    shell?.classList.remove("layout-stack");
    refreshShelf?.();extraShelves.forEach(refresh=>refresh?.());
    // Shared and beta lists are rendered asynchronously; delegated wheel handling
    // preserves their native touch and trackpad horizontal scrolling.
    shell?.addEventListener("wheel",event=>{
        const shelf=event.target.closest(".studio-shared-list");
        if(!shelf||event.ctrlKey||event.deltaX!==0||event.deltaY===0)return;
        const max=shelf.scrollWidth-shelf.clientWidth;
        if(max<=0||(event.deltaY<0&&shelf.scrollLeft<=0)||(event.deltaY>0&&shelf.scrollLeft>=max-1))return;
        event.preventDefault();
        shelf.scrollLeft+=event.deltaY*(event.deltaMode===1?16:event.deltaMode===2?shelf.clientWidth:1);
    },{passive:false});

    watchStatPeriods(paintTotals);

    // Live-refresh: the editor / Word Wars tab writes alysum:typed-words:{uid}
    // and alysum:deleted-words:{uid}; also recompute when this tab regains focus.
    window.addEventListener("storage", (event) => {
        const k = event.key || "";
        if (k.startsWith("alysum:typed-words:") || k.startsWith("alysum:deleted-words:")) paintTotals();
    });
    window.addEventListener("focus", paintTotals);
    window.addEventListener("offline", paintStudioStatus);
    window.addEventListener("online", paintStudioStatus);
    document.addEventListener("visibilitychange", () => {
        if (document.visibilityState === "visible") paintTotals();
    });
    if (session.mode === "cloud") {
        supabase.rpc("claim_daily_login_xp").then(({ data }) => {
            if (data?.granted) {
                if (profile) profile.xp = data.xp;
                paintTotals();
            }
        }).catch(() => {});
        // supabase.rpc() returns a PostgREST builder — thenable, but no .catch.
        Promise.resolve(supabase.rpc("finalize_writing_xp_sweep")).catch(() => {});
    }

    void loadWorkspaceProfile(supabase, session).then((next) => {
        profile = next;
        initWorkspaceShell({
            lead: "Writing ",
            accent: "Studio",
            subtitle: "Open a book and keep writing.",
            name: profile.name,
            imageUrl: profile.imageUrl,
        });
        paintTotals();
    });
    let bookLoadTurn=0;
    let localBookChanges=0;
    async function refreshBooks(){
        const turn=++bookLoadTurn, changes=localBookChanges;
        const next=await api.listBooks();
        if(turn!==bookLoadTurn||changes!==localBookChanges)return;
        books=next;
        booksLoaded=true;
        paintShelf();
        if(session.mode!=="cloud"||!isProbablyOnline())return;
        const { markBooksWithLiveListings } = await import("/core/publishing/post-work.js?v=8");
        const marked=await markBooksWithLiveListings(supabase,next);
        if(turn!==bookLoadTurn)return;
        const flags=new Set(marked.filter(row=>row._hasLibraryRow).map(row=>String(row.id)));
        // Enrich the current records, never replace newer edits with the old snapshot.
        books=books.map(row=>flags.has(String(row.id))&&!row._hasLibraryRow?{...row,_hasLibraryRow:true}:row);
    }
    void refreshBooks().catch(()=>{});
    void refreshEditShelf();
    window.addEventListener("pageshow", event => { if (event.persisted) void refreshEditShelf(); });
    window.addEventListener("focus", refreshEditShelf);
    onReconnect(async () => {
        if (session.mode !== "cloud") return;
        if (api.hasPending?.() && status) status.textContent = "Uploading…";
        creatorLookupKey = "";
        await api.syncPending();
        try {
            await refreshBooks();
        } catch {
            /* keep cache */
        }
        paintShelf();
    });
    if (session.mode === "cloud" && isProbablyOnline()) {
        void api.syncPending();
    }

    const reminders = mountStudioBookReminders({client:supabase,session});
    if(reminders) mountBookReminderPopup({service:createNotificationService(supabase)});
    let menuLoading;
    const getBookMenu = () => menuLoading ||= import("./book-menu.js?v=8").then(({bindBookMenu}) => bindBookMenu({
        onReminders: book => reminders?.open(book),
        getBooks: () => books,
        setBooks(next) { localBookChanges++; books = next; },
        paintShelf,
        api,
        supabase,
        session,
        status,
    })).catch(error => { menuLoading = null; throw error; });

    let importerLoading;
    const getImporter = () => importerLoading ||= import("./manuscript-import.js").then(({bindManuscriptImport}) => bindManuscriptImport({
        api,
        onCreated(created) {
            window.location.href = `/editor?book=${encodeURIComponent(created.id)}`;
        },
        returnFocus: () => document.getElementById("importBookCard"),
    })).catch(error => { importerLoading = null; throw error; });
    const openImport = async file => {
        if (status) status.textContent = "Opening import tools…";
        try {
            const importer = await getImporter();
            paintStudioStatus();
            importer.open(file);
        } catch (error) {
            if (status) status.textContent = error.message || "Could not open the importer. Try Upload book again.";
        }
    };
    let dragDepth = 0;
    const hasFiles = event => [...(event.dataTransfer?.types || [])].includes("Files");
    document.body.addEventListener("dragenter", event => { if (hasFiles(event)) { event.preventDefault(); dragDepth++; document.body.classList.add("is-file-drag"); } });
    document.body.addEventListener("dragover", event => { if (hasFiles(event)) { event.preventDefault(); event.dataTransfer.dropEffect = "copy"; } });
    document.body.addEventListener("dragleave", () => { if (!(dragDepth = Math.max(0, dragDepth - 1))) document.body.classList.remove("is-file-drag"); });
    document.body.addEventListener("drop", event => {
        if (!hasFiles(event)) return;
        event.preventDefault(); dragDepth = 0; document.body.classList.remove("is-file-drag");
        const file = event.dataTransfer.files?.[0]; if (file) void openImport(file);
    });
    const audioApi = createAudiobooksApi(session.mode === "cloud" ? supabase : null, session.mode === "cloud" ? session.user.id : "");
    const scriptApi = createScreenplaysApi(session.mode === "cloud" ? supabase : null, session.user.id);
    tutorial = mountStudioTutorial({
        userId: session.user.id,
        hasBooks: () => splitBooks().owned.length + audioBooks.length + scripts.length > 0,
        isReady: () => booksLoaded,
        onStart: () => publishingTutorial?.pause(),
    });
    publishingTutorial = mountStudioPublishingTutorial({
        userId: session.user.id,
        onStart: () => tutorial.pause(),
        onWriting: () => tutorial.start(),
    });
    const formatChoice = mountBookFormatChoice({
        session, getBooks: () => books,
        async createWritten() {
            const created = await api.insertBook(createEmptyBook());
            tutorial.created(created.id);
            return created;
        },
        onOpen: (dialog, entry) => tutorial.showFormat(dialog, entry),
        importWritten: () => openImport(),
        createAudio: details => audioApi.save(null, details),
        createScript: details => scriptApi.create(details),
    });
    let audioRefresh=null,scriptRefresh=null;
    async function refreshAudiobooks() {
        if(session.mode!=="cloud"||audioRefresh)return;
        audioRefresh=true;
        try {
        try { audioBooks = await audioApi.list(); audioLoadError = ""; }
        catch (error) { audioLoadError = error.message || "Could not load audiobooks."; }
        paintProjects();
        } finally { audioRefresh=null; }
    }
    async function refreshScripts() {
        if(scriptRefresh)return;
        scriptRefresh=true;
        try {
            try { scripts = await scriptApi.list(); } catch { scripts = scriptApi.cached(); }
            paintProjects();
        } finally { scriptRefresh=null; }
    }
    void refreshScripts();
    window.addEventListener("focus", () => void refreshScripts());
    void refreshAudiobooks();
    window.addEventListener("focus", () => void refreshAudiobooks());

    shell?.addEventListener("click", async (event) => {
        const gear = event.target.closest("[data-book-gear]");
        if (gear) {
            event.preventDefault();
            event.stopPropagation();
            if (status) status.textContent = "Opening book options…";
            try { (await getBookMenu()).openFromGear(gear); paintStudioStatus(); }
            catch (error) { if (status) status.textContent = error.message || "Could not open book options. Try again."; }
            return;
        }
        if (event.target.closest("#importBookCard")) {
            formatChoice.open("upload", document.getElementById("importBookCard"));
            return;
        }
        const card = event.target.closest("#newBookCard");
        if (!card || card.disabled) return;
        formatChoice.open("new", card);
    });
}

boot().catch((err) => {
    console.error(err);
    const loading = document.getElementById("loadingPanel");
    if (loading) {
        loading.classList.remove("hidden");
        loading.textContent = "Couldn't load Studio. Try reloading.";
    }
});


