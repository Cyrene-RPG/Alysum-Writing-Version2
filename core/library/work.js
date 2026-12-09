import { isDesktopLocalHost } from "../desktop/app.js";
import {readPurchasePassBook} from '../purchase-access/reading.js';
import { authorAccessRequest } from "../publishing/author-access-client.js";
import { normalizePurchaseUrl } from "../publishing/publish-meta.js";
/**
 * Full published work for the book reader (listing + ordered chapter text).
 */
import { normalizePublishedBookPreview } from "./author-profile.js?v=6";
import { readLocalLibraryListings } from "../publishing/post-work.js";
import { chapterMeetsPublishLength, publishWordCount } from "../publishing/chapter-length.js";
import { countWordsInHtml } from "../writing-engine/word-count.js";

function libraryRowData(row) {
    const data = row?.data && typeof row.data === "object" && !Array.isArray(row.data) ? row.data : {};
    return Object.keys(data).length ? data : row && typeof row === "object" ? row : {};
}

function normalizeChapter(chapter, index) {
    const id = String(chapter?.id || "").trim() || `ch-${index + 1}`;
    const title = String(chapter?.title || `Chapter ${index + 1}`).trim() || `Chapter ${index + 1}`;
    const content = chapter?.locked ? "" : String(chapter?.content || "");
    const wordCount = publishWordCount(chapter) ?? countWordsInHtml(content);
    return { id, title, content, wordCount, locked: Boolean(chapter?.locked), purchaseUrl: normalizePurchaseUrl(chapter?.purchaseUrl) };
}

function idList(data) {
    const raw = data.publishedChapterIds ?? data.published_chapter_ids ?? data.draftChapterIds ?? [];
    return Array.isArray(raw) ? raw.map((id) => String(id)).filter(Boolean) : [];
}

export function chaptersFromListingData(data) {
    const src = data && typeof data === "object" ? data : {};
    const raw = Array.isArray(src.chapters) ? src.chapters : [];
    const byId = new Map(raw.map((chapter, index) => [String(chapter?.id || index), chapter]));
    const ordered = [];
    const seen = new Set();
    for (const id of idList(src)) {
        const chapter = byId.get(id);
        if (!chapter || seen.has(id)) continue;
        seen.add(id);
        ordered.push(chapter);
    }
    const explicit = Array.isArray(src.publishedChapterIds) || Array.isArray(src.published_chapter_ids);
    const list = explicit || ordered.length ? ordered : raw;
    return list
        .filter(ch=>src.editionFormat==='epub' ? (publishWordCount(ch)||countWordsInHtml(ch.content||''))>0 : chapterMeetsPublishLength(ch))
        .map((chapter, index) => normalizeChapter(chapter, index));
}

export function normalizePublishedWork(row) {
    const preview = normalizePublishedBookPreview(row);
    if (!preview) return null;
    return {
        ...preview,
        ownerUserId: String(row?.user_id || row?.userId || preview.ownerUserId || "").trim(),
        chapters: chaptersFromListingData(libraryRowData(row)),
    };
}

/** Public content must travel through the same-origin, rate-limited gateway. */
export async function fetchGatewayRow(id,fetcher=fetch){
    const response=await fetcher('/api/book-content?book='+encodeURIComponent(id),{cache:'no-store',credentials:'same-origin',signal:AbortSignal.timeout(25000)});
    if(response.status===404)return null;
    if(!response.ok)throw Error(response.status===429?'Too many reading requests. Try again in a minute.':'Reading temporarily unavailable. Please retry.');
    const result=await response.json();
    if(String(result?.book?.id||'')!==id)throw Error('Invalid reading response.');
    return result.book;
}
export async function fetchPublishedWork(supabase,id){
    const want=String(id||'').trim();
    if(!want)return null;
    // Device-only mode retains local publication behavior. Cloud readers must not
    // fall back to stale local copies after a book is withdrawn or restricted.
    if(!supabase||isDesktopLocalHost()){
        const local=readLocalLibraryListings().find(row=>String(row.id)===want);
        return local?normalizePublishedWork(local):null;
    }
    const row=await fetchGatewayRow(want);
    const work=row?normalizePublishedWork(row):null;
    if (work?.chapters?.some(ch => ch.locked) && supabase) {
        try {
            const access = await authorAccessRequest(supabase,'read',{query:{book:want}});
            const privateText = new Map((access.chapters || []).map(ch => [String(ch.id),String(ch.text || '')]));
            work.chapters = work.chapters.map(ch => ch.locked && privateText.has(ch.id)
                ? {...ch,content:privateText.get(ch.id),locked:false,privateText:true} : ch);
        } catch { /* Fail closed: the locked placeholders remain readable. */ }
    }
    if(work?.chapters?.some(ch=>ch.locked)&&supabase){
        try{const text=new Map((await readPurchasePassBook(supabase,want)).map(ch=>[String(ch.id),String(ch.text||'')]));work.chapters=work.chapters.map(ch=>ch.locked&&text.has(ch.id)?{...ch,content:text.get(ch.id),locked:false,privateText:true}:ch);}catch{/* Preserve locked placeholders when online access cannot be verified. */}
    }
    return work;
}
