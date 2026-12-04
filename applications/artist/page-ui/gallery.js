import { supabase } from "/core/authentication/client.js";
import { resolveStudioSession } from "/core/desktop/studio-session.js";
import { goToLogin } from "/core/desktop/app.js";
import { listArtworks } from "@alysum/artist/artwork-store.js";

import { listMyCharacters } from "@alysum/artist/character-store.js";

import { artworkAttribution, byOtherArtist } from "@alysum/artist/showcase.js";

const status = document.getElementById("status");
const grid = document.getElementById("grid");

function paint(rows) {
    const credited = document.getElementById("credited-grid");
    credited.replaceChildren();
    document.getElementById("credited-section").hidden = !rows.some(byOtherArtist);
    grid.replaceChildren();
    for (const art of rows) {
        const figure = document.createElement("a");
        figure.className = "artist-shot";
        const characterId = art.characterId || art.tags[0];
        figure.href = characterId ? `/artist-character?id=${encodeURIComponent(characterId)}` : art.publicUrl;
        figure.setAttribute("aria-label", art.caption || "Open image");
        if (art.publicUrl) {
            const img = document.createElement("img");
            img.src = art.publicUrl;
            img.alt = art.caption || "";
            figure.append(img);
        }
        const tile = document.createElement("div");
        tile.append(figure);
        const attribution = artworkAttribution(art);
        if (attribution) {
            const caption = document.createElement("p");
            caption.className = "artist-art-caption";
            caption.textContent = attribution;
            tile.append(caption);
        }
        (byOtherArtist(art) ? credited : grid).append(tile);
    }
    status.textContent = rows.length ? "" : "Start your collection by drawing or adding character artwork.";
    status.hidden = Boolean(rows.length);
    const count = document.getElementById("art-count");
    count.textContent = `${rows.length} ${rows.length === 1 ? "image" : "images"}`;
    count.hidden = false;
    document.getElementById("art-actions").hidden = false;
}

async function boot() {
    const session = await resolveStudioSession(supabase);
    if (!session.user?.id || session.mode !== "cloud") {
        goToLogin("/artist-gallery");
        return;
    }
    try {
        const [characters, artworks] = await Promise.all([
            listMyCharacters(supabase, session.user.id), listArtworks(supabase, session.user.id),
        ]);
        const picker = document.getElementById("gallery-character");
        for (const character of characters) picker.add(new Option(character.displayName, character.id));
        document.getElementById("gallery-add").hidden = !characters.length;
        paint(artworks);
    } catch (error) {
        status.textContent = error.message || "Could not load the gallery.";
    }
}

void boot();
