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
const editorSource = await readFile(resolve(root, 'applications/editor/pages/editor.html'), 'utf8');
const importMap = editorSource.match(/<script type="importmap">[\s\S]*?<\/script>/)[0];
const integratedFixture = editorSource.replace(/<script[\s\S]*?<\/script>/g, '')
    .replace('</head>', importMap + '</head>')
    .replace('</body>', `<script type="module">
import {mountDocument} from '/applications/editor/page-ui/document.js';
import {mountWriterChrome} from '/applications/editor/page-ui/page/chrome.js';
import {mountTypewriter} from '/applications/editor/page-ui/page/typewriter.js';
import '/applications/editor/page-ui/quill.js';
const pageEl = document.querySelector('#pageEditor');
document.querySelector('#writerShell').classList.remove('hidden');
document.querySelector('#loadingPanel').classList.add('hidden');
window.editor = mountDocument({pageEl, onInput: html => { window.savedHtml = html; }});
editor.setHtml(Array.from({length:25}, (_,i) => '<p>Paragraph '+i+'. A letter arrived without a return address, written by the light of a candle.</p>').join(''));
const ids=['treeToggle','settingsCollapse','railToggle','tabChapters','tabBook','chaptersPane','bookPane','bookTree','settingsPane','settingsTopbar','writerTabs','bookFootSettings','tabSettings','settingsBackTop','mobileTreeOpen','mobileRailOpen'];
const args=Object.fromEntries(ids.map(id=>[id,document.getElementById(id)]));
window.chrome=mountWriterChrome({...args,shell:document.getElementById('writerShell'),tree:document.getElementById('chapterTree'),backdrop:document.getElementById('writerShellBackdrop')});
window.keyboard={sync:window.chrome.syncKeyboardViewport};
mountTypewriter({pageEl,editor,typewriterExit:document.querySelector('#typewriterExit')});
window.ready = true;
</script></body>`);
const server = createServer(async (req, res) => {
    try {
        const url = new URL(req.url, 'http://localhost');
        if (url.pathname === '/editor') { res.setHeader('Content-Type', 'text/html'); res.end(integratedFixture); return; }
        if (url.pathname === '/fixture') { res.setHeader('Content-Type', 'text/html'); res.end(fixture); return; }
        const publicPath = url.pathname.replace(/^\/css\/editor\//, '/applications/editor/editor-css/').replace(/^\/css\/library\//, '/applications/library/library-css/').replace(/^\/css\//, '/applications/main-site/pages-css/');
        const path = resolve(root, '.' + publicPath);
        if (!path.startsWith(root + '/')) throw Error('Outside root');
        res.setHeader('Content-Type', {'.css':'text/css','.svg':'image/svg+xml','.ttf':'font/ttf','.png':'image/png'}[extname(path)] || 'text/javascript');
        res.end(await readFile(path));
    } catch { res.statusCode = 404; res.end(); }
});
await new Promise(done => server.listen(0, '127.0.0.1', done));
const browser = await chromium.launch({ headless:true, executablePath: process.env.CHROMIUM_PATH });
try {
    for (const width of [1440, 390]) {
        const page = await browser.newPage({ viewport: { width, height: 900 } });
        page.setDefaultTimeout(10000);
        await page.route('https://**/*', route => route.abort());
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
        const beforeErase = await page.locator('#draft').innerHTML();
        await page.keyboard.press('Backspace');
        await page.waitForFunction(() => document.querySelector('.writer-quill').classList.contains('is-erasing'));
        assert.equal(await page.locator('.writer-quill-eraser').isVisible(), true, 'Native deletion shows the eraser');
        assert.equal(await page.locator('.writer-quill-motion').isVisible(), false, 'Feather is replaced while erasing');
        assert.ok(!/writer-quill|eraser/.test(await page.locator('#draft').innerHTML()), 'Eraser never enters saved HTML');
        if (process.env.ERASER_SCREENSHOT) await page.screenshot({path:process.env.ERASER_SCREENSHOT.replace('.png', `-${width}.png`)});
        await page.keyboard.press('Control+z');
        assert.equal(await page.locator('#draft').innerHTML(), beforeErase, 'Undo restores deleted text');
        assert.equal(await page.locator('.writer-quill').evaluate(el => el.classList.contains('is-erasing')), false, 'Undo restores feather');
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
        await page.evaluate(() => new Promise(requestAnimationFrame));
        assert.equal(await page.locator('.writer-quill').isVisible(), true, 'Quill stays visible during keyboard composition');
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
        await page.locator('.quill-color-trigger').click();
        await page.getByRole('button', {name:'Burgundy', exact:true}).click();
        assert.equal(await page.getByRole('button', {name:'Burgundy', exact:true}).getAttribute('aria-pressed'), 'true');
        await page.getByLabel('Custom feather color').fill('#23a47c');
        await page.getByLabel('Custom feather color').dispatchEvent('input');
        const dye = await page.locator('feColorMatrix').getAttribute('values');
        await page.getByRole('button', {name:'Done', exact:true}).click();
        assert.equal(await page.locator('#draft').innerHTML(), original, 'Color changes leave the manuscript untouched');
        await page.reload();
        await page.waitForFunction(() => window.ready);
        assert.equal(await page.locator('#quill').getAttribute('aria-pressed'), 'true', 'Preference survives reload');
        assert.equal(await page.locator('feColorMatrix').getAttribute('values'), dye, 'Custom dye survives reload');
        await page.emulateMedia({ reducedMotion: 'reduce' });
        await page.locator('#draft p').nth(1).click();
        await page.keyboard.type(' Ink');
        await page.keyboard.press('Backspace');
        assert.equal(await page.locator('.writer-quill-eraser').evaluate(el => getComputedStyle(el).animationName), 'none', 'Eraser respects reduced motion');
        await page.keyboard.type('k');
        assert.equal(await page.locator('.writer-quill').evaluate(el => el.classList.contains('is-erasing')), false, 'Typing immediately restores the feather');
        await page.keyboard.press('Backspace');
        await page.waitForFunction(() => !document.querySelector('.writer-quill').classList.contains('is-erasing'));
        assert.equal(await page.locator('.writer-quill-motion').isVisible(), true, 'Pausing deletion returns to the feather');
        assert.equal(await page.locator('.writer-quill-motion').evaluate(el => getComputedStyle(el).animationName), 'none');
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
    // Use the actual editor HTML, CSS, document controller and keyboard layout.
    // No account, network API or cloud draft is needed for this integration check.
    for (const width of [1440, 390]) {
        console.log('Checking full editor at', width);
        const page = await browser.newPage({viewport:{width,height:900}});
        page.setDefaultTimeout(10000);
        await page.route('https://**/*', route => route.abort());
        const errors = [];
        page.on('pageerror', error => errors.push(error.message));
        await page.goto(`http://127.0.0.1:${server.address().port}/editor`);
        await page.waitForFunction(() => window.ready);
        await page.locator('#pageEditor p').first().click();
        await page.keyboard.press('End');
        if (width <= 720) {
            await page.locator('#mobileRailOpen').click();
            await page.waitForFunction(() => document.getElementById('writerShell').classList.contains('is-rail-drawer-open'));
        }
        await page.locator('#quillMode').scrollIntoViewIfNeeded();
        await page.locator('#quillMode').click();
        if (width <= 720 && await page.locator('#writerShell').evaluate(el => el.classList.contains('is-rail-drawer-open'))) {
            await page.locator('#railToggle').click();
        }
        await page.locator('#pageEditor p').first().click();
        await page.waitForFunction(() => !document.querySelector('.writer-quill').hidden);
        await page.waitForFunction(() => document.querySelector('.writer-quill image')?.href.baseVal.endsWith('feather-real.png'));
        if (width === 390) {
            await page.evaluate(() => keyboard.sync({innerHeight:420, visualHeight:420}));
            assert.equal(await page.locator('html').evaluate(el => el.classList.contains('is-editor-keyboard')), true);
        }
        // Android and predictive keyboards compose whole words, not just single keys.
        await page.locator('#pageEditor').dispatchEvent('compositionstart');
        for (const text of ['T', 'Th', 'The']) {
            await page.locator('#pageEditor').dispatchEvent('compositionupdate', {data:text});
            await page.locator('#pageEditor').dispatchEvent('input', {inputType:'insertCompositionText', data:text, isComposing:true});
            await page.evaluate(() => new Promise(requestAnimationFrame));
            assert.equal(await page.locator('.writer-quill').isVisible(), true, 'Full editor: quill remains visible throughout composition');
        }
        await page.evaluate(() => {
            window.composingRange = getSelection().getRangeAt(0).cloneRange();
            getSelection().removeAllRanges();
        });
        await page.evaluate(() => new Promise(requestAnimationFrame));
        assert.equal(await page.locator('.writer-quill').isVisible(), true, 'A transient missing IME selection does not hide the feather');
        await page.evaluate(() => getSelection().addRange(window.composingRange));
        await page.locator('#pageEditor').dispatchEvent('compositionend');
        // Native browser typing, wrapping, Enter, backspace and scroll.
        for (const text of [' The ink follows the feather across the parchment.', '\n', 'Another line begins.']) {
            if (text === '\n') await page.keyboard.press('Enter');
            else await page.keyboard.type(text, {delay:8});
            await page.evaluate(() => new Promise(requestAnimationFrame));
            assert.equal(await page.locator('.writer-quill').isVisible(), true);
        }
        for (let i = 0; i < 3; i++) {
            await page.keyboard.type(' More words carry the nib across a wrapped line.');
            await page.evaluate(() => new Promise(requestAnimationFrame));
            assert.equal(await page.locator('.writer-quill').isVisible(), true, 'Quill follows wrapped typing and caret scrolling');
        }
        await page.keyboard.press('Backspace');
        await page.keyboard.press('Enter');
        await page.evaluate(() => new Promise(requestAnimationFrame));
        assert.equal(await page.locator('.writer-quill').isVisible(), true, 'Empty paragraph remains anchored');
        assert.ok(!await page.locator('#pageEditor').innerHTML().then(html => /writer-quill|feather-real/.test(html)));
        if (process.env.QUILL_SCREENSHOT) {
            // Keep a representative editor view with a visible nib for visual inspection.
            if (width === 390) await page.evaluate(() => keyboard.sync({innerHeight:900,visualHeight:900,forceClose:true}));
            await page.screenshot({path:process.env.QUILL_SCREENSHOT.replace('.png', `-editor-${width}.png`)});
        }
        assert.deepEqual(errors, []);
        await page.close();
    }
    console.log('Quill mode passed: full desktop/mobile editor, IME composition, caret scrolling, photographic asset, preset/custom colors, persistence, undo, print and unchanged draft HTML.');
} finally { await browser.close(); await new Promise(done => server.close(done)); }
