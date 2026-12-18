import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { resolve, extname } from 'node:path';
const { chromium } = await import(process.env.PLAYWRIGHT_MODULE_PATH || 'playwright');

const root = resolve(new URL('../../../', import.meta.url).pathname);
const fixture = `<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1">
<link rel="stylesheet" href="/applications/editor/editor-css/document.css">
<link rel="stylesheet" href="/applications/editor/editor-css/page/typewriter.css">
<link rel="stylesheet" href="/applications/editor/editor-css/quill.css">
<style>body{margin:0;background:#29241e}button{padding:12px;margin:12px}.writer-main-scroll{height:65vh;overflow:auto}.writer-page{box-sizing:border-box;margin:20px auto;background:white;min-height:1200px}.writer-main{position:relative}</style>
</head><body><div class="writer-shell"><main class="writer-main"><div class="writer-editor-actions"><button id="quill">Quill mode</button><button id="focus">Focus mode</button></div><div class="writer-main-scroll"><article id="draft" class="writer-page" contenteditable="true" style="font-family:Georgia;font-size:19px"><p>For It, Maybe</p><p>A letter arrived without a return address. The stamp was unfamiliar, and someone had already cancelled it with a stroke of ink.</p><p>Inside there was a single sheet, covered in writing.</p><p><br></p></article></div></main></div>
<button id="exit" class="writer-typewriter-exit" hidden>Exit focus</button>
<script type="module">
import {mountQuill} from '/applications/editor/page-ui/quill.js';
import {mountTypewriter} from '/applications/editor/page-ui/page/typewriter.js';
window.quill = mountQuill({pageEl:document.querySelector('#draft'),button:document.querySelector('#quill')});
mountTypewriter({pageEl:document.querySelector('#draft'),editor:{focus:()=>document.querySelector('#draft').focus()},typewriterExit:document.querySelector('#exit'),focusMode:document.querySelector('#focus')});
window.ready=true;
</script></body></html>`;
const server = createServer(async (req, res) => {
    try {
        const url = new URL(req.url, 'http://localhost');
        if (url.pathname === '/fixture') { res.setHeader('Content-Type', 'text/html'); res.end(fixture); return; }
        const path = resolve(root, '.' + url.pathname);
        if (!path.startsWith(root + '/')) throw Error('Outside root');
        res.setHeader('Content-Type', {'.css':'text/css','.svg':'image/svg+xml','.ttf':'font/ttf'}[extname(path)] || 'text/javascript');
        res.end(await readFile(path));
    } catch { res.statusCode = 404; res.end(); }
});
await new Promise(done => server.listen(0, '127.0.0.1', done));
const browser = await chromium.launch({ headless:true, executablePath: process.env.CHROMIUM_PATH });
try {
    for (const width of [1440, 390]) {
        const page = await browser.newPage({ viewport: { width, height: 900 } });
        const errors = [];
        page.on('pageerror', error => errors.push(error.message));
        await page.goto(`http://127.0.0.1:${server.address().port}/fixture`);
        await page.waitForFunction(() => window.ready);
        const original = await page.locator('#draft').innerHTML();
        await page.locator('#draft p').nth(1).click();
        await page.keyboard.press('End');
        await page.locator('#quill').click();
        await page.waitForFunction(() => !document.querySelector('.writer-quill').hidden);
        await page.evaluate(() => document.fonts.ready);
        assert.equal(await page.locator('#quill').getAttribute('aria-pressed'), 'true');
        assert.equal(await page.locator('#draft').innerHTML(), original, 'Mode never changes manuscript HTML');
        assert.match(await page.locator('#draft').evaluate(el => getComputedStyle(el).fontFamily), /Alysum Quill/);
        assert.equal(await page.evaluate(() => document.fonts.check('27px "Alysum Quill"')), true);
        await page.keyboard.type(' A secret.');
        assert.match(await page.locator('#draft').textContent(), /A secret\./);
        assert.equal(await page.evaluate(() => CSS.highlights.has('alysum-quill-ink')), true, 'Fresh ink uses an overlay rather than draft markup');
        await page.evaluate(() => new Promise(requestAnimationFrame));
        const anchorError = await page.evaluate(() => {
            const sel = getSelection(), range = sel.getRangeAt(0).cloneRange(); range.collapse(false);
            return Math.abs(range.getBoundingClientRect().left - parseFloat(document.querySelector('.writer-quill').style.left));
        });
        assert.ok(anchorError < 2, 'Nib tracks typed text');
        await page.keyboard.press('Control+z');
        assert.equal(await page.locator('#draft').innerHTML(), original, 'Native undo remains intact');
        await page.keyboard.press('Control+a');
        await page.waitForFunction(() => document.querySelector('.writer-quill').hidden);
        await page.keyboard.press('ArrowRight');
        await page.locator('#draft').evaluate(el => {
            el.focus(); const r = document.createRange(); r.selectNodeContents(el.lastElementChild); r.collapse(true);
            getSelection().removeAllRanges(); getSelection().addRange(r);
        });
        await page.waitForFunction(() => !document.querySelector('.writer-quill').hidden);
        await page.locator('#draft').dispatchEvent('compositionstart');
        assert.equal(await page.locator('.writer-quill').isVisible(), false);
        await page.locator('#draft').dispatchEvent('compositionend');
        await page.waitForFunction(() => !document.querySelector('.writer-quill').hidden);
        await page.locator('#focus').click();
        assert.equal(await page.locator('html').evaluate(el => el.classList.contains('is-typewriter')), true);
        assert.equal(await page.locator('.writer-main-scroll').evaluate(el => getComputedStyle(el).maskImage), 'none');
        await page.locator('#exit').click();
        await page.locator('#quill').click();
        assert.equal(await page.locator('#quill').getAttribute('aria-pressed'), 'false');
        assert.match(await page.locator('#draft').evaluate(el => getComputedStyle(el).fontFamily), /Georgia/);
        assert.equal(await page.locator('#draft').innerHTML(), original);
        await page.locator('#quill').click();
        await page.emulateMedia({media:'print'});
        assert.match(await page.locator('#draft').evaluate(el => getComputedStyle(el).fontFamily), /Georgia/, 'Print retains manuscript typography');
        await page.emulateMedia({media:'screen'});
        await page.reload();
        await page.waitForFunction(() => window.ready);
        assert.equal(await page.locator('#quill').getAttribute('aria-pressed'), 'true', 'Preference survives reload');
        await page.emulateMedia({ reducedMotion: 'reduce' });
        await page.locator('#draft p').nth(1).click();
        await page.keyboard.type(' Ink');
        assert.equal(await page.locator('.writer-quill img').evaluate(el => getComputedStyle(el).animationName), 'none');
        await page.locator('#quill').focus();
        assert.equal(await page.locator('.writer-quill').isVisible(), false, 'Feather hides when editor loses focus');
        assert.deepEqual(errors, []);
        if (process.env.QUILL_SCREENSHOT && width === 1440) {
            await page.locator('#draft p').nth(1).click();
            await page.keyboard.press('End');
            await page.screenshot({path:process.env.QUILL_SCREENSHOT});
        }
        await page.close();
    }
    console.log('Quill mode passed: desktop/mobile, caret, empty lines, undo, composition, Focus, persistence, reduced motion and unchanged draft HTML.');
} finally { await browser.close(); await new Promise(done => server.close(done)); }
