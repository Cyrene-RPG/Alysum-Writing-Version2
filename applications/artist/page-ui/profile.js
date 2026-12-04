import { supabase } from "/core/authentication/client.js";
import { resolveStudioSession } from "/core/desktop/studio-session.js";
import { listPublicCharacters } from "@alysum/artist/character-store.js";
import { findUserByHandle, findUserById, publicCharacterUrl, publicGalleryUrl } from "@alysum/artist/public-profile.js";
import { fetchCommissionSettings, loadPublicGallery } from "@alysum/artist/shop.js";
import { portraitIsProtected } from "@alysum/artist/offers.js";
import { paintOfferGrid } from "./offer-cards.js";
import { useOwnerNav } from "./pfp.js";

import { availability, curatedRoster } from "@alysum/artist/showcase.js";

const params = new URLSearchParams(location.search);
const status = document.getElementById("status");

async function signedInId() {
    try {
        const session = await Promise.race([
            resolveStudioSession(supabase),
            new Promise((resolve) => setTimeout(() => resolve(null), 4000)),
        ]);
        return session?.user?.id || "";
    } catch {
        return "";
    }
}

function paint(user, characters, gallery, mine, contact) {
    document.getElementById("public-name").textContent=user.displayName;
    const avatar=document.getElementById("public-avatar"); if(user.imageUrl){try{const url=new URL(user.imageUrl);if(url.protocol==="https:"){avatar.src=url.href;avatar.hidden=false;}}catch{}}
    const message=document.getElementById("message-artist");message.href="/inbox?view=messages&to="+encodeURIComponent(user.id);message.hidden=mine;
    const external=document.getElementById("external-contact");try{const url=new URL(contact?.commissionUrl);if(url.protocol==="https:"||url.protocol==="http:"){external.href=url.href;external.hidden=false;}}catch{}
    document.getElementById("commission-info").textContent=contact?.commissionOpen?["Open for commissions",contact.commissionSummary,contact.commissionPrices].filter(Boolean).join("\n"):"";
    document.title = `${user.displayName} — Alysum`;
    document.getElementById("name").textContent = user.displayName;
    document.getElementById("handle").textContent = user.username ? `@${user.username}` : "";
    const bio = document.getElementById("bio");
    bio.hidden = !user.artistBio;
    bio.textContent = user.artistBio || "";
    const profileUrl = `/artist-profile?u=${encodeURIComponent(user.username || "")}`;
    const profileLink = document.getElementById("profile-link");
    profileLink.href = profileUrl;
    const galleryUrl = publicGalleryUrl(user.username);
    document.querySelectorAll("[data-artist-shop]").forEach((link) => {
        link.href = galleryUrl;
    });
    useOwnerNav(mine);
    const preview = [...(gallery?.adopt || []), ...(gallery?.buy || [])].slice(0, 4);
    const listed = document.getElementById("listed");
    listed.hidden = preview.length === 0;
    paintOfferGrid(document.getElementById("shop"), preview);
    const shelf = document.getElementById("shelf");
    shelf.replaceChildren();
    const settings = user.showcase || {};
    if (settings.first === "offers") document.getElementById("characters").before(listed);
    const collection = document.getElementById("collection");
    const collectionGrid = document.getElementById("collection-grid");
    document.getElementById("collection-name").textContent = settings.title || "Featured collection";
    collectionGrid.replaceChildren();
    for (const character of curatedRoster(characters, settings)) {
        const link = document.createElement("a");
        const showArt = Boolean(character.portraitUrl) && portraitIsProtected(character);
        link.className = "artist-card" + (showArt ? " has-art" : "");
        link.href = publicCharacterUrl(user.username, character.slug);
        if (showArt) {
            const img = document.createElement("img");
            img.src = character.portraitUrl;
            img.alt = "";
            link.append(img);
        }
        const title = document.createElement("h2");
        title.textContent = character.displayName;
        const meta = document.createElement("p");
        meta.textContent = [character.id === settings.pin ? "Pinned" : "", character.summary || character.kind,
            availability(character), character.offerKind !== "none" && character.priceLabel].filter(Boolean).join(" · ");
        link.append(title, meta);
        shelf.append(link);
        if (settings.folder && character.folderId === settings.folder) collectionGrid.append(link.cloneNode(true));
    }
    collection.hidden = !collectionGrid.childElementCount;
    if (settings.first === "offers") listed.after(collection);
    if (!characters.length) {
        const empty = document.createElement("p");
        empty.className = "artist-empty-card";
        empty.textContent = "No public characters yet.";
        shelf.append(empty);
    }
    document.getElementById("sheet").hidden = false;
    status.hidden = true;
}

async function boot() {
    const handle = params.get("u") || "";
    const id = params.get("id") || "";
    const user = handle
        ? await findUserByHandle(supabase, handle)
        : await findUserById(supabase, id);
    if (!user) {
        status.textContent = "Artist not found.";
        return;
    }
    const [characters, gallery, mineId, contact] = await Promise.all([
        listPublicCharacters(supabase, user.id),
        loadPublicGallery(supabase, user).catch(() => null),
        signedInId(),
        fetchCommissionSettings(supabase,user.id).catch(()=>null),
    ]);
    paint(user, characters, gallery, Boolean(mineId) && mineId === user.id, contact);
}

void boot().catch((error) => { status.textContent = error.message || "Could not load this page."; });
