import { mountBookHiatus } from "./hiatus.js";
import {mountReporting} from "./report-book.js?v=2";
import { renderContentWarnings } from "/site-appearance/components/content-warnings.js";
import { authorProfileUrl } from "/core/library/author-links.js";
import { authorNameHtml } from "/site-appearance/js-runtime/author-link.js";
import { openReadingState } from "/core/library/reading-state.js";
import { supabase } from "@alysum/authentication/client.js";
import { resolveStudioSession } from "@alysum/desktop/studio-session.js";
import { loadWorkspaceProfile, peekWorkspaceProfile } from "@alysum/account/workspace-profile.js";
import { fetchPublishedWork } from "@alysum/library/work.js?v=7";
import { cropFrameStyle, coverCropForImage, isFullCoverCrop, peekCoverSrc } from "@alysum/publishing/cover-upload.js?v=10";
import { genreLabel } from "@alysum/publishing/genres.js?v=4";
import { applyVisitListingLook, applyVisitSiteAccent, applyVisitTitleColor, applyVisitWelcomeChrome } from "@alysum/site-appearance/js-runtime/visit-page-look.js?v=11";
import { initWorkspaceShell } from "/js/studio/shell.js?v=13";

import { mountBookSubscription } from "./subscription.js";

let readingState = null;
const WELCOME = {
    lead: "The ",
    accent: "Library",
    subtitle: "A reading room, catalogued with care",
};

function initBookWelcome(session) {
    initWorkspaceShell(WELCOME);
    if (!session || session.mode === "none") return;
    const profile = peekWorkspaceProfile(session);
    initWorkspaceShell({ ...WELCOME, name: profile.name, imageUrl: profile.imageUrl });
    void loadWorkspaceProfile(supabase, session).then((next) => {
        initWorkspaceShell({ ...WELCOME, name: next.name, imageUrl: next.imageUrl });
    });
}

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

function readProgress(id) {
    return readingState?.read('read-position')[id] || null;
}

function readHref(id, chapterId) {
    const url = `/read?id=${encodeURIComponent(id)}`;
    return chapterId ? `${url}&chapter=${encodeURIComponent(chapterId)}` : url;
}

function publishHref(id) {
    return `/publish?book=${encodeURIComponent(id)}`;
}

function isOwner(work, session) {
    const uid = session?.user?.id;
    return Boolean(uid && work.ownerUserId && uid === work.ownerUserId);
}

function coverHtml(url, crop) {
    const src = peekCoverSrc(url);
    if (!src) return "";
    const style = crop && !isFullCoverCrop(crop) ? cropFrameStyle(crop) : "";
    const attr = style ? ` style="${style}"` : "";
    return `<img src="${escapeHtml(src)}" alt="" decoding="async"${attr} />`;
}

function showEmpty() {
    document.getElementById("bookPage").hidden = true;
    document.getElementById("bookEmpty").hidden = false;
}

function paintGenres(work, owner) {
    const genres = work.genres || [];
    const el = document.getElementById("bookGenres");
    const label = document.getElementById("genresLabel");
    const chips = genres.map((key) => `<span class="book-tag">${escapeHtml(genreLabel(key))}</span>`);
    if (owner) chips.push(`<a class="book-tag add" href="${publishHref(work.id)}">+ Add genre</a>`);
    el.innerHTML = chips.join("");
    el.hidden = !chips.length;
    label.hidden = !chips.length;
}

function paintTags(work, owner) {
    const tags = [
        ...(work.workType === 'fanfiction' ? [
            'Fan fiction',
            ...(work.fandoms || []).map(value => `Fandom: ${value}`),
            ...(work.characters || []).map(value => `Character: ${value}`),
            ...(work.relationships || []).map(value => `Relationship: ${value}`),
        ] : []),
        ...(work.tags || []),
    ];
    const el = document.getElementById("bookTags");
    const label = document.getElementById("tagsLabel");
    const chips = tags.map((tag) => `<span class="book-tag">${escapeHtml(tag)}</span>`);
    if (owner) chips.push(`<a class="book-tag add" href="${publishHref(work.id)}">+ Add tag</a>`);
    el.innerHTML = chips.join("");
    el.hidden = !chips.length;
    label.hidden = !chips.length;
}

function paintWarns(work,owner) {
    const el=document.getElementById("bookWarns"),label=document.getElementById("warnsLabel");
    renderContentWarnings(el,work.warningMeta,{legacy:work.warnings||[],chapters:work.chapters||[]});
    label.hidden=el.hidden&&!owner;
    if(owner){el.hidden=false;const add=document.createElement("a");add.className="book-warn add";add.href=publishHref(work.id);add.textContent="Edit content warnings";el.append(add);}
}

function paintChapters(work, owner, saved) {
    const chapters = work.chapters || [];
    const currentId = saved?.chapterId || "";
    const currentIx = chapters.findIndex((chapter) => chapter.id === currentId);
    document.getElementById("chapterCount").textContent =
        `${chapters.length} chapter${chapters.length === 1 ? "" : "s"}`;
    const hint = document.getElementById("tocHint");
    hint.hidden = !owner;
    const list = document.getElementById("chapterList");
    if (!chapters.length) {
        list.innerHTML = `<p class="book-reviews-empty">No chapters posted yet.</p>`;
        return;
    }
    if (owner) {
        list.innerHTML = chapters.map((chapter, index) => `
            <div class="book-toc-row">
                <span class="book-drag" aria-hidden="true">⠿</span>
                <div class="book-toc-main">
                    <span class="book-ch-name">${escapeHtml(chapter.title)}</span>
                    <span class="book-ch-sub">Chapter ${index + 1}${chapter.locked ? " · Locked" : ""}</span>
                </div>
                <div class="book-toc-actions">
                    <a class="book-preview-btn" href="${readHref(work.id, chapter.id)}">Preview</a>
                    <a class="book-toc-rm" href="${publishHref(work.id)}" title="Manage listing">✕</a>
                </div>
            </div>`).join("");
        return;
    }
    list.innerHTML = chapters.map((chapter, index) => {
        const read = currentIx >= 0 && index < currentIx;
        const current = chapter.id === currentId;
        const state = current ? "current" : read ? "read" : "";
        const mark = chapter.locked ? "🔒" : current ? String(index + 1) : read ? "✓" : String(index + 1);
        const sub = chapter.locked ? `Chapter ${index + 1} · Locked` : current ? `Chapter ${index + 1} · reading now` : `Chapter ${index + 1}`;
        return `
            <a class="book-ch-row${current ? " current" : ""}" href="${readHref(work.id, chapter.id)}">
                <span class="book-ch-status ${state}">${mark}</span>
                <span class="book-ch-info">
                    <span class="book-ch-title">${escapeHtml(chapter.title)}</span>
                    <span class="book-ch-sub">${escapeHtml(sub)}</span>
                </span>
                <span class="book-ch-chevron" aria-hidden="true">›</span>
            </a>`;
    }).join("");
}

async function boot() {
    const initial=await resolveStudioSession(supabase);
    const opened=await openReadingState(supabase,{local:initial.mode==='local',onAccountChange(){
        document.getElementById('bookPage').hidden=true;window.location.reload();
    }});
    readingState=opened.state;const session=opened.session;
    window.addEventListener('pageshow',event=>{if(event.persisted)window.location.reload();});
    window.addEventListener('pagehide',()=>{document.body.hidden=true;});
    initBookWelcome(session);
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
    if (!work) {
        showEmpty();
        return;
    }
    const owner = isOwner(work, session);
    mountReporting({client:supabase,work});
    void mountBookSubscription({client:supabase, work, session, isActive:() => readingState.active});
    const saved = readProgress(work.id);
    const chapters = work.chapters || [];
    const current = chapters.find((chapter) => chapter.id === saved?.chapterId) || chapters[0];

    document.title = `${work.title || "Untitled"} — Alysum`;
    const bookPage = document.getElementById("bookPage");
    applyVisitListingLook(bookPage, document.getElementById("bookCard") || bookPage, work);
    bookPage.hidden = false;
    document.getElementById("bookTitle").textContent = work.title || "Untitled";
    applyVisitTitleColor(document.getElementById("bookTitle"), work);
    applyVisitSiteAccent(document.getElementById("bookCard"), work);
    applyVisitWelcomeChrome(document.querySelector(".wd-welcome-bar"), work);
    applyVisitTitleColor(document.getElementById("welcomeTitle"), work);
    document.getElementById("bookAuthor").innerHTML = authorNameHtml({url:authorProfileUrl({userId:work.ownerUserId,anonymous:work.isAnonymous}),label:work.author || "Unknown"});
    document.getElementById("bookMeta").textContent =
        `${chapters.length} chapter${chapters.length === 1 ? "" : "s"} published`;

    const hero = document.getElementById("bookHero");
    const cover = document.getElementById("bookCover");
    const wide = Boolean(work.coverWideEnabled && peekCoverSrc(work.coverUrl));
    hero.classList.toggle("is-wide", wide);
    hero.querySelector(".book-hero-art")?.remove();
    if (wide) {
        cover.hidden = true;
        cover.innerHTML = "";
        const img = coverHtml(work.coverUrl, work.coverWide);
        hero.insertAdjacentHTML("afterbegin", `<div class="book-hero-art">${img}</div>`);
    } else {
        const img = coverHtml(work.coverUrl, work.coverCrop);
        cover.hidden = !img;
        cover.innerHTML = img;
        cover.classList.toggle("has-img", Boolean(img));
        cover.classList.remove("is-square");
        const pic = cover.querySelector("img");
        function applyFrame() {
            const w = pic?.naturalWidth || 0;
            const h = pic?.naturalHeight || 0;
            const next = coverCropForImage(work.coverCrop, w, h);
            if (w > h) {
                cover.classList.remove("is-full-cover");
                if (pic) pic.setAttribute("style", cropFrameStyle(next));
            } else {
                cover.classList.toggle("is-full-cover", Boolean(pic));
                pic?.removeAttribute("style");
            }
        }
        if (pic?.complete && pic.naturalWidth) applyFrame();
        else pic?.addEventListener("load", applyFrame, { once: true });
    }

    const pub = publishHref(work.id);
    ["editTitle", "editSynopsis", "addChapter"].forEach((nid) => {
        const el = document.getElementById(nid);
        if (!el) return;
        el.hidden = !owner;
        el.href = pub;
    });

    const passLink=document.createElement('a');passLink.className='book-subscribe';passLink.textContent='Purchase passes / redeem code';passLink.href='/purchase-passes?view=reader&book='+encodeURIComponent(work.id);if(work.workType!=='fanfiction'&&(!work.mediaFormat||work.mediaFormat==='novel'))document.getElementById('bookTitle').after(passLink);
    paintGenres(work, owner);
    paintTags(work, owner);
    paintWarns(work, owner);

    const synopsis = document.getElementById("bookSynopsis");
    const text = String(work.summary || "").trim() || "No synopsis yet.";
    synopsis.textContent = text;
    const more = document.getElementById("synopsisMore");
    const fade = document.getElementById("synopsisFade");
    requestAnimationFrame(() => {
        const overflow = synopsis.scrollHeight > 120;
        more.hidden = !overflow;
        fade.hidden = !overflow;
    });
    more.addEventListener("click", () => {
        const open = synopsis.classList.toggle("clipped");
        more.textContent = open ? "Show more" : "Show less";
        fade.hidden = !open;
    });

    if(work.editionFormat==='epub') {
        const button=document.createElement('button'),note=document.createElement('p');
        button.type='button';button.className='book-cta';button.textContent='Download EPUB';note.setAttribute('role','status');
        document.getElementById('bookPurchaseBlock').after(button,note);
        button.addEventListener('click',async()=>{
            button.disabled=true;note.textContent='Checking whole-book access…';
            try{const {authorAccessRequest}=await import('/core/publishing/author-access-client.js');let result;try{result=await authorAccessRequest(supabase,'epub-download',{query:{book:work.id}});}catch(earlierError){const {purchasePassRequest}=await import('/core/purchase-access/client.js');const passes=(await purchasePassRequest(owner?'author-passes':'my-passes')).passes;const pass=passes.find(p=>p.bookId===work.id&&p.mode==='book');if(!pass)throw earlierError;result=await purchasePassRequest('epub-download',{query:{pass:pass.id}});}const link=document.createElement('a');link.href=result.url;link.download=result.fileName;link.rel='noopener noreferrer';link.referrerPolicy='no-referrer';document.body.append(link);link.click();link.remove();note.textContent='Your EPUB download is ready.';}
            catch(error){note.textContent=error.message;}
            finally{button.disabled=false;}
        });
        if(owner)for(const id of ['editTitle','editSynopsis','addChapter']){const link=document.getElementById(id);if(link)link.href=`/applications/studio/pages/epub-publish.html?book=${encodeURIComponent(work.id)}`;}
    }

    const notesText = String(work.notesAfter || "").trim();
    const notesBlock = document.getElementById("bookNotesBlock");
    const notesEl = document.getElementById("bookNotes");
    if (notesBlock && notesEl) {
        if (notesText) {
            notesBlock.hidden = false;
            notesEl.textContent = notesText;
        } else {
            notesBlock.hidden = true;
            notesEl.textContent = "";
        }
    }

    const cta = document.getElementById("readCta");
    const cap = document.getElementById("readCaption");
    if (!chapters.length) {
        cta.hidden = true;
        cap.hidden = true;
    } else if (saved?.chapterId && current) {
        cta.textContent = `Continue reading — ${current.title} ›`;
        cta.href = readHref(work.id, current.id);
        const pct = Math.round(Number(saved.progress) || 0);
        cap.hidden = !pct;
        cap.textContent = pct ? `${pct}% through this book` : "";
    } else {
        cta.textContent = "Start reading ›";
        cta.href = readHref(work.id, chapters[0].id);
        cap.hidden = true;
    }

    if (session.mode !== "local") void mountBookHiatus({ client: supabase, work, isActive: () => readingState.active });

    paintChapters(work, owner, saved);

    const score = Number(work.ratingScore) || 0;
    const scoreEl = document.getElementById("reviewScore");
    if (score) {
        scoreEl.hidden = false;
        scoreEl.textContent = score.toFixed(1);
    }
}

boot();
