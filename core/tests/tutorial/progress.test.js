import test from "node:test";
import assert from "node:assert/strict";
import { createTutorialProgress } from "../../tutorial/progress.js";

function memoryStorage() {
    const values = new Map();
    return { getItem: key => values.get(key) || null, setItem: (key, value) => values.set(key, value) };
}

test("a paused tutorial resumes the same book after reload and accounts stay separate", () => {
    const storage = memoryStorage();
    const first = createTutorialProgress({ userId: "writer-one", storage });
    assert.equal(first.read(), null);
    first.start(); first.move(1); first.attachBook("first-book"); first.move(4); first.pause();
    const reloaded = createTutorialProgress({ userId: "writer-one", storage });
    assert.equal(reloaded.read().status, "paused");
    assert.equal(reloaded.resume().step, 4);
    assert.equal(reloaded.read().bookId, "first-book");
    assert.equal(createTutorialProgress({ userId: "writer-two", storage }).read(), null);
});

test("dismissal and completion persist without reopening a tutorial", () => {
    const storage = memoryStorage();
    const progress = createTutorialProgress({ userId: "writer", storage });
    progress.dismiss();
    assert.equal(createTutorialProgress({ userId: "writer", storage }).read().status, "dismissed");
    progress.start(); progress.move(1); progress.attachBook("book");
    assert.equal(progress.complete().status, "active", "early completion must not succeed");
    progress.move(6); progress.complete();
    assert.equal(createTutorialProgress({ userId: "writer", storage }).read().status, "completed");
    assert.equal(progress.start().bookId, "", "replay begins with a fresh book choice");
});

test("broken or outdated progress is ignored rather than blocking the application", () => {
    for (const raw of ["broken", "null", "{}", '{"version":99}', JSON.stringify({version:1,status:"active",step:4,bookId:""}), JSON.stringify({version:1,status:"active",step:200,bookId:"book"})]) {
        const progress = createTutorialProgress({ storage: { getItem: () => raw } });
        assert.equal(progress.read(), null);
    }
    const progress = createTutorialProgress({ storage: {getItem() { throw Error("blocked"); }, setItem() { throw Error("quota"); }} });
    progress.start(); progress.move(1); progress.attachBook("book"); progress.pause();
    assert.equal(progress.resume().bookId, "book");
});

test("invalid transitions cannot attach a book or erase a completed tutorial", () => {
    const progress = createTutorialProgress({ storage: memoryStorage() });
    progress.start(); progress.attachBook("too-early"); progress.move(3);
    assert.equal(progress.read().step, 0);
    progress.move(1); progress.attachBook("book"); progress.move(-1); progress.move(NaN);
    assert.equal(progress.read().step, 2);
    progress.pause(); progress.move(5);
    assert.equal(progress.read().step, 2);
    const copy = progress.read(); copy.bookId = "mutated";
    assert.equal(progress.read().bookId, "book");
});

test("publishing progress is independent of completed writing progress and requires a selected book", () => {
    const storage = memoryStorage();
    const writing = createTutorialProgress({userId:"writer",storage});
    writing.start(); writing.move(1); writing.attachBook("book"); writing.move(6); writing.complete();
    const publishing = createTutorialProgress({userId:"writer",storage,track:"publishing"});
    publishing.start(); publishing.move(1);
    assert.equal(publishing.read().step, 0);
    publishing.start("book"); publishing.move(4); publishing.pause();
    const restored = createTutorialProgress({userId:"writer",storage,track:"publishing"});
    assert.equal(restored.resume().step, 4);
    assert.equal(restored.read().bookId, "book");
    assert.equal(createTutorialProgress({userId:"writer",storage}).read().status, "completed");
    assert.equal(createTutorialProgress({userId:"another",storage,track:"publishing"}).read(), null);
});
