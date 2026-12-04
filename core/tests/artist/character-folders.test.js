import test from "node:test";
import assert from "node:assert/strict";
import { createCharacter, createCharacterFolder, updateCharacter } from "../../artist/character-store.js";

function store(table) {
    let row;
    const filters = {};
    const query = {
        insert(value) { row = value; return this; },
        update(value) { row = value; return this; },
        eq(key, value) { filters[key] = value; return this; },
        select() { return this; },
        single() { return { data: row }; },
    };
    return {
        from(name) { assert.equal(name, table); return query; },
        filters,
        get row() { return row; },
    };
}

test("folder creation trims names and scopes them to the artist", async () => {
    const db = store("artist_character_folders");
    await assert.rejects(createCharacterFolder(db, "owner", "   "), /folder name/);
    await createCharacterFolder(db, "owner", "  Story cast  ");
    assert.deepEqual(db.row, { owner_id: "owner", name: "Story cast" });
});

test("characters can be created in a folder, moved, and unfiled", async () => {
    const db = store("artist_characters");
    const created = await createCharacter(db, "owner", { displayName: "Ash", folderId: "a" });
    assert.equal(created.folderId, "a");
    const moved = await updateCharacter(db, "owner", created.id, { folderId: "b" });
    assert.deepEqual(db.filters, { owner_id: "owner", id: created.id });
    assert.equal(moved.folderId, "b");
    await updateCharacter(db, "owner", created.id, { folderId: null });
    assert.equal(db.row.folder_id, null);
    await updateCharacter(db, "owner", created.id, { summary: "Updated" });
    assert.equal(Object.hasOwn(db.row, "folder_id"), false);
});
