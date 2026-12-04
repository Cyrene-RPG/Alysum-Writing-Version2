export const artCategories = {
    finished: "Finished piece", reference: "Reference sheet", sketch: "Sketch",
    outfit: "Alternate outfit", portrait: "Portrait",
};

export function galleryOrder(rows, coverId) {
    return [...rows].sort((a, b) => Number(b.id === coverId) - Number(a.id === coverId)
        || a.position - b.position || String(b.createdAt).localeCompare(String(a.createdAt)));
}

export function curatedRoster(rows, settings = {}) {
    return [...rows].sort((a, b) => Number(b.id === settings.pin) - Number(a.id === settings.pin)
        || a.sortKey - b.sortKey);
}

export function availability(character) {
    if (!character.offerKind || character.offerKind === "none") return "";
    return ({ pending: "On hold", closed: "Claimed" })[character.offerStatus] || "Available";
}

export function paletteColors(value) {
    return String(value || "").split(/[\s,]+/).filter(color => /^#[0-9a-f]{6}$/i.test(color)).slice(0, 16);
}
