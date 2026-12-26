import { readChapters, editionSections, advancedInteriorDefaults, pageFurnitureDefaults } from "./book-interior.js";
import { printSignatures } from "./book-signatures.js";
import { createBookPrintJob, copyBookPrintStyles } from "./book-print.js";
import { imposeCoverOnHomeSheet, imposeInteriorOnHomeSheet } from "./book-print-home.js";
import { exportEpub, exportWord } from "./book-files.js";
import { saveDesign } from "./book-storage.js";
import { ornaments, layoutPatch } from "./book-cover-assets.js";
import { bnTrims } from "./book-designer-panels.js";
import { applySavedChapters } from "./book-designer-import.js";
import { moveOutlineChapter, syncImportedChapterOrder } from "./book-designer-order.js";

export function bindDesignerActions(ctx) {
    ctx.dialog.addEventListener("click", async (e) => {
        const btn = e.target.closest("[data-action]");
        if (!btn || ctx.busy) return;
        const a = btn.dataset.action;
        ctx.error.textContent = "";
        if (a === "close") return ctx.close();
        if (["print-selected", "signature-pages", "signature-batches"].includes(a)) {
            try {
                await ctx.choosePrintPages(a === "print-selected" ? "pages" : a);
            } catch (err) {
                ctx.error.textContent = err.message;
                ctx.error.scrollIntoView({ block: "nearest" });
            }
            return;
        }
        if (a === "museum-browser") {
            ctx.openMuseumBrowser();
            return;
        }
        if (a === "reset-page-furniture") {
            Object.assign(ctx.d, pageFurnitureDefaults);
            ctx.changed(true);
            return;
        }
        if (a === "reset-advanced-interior") {
            Object.assign(ctx.d, advancedInteriorDefaults);
            ctx.changed(true);
            return;
        }
        if (a === "make-main-cover") {
            ctx.busy = true;
            btn.disabled = true;
            const feedback = ctx.fieldPane.querySelector("[data-main-cover-status]");
            try {
                await ctx.saveQueue;
                if (ctx.cloud && !ctx.cloudReady) {
                    try {
                        const { data, error: readError } = await ctx.cloud
                            .from("book_designer_designs")
                            .select("design,revision")
                            .eq("user_id", ctx.owner)
                            .eq("book_key", ctx.bookKey)
                            .maybeSingle();
                        if (readError) throw readError;
                        if (data?.design) await saveDesign(ctx.key + ":recovery:" + Date.now(), data.design);
                        ctx.revision = data?.revision ?? null;
                        ctx.cloudReady = true;
                    } catch {
                        ctx.cloudReady = false;
                    }
                }
                ctx.d.mainVersionAt = Date.now();
                const snapshot = structuredClone(ctx.d);
                snapshot.outline.push(...ctx.unavailableOutline);
                await saveDesign(ctx.key + ":recovery:" + ctx.d.mainVersionAt, snapshot);
                const ok = await ctx.persist();
                feedback.textContent =
                    ok && (!ctx.cloud || ctx.cloudReady)
                        ? "MAIN version saved successfully."
                        : "Main version saved as a device recovery copy; account sync not confirmed.";
            } catch (err) {
                feedback.textContent = "Could not save MAIN version: " + (err.message || "Storage unavailable.");
            } finally {
                ctx.busy = false;
                btn.disabled = false;
            }
            return;
        }
        if (a === "load-new-pages") {
            ctx.busy = true;
            btn.disabled = true;
            const feedback = ctx.dialog.querySelector("[data-refresh-status]");
            feedback.textContent = "Loading manuscript…";
            try {
                const previousCount = ctx.count;
                if (!ctx.options.loadBook) throw new Error("Reopen Book Designer from the editor to enable manuscript refresh.");
                const latest = await ctx.options.loadBook();
                if (!latest) throw new Error("Manuscript not found.");
                const fresh = readChapters(latest);
                const seen = new Set(ctx.byId.keys());
                const additions = fresh.filter((ch) => !seen.has(ch.id));
                const edits = fresh.filter((ch) => {
                    const old = ctx.byId.get(ch.id);
                    return old && (old.html !== ch.html || old.title !== ch.title || old.section !== ch.section);
                });
                const incoming = new Map(fresh.map((ch) => [ch.id, ch]));
                const merged = [...ctx.chapters.filter((ch) => !ch.imported).map((ch) => incoming.get(ch.id) || ch), ...additions];
                const warnings = await ctx.prepareImages(merged);
                if (!ctx.dialog.open) return;
                ctx.chapters.splice(0, ctx.chapters.length, ...merged);
                ctx.d.outline.push(...ctx.unavailableOutline);
                ctx.unavailableOutline = applySavedChapters(ctx.chapters, ctx.byId, ctx.d);
                ctx.imageWarnings = warnings;
                ctx.interiorKey = null;
                ctx.changed(true);
                ctx.render(true);
                const delta = ctx.count - previousCount;
                feedback.textContent = `Manuscript refreshed: ${ctx.count} pages (${delta >= 0 ? "+" : ""}${delta}); ${additions.length} new, ${edits.length} updated chapters.`;
            } catch (err) {
                feedback.textContent = "Could not refresh manuscript.";
                ctx.error.textContent = err.message || "Try again.";
            } finally {
                ctx.busy = false;
                btn.disabled = false;
            }
            return;
        }
        if (a === "open-book-editor" || a === "edit-import") {
            ctx.openBookEditor({ chapterId: btn.closest("[data-import]")?.dataset.import });
            return;
        }
        if (a === "import-chapters" || a === "import-file") {
            ctx.openChapterImport({ preferFile: a === "import-file" });
            return;
        }
        if (a === "remove-import") {
            const id = btn.closest("[data-import]")?.dataset.import;
            if (id) ctx.removeImportedChapter(id);
            return;
        }
        if (a === "move-import-up" || a === "move-import-down") {
            const id = btn.closest("[data-import]")?.dataset.import;
            if (id) moveOutlineChapter(ctx, id, a === "move-import-up" ? -1 : 1);
            return;
        }
        if (a === "recover-design") {
            try {
                await ctx.recoverDesign();
            } catch (err) {
                ctx.error.textContent = err.message;
            }
            return;
        }
        if (["Structure", "Interior", "Cover", "Export"].includes(a)) {
            const invalid = ctx.fieldPane.querySelector(":invalid");
            if (invalid) return invalid.reportValidity();
            ctx.tab = a;
            if (a === "Cover") ctx.view = "cover";
            if (a === "Structure" || a === "Interior") ctx.view = "interior";
            ctx.showPanel();
            ctx.render();
            return;
        }
        if (a === "sync-spine-font") {
            const text = [...ctx.d.layers].reverse().find((l) => l.kind === "text" && l.face === "front");
            ctx.d.spineFont = text?.font || ctx.d.coverFont || ctx.d.font;
            ctx.changed(true);
            return;
        }
        if (a === "edit-artwork") {
            await ctx.editArtwork();
            return;
        }
        if (a === "restore-artwork") {
            if (ctx.d.originalFrontArtwork && confirm("Restore original artwork?")) {
                ctx.d.artworkProject = null;
                ctx.d.frontArtwork = ctx.d.originalFrontArtwork;
                ctx.changed(true);
            }
            return;
        }
        if (a === "reset-front-position") {
            ctx.d.frontX = ctx.d.frontY = 0;
            ctx.d.frontZoom = 100;
            ctx.d.frontFit = "Fill";
            ctx.changed(true);
            return;
        }
        if (a === "clear-back-artwork") {
            ctx.d.backArtwork = "";
            ctx.changed(true);
            return;
        }
        if (a === "clear-front") {
            ctx.d.artworkProject = null;
            ctx.d.frontArtwork = "";
            ctx.changed(true);
            return;
        }
        if (a === "reset-palette") {
            ctx.d.autoCoverPalette = false;
            ctx.d.matchingColor = ctx.d.coverColor;
            ctx.d.matchingInk = ctx.d.ink;
            ctx.changed(true);
            return;
        }
        if (a === "match-palette") {
            const front = [...ctx.d.layers].reverse().find((l) => l.kind === "image" && l.face === "front");
            if (!front && !ctx.d.frontArtwork) {
                ctx.error.textContent = "Add front-cover artwork first.";
                return;
            }
            try {
                const image = new Image();
                image.src = ctx.d.frontArtwork || front.src;
                await image.decode();
                ctx.matchPalette(image);
                ctx.changed(true);
            } catch (err) {
                ctx.error.textContent = err.message;
            }
            return;
        }
        if (a === "apply-cover-layout") {
            const patch = layoutPatch(ctx.d.coverLayout, ctx.d);
            if (!patch) return;
            if (ctx.d.frontArtwork || ctx.d.jacket || ctx.d.backArtwork) {
                ctx.error.textContent =
                    "This edition uses uploaded cover artwork. Create a separate edition or remove that artwork before applying a typography layout.";
                return;
            }
            if (!confirm("Apply this cover layout? Current cover styling and layers will be replaced. A device recovery copy will be saved first."))
                return;
            ctx.busy = true;
            try {
                await ctx.saveQueue;
                const snapshot = structuredClone(ctx.d);
                snapshot.outline.push(...ctx.unavailableOutline);
                await saveDesign(ctx.key + ":recovery:" + Date.now(), snapshot);
                Object.assign(ctx.d, patch);
                ctx.changed(true);
            } catch (err) {
                ctx.error.textContent = "Layout not applied: " + (err.message || "Recovery copy failed.");
            } finally {
                ctx.busy = false;
            }
            return;
        }
        if (a.startsWith("ornament:")) {
            const name = a.slice(9);
            if (!Object.hasOwn(ornaments, name)) return;
            ctx.d.layers.push({
                ...ctx.layer("ornament"),
                ornament: name,
                vectorStroke: 1.4,
                vectorFill: false,
                x: 35,
                y: 12,
                width: 30,
                height: 20,
                opacity: 100,
            });
            ctx.changed(true);
            const item = ctx.fieldPane.querySelector('[data-layer="' + (ctx.d.layers.length - 1) + '"]');
            if (item) {
                item.open = true;
                item.parentElement.closest("details")?.setAttribute("open", "");
                item.scrollIntoView({ block: "nearest" });
            }
            return;
        }
        const [list, index] = ctx.group(btn);
        if (a === "duplicate-layer" && list === ctx.d.layers) {
            const copy = structuredClone(list[index]);
            copy.x = Math.min(100, Number(copy.x) + 3);
            copy.y = Math.min(100, Number(copy.y) + 3);
            copy.locked = false;
            list.splice(index + 1, 0, copy);
        } else if (a === "remove") list.splice(index, 1);
        else if (a === "up" && index > 0) [list[index - 1], list[index]] = [list[index], list[index - 1]];
        else if (a === "down" && index < list.length - 1) [list[index + 1], list[index]] = [list[index], list[index + 1]];
        if ((a === "up" || a === "down") && list === ctx.d.outline) syncImportedChapterOrder(ctx.d);
        else if (a === "page") ctx.d.pages.push({ title: "Custom page", text: "", before: "" });
        else if (a === "back-text") ctx.d.layers.push({ ...ctx.layer("text"), face: "back" });
        else if (a === "spine-text") {
            ctx.d.layers.push({
                ...ctx.layer("text"),
                face: "spine",
                text: "Author name",
                x: 0,
                y: 70,
                width: 100,
                size: 14,
                font: ctx.d.spineFont || ctx.d.coverFont || ctx.d.font,
            });
        } else if (a === "text" || a === "shape") ctx.d.layers.push(ctx.layer(a));
        else if (a === "clear-illustration") delete list[index].image;
        else if (a === "clear-jacket") ctx.d.jacket = "";
        else if (["print", "pdf", "wrap", "wrap-pdf", "epub", "docx", "signatures"].includes(a)) {
            ctx.busy = true;
            btn.disabled = true;
            let printJob;
            try {
                if (["print", "pdf", "wrap", "wrap-pdf", "signatures"].includes(a))
                    printJob = createBookPrintJob({ title: ctx.d.title, mobile: ctx.mobile.matches });
                ctx.render(a === "signatures");
                const sections = editionSections(ctx.chapters, ctx.d);
                if (!sections.length) throw new Error("Add a chapter or custom page first.");
                if (a === "epub" || a === "docx") {
                    if (!window.JSZip) {
                        await new Promise((resolve, reject) => {
                            const script = document.createElement("script");
                            script.src = "https://cdn.jsdelivr.net/npm/jszip@3.10.1/dist/jszip.min.js";
                            script.onload = resolve;
                            script.onerror = () => reject(new Error("Export library could not load. Please retry."));
                            document.head.append(script);
                        });
                    }
                }
                if (a === "epub") await exportEpub(sections, ctx.d);
                else if (a === "docx") await exportWord(sections, ctx.d);
                else {
                    if (ctx.blocked) throw new Error("Resolve the interior layout or missing-image issues before printing.");
                    if (a === "signatures") {
                        await printSignatures(ctx.interior.contentDocument, ctx.d, {}, printJob);
                        return;
                    }
                    if (ctx.d.publisher === "Barnes & Noble Press" && (a === "wrap" || a === "wrap-pdf"))
                        throw new Error("Use the exact B&N Press cover template for your binding. Generic wrap export is not validated for B&N Press.");
                    if (
                        ctx.d.publisher === "Barnes & Noble Press" &&
                        (ctx.count < 18 ||
                            ctx.count > (ctx.d.width === 11 && ctx.d.height === 8.5 ? 400 : 800) ||
                            !bnTrims.includes([ctx.d.width, ctx.d.height].join(",")))
                    )
                        throw new Error("Check B&N Press trim size and page count.");
                    const interiorJob = a === "print" || a === "pdf";
                    ctx.view = interiorJob ? "interior" : "cover";
                    ctx.render();
                    const frame = interiorJob ? ctx.interior : ctx.cover;
                    const source = frame.contentDocument,
                        target = printJob.document;
                    copyBookPrintStyles(source, target);
                    if (a === "print") {
                        for (const node of source.body.childNodes) target.body.append(target.importNode(node, true));
                        imposeInteriorOnHomeSheet(target, ctx.d);
                    } else if (a === "wrap") {
                        imposeCoverOnHomeSheet(source, target, ctx.d, ctx.count);
                    } else {
                        for (const node of source.body.childNodes) target.body.append(target.importNode(node, true));
                    }
                    await printJob.print();
                }
            } catch (err) {
                printJob?.cancel();
                ctx.error.textContent = err.message || "Export failed.";
                ctx.error.scrollIntoView({ block: "nearest" });
            } finally {
                ctx.busy = false;
                btn.disabled = false;
            }
            return;
        }
        ctx.changed(true);
        if (["spine-text", "back-text", "text", "shape"].includes(a)) {
            const el = ctx.fieldPane.querySelector(`[data-layer="${ctx.d.layers.length - 1}"]`);
            if (el) {
                el.open = true;
                el.closest("details[data-section]:not([data-layer])")?.setAttribute("open", "");
                el.scrollIntoView({ block: "nearest" });
            }
        }
    });
}
