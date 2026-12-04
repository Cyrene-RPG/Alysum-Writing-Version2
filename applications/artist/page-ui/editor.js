import { supabase } from "/core/authentication/client.js";
import { resolveStudioSession } from "/core/desktop/studio-session.js";
import { goToLogin } from "/core/desktop/app.js";
import { deleteCharacter, listMyCharacters, fetchArtistHubProfile, getCharacter, updateCharacter } from "@alysum/artist/character-store.js";
import { addArtwork, deleteArtwork, listArtworks, updateArtwork } from "@alysum/artist/artwork-store.js";
import { assertArtistImage, uploadArtistImage } from "@alysum/artist/media.js";
import { requireCheckoutUrl } from "@alysum/artist/offers.js";
import { publicCharacterUrl, publicGalleryUrl } from "@alysum/artist/public-profile.js";

import { artworkAttribution, artSources, byOtherArtist, artCategories, galleryOrder, paletteColors } from "@alysum/artist/showcase.js";

const categories = Object.entries(artCategories).map(([id, label]) => ({ id, label }));
let roster = [];
let artRows = [];
const $ = (id) => document.getElementById(id);
const params = new URLSearchParams(location.search);
const characterId = params.get("id") || "";
let userId = "";
let username = "";
let record = null;

function fieldText(character, key) {
    return String(character.fields?.[key] || "");
}

function paintPortrait(url) {
    const box = $("portrait");
    box.replaceChildren();
    if (!url) {
        box.textContent = "No portrait";
        return;
    }
    const img = document.createElement("img");
    img.src = url;
    img.alt = "";
    box.append(img);
}

function syncProtectionOptions() {
    const publicPortrait = $("form").visibility.value === "public";
    const publicArt = $("art-visibility").value === "public";
    $("portrait-public-options").hidden = !publicPortrait;
    $("art-public-options").hidden = !publicArt;
    if (!publicPortrait) $("portrait-ack").checked = false;
    if (!publicArt) $("art-ack").checked = false;
}

function fill(character) {
    const form = $("form");
    $("character-name").textContent = character.displayName;
    form.displayName.value = character.displayName;
    form.summary.value = character.summary || "";
    form.kind.value = character.kind;
    form.visibility.value = character.visibility;
    syncProtectionOptions();
    form.tradePolicy.value = character.tradePolicy;
    form.termsText.value = character.termsText || "";
    form.offerKind.value = character.offerKind || "none";
    $("character-sale-fields").hidden = form.offerKind.value === "none";
    form.offerStatus.value = character.offerStatus || "available";
    form.priceLabel.value = character.priceLabel || "";
    form.checkoutUrl.value = character.checkoutUrl || "";
    form.overview.value = fieldText(character, "overview");
    form.design.value = fieldText(character, "design");
    form.personality.value = fieldText(character, "personality");
    form.history.value = fieldText(character, "history");
    form.sortKey.value = character.sortKey;
    const reference = character.fields.reference || {};
    form.refEnabled.checked = Boolean(reference.enabled);
    form.refNotes.value = reference.notes || "";
    form.refPalette.value = (reference.palette || []).join(", ");
    form.refCredit.value = reference.credit || "";
    const showRef = reference.enabled && character.visibility === "public" && username;
    $("ref-link").hidden = !showRef;
    $("ref-copy").hidden = !showRef;
    if (showRef) $("ref-link").href = publicCharacterUrl(username, character.slug) + "&view=reference";
    $("ref-copy").onclick = async () => {
        try {
            await navigator.clipboard.writeText($("ref-link").href);
            $("status").textContent = "Reference link copied.";
        } catch { $("status").textContent = $("ref-link").href; }
    };
    paintPortrait(character.portraitUrl);
    const link = $("public-link");
    if (character.visibility === "public" && username) {
        link.hidden = false;
        link.href = publicCharacterUrl(username, character.slug);
    } else {
        link.hidden = true;
    }
    const gallery = $("gallery-link");
    if (username) {
        gallery.hidden = false;
        gallery.href = publicGalleryUrl(username);
    }
    const draw = $("draw-link");
    if (draw && characterId) draw.href = `/artist-draw?character=${encodeURIComponent(characterId)}`;
}

function fieldSelect(label, value, options) {
    const wrap = document.createElement("label");
    wrap.className = "artist-field";
    wrap.append(label);
    const select = document.createElement("select");
    for (const option of options) {
        const node = document.createElement("option");
        node.value = option.id;
        node.textContent = option.label;
        node.selected = option.id === value;
        select.append(node);
    }
    wrap.append(select);
    return { wrap, select };
}

function fieldInput(label, value, max) {
    const wrap = document.createElement("label");
    wrap.className = "artist-field";
    wrap.append(label);
    const input = document.createElement("input");
    input.value = value || "";
    input.maxLength = max;
    wrap.append(input);
    return { wrap, input };
}

function sourceField(initial, credit) {
    const options = Object.entries(artSources).map(([id, label]) => ({ id, label }));
    if (!initial) options.unshift({ id: "", label: "Unspecified" });
    const source = fieldSelect("Artwork source", initial, options);
    source.select.onchange = () => {
        const needsCredit = byOtherArtist({ source: source.select.value });
        credit.input.placeholder = needsCredit ? "Artist name or handle (required)" : "";
        credit.input.setCustomValidity("");
    };
    source.select.onchange();
    credit.input.oninput = () => credit.input.setCustomValidity("");
    return source;
}

function validCredit(source, credit) {
    if (!byOtherArtist({ source: source.select.value }) || credit.input.value.trim()) return true;
    credit.input.setCustomValidity("Enter the name or handle of the artist who made this artwork.");
    credit.input.reportValidity();
    credit.input.setCustomValidity("");
    return false;
}

function paintArt(rows) {
    const grid = $("art-grid");
    grid.replaceChildren();
    $("credited-grid").replaceChildren();
    $("credited-section").hidden = !rows.some(byOtherArtist);
    for (const art of rows) {
        const card = document.createElement("article");
        card.className = "artist-listing-edit";
        const figure = document.createElement("figure");
        figure.className = "artist-shot";
        if (art.publicUrl) {
            const img = document.createElement("img");
            img.src = art.publicUrl;
            img.alt = art.caption || "";
            figure.append(img);
        }
        const remove = document.createElement("button");
        remove.type = "button";
        remove.textContent = "Remove";
        remove.addEventListener("click", () => {
            if (!confirm("Delete this image from every character gallery?")) return;
            void deleteArtwork(supabase, userId, art.id).then(() => refreshArt())
                .catch(error => { $("status").textContent = error.message; });
        });
        figure.append(remove);
        const caption = document.createElement("p");
        caption.className = "artist-status";
        caption.textContent = [art.caption || (art.visibility === "public" ? "Public image" : "Private image"), artworkAttribution(art)].filter(Boolean).join(" · ");
        const offer = fieldSelect("List this image", art.offerKind || "none", [
            { id: "none", label: "Not for sale" },
            { id: "buy", label: "For sale on your gallery" },
        ]);
        const listingStatus = fieldSelect("Sale status", art.offerStatus || "available", [
            { id: "available", label: "Available" },
            { id: "pending", label: "On hold" },
            { id: "closed", label: "Taken — hide from the gallery" },
        ]);
        const price = fieldInput("Image sale price", art.priceLabel, 80);
        const link = fieldInput("Payment link", art.checkoutUrl, 500);
        const saleFields = document.createElement("div");
        saleFields.append(listingStatus.wrap, price.wrap, link.wrap);
        offer.select.onchange = () => { saleFields.hidden = offer.select.value === "none"; };
        offer.select.onchange();
        const save = document.createElement("button");
        save.type = "button";
        save.className = "artist-primary";
        save.textContent = "Save listing";
        save.addEventListener("click", () => {
            $("status").textContent = "Saving listing…";
            void updateArtwork(supabase, userId, art.id, {
                offerKind: offer.select.value,
                offerStatus: listingStatus.select.value,
                priceLabel: price.input.value,
                checkoutUrl: link.input.value,
            }).then(() => {
                $("status").textContent = art.visibility === "private" ? "Saved. This image is private." : "Listing saved.";
            }).catch((error) => {
                $("status").textContent = error.message || "Could not save that listing.";
            });
        });
        const details = document.createElement("details");
        const summary = document.createElement("summary");
        summary.textContent = "Edit image and tagged characters";
        const editCaption = fieldInput("Caption", art.caption, 2000);
        const credit = fieldInput("Artist credit", art.credit, 200);
        const source = sourceField(art.source, credit);
        const category = fieldSelect("Image type", art.category, categories);
        const position = fieldInput("Order in tagged galleries (lowest first)", String(art.position), 5);
        position.input.type = "number";
        position.input.min = "0";
        position.input.max = "99999";
        const tags = document.createElement("fieldset");
        const legend = document.createElement("legend");
        legend.textContent = "Also appears in";
        tags.append(legend);
        for (const character of roster.filter(c => c.id !== art.characterId)) {
            const label = document.createElement("label");
            label.className = "artist-check";
            const check = document.createElement("input");
            check.type = "checkbox";
            check.value = character.id;
            check.checked = art.tags.includes(character.id);
            label.append(check, character.displayName);
            tags.append(label);
        }
        const saveDetails = document.createElement("button");
        saveDetails.type = "button";
        saveDetails.textContent = "Save image details";
        saveDetails.onclick = async () => {
            if (!position.input.reportValidity() || !validCredit(source, credit)) return;
            saveDetails.disabled = true;
            try {
                const { error } = await supabase.rpc("artist_save_credited_image_details", {
                    source_name: source.select.value || null,
                    piece: art.id, tags: [...tags.querySelectorAll(":checked")].map(box => box.value),
                    caption_text: editCaption.input.value, credit: credit.input.value,
                    category_name: category.select.value, position_num: Number(position.input.value),
                });
                if (error) throw error;
                await refreshArt();
                $("status").textContent = "Image details saved.";
            } catch (error) { $("status").textContent = error.message; }
            finally { saveDetails.disabled = false; }
        };
        details.append(summary, editCaption.wrap, source.wrap, credit.wrap, category.wrap, position.wrap, tags, saveDetails);
        card.append(figure, caption, details, offer.wrap, saleFields, save);
        (byOtherArtist(art) ? $("credited-grid") : grid).append(card);
    }
}

async function refreshArt() {
    const coverId = $("gallery-cover").options.length ? $("gallery-cover").value : record.fields.galleryCoverId;
    const sheetId = $("ref-sheet").options.length ? $("ref-sheet").value : record.fields.reference?.sheet;
    artRows = await listArtworks(supabase, userId, characterId);
    for (const [select, value, rows] of [
        [$("gallery-cover"), coverId, artRows],
        [$("ref-sheet"), sheetId, artRows.filter(a => a.visibility === "public" && a.protectionDeclared)],
    ]) {
        select.replaceChildren(new Option("None", ""));
        for (const art of rows) select.add(new Option(art.caption || art.id, art.id));
        select.value = value || "";
    }
    paintArt(galleryOrder(artRows, coverId));
}

async function boot() {
    const session = await resolveStudioSession(supabase);
    if (!session.user?.id || session.mode !== "cloud") {
        goToLogin(location.pathname + location.search);
        return;
    }
    userId = session.user.id;
    if (!characterId) {
        $("status").textContent = "Missing character.";
        return;
    }
    const [profile, character] = await Promise.all([
        fetchArtistHubProfile(supabase, userId),
        getCharacter(supabase, userId, characterId),
    ]);
    roster = await listMyCharacters(supabase, userId);
    username = profile.username || "";
    record = character;
    if (!character) {
        $("status").textContent = "That character is not on this account.";
        return;
    }
    $("form").visibility.onchange = syncProtectionOptions;
    $("art-visibility").onchange = syncProtectionOptions;
    $("form").offerKind.onchange = () => { $("character-sale-fields").hidden = $("form").offerKind.value === "none"; };
    $("art-offer").onchange = () => { $("image-sale-fields").hidden = $("art-offer").value === "none"; };
    $("remove").onclick = async () => {
        if (!confirm(`Delete “${record.displayName}”? Its uploaded artwork will stay in My art.`)) return;
        $("remove").disabled = true;
        try {
            await deleteCharacter(supabase, userId, characterId);
            location.href = "/artist";
        } catch (error) {
            $("status").textContent = error.message || "Could not delete the character.";
            $("remove").disabled = false;
        }
    };
    fill(character);
    $("form").hidden = false;
    $("status").textContent = "";
    await refreshArt();

    $("form").addEventListener("submit", (event) => {
        event.preventDefault();
        const form = event.currentTarget;
        $("status").textContent = "Saving…";
        void updateCharacter(supabase, userId, characterId, {
            displayName: form.displayName.value,
            summary: form.summary.value,
            kind: form.kind.value,
            visibility: form.visibility.value,
            tradePolicy: form.tradePolicy.value,
            termsText: form.termsText.value,
            sortKey: Number(form.sortKey.value),
            offerKind: form.offerKind.value,
            offerStatus: form.offerStatus.value,
            priceLabel: form.priceLabel.value,
            checkoutUrl: form.checkoutUrl.value,
            fields: {
                ...(record?.fields || {}),
                galleryCoverId: $("gallery-cover").value,
                reference: form.refEnabled.checked ? {
                    enabled: true, sheet: $("ref-sheet").value, notes: form.refNotes.value.trim(),
                    credit: form.refCredit.value.trim(), palette: paletteColors(form.refPalette.value),
                } : {},
                overview: form.overview.value,
                design: form.design.value,
                personality: form.personality.value,
                history: form.history.value,
            },
        }).then((saved) => {
            record = saved;
            fill(saved);
            paintArt(galleryOrder(artRows, saved.fields.galleryCoverId));
            const portraitHidden = saved.visibility === "public" && saved.portraitUrl && !saved.fields?.portraitProtection;
            $("status").textContent = portraitHidden
                ? "Saved. The public page hides this portrait until you upload a Glaze or Nightshade export."
                : "Saved.";
        }).catch((error) => {
            $("status").textContent = error.message || "Could not save.";
        });
    });

    $("portrait-file").addEventListener("change", () => {
        const file = $("portrait-file").files?.[0];
        if (!file) return;
        const makingPublic = $("form").visibility.value === "public";
        if (makingPublic && !$("portrait-ack").checked) {
            $("status").textContent = "A public portrait has to be a Glaze or Nightshade export. Check the box, or keep the character private.";
            return;
        }
        $("status").textContent = "Uploading portrait…";
        const protection = makingPublic && $("portrait-ack").checked ? $("portrait-protection").value : null;
        void uploadArtistImage(supabase, userId, file)
            .then((uploaded) => updateCharacter(supabase, userId, characterId, {
                portraitUrl: uploaded.url,
                fields: { ...(record?.fields || {}), portraitProtection: protection },
            }))
            .then((saved) => {
                record = saved;
                paintPortrait(saved.portraitUrl);
                $("status").textContent = "Portrait saved.";
            })
            .catch((error) => { $("status").textContent = error.message || "Portrait upload failed."; });
    });

    const picker = $("art-file");
    if (params.get("section") === "upload") picker.focus();
    let queue = [];
    picker.onchange = () => {
        $("upload-queue").replaceChildren();
        queue = Array.from(picker.files, file => {
            const box = document.createElement("fieldset");
            const title = document.createElement("legend");
            title.textContent = file.name;
            const caption = fieldInput("Caption", "", 2000);
            const credit = fieldInput("Artist credit", "", 200);
            const category = fieldSelect("Image type", "finished", categories);
            const source = sourceField(Object.hasOwn(artSources, params.get("source")) ? params.get("source") : "own", credit);
            box.append(title, caption.wrap, source.wrap, credit.wrap, category.wrap);
            $("upload-queue").append(box);
            return { id: `art_${crypto.randomUUID()}`, file, box, caption, credit, source, category };
        });
    };
    $("art-add").onclick = async () => {
        if (!queue.length) { $("status").textContent = "Choose one or more images."; return; }
        const visibility = $("art-visibility").value;
        const acknowledged = $("art-ack").checked;
        if (visibility === "public" && !acknowledged) {
            $("status").textContent = "Confirm that every public image is a protected export.";
            return;
        }
        const total = queue.length;
        const common = { characterId, visibility, protectionDeclared: visibility === "public" && acknowledged ? $("art-protection").value : null,
            offerKind: $("art-offer").value, offerStatus: $("art-status").value, priceLabel: $("art-price").value };
        try {
            if (queue.some(item => !validCredit(item.source, item.credit))) return;
            common.checkoutUrl = common.offerKind === "none" ? "" : requireCheckoutUrl($("art-url").value);
            for (const item of queue) assertArtistImage(item.file);
            picker.disabled = $("art-add").disabled = true;
            while (queue.length) {
                const item = queue[0];
                $("status").textContent = `Uploading ${total - queue.length + 1} of ${total}…`;
                item.uploaded ||= await uploadArtistImage(supabase, userId, item.file);
                await addArtwork(supabase, userId, { ...common, id: item.id, storagePath: item.uploaded.path, publicUrl: item.uploaded.url,
                    source: item.source.select.value, caption: item.caption.input.value, credit: item.credit.input.value, category: item.category.select.value });
                queue.shift();
                item.box.remove();
            }
            picker.value = "";
            $("art-ack").checked = false;
            $("status").textContent = `Added ${total} image${total === 1 ? "" : "s"}.`;
        } catch (error) {
            $("status").textContent = `${queue[0]?.file.name || "Upload"}: ${error.message}`;
        } finally {
            picker.disabled = $("art-add").disabled = false;
            await refreshArt().catch(error => { $("status").textContent = error.message; });
        }
    };

}

void boot().catch((error) => { $("status").textContent = error.message || "Could not open this character."; });
