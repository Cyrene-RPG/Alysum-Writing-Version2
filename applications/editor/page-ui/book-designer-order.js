import { applySavedChapters } from "./book-designer-import.js";

export function orderedImportedChapters(design) {
    const byId = new Map((design.importedChapters || []).map((chapter) => [chapter.id, chapter]));
    const ordered = [];
    for (const item of design.outline || []) {
        const chapter = byId.get(item.id);
        if (chapter) ordered.push(chapter);
    }
    for (const chapter of design.importedChapters || []) {
        if (!ordered.includes(chapter)) ordered.push(chapter);
    }
    return ordered;
}

export function syncImportedChapterOrder(design) {
    design.importedChapters = orderedImportedChapters(design);
}

function bodyNeighborIndex(outline, byId, index, delta) {
    let next = index + delta;
    while (next >= 0 && next < outline.length) {
        const chapter = byId.get(outline[next].id);
        if (!chapter || chapter.section === "body") return next;
        next += delta;
    }
    return -1;
}

export function moveOutlineChapter(ctx, chapterId, delta) {
    const outline = ctx.d.outline || [];
    const index = outline.findIndex((item) => item.id === chapterId);
    if (index < 0) return false;
    const next = bodyNeighborIndex(outline, ctx.byId, index, delta);
    if (next < 0) return false;
    [outline[index], outline[next]] = [outline[next], outline[index]];
    syncImportedChapterOrder(ctx.d);
    ctx.unavailableOutline = applySavedChapters(ctx.chapters, ctx.byId, ctx.d);
    ctx.interiorKey = null;
    ctx.changed(true);
    ctx.render(true);
    return true;
}
