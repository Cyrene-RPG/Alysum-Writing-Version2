import test from "node:test";
import assert from "node:assert/strict";
import { artworkAttribution, byOtherArtist, availability, curatedRoster, galleryOrder, paletteColors } from "../../artist/showcase.js";

test("gallery cover leads ordered art without rearranging the input", () => {
    const rows = [{ id: "a", position: 3 }, { id: "b", position: 9 }, { id: "c", position: 1 }];
    assert.deepEqual(galleryOrder(rows, "b").map(row => row.id), ["b", "c", "a"]);
    assert.equal(rows[0].id, "a");
});

test("pins precede profile order and missing pins leave the ordered cast intact", () => {
    const rows = [{ id: "a", sortKey: 8 }, { id: "b", sortKey: 1 }];
    assert.equal(curatedRoster(rows, { pin: "a" })[0].id, "a");
    assert.equal(curatedRoster(rows, { pin: "removed" })[0].id, "b");
});

test("reference palette accepts six-digit colors and availability includes closed offers", () => {
    assert.deepEqual(paletteColors("#123456, red #FFFFFF"), ["#123456", "#FFFFFF"]);
    assert.equal(availability({ offerKind: "adopt", offerStatus: "closed" }), "Claimed");
    assert.equal(availability({ offerKind: "none" }), "");
});

test("commission credit names the actual artist; legacy credits preserve unknown authorship", () => {
    const commission = { source: "commission", credit: "Mira" };
    assert.equal(byOtherArtist(commission), true);
    assert.equal(artworkAttribution(commission), "Commission · By Mira");
    assert.equal(byOtherArtist({ credit: "Mira" }), false);
    assert.equal(artworkAttribution({ credit: "Mira" }), "By Mira");
});
