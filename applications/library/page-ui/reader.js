import { renderContentWarnings } from "/site-appearance/components/content-warnings.js";
import { mountReporting } from "./report-book.js?v=2";
import { openReadingState } from "/core/library/reading-state.js";
import { supabase } from "@alysum/authentication/client.js";
import { resolveStudioSession } from "@alysum/desktop/studio-session.js";
import { fetchPublishedWork } from "@alysum/library/work.js?v=7";
import { countWordsInHtml } from "@alysum/writing-engine/word-count.js";
import { mountReaderThemes } from "./reader-theme.js?v=6";
import { mountReaderEnd } from "./reader-end.js?v=8";

let readingState = null;
const PREF_KEY = "alysum:reader:prefs";
const SIZE_MIN = 80;
const SIZE_MAX = 140;
const SIZE_STEP = 10;
const FACES = ["serif", "sans", "dyslexic"];
const SPACES = ["compact", "comfortable", "relaxed"];

function escapeHtml(str) {
    return String(str ?? "")
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;");
}

function bookIdFromUrl() {
    return new URLSearchParams(window.location.search).get("id") || "";
}

function chapterFromUrl() {
    return new URLSearchParams(window.location.search).get("chapter") || "";
}

function readJson(key, fallback) {
    try {
        const raw = JSON.parse(localStorage.getItem(key) || "{}");
        return raw && typeof raw === "object" ? raw : fallback;
    } catch {
        return fallback;
    }
}

function writeJson(key, value) {
    try {
        localStorage.setItem(key, JSON.stringify(value));
    } catch {
        /* ignore quota */
    }
}

function readPrefs() {
    const raw = readJson(PREF_KEY, {});
    const size = Number(raw.size);
    return {
        size: Number.isFinite(size) ? Math.min(SIZE_MAX, Math.max(SIZE_MIN, size)) : 100,
        face: FACES.includes(raw.face) ? raw.face : "serif",
        spacing: SPACES.includes(raw.spacing) ? raw.spacing : "comfortable",
    };
}

function chapterHtml(content) {
    const raw = String(content || "").trim();
    if (!raw) return "<p>(This chapter has no text yet.)</p>";
    if (/<[a-z][\s\S]*>/i.test(raw)) return raw;
    return raw.split(/\n{2,}/).map((part) => `<p>${escapeHtml(part).replace(/\n/g, "<br>")}</p>`).join("");
}

function applyAuthorIndents(root) {
    if (!root) return;
    const paras = [...root.querySelectorAll(":scope > p")];
    const hasFlush = paras.some((p) => p.classList.contains("alysum-flush"));
    const hasIndent = paras.some((p) => p.classList.contains("alysum-indent"));
    root.classList.toggle("is-auto-indent", hasIndent || !hasFlush);
}

function formatWords(n) {
    return `${Number(n || 0).toLocaleString()} word${n === 1 ? "" : "s"}`;
}

function minutesFor(words) {
    return Math.max(words ? 1 : 0, Math.round(Number(words || 0) / 200));
}

function applyPrefs(prefs) {
    const root = document.documentElement;
    root.dataset.readerFace = prefs.face;
    root.dataset.readerSpace = prefs.spacing;
    root.style.setProperty("--reader-size", `${(19 * prefs.size) / 100}px`);
    document.getElementById("sizeLabel").textContent = `${prefs.size}%`;
    document.querySelectorAll("[data-face]").forEach((el) => {
        el.classList.toggle("is-on", el.dataset.face === prefs.face);
    });
    document.querySelectorAll("[data-space]").forEach((el) => {
        el.classList.toggle("is-on", el.dataset.space === prefs.spacing);
    });
}

function setDrawer(open) {
    document.getElementById("settingsDrawer").hidden = !open;
    document.getElementById("settingsScrim").hidden = !open;
    document.getElementById("settingsBtn").classList.toggle("is-on", open);
    document.getElementById("settingsBtn").setAttribute("aria-expanded", open ? "true" : "false");
}

function setPicker(open) {
    document.getElementById("chapterPicker").hidden = !open;
    document.getElementById("pickerBtn").setAttribute("aria-expanded", open ? "true" : "false");
}

function isBookmarked(id) {
    const map = readingState?.read('bookmarks') || {};
    return Boolean(map[id]);
}

function toggleBookmark(id) {
    const map = readingState?.read('bookmarks') || {};
    if (map[id]) delete map[id];
    else map[id] = true;
    readingState?.write('bookmarks', map);
    return Boolean(map[id]);
}

function paintBookmark(on) {
    const btn = document.getElementById("bookmarkBtn");
    btn.classList.toggle("is-on", on);
    btn.setAttribute("aria-pressed", on ? "true" : "false");
}

function scrollRatio(el) {
    const max = el.scrollHeight - el.clientHeight;
    if (max <= 24) return 1;
    return Math.min(1, Math.max(0, el.scrollTop / max));
}

function readFinished(bookId) {
    const map = readingState?.read('finished-chapters') || {};
    const row = map[bookId];
    return row && typeof row === "object" ? { ...row } : {};
}

function writeFinished(bookId, done) {
    const map = readingState?.read('finished-chapters') || {};
    map[bookId] = done;
    readingState?.write('finished-chapters', map);
}

function showEmpty(id) {
    document.getElementById("readerRoot").hidden = true;
    document.getElementById("readerEmpty").hidden = false;
    const back = document.getElementById("emptyBack");
    if (back && id) back.href = `/book?id=${encodeURIComponent(id)}`;
}

async function confirmBookRating(work, scope) {
    const rating = String(work.rating || '').trim().toLowerCase();
    if (!['mature', 'explicit'].includes(rating)) return true;
    const key = 'alysum:rating-accepted:' + JSON.stringify([scope || 'guest', work.id]);
    try { if (localStorage.getItem(key) === 'yes') return true; } catch { /* Storage is optional. */ }

    const dialog = document.getElementById('ratingNotice');
    const label = rating === 'explicit' ? 'Explicit' : 'Mature';
    document.getElementById('ratingDetails').textContent =
        `“${work.title || 'Untitled'}” is rated ${label}. This book may contain adult themes, including sexual content, violence, or other material some readers may find distressing. You can review the author’s content warnings on the book page before deciding.`;
    const closed = new Promise(resolve => dialog.addEventListener('close', resolve, {once:true}));
    dialog.showModal();
    await closed;
    if (dialog.returnValue !== 'continue') {
        location.replace('/book?id=' + encodeURIComponent(work.id));
        return false;
    }
    try { localStorage.setItem(key, 'yes'); } catch { /* Continue for this visit. */ }
    return true;
}

async function boot() {
    const prefs = readPrefs();
    applyPrefs(prefs);

    const initial=await resolveStudioSession(supabase);
    const opened=await openReadingState(supabase,{local:initial.mode==='local',onAccountChange(){
        document.getElementById('readerRoot').hidden=true;window.location.reload();
    }});
    readingState=opened.state;const session=opened.session;
    document.addEventListener('visibilitychange',()=>{void opened.flush().catch(()=>{});});
    window.addEventListener('online',()=>{void opened.flush().catch(()=>{});});
    window.addEventListener('pagehide',()=>{void opened.flush().catch(()=>{});});
    window.addEventListener('pageshow',event=>{if(event.persisted)window.location.reload();});
    window.addEventListener('pagehide',()=>{document.body.hidden=true;});
    const id = bookIdFromUrl();
    let work;
    try {work=id?await fetchPublishedWork(supabase,id):null;}
    catch(error){
        if(!readingState.active)return;
        const notice=document.createElement('section');
        notice.setAttribute('role','alert');notice.style.cssText='padding:24px;text-align:center';
        notice.textContent=error.message||'Reading temporarily unavailable.';
        const retry=document.createElement('button');retry.type='button';retry.textContent='Retry';retry.addEventListener('click',()=>location.reload());
        notice.append(document.createElement('br'),retry);document.body.append(notice);return;
    }
    if(!readingState.active)return;
    if (!work || !work.chapters?.length) {
        showEmpty(id);
        return;
    }

    if (!await confirmBookRating(work, readingState.scope) || !readingState.active) return;

    document.title = `${work.title || "Untitled"} — Alysum`;
    document.getElementById("bookTitle").textContent = work.title || "Untitled";
    document.getElementById("readerRoot").hidden = false;
    mountReporting({client:supabase,work,noticeHost:document.getElementById('readerAiNotice')});
    const back = document.getElementById("readerBack");
    if (back) back.href = `/book?id=${encodeURIComponent(work.id)}`;
    paintBookmark(isBookmarked(work.id));
    const bookmarkButton=document.getElementById('bookmarkBtn');bookmarkButton.disabled=!readingState.persistent;
    if(!readingState.persistent)bookmarkButton.title='Sign in to save bookmarks';
    mountReaderThemes(document.getElementById("themeSwatches"), work);

    const progressMap = readingState.read('read-position');
    const saved = progressMap[work.id] || {};
    const fromUrl = chapterFromUrl();
    let index = work.chapters.findIndex((chapter) => chapter.id === fromUrl);
    if (index < 0) index = work.chapters.findIndex((chapter) => chapter.id === saved.chapterId);
    if (index < 0) index = 0;
    const finished = readFinished(work.id);

    const scrollEl = document.getElementById("readerScroll");
    const pager = document.querySelector(".reader-pager");
    const DONE = 0.97;

    function markFinished() {
        const id = work.chapters[index]?.id;
        if (!readingState.active || !id || work.chapters[index]?.locked || finished[id]) return;
        finished[id] = true;
        writeFinished(work.id, finished);
    }

    function atEnd() {
        if (scrollRatio(scrollEl) >= DONE) return true;
        if (!pager) return false;
        const root = scrollEl.getBoundingClientRect();
        const box = pager.getBoundingClientRect();
        return box.top < root.bottom - 8;
    }

    function canOpen(i) {
        if (i <= index) return true;
        for (let k = index; k < i; k += 1) {
            if (!work.chapters[k].locked && !finished[work.chapters[k].id]) return false;
        }
        return true;
    }

    function syncLocks() {
        const last = index >= work.chapters.length - 1;
        const unlocked = last || work.chapters[index]?.locked || Boolean(finished[work.chapters[index]?.id]) || atEnd();
        if (unlocked && !last) markFinished();
        document.getElementById("nextBtn").disabled = last || !unlocked;
        document.querySelectorAll("#chapterPicker [data-index]").forEach((btn) => {
            const i = Number(btn.dataset.index);
            btn.disabled = !canOpen(i);
        });
    }

    function persist(ratio) {
        if(!readingState.active)return;
        const total = work.chapters.length;
        const progress = Math.round(((index + ratio) / total) * 100);
        progressMap[work.id] = {
            progress,
            chapterId: work.chapters[index].id,
            updated: Date.now(),
        };
        readingState.update('read-position',work.id,progressMap[work.id]);
        document.getElementById("progressPct").textContent = `${progress}%`;
        document.getElementById("progressFill").style.width = `${progress}%`;
        const url = new URL(window.location.href);
        url.searchParams.set("id", work.id);
        url.searchParams.set("chapter", work.chapters[index].id);
        history.replaceState(null, "", `${url.pathname}${url.search}`);
        if (atEnd()) {
            markFinished();
            syncLocks();
        }
    }

    function render() {
        const chapter = work.chapters[index];
        const words = chapter.wordCount || countWordsInHtml(chapter.content);
        document.getElementById("chapterTitle").textContent = chapter.title;
        document.getElementById("chapterMeta").textContent =
            chapter.locked ? "Protected chapter" : `${minutesFor(words)} min · ${formatWords(words)}`;
        const body = document.getElementById("chapterBody");
        let warningMount=document.getElementById("readerContentWarnings");
        if(!warningMount){warningMount=document.createElement("div");warningMount.id="readerContentWarnings";body.before(warningMount);}
        renderContentWarnings(warningMount,work.warningMeta,{legacy:work.warnings||[],chapters:work.chapters||[],chapterId:chapter.id,collapsible:true});
        body.replaceChildren();
        if (chapter.locked) {
            const heading=document.createElement('h2');heading.textContent='This chapter is locked';
            const note=document.createElement('p');note.textContent='Earlier purchases still unlock this chapter. For new purchases, use the author’s Purchase Passes.';
            body.append(heading,note);
            const passes=document.createElement('a');passes.href='/purchase-passes?view=reader&book='+encodeURIComponent(work.id);passes.textContent='Purchase Passes / redeem code';passes.className='reader-step';body.append(passes);
            const status=document.createElement('p');status.textContent=session?.user ? 'Already bought it? Check access below. Sale confirmations may take a moment.' : 'Sign in to the Alysum account used for your earlier purchase.';body.append(status);
            if (!session?.user) { const login=document.createElement('a');login.href=`/login.html?next=${encodeURIComponent(window.location.pathname+window.location.search)}`;login.textContent='Sign in to Alysum';body.append(login); }
            const refresh=document.createElement('button');refresh.type='button';refresh.className='reader-step';refresh.textContent='Check my access';
            refresh.addEventListener('click',async()=>{
                refresh.disabled=true;status.textContent='Checking your access…';
                try {
                    const next=await fetchPublishedWork(supabase,work.id);
                    const updated=next?.chapters?.find(ch=>ch.id===chapter.id);
                    if(updated && !updated.locked) {work.chapters=next.chapters;render();}
                    else status.textContent='No earlier purchase or redeemed pass was found for this account. Check your account or redeem your code in Purchase Passes.';
                } catch {status.textContent='Could not check access. Try again.';}
                finally {refresh.disabled=false;}
            });body.append(document.createElement('br'),refresh);
        } else if (chapter.privateText) {
            for (const paragraph of String(chapter.content).split(/\n{2,}/)) {const p=document.createElement('p');p.textContent=paragraph;body.append(p);}
        } else body.innerHTML = chapterHtml(chapter.content);
        applyAuthorIndents(body);
        document.getElementById("pickerLabel").textContent =
            `Chapter ${index + 1} of ${work.chapters.length}`;
        document.getElementById("prevBtn").disabled = index <= 0;
        document.getElementById("nextBtn").disabled =
            index >= work.chapters.length - 1 || !finished[chapter.id];
        document.getElementById("chapterPicker").innerHTML = work.chapters.map((item, i) =>
            `<button type="button" role="option" data-index="${i}" class="${i === index ? "is-on" : ""}">${item.locked ? "🔒 " : ""}${escapeHtml(item.title)}</button>`
        ).join("");
        scrollEl.scrollTop = 0;
        persist(0);
        setPicker(false);
        document.getElementById("readerEnd").hidden=Boolean(chapter.locked);
        if (!chapter.locked) mountReaderEnd({
            work,
            chapterId: chapter.id,
            targetCommentId: chapter.id === fromUrl ? new URLSearchParams(location.search).get("comment") || "" : "",
            supabase,
            session,
            onLayout() {
                if (atEnd()) markFinished();
                syncLocks();
            },
        });
    }

    document.getElementById("prevBtn").addEventListener("click", () => {
        if (index > 0) { index -= 1; render(); }
    });
    document.getElementById("nextBtn").addEventListener("click", () => {
        if (document.getElementById("nextBtn").disabled) return;
        if (index < work.chapters.length - 1) { index += 1; render(); }
    });
    document.getElementById("pickerBtn").addEventListener("click", (event) => {
        event.stopPropagation();
        setPicker(document.getElementById("chapterPicker").hidden);
    });
    document.getElementById("chapterPicker").addEventListener("click", (event) => {
        const btn = event.target.closest("[data-index]");
        if (!btn || btn.disabled) return;
        index = Number(btn.dataset.index) || 0;
        render();
    });
    document.getElementById("bookmarkBtn").addEventListener("click", () => {
        paintBookmark(toggleBookmark(work.id));
    });
    document.getElementById("settingsBtn").addEventListener("click", () => {
        setDrawer(document.getElementById("settingsDrawer").hidden);
    });
    document.getElementById("settingsClose").addEventListener("click", () => setDrawer(false));
    document.getElementById("settingsScrim").addEventListener("click", () => setDrawer(false));
    document.getElementById("sizeDown").addEventListener("click", () => {
        prefs.size = Math.max(SIZE_MIN, prefs.size - SIZE_STEP);
        writeJson(PREF_KEY, prefs);
        applyPrefs(prefs);
    });
    document.getElementById("sizeUp").addEventListener("click", () => {
        prefs.size = Math.min(SIZE_MAX, prefs.size + SIZE_STEP);
        writeJson(PREF_KEY, prefs);
        applyPrefs(prefs);
    });
    document.getElementById("facePills").addEventListener("click", (event) => {
        const face = event.target.closest("[data-face]")?.dataset.face;
        if (!FACES.includes(face)) return;
        prefs.face = face;
        writeJson(PREF_KEY, prefs);
        applyPrefs(prefs);
    });
    document.getElementById("spaceSegs").addEventListener("click", (event) => {
        const spacing = event.target.closest("[data-space]")?.dataset.space;
        if (!SPACES.includes(spacing)) return;
        prefs.spacing = spacing;
        writeJson(PREF_KEY, prefs);
        applyPrefs(prefs);
    });
    if (pager && "IntersectionObserver" in window) {
        const endWatch = new IntersectionObserver((entries) => {
            if (!entries.some((entry) => entry.isIntersecting)) return;
            markFinished();
            syncLocks();
        }, { root: scrollEl, threshold: 0.05 });
        endWatch.observe(pager);
    }
    scrollEl.addEventListener("scroll", () => persist(scrollRatio(scrollEl)), { passive: true });
    document.addEventListener("click", (event) => {
        const picker = document.getElementById("chapterPicker");
        if (picker.hidden) return;
        if (picker.contains(event.target) || event.target.closest("#pickerBtn")) return;
        setPicker(false);
    });
    document.addEventListener("keydown", (event) => {
        if (event.key === "Escape") {
            setDrawer(false);
            setPicker(false);
        }
    });
    render();
}

boot();
