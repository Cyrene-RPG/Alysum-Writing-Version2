// Run with the repository dev server on port 3000 and Playwright available.
import assert from "node:assert/strict";
const { chromium } = await import(process.env.PLAYWRIGHT_MODULE_PATH || "playwright");
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH });
try {
    const page = await browser.newPage();
    const base = process.env.EDITOR_TEST_ORIGIN || "http://127.0.0.1:3000";
    const errors = [];
    page.on("pageerror", (error) => errors.push(error.message));
    await page.goto(base + "/applications/editor/editor-css/book-designer.css");
    await page.evaluate(async () => {
        document.head.innerHTML =
            '<link rel="stylesheet" href="/applications/editor/editor-css/book-designer.css">';
        document.body.replaceChildren();
        const { openBookDesigner } = await import("/applications/editor/page-ui/book-designer.js");
        const text = Array.from({ length: 2400 }, (_, i) => "word" + i).join(" ");
        const book = {
            title: "Test edition",
            sections: { body: [{ id: "ch", title: "Opening", content: "<p><em>" + text + "</em></p>" }] },
        };
        window.openTestEdition = () => openBookDesigner(book, "test", "Author");
        await window.openTestEdition();
    });
    const interior = page.frames()[1];
    assert.ok((await interior.locator(".page").count()) > 3);
    const words = (await interior.locator(".body em").allTextContents()).join(" ").trim().split(/\s+/);
    assert.deepEqual(
        words,
        Array.from({ length: 2400 }, (_, i) => "word" + i),
    );
    assert.equal(await interior.locator("[data-destination]").textContent(), "3");
    await page.getByRole("button", { name: "Cover", exact: true }).click();
    await page.getByRole("button", { name: "Add text", exact: true }).click();
    await page.locator('textarea[data-key="text"]').fill("Second edition");
    await page.locator("[data-view]").selectOption("bound");
    assert.equal(await page.frames()[2].locator(".bound-proof").count(), 1);
    await page.getByRole("button", { name: "Back to manuscript" }).click();
    await page.evaluate(() => window.openTestEdition());
    await page.getByRole("button", { name: "Cover", exact: true }).click();
    assert.equal(await page.locator('textarea[data-key="text"]').inputValue(), "Second edition");
    await page.setViewportSize({ width: 390, height: 780 });
    assert.ok(await page.locator(".book-designer").evaluate((el) => el.scrollWidth <= innerWidth));
    assert.deepEqual(errors, []);
    console.log("Pagination, contents, cover proof, persisted layers and mobile layout passed.");
} finally {
    await browser.close();
}
