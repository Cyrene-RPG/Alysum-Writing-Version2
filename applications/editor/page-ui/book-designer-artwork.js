export function bindDesignerArtwork(ctx) {
    async function importArtwork(el, file, placement = null) {
        if (ctx.busy) return;
        ctx.error.textContent = "";
        try {
            if (el.dataset.upload === "font") {
                if (!/\.(woff2?|ttf|otf)$/i.test(file.name))
                    throw new Error("Choose a WOFF, WOFF2, TTF, or OTF font.");
                const data = await file.arrayBuffer();
                const face = new FontFace("Uploaded font", data);
                await face.load();
                const src = await new Promise((resolve, reject) => {
                    const reader = new FileReader();
                    reader.onload = () => resolve(reader.result);
                    reader.onerror = () => reject(reader.error);
                    reader.readAsDataURL(new Blob([data], { type: "application/octet-stream" }));
                });
                ctx.d.fontFile = src;
                ctx.d.fontExtension = file.name.split(".").pop().toLowerCase();
                ctx.d.font = "Uploaded font";
                await installFont();
                ctx.changed(true);
                return;
            }
            if (!["image/jpeg", "image/png", "image/webp"].includes(file.type))
                throw new Error("Choose a JPEG, PNG, or WebP image.");
            const src = await new Promise((resolve, reject) => {
                const r = new FileReader();
                r.onload = () => resolve(r.result);
                r.onerror = () => reject(r.error);
                r.readAsDataURL(file);
            });
            const test = new Image();
            test.src = src;
            await test.decode();
            if (el.dataset.upload === "chapter-image") {
                ctx.d.illustrations.push({
                    chapter: ctx.chapters[0].id,
                    paragraph: 0,
                    image: src,
                    caption: "",
                    width: 80,
                    align: "center",
                    ratio: "Original",
                    x: 50,
                    y: 50,
                    pixels: test.naturalWidth,
                    aspect: test.naturalWidth + "/" + test.naturalHeight,
                });
            } else if (el.dataset.upload === "back-artwork") {
                ctx.d.backArtwork = src;
                ctx.d.backArtworkPixels = test.naturalWidth;
            } else if (el.dataset.upload === "front-cover") {
                ctx.d.originalFrontArtwork = src;
                ctx.d.artworkProject = null;
                ctx.d.frontArtwork = src;
                ctx.d.frontX = ctx.d.frontY = 0;
                ctx.d.frontZoom = 100;
                ctx.d.frontFit = "Fill";
                ctx.d.frontArtworkPixels = test.naturalWidth;
                ctx.d.jacket = "";
                if (ctx.d.autoCoverPalette) {
                    try {
                        ctx.matchPalette(test);
                    } catch {}
                }
            } else if (el.dataset.upload === "layer") {
                ctx.d.layers.push({ ...ctx.layer("image"), ...placement, src, pixels: test.naturalWidth });
                if (ctx.d.autoCoverPalette && (!placement || placement.face === "front") && !placement?.credit)
                    ctx.matchPalette(test);
            } else if (el.dataset.upload === "illustration") {
                const [list, index] = ctx.group(el);
                Object.assign(list[index], {
                    image: src,
                    scale: 100,
                    pixels: test.naturalWidth,
                    aspect: test.naturalWidth + "/" + test.naturalHeight,
                    caption: list[index].caption || "",
                });
            } else {
                ctx.d.artworkProject = null;
                ctx.d.frontArtwork = "";
                ctx.d.jacket = src;
                ctx.d.jacketPixels = test.naturalWidth;
            }
            ctx.changed(true);
        } catch (err) {
            ctx.error.textContent = err.message;
        }
    }
    const isFileDrag = (e) => Array.from(e.dataTransfer?.types || []).includes("Files");
    function dropInput(e) {
        return e.target
            .closest("label")
            ?.querySelector(
                'input[data-upload="back-artwork"],input[data-upload="front-cover"],input[data-upload="jacket"],input[data-upload="layer"]',
            );
    }
    function highlight(el, active) {
        if (el) {
            el.style.outline = active ? "2px dashed #429bce" : "";
            el.style.outlineOffset = active ? "-2px" : "";
        }
    }
    ctx.fieldPane.addEventListener("dragover", (e) => {
        const input = dropInput(e);
        if (!input || !isFileDrag(e)) return;
        e.preventDefault();
        e.dataTransfer.dropEffect = "copy";
        highlight(input.closest("label"), true);
    });
    ctx.fieldPane.addEventListener("dragleave", (e) => highlight(dropInput(e)?.closest("label"), false));
    ctx.fieldPane.addEventListener("drop", (e) => {
        const input = dropInput(e);
        if (!input || !isFileDrag(e)) return;
        e.preventDefault();
        highlight(input.closest("label"), false);
        if (e.dataTransfer.files.length !== 1) {
            ctx.error.textContent = "Drop one cover image at a time.";
            return;
        }
        void importArtwork(input, e.dataTransfer.files[0]);
    });
    const proofDoc = ctx.cover.contentDocument;
    proofDoc.addEventListener("dragover", (e) => {
        if (!isFileDrag(e)) return;
        e.preventDefault();
        e.dataTransfer.dropEffect = ctx.view === "cover" && !ctx.busy && e.target.closest(".face") ? "copy" : "none";
        if (ctx.view === "cover" && !ctx.busy) highlight(e.target.closest(".face"), true);
    });
    proofDoc.addEventListener("dragleave", (e) => highlight(e.target.closest(".face"), false));
    proofDoc.addEventListener("drop", (e) => {
        if (!isFileDrag(e)) return;
        e.preventDefault();
        const face = e.target.closest(".face");
        proofDoc.querySelectorAll(".face").forEach((el) => highlight(el, false));
        if (ctx.view !== "cover" || ctx.busy || !face) {
            ctx.error.textContent = "Switch to Full cover and drop onto the front or back, or use Full-wrap artwork.";
            return;
        }
        if (e.dataTransfer.files.length !== 1) {
            ctx.error.textContent = "Drop one cover image at a time.";
            return;
        }
        if (face.classList.contains("front")) {
            void importArtwork({ dataset: { upload: "front-cover" } }, e.dataTransfer.files[0]);
            return;
        }
        const rect = face.getBoundingClientRect();
        const placement = {
            face: face.classList.contains("back") ? "back" : "front",
            x: Math.max(0, Math.min(40, Math.round(((e.clientX - rect.left) / rect.width) * 100 - 30))),
            y: Math.max(0, Math.min(70, Math.round(((e.clientY - rect.top) / rect.height) * 100 - 15))),
            width: 60,
        };
        void importArtwork({ dataset: { upload: "layer" } }, e.dataTransfer.files[0], placement);
    });
    async function installFont() {
        if (!ctx.d.fontFile) return;
        await Promise.all(
            [ctx.interior, ctx.cover].map(async (frame) => {
                const face = new FontFace("Uploaded font", 'url("' + ctx.d.fontFile + '")');
                await face.load();
                frame.contentDocument.fonts.add(face);
            }),
        );
    }
    const coverDoc = ctx.cover.contentDocument;
    let drag, rotationDrag, artworkDrag;
    coverDoc.addEventListener("dragstart", (e) => {
        if (ctx.view === "bound") e.preventDefault();
    });
    coverDoc.addEventListener("pointerdown", (e) => {
        if (ctx.view === "bound" && !ctx.busy && e.button === 0 && e.isPrimary) {
            const target = coverDoc.body;
            rotationDrag = { id: e.pointerId, x: e.clientX, y: e.clientY, angle: ctx.angle, tilt: ctx.tilt };
            target.setPointerCapture(e.pointerId);
            target.style.cursor = "grabbing";
            e.preventDefault();
            return;
        }
        const panel = e.target.closest(".face.front");
        const artwork = !e.target.closest("[data-layer-index]") && panel?.querySelector(".front-artwork");
        if (artwork && ctx.view === "cover" && !ctx.busy && e.button === 0 && e.isPrimary) {
            clearTimeout(ctx.timer);
            artworkDrag = {
                id: e.pointerId,
                el: artwork,
                panel,
                rect: panel.getBoundingClientRect(),
                startX: e.clientX,
                startY: e.clientY,
                x: Number(ctx.d.frontX) || 0,
                y: Number(ctx.d.frontY) || 0,
            };
            panel.setPointerCapture(e.pointerId);
            panel.style.cursor = "grabbing";
            e.preventDefault();
            return;
        }
        const el = e.target.closest("[data-layer-index]");
        if (!el || ctx.view !== "cover" || ctx.busy || e.button !== 0) return;
        const layer = ctx.d.layers[Number(el.dataset.layerIndex)];
        if (!layer || layer.locked === true) return;
        const rect = el.parentElement.getBoundingClientRect();
        drag = { el, layer, rect, startX: e.clientX, startY: e.clientY, x: layer.x, y: layer.y };
        el.setPointerCapture(e.pointerId);
        e.preventDefault();
    });
    coverDoc.addEventListener("pointermove", (e) => {
        if (rotationDrag && rotationDrag.id === e.pointerId) {
            if (ctx.view !== "bound") {
                finishRotation(e);
                return;
            }
            ctx.angle = (((rotationDrag.angle + (e.clientX - rotationDrag.x) * 0.65 + 180) % 360) + 360) % 360 - 180;
            ctx.tilt = Math.max(-35, Math.min(35, rotationDrag.tilt - (e.clientY - rotationDrag.y) * 0.35));
            ctx.updateRotation();
            return;
        }
        if (artworkDrag && artworkDrag.id === e.pointerId) {
            const a = artworkDrag,
                clamp = (v) => Math.max(-100, Math.min(100, Math.round(v)));
            ctx.d.frontX = clamp(a.x + ((e.clientX - a.startX) * 100) / a.rect.width);
            ctx.d.frontY = clamp(a.y + ((e.clientY - a.startY) * 100) / a.rect.height);
            a.el.style.transform = `translate(${ctx.d.frontX}%,${ctx.d.frontY}%) scale(${ctx.d.frontZoom / 100})`;
            return;
        }
        if (!drag) return;
        const { el, layer, rect, startX, startY, x, y } = drag;
        const clamp = (v) => Math.max(-50, Math.min(100, Math.round(v)));
        layer.x = clamp(x + ((e.clientX - startX) * 100) / rect.width);
        layer.y = clamp(y + ((e.clientY - startY) * 100) / rect.height);
        el.style.left = layer.x + "%";
        el.style.top = layer.y + "%";
    });
    function finishArtwork(e) {
        if (!artworkDrag || artworkDrag.id !== e.pointerId) return;
        const panel = artworkDrag.panel;
        artworkDrag = null;
        panel.style.cursor = "grab";
        if (panel.hasPointerCapture(e.pointerId)) panel.releasePointerCapture(e.pointerId);
        ctx.changed(true);
    }
    for (const event of ["pointerup", "pointercancel", "lostpointercapture"])
        coverDoc.addEventListener(event, finishArtwork);
    function finishDrag() {
        if (!drag) return;
        drag = null;
        ctx.changed(true);
    }
    function finishRotation(e) {
        if (!rotationDrag || rotationDrag.id !== e.pointerId) return;
        rotationDrag = null;
        coverDoc.body.style.cursor = ctx.view === "bound" ? "grab" : "";
        if (coverDoc.body.hasPointerCapture(e.pointerId)) coverDoc.body.releasePointerCapture(e.pointerId);
    }
    for (const event of ["pointerup", "pointercancel", "lostpointercapture"])
        coverDoc.addEventListener(event, finishRotation);
    coverDoc.addEventListener("pointerup", finishDrag);
    coverDoc.addEventListener("pointercancel", finishDrag);
    return { importArtwork, installFont };
}
