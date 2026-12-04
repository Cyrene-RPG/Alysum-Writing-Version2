import { offerPatch, rethrowGallery } from "./offers.js";

function mapArtwork(row) {
    if (!row) return null;
    return {
        ownerId: row.owner_id,
        id: row.id,
        characterId: row.character_id || null,
        source: row.art_source || "",
        credit: row.artist_credit || "",
        category: row.category || "finished",
        position: row.gallery_position || 0,
        tags: (row.artist_artwork_tags || []).map(tag => tag.character_id),
        storagePath: row.storage_path || "",
        publicUrl: row.public_url || "",
        caption: row.caption || "",
        visibility: row.visibility,
        protectionDeclared: row.protection_declared || null,
        offerKind: row.offer_kind || "none",
        offerStatus: row.offer_status || "available",
        priceLabel: row.price_label || "",
        checkoutUrl: row.checkout_url || "",
        createdAt: row.created_at,
    };
}

async function readArtworks(supabase, ownerId, characterId, publicOnly) {
    const source = characterId
        ? supabase.rpc("artist_character_images", { artist: ownerId, character_key: characterId })
        : supabase.from("artist_artworks");
    const columns = publicOnly ? "*" : "*, artist_artwork_tags(character_id)";
    let query = source.select(columns).eq("owner_id", ownerId);
    if (publicOnly) query = query.eq("visibility", "public").not("protection_declared", "is", null);
    const { data, error } = await query.order("created_at", { ascending: false });
    if (error) throw error;
    return (data || []).map(mapArtwork).filter(Boolean);
}

export function listArtworks(supabase, ownerId, characterId = "") {
    return readArtworks(supabase, ownerId, characterId, false);
}

export function listPublicArtworks(supabase, ownerId, characterId = "") {
    return readArtworks(supabase, ownerId, characterId, true);
}

export async function addArtwork(supabase, ownerId, input) {
    const visibility = input.visibility || "private";
    const protection = input.protectionDeclared || null;
    if (visibility === "public" && !protection) {
        throw new Error("Public images must be a Glaze and/or Nightshade export. Check the protection box first.");
    }
    const id = input.id || `art_${crypto.randomUUID().replace(/-/g, "").slice(0, 12)}`;
    const row = {
        owner_id: ownerId,
        id,
        ...(input.source ? { art_source: input.source } : {}),
        artist_credit: String(input.credit || "").trim().slice(0, 200),
        category: input.category || "finished",
        character_id: input.characterId || null,
        storage_path: input.storagePath || "",
        public_url: input.publicUrl || "",
        caption: String(input.caption || "").slice(0, 2000),
        visibility,
        protection_declared: protection,
        updated_at: new Date().toISOString(),
        ...offerPatch(input, { allowAdopt: false }),
    };
    const { data, error } = await supabase.from("artist_artworks").insert(row).select("*").single();
    if (error?.code === "23505" && input.id) {
        const existing = await supabase.from("artist_artworks").select("*")
            .eq("owner_id", ownerId).eq("id", id).eq("storage_path", row.storage_path).maybeSingle();
        if (existing.data) return mapArtwork(existing.data);
    }
    if (error) rethrowGallery(error);
    return mapArtwork(data);
}

export async function updateArtwork(supabase, ownerId, artworkId, input) {
    const row = {
        updated_at: new Date().toISOString(),
        ...offerPatch(input, { allowAdopt: false }),
    };
    if (input.caption != null) row.caption = String(input.caption).slice(0, 2000);
    if (input.visibility != null) row.visibility = input.visibility;
    if (input.protectionDeclared != null) row.protection_declared = input.protectionDeclared;
    if (row.visibility === "public" && input.protectionDeclared === null) {
        throw new Error("Public images must be a Glaze and/or Nightshade export. Check the protection box first.");
    }
    const { data, error } = await supabase
        .from("artist_artworks")
        .update(row)
        .eq("owner_id", ownerId)
        .eq("id", artworkId)
        .select("*")
        .single();
    if (error) rethrowGallery(error);
    return mapArtwork(data);
}

export async function deleteArtwork(supabase, ownerId, artworkId) {
    const { error } = await supabase
        .from("artist_artworks")
        .delete()
        .eq("owner_id", ownerId)
        .eq("id", artworkId);
    if (error) throw error;
}
