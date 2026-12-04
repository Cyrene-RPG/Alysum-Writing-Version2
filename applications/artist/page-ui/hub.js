import { supabase } from "/core/authentication/client.js";
import { resolveStudioSession } from "/core/desktop/studio-session.js";
import { goToLogin } from "/core/desktop/app.js";
import { userHasArtistAccess } from "@alysum/artist/access.js";
import { ARTIST_FOCUS_OPTIONS, CHARACTER_KINDS } from "@alysum/artist/constants.js";
import { normalizeArtistFocus } from "@alysum/artist/normalize.js";
import {
    createCharacter,
    createCharacterFolder,
    deleteCharacterFolder,
    listCharacterFolders,
    updateCharacter,
    fetchArtistHubProfile,
    listMyCharacters,
    saveArtistBio,
    saveArtistFocus,
} from "@alysum/artist/character-store.js";
import { listArtworks } from "@alysum/artist/artwork-store.js";
import { publicArtistUrl, publicGalleryUrl } from "@alysum/artist/public-profile.js";
import { fetchCommissionSettings, saveCommissionSettings } from "@alysum/artist/shop.js";

import { availability } from "@alysum/artist/showcase.js";

const $ = (id) => document.getElementById(id);

function kindLabel(id) {
    return CHARACTER_KINDS.find((item) => item.id === id)?.label || id;
}

function card(character) {
    const link = document.createElement("a");
    link.className = "artist-card" + (character.portraitUrl ? " has-art" : "");
    link.href = `/artist-character?id=${encodeURIComponent(character.id)}`;
    if (character.portraitUrl) {
        const img = document.createElement("img");
        img.src = character.portraitUrl;
        img.alt = "";
        link.append(img);
    }
    const title = document.createElement("h2");
    title.textContent = character.displayName;
    const meta = document.createElement("p");
    const offer = character.offerKind === "adopt"
        ? "Up for adoption"
        : character.offerKind === "buy"
            ? "For sale"
            : "";
    meta.textContent = [kindLabel(character.kind), character.visibility, offer, availability(character), character.offerKind !== "none" && character.priceLabel].filter(Boolean).join(" · ");
    link.append(title, meta);
    return link;
}

function fillFolderSelect(select, folders, value, filter = false) {
    select.replaceChildren();
    if (filter) select.add(new Option("All characters", "*"));
    select.add(new Option("Unfiled", ""));
    for (const folder of folders) select.add(new Option(folder.name, folder.id));
    select.value = value;
}

function mountShelf(userId, characters, folders, settings) {
    const shelf = $("artist-shelf");
    const filter = $("artist-folder-filter");
    const choices = folders || [];
    const moving = new Set();
    const remove = $("artist-delete-folder");
    let deleting = false;
    const hasFolder = (id) => choices.some((folder) => folder.id === id);
    fillFolderSelect(filter, choices, "*", true);
    $("artist-folder-tools").hidden = !folders;
    $("artist-create-folder-field").hidden = !folders;

    function render() {
        remove.hidden = !hasFolder(filter.value);
        remove.disabled = deleting;
        const selected = choices.find(folder => folder.id === filter.value);
        $("folder-cover-field").hidden = !selected;
        const tiles = $("folder-tiles");
        tiles.replaceChildren();
        if (selected) {
            const cover = $("folder-cover");
            cover.replaceChildren(new Option("Automatic", ""));
            for (const item of characters.filter(c => c.folderId === selected.id && c.portraitUrl)) {
                cover.add(new Option(item.displayName, item.id));
            }
            cover.value = selected.cover_character_id || "";
            cover.onchange = async () => {
                const value = cover.value || null;
                cover.disabled = true;
                try {
                    const { error } = await supabase.from("artist_character_folders").update({ cover_character_id: value })
                        .eq("owner_id", userId).eq("id", selected.id).select("id").single();
                    if (error) throw error;
                    selected.cover_character_id = value;
                } catch (error) {
                    $("artist-status").textContent = error.message || "Could not save cover.";
                } finally { cover.disabled = false; render(); }
            };
        } else if (filter.value === "*") {
            for (const folder of choices) {
                const members = characters.filter(c => c.folderId === folder.id);
                const cover = members.find(c => c.id === folder.cover_character_id && c.portraitUrl) || members.find(c => c.portraitUrl);
                const tile = document.createElement("button");
                tile.type = "button";
                tile.className = "artist-folder-tile";
                if (cover) {
                    const img = document.createElement("img");
                    img.src = cover.portraitUrl;
                    img.alt = "";
                    tile.append(img);
                }
                const title = document.createElement("strong");
                title.textContent = folder.name;
                const count = document.createElement("small");
                count.textContent = `${members.length} character${members.length === 1 ? "" : "s"}`;
                tile.append(title, count);
                tile.onclick = () => { filter.value = folder.id; render(); filter.focus(); };
                tiles.append(tile);
            }
        }
        const featured = $("showcase-folder");
        const previous = featured.options.length ? featured.value : settings.folder;
        featured.replaceChildren(new Option("None", ""));
        for (const folder of choices) featured.add(new Option(folder.name, folder.id));
        featured.value = previous || "";
        shelf.replaceChildren();
        const create = document.createElement("button");
        create.type = "button";
        create.className = "artist-new";
        create.innerHTML = `<span class="artist-plus" aria-hidden="true">+</span><span>New character</span>`;
        create.onclick = () => {
            fillFolderSelect($("artist-create-folder"), choices, filter.value === "*" ? "" : filter.value);
            $("artist-create-error").textContent = "";
            $("artist-create").showModal();
        };
        shelf.append(create);
        const draw = document.createElement("a");
        draw.className = "artist-new";
        draw.href = "/artist-draw";
        draw.innerHTML = `<span class="artist-plus" aria-hidden="true">+</span><span>New canvas</span>`;
        shelf.append(draw);
        let count = 0;
        for (const character of characters) {
            const folderId = hasFolder(character.folderId) ? character.folderId : "";
            if (filter.value !== "*" && filter.value !== folderId) continue;
            count++;
            const link = card(character);
            if (!choices.length) {
                shelf.append(link);
                continue;
            }
            const group = document.createElement("div");
            group.className = "artist-filed-card";
            const label = document.createElement("label");
            label.className = "artist-field";
            label.textContent = "Folder";
            const select = document.createElement("select");
            select.setAttribute("aria-label", `Folder for ${character.displayName}`);
            fillFolderSelect(select, choices, folderId);
            select.disabled = moving.has(character.id);
            select.onchange = async () => {
                moving.add(character.id);
                select.disabled = true;
                try {
                    const saved = await updateCharacter(supabase, userId, character.id, { folderId: select.value || null });
                    character.folderId = saved.folderId;
                    $("artist-status").textContent = `Moved ${character.displayName}.`;
                } catch (error) {
                    $("artist-status").textContent = error.message || "Could not move character.";
                } finally {
                    moving.delete(character.id);
                    render();
                }
            };
            label.append(select);
            group.append(link, label);
            shelf.append(group);
        }
        $("artist-count").textContent = String(count);
    }
    filter.onchange = render;
    render();
    if (!folders) return;

    remove.onclick = async () => {
        const folder = choices.find((item) => item.id === filter.value);
        if (deleting || !folder || !window.confirm(`Delete “${folder.name}”? Its characters will move to Unfiled.`)) return;
        deleting = true;
        remove.disabled = true;
        try {
            await deleteCharacterFolder(supabase, userId, folder.id);
            choices.splice(choices.indexOf(folder), 1);
            for (const character of characters) {
                if (character.folderId === folder.id) character.folderId = null;
            }
            fillFolderSelect(filter, choices, filter.value === folder.id ? "" : filter.value, true);
            $("artist-status").textContent = `Deleted “${folder.name}”.`;
            filter.focus();
        } catch (error) {
            $("artist-status").textContent = error.message || "Could not delete folder.";
        } finally {
            deleting = false;
            render();
        }
    };

    const dialog = $("artist-folder-dialog");
    const form = $("artist-folder-form");
    $("artist-new-folder").onclick = () => {
        form.reset();
        $("artist-folder-error").textContent = "";
        dialog.showModal();
    };
    $("artist-folder-cancel").onclick = () => dialog.close();
    form.onsubmit = async (event) => {
        event.preventDefault();
        const submit = form.querySelector('[type="submit"]');
        submit.disabled = true;
        try {
            const folder = await createCharacterFolder(supabase, userId, new FormData(form).get("name"));
            choices.push(folder);
            choices.sort((a, b) => a.name.localeCompare(b.name));
            fillFolderSelect(filter, choices, folder.id, true);
            render();
            dialog.close();
            $("artist-status").textContent = `Created folder “${folder.name}”.`;
        } catch (error) {
            $("artist-folder-error").textContent = error.message || "Could not create folder.";
        } finally {
            submit.disabled = false;
        }
    };
}

function paintStats(characters, artworks) {
    const stats = $("artist-stats");
    const rows = [
        [characters.length, "Characters"],
        [characters.filter((c) => c.visibility === "public").length, "Public"],
        [artworks.length, "Images"],
    ];
    stats.replaceChildren();
    for (const [num, label] of rows) {
        const cell = document.createElement("div");
        cell.className = "artist-stat";
        const strong = document.createElement("strong");
        strong.textContent = String(num);
        const span = document.createElement("span");
        span.textContent = label;
        cell.append(strong, span);
        stats.append(cell);
    }
}

async function showHub(userId, profile) {
    $("artist-focus").hidden = true;
    $("artist-hub").hidden = false;
    $("artist-gate").hidden = true;
    const focus = ARTIST_FOCUS_OPTIONS.find((item) => item.id === profile.artistFocus);
    $("artist-focus-label").textContent = focus ? focus.title : "Roster";
    $("artist-bio").value = profile.artistBio || "";
    if (profile.username) {
        $("artist-public-link").href = publicArtistUrl(profile.username);
        $("artist-shop-link").href = publicGalleryUrl(profile.username);
    }
    const shop = await fetchCommissionSettings(supabase, userId);
    $("commission-open").checked = shop.commissionOpen;
    $("commission-summary").value = shop.commissionSummary || "";
    $("commission-prices").value = shop.commissionPrices || "";
    $("commission-url").value = shop.commissionUrl || "";
    $("commission-slots").value = shop.commissionSlots == null ? "" : String(shop.commissionSlots);
    const [characters, artworks, folders] = await Promise.all([
        listMyCharacters(supabase, userId),
        listArtworks(supabase, userId).catch(() => []),
        listCharacterFolders(supabase, userId).catch(() => {
            $("artist-status").textContent = "Folders could not be loaded. Reload to try again.";
            return null;
        }),
    ]);
    const settings = profile.showcase || {};
    const pin = $("showcase-pin");
    pin.replaceChildren(new Option("None", ""));
    for (const character of characters.filter(c => c.visibility === "public")) pin.add(new Option(character.displayName, character.id));
    pin.value = settings.pin || "";
    $("showcase-title").value = settings.title || "";
    $("showcase-first").value = settings.first || "cast";
    $("showcase-form").onsubmit = async event => {
        event.preventDefault();
        const artist_showcase = { pin: pin.value, folder: $("showcase-folder").value,
            title: $("showcase-title").value.trim(), first: $("showcase-first").value };
        const { error } = await supabase.from("users").update({ artist_showcase }).eq("id", userId);
        $("artist-status").textContent = error ? error.message : "Profile layout saved.";
    };
    mountShelf(userId, characters, folders, settings);
    paintStats(characters, artworks);
}

function mountFocus(userId) {
    const grid = $("artist-focus-grid");
    grid.replaceChildren();
    for (const option of ARTIST_FOCUS_OPTIONS) {
        const button = document.createElement("button");
        button.type = "button";
        const title = document.createElement("strong");
        title.textContent = option.title;
        const copy = document.createElement("span");
        copy.textContent = option.description;
        button.append(title, copy);
        button.addEventListener("click", () => {
            $("artist-gate").hidden = false;
            $("artist-gate").textContent = "Saving…";
            void saveArtistFocus(supabase, userId, option.id)
                .then(() => boot())
                .catch((error) => {
                    $("artist-gate").textContent = error.message || "Could not save.";
                });
        });
        grid.append(button);
    }
    $("artist-focus").hidden = false;
    $("artist-hub").hidden = true;
    $("artist-gate").hidden = true;
}

async function boot() {
    const session = await Promise.race([
        resolveStudioSession(supabase),
        new Promise((_, reject) => {
            setTimeout(() => reject(new Error("Sign-in check stalled. Reload this page.")), 8000);
        }),
    ]);
    if (session.mode !== "cloud" || !session.user?.id) {
        $("artist-gate").textContent = "Sign in to open Artist.";
        if (session.mode === "none") goToLogin("/artist");
        return;
    }
    const userId = session.user.id;
    let profile;
    try {
        profile = await fetchArtistHubProfile(supabase, userId);
    } catch (error) {
        $("artist-gate").textContent = error.message || "Could not load your artist profile.";
        return;
    }
    if (!userHasArtistAccess(profile.accountType)) {
        $("artist-gate").textContent = "This account does not include Artist. Change it in Settings → Account focus.";
        return;
    }
    if (!profile.artistHubReady || !normalizeArtistFocus(profile.artistFocus)) {
        mountFocus(userId);
        return;
    }
    try {
        await showHub(userId, profile);
    } catch (error) {
        $("artist-gate").hidden = false;
        $("artist-gate").textContent = error.message || "Could not load characters.";
    }
    $("artist-change-focus").onclick = () => mountFocus(userId);
    $("artist-save-shop").onclick = () => {
        $("artist-status").textContent = "Saving commissions…";
        void saveCommissionSettings(supabase, userId, {
            commissionOpen: $("commission-open").checked,
            commissionSummary: $("commission-summary").value,
            commissionPrices: $("commission-prices").value,
            commissionUrl: $("commission-url").value,
            commissionSlots: $("commission-slots").value,
        }).then(() => {
            $("artist-status").textContent = "Commissions saved.";
        }).catch((error) => {
            $("artist-status").textContent = error.message || "Could not save commissions.";
        });
    };
    $("artist-save-bio").onclick = () => {
        $("artist-status").textContent = "Saving bio…";
        void saveArtistBio(supabase, userId, $("artist-bio").value)
            .then(() => { $("artist-status").textContent = "Bio saved."; })
            .catch((error) => { $("artist-status").textContent = error.message || "Could not save bio."; });
    };
    $("artist-create-form").onsubmit = (event) => {
        event.preventDefault();
        const data = new FormData(event.currentTarget);
        $("artist-status").textContent = "Creating…";
        void createCharacter(supabase, userId, {
            displayName: data.get("name"),
            kind: data.get("kind"),
            folderId: data.get("folder") || null,
        }).then((character) => {
            location.href = `/artist-character?id=${encodeURIComponent(character.id)}`;
        }).catch((error) => {
            $("artist-create-error").textContent = error.message || "Could not create that character.";
        });
    };
}

$("artist-create-cancel").addEventListener("click", () => $("artist-create").close());
void boot().catch((error) => {
    $("artist-gate").hidden = false;
    $("artist-gate").textContent = error.message || "Artist did not open. Reload the page.";
});
