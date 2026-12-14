import assert from "node:assert/strict";
import { createServer } from "node:http";
import { readFile, mkdir } from "node:fs/promises";
import { resolve, extname } from "node:path";
const { chromium } = await import(process.env.PLAYWRIGHT_MODULE_PATH || "playwright");
const root = resolve(new URL("../../../", import.meta.url).pathname);
const redirects = (await readFile(resolve(root, "_redirects"), "utf8")).split("\n")
    .map(line => line.trim().split(/\s+/)).filter(parts => parts.length === 3 && parts[2] === "200");
const types = {".html":"text/html", ".css":"text/css", ".js":"text/javascript", ".json":"application/json", ".png":"image/png", ".svg":"image/svg+xml", ".woff":"font/woff", ".woff2":"font/woff2"};
const server = createServer(async (request, response) => {
    try {
        let path = new URL(request.url, "http://localhost").pathname;
        for (const [source, destination] of redirects) {
            if (source === path) { path = destination; break; }
            if (source.endsWith("*") && path.startsWith(source.slice(0, -1))) {
                path = destination.replace(":splat", path.slice(source.length - 1)); break;
            }
        }
        if (path.startsWith("/applications/") && !extname(path)) path += ".html";
        const file = resolve(root, "." + path);
        if (!file.startsWith(root + "/")) throw Error("Outside test server");
        response.setHeader("Content-Type", types[extname(file)] || "application/octet-stream");
        response.end(await readFile(file));
    } catch { response.statusCode = 404; response.end(); }
});
await new Promise(resolve => server.listen(0, "127.0.0.1", resolve));
const origin = `http://127.0.0.1:${server.address().port}`;
const browser = await chromium.launch({headless:true});
const guestClient = `export const supabase = {auth: {
    getSession: async () => ({data:{session:null}}),
    getUser: async () => ({data:{user:null}}),
    onAuthStateChange: () => ({data:{subscription:{unsubscribe(){}}}})
}};`;

async function chromeStyles(page) {
    return page.evaluate(() => {
        const header = getComputedStyle(document.querySelector(".wd-welcome-bar"));
        const title = getComputedStyle(document.querySelector(".wd-welcome-title"));
        const nav = getComputedStyle(document.querySelector(".wd-nav"));
        return {background:getComputedStyle(document.body).background, font:getComputedStyle(document.body).fontFamily,
            header:header.background, titleFont:title.fontFamily, titleSize:title.fontSize,
            titleColor:title.color, navFont:nav.fontFamily};
    });
}
try {
    await mkdir("test-results/tutorial", {recursive:true});
    for (const scenario of [
        {name:"desktop",width:1440}, {name:"mobile",width:390}, {name:"narrow",width:320},
        {name:"saved-appearance",width:390,appearance:true},
    ]) {
        const context = await browser.newContext({viewport:{width:scenario.width,height:844}});
        await context.route("**/core/authentication/client.js*", route => route.fulfill({contentType:"text/javascript",body:guestClient}));
        await context.route("**/*.supabase.co/**", route => route.abort());
        if (scenario.appearance) await context.addInitScript(() => {
            localStorage.setItem("alysum-gradient-theme", "mocha");
            localStorage.setItem("alysum-gradient-style", "flat");
            localStorage.setItem("alysum-display-text-style", "rajdhani");
            localStorage.setItem("alysum-surface-style", "glass");
        });
        const reference = await context.newPage();
        await reference.goto(origin + "/resources");
        await reference.evaluate(() => document.fonts.ready);
        const expected = await chromeStyles(reference);
        await reference.screenshot({path:`test-results/tutorial/resources-${scenario.name}.png`});
        const page = await context.newPage(), errors = [];
        page.on("pageerror", error => errors.push(error.message));
        await page.goto(origin + "/tutorial");
        await page.evaluate(() => document.fonts.ready);
        assert.deepEqual(await chromeStyles(page), expected, "Guide uses the existing Resources header, theme and typography");
        assert.equal(await page.getByRole("heading", {level:1,name:"Getting started",exact:true}).count(), 1);
        assert.equal(await page.locator('.wd-nav [aria-current="page"]').textContent(), "Getting started");
        assert.equal(await page.locator("article section").count(), 7);
        assert.ok(await page.locator('a[href="/studio?tutorial=publishing"]').count() > 0);
        assert.match(await page.locator("#publishing").textContent(), /500 words/);
        assert.equal(await page.locator('.guide-start a[href="/studio?tutorial=writing"]').count(), 1);
        assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), true, "No horizontal page overflow");
        const action = await page.locator(".guide-start .guide-primary").boundingBox();
        assert.ok(action.y + action.height < 844, "Walkthrough is visible without scrolling on a phone");
        await page.getByRole("button", {name:"Account menu",exact:true}).click();
        await page.getByRole("menu").waitFor({state:"visible"});
        assert.equal(await page.getByRole("menuitem", {name:"Log in",exact:true}).isVisible(), true);
        await page.keyboard.press("Escape");
        assert.equal(await page.getByRole("menu").isVisible(), false);
        await page.getByRole("link", {name:"Read the guide",exact:true}).click();
        assert.ok(page.url().endsWith("#first-book"));
        await page.getByText("Can I skip or replay the walkthrough?", {exact:true}).click();
        assert.match(await page.locator("details[open]").textContent(), /starts again from the beginning/);
        await page.goto(origin + "/tutorial");
        await page.evaluate(() => document.fonts.ready);
        await page.screenshot({path:`test-results/tutorial/guide-${scenario.name}.png`});
        assert.deepEqual(errors, []);
        console.log(`PASS ${scenario.name}: existing chrome, theme, guide links, menu, replay help, no overflow`);
        await context.close();
    }
    const context = await browser.newContext({javaScriptEnabled:false,viewport:{width:390,height:844}});
    const page = await context.newPage(); await page.goto(origin + "/tutorial");
    assert.equal(await page.locator("article section").count(), 7);
    assert.equal(await page.locator('.guide-start a[href="/studio?tutorial=writing"]').isVisible(), true);
    await context.close(); console.log("PASS written guide remains readable without JavaScript");
} finally { await browser.close(); await new Promise(resolve => server.close(resolve)); }
