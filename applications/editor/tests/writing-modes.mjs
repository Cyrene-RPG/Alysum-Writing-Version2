import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { resolve, extname } from 'node:path';
const { chromium } = await import(process.env.PLAYWRIGHT_MODULE_PATH || 'playwright');
const root = resolve(new URL('../../../', import.meta.url).pathname);
const source = await readFile(resolve(root, 'applications/editor/pages/editor.html'), 'utf8');
const importMap = source.match(/<script type="importmap">[\s\S]*?<\/script>/)[0];
const fixture = source.replace(/<script[\s\S]*?<\/script>/g, '')
    .replace('</head>', importMap + '</head>')
    .replace('</body>', `<script type="module">
import {mountDocument} from '/applications/editor/page-ui/document.js';
import {mountKeyboardViewport} from '/applications/editor/page-ui/page/keyboard-viewport.js';
import {mountTypewriter} from '/applications/editor/page-ui/page/typewriter.js';
import {mountTypewriterSound} from '/applications/editor/page-ui/typewriter-sound.js';
import '/applications/editor/page-ui/quill.js';
import '/applications/editor/page-ui/writing-modes.js';
const pageEl = document.querySelector('#pageEditor');
document.querySelector('#writerShell').classList.remove('hidden');
document.querySelector('#loadingPanel').classList.add('hidden');
pageEl.style.fontFamily = 'Georgia'; pageEl.style.fontSize = '19px';
window.editor = mountDocument({pageEl, onInput: html => {window.savedHtml=html;}});
editor.setHtml('<p>The letter lay beside the old machine.</p><p>Every word waited for its turn.</p><p><br></p>');
window.savedHtml = editor.getHtml();
window.keyboard = mountKeyboardViewport({pageEl});
window.focusMode = mountTypewriter({pageEl,editor,typewriterExit:document.querySelector('#typewriterExit')});
mountTypewriterSound(pageEl);
window.ready = true;
</script></body>`);
const server = createServer(async (req, res) => {
    try {
        const url = new URL(req.url, 'http://localhost');
        if (url.pathname === '/fixture') { res.setHeader('Content-Type', 'text/html'); res.end(fixture); return; }
        const publicPath = url.pathname.replace(/^\/css\/editor\//, '/applications/editor/editor-css/')
            .replace(/^\/css\/library\//, '/applications/library/library-css/').replace(/^\/css\//, '/applications/main-site/pages-css/');
        const path = resolve(root, '.' + publicPath);
        if (!path.startsWith(root + '/')) throw Error('Outside root');
        res.setHeader('Content-Type', {'.css':'text/css','.svg':'image/svg+xml','.ttf':'font/ttf','.png':'image/png','.woff2':'font/woff2'}[extname(path)] || 'text/javascript');
        res.end(await readFile(path));
    } catch { res.statusCode=404; res.end(); }
});
await new Promise(done => server.listen(0, '127.0.0.1', done));
const browser = await chromium.launch({headless:true, executablePath:process.env.CHROMIUM_PATH});
try {
    for (const width of [1440,390]) {
        const context = await browser.newContext({viewport:{width,height:900}});
        const page = await context.newPage();
        page.setDefaultTimeout(10000);
        await page.route('https://**/*', route => route.abort());
        const errors = [];
        page.on('pageerror', error => errors.push(error.message));
        await page.goto(`http://127.0.0.1:${server.address().port}/fixture`);
        await page.waitForFunction(() => window.ready);
        const original = await page.locator('#pageEditor').innerHTML();
        const originalSaved = await page.evaluate(() => window.savedHtml);
        const regular = page.getByRole('button', {name:'Regular',exact:true});
        const typewriter = page.locator('#typewriterMode');
        const quill = page.locator('#quillMode');
        const sound = page.getByRole('button', {name:'Typewriter sounds',exact:true});
        assert.equal(await regular.getAttribute('aria-pressed'), 'true');
        assert.equal(await page.locator('.writer-mode-buttons').evaluate(el => el.previousElementSibling.getAttribute('aria-label')), 'Typewriter sounds');
        await sound.click();
        const soundPreference = await page.evaluate(() => localStorage.getItem('alysum-typewriter-sounds'));
        await page.locator('#pageEditor p').first().click();
        await page.keyboard.press('End');
        await typewriter.click();
        await page.waitForFunction(() => !document.querySelector('.writer-carriage-caret').hidden);
        await page.evaluate(() => document.fonts.ready);
        assert.match(await page.locator('#pageEditor').evaluate(el => getComputedStyle(el).fontFamily), /Alysum Typewriter/);
        assert.equal(await page.evaluate(() => document.fonts.check('21px "Alysum Typewriter"')), true);
        assert.equal(await quill.getAttribute('aria-pressed'), 'false');
        assert.equal(await page.locator('.quill-color-trigger').isVisible(), false);
        assert.equal(await page.locator('.writer-quill').isVisible(), false);
        assert.equal(await page.locator('#pageEditor').innerHTML(), original);
        assert.equal(await page.evaluate(() => window.savedHtml), originalSaved);
        await page.keyboard.type(' A secret.', {delay:10});
        await page.keyboard.press('Control+z');
        assert.equal(await page.locator('#pageEditor').innerHTML(), original, 'Native undo is preserved');
        await page.keyboard.press('Enter');
        await page.evaluate(() => new Promise(requestAnimationFrame));
        assert.equal(await page.locator('.writer-carriage-caret').isVisible(), true, 'Empty line has a carriage caret');
        assert.ok(await page.locator('#pageEditor').evaluate(el => el.getAnimations().length > 0), 'Return advances paper');
        await page.keyboard.press('Control+z');
        assert.equal(await page.locator('#pageEditor').innerHTML(), original);
        if (width === 390) await page.evaluate(() => keyboard.sync({innerHeight:420,visualHeight:420}));
        await page.locator('#pageEditor').dispatchEvent('compositionstart');
        await page.locator('#pageEditor').dispatchEvent('input', {isComposing:true,inputType:'insertCompositionText',data:'word'});
        await page.evaluate(() => new Promise(requestAnimationFrame));
        assert.equal(await page.locator('.writer-carriage-caret').isVisible(), true);
        await page.locator('#pageEditor').dispatchEvent('compositionend');
        await page.emulateMedia({reducedMotion:'reduce'});
        await page.keyboard.type(' Ink');
        assert.equal(await page.locator('#pageEditor').evaluate(el => el.getAnimations().filter(a => a.playState==='running').length), 0);
        await page.keyboard.press('Control+z');
        if (width === 390) await page.evaluate(() => keyboard.sync({innerHeight:900,visualHeight:900,forceClose:true}));
        await page.emulateMedia({media:'print'});
        assert.match(await page.locator('#pageEditor').evaluate(el => getComputedStyle(el).fontFamily), /Georgia/);
        assert.equal(await page.locator('.writer-carriage-caret').isVisible(), false);
        await page.emulateMedia({media:'screen'});
        await quill.click();
        assert.equal(await typewriter.getAttribute('aria-pressed'), 'false');
        assert.equal(await page.locator('#pageEditor').evaluate(el => el.classList.contains('is-typewriter-paper')), false);
        assert.equal(await page.locator('.quill-color-trigger').isVisible(), true);
        await regular.click();
        assert.match(await page.locator('#pageEditor').evaluate(el => getComputedStyle(el).fontFamily), /Georgia/);
        assert.equal(await page.locator('#pageEditor').innerHTML(), original);
        assert.equal(await page.evaluate(() => localStorage.getItem('alysum-typewriter-sounds')), soundPreference, 'Visual modes never change sound preference');
        await typewriter.click();
        await page.reload();
        await page.waitForFunction(() => window.ready);
        assert.equal(await typewriter.getAttribute('aria-pressed'), 'true', 'Typewriter mode survives reload');
        assert.equal(await quill.getAttribute('aria-pressed'), 'false');
        await page.locator('#pageEditor p').first().click();
        await page.evaluate(() => window.focusMode.setTypewriter(true));
        assert.equal(await page.locator('.writer-main-scroll').evaluate(el => getComputedStyle(el).maskImage), 'none', 'Focus mode keeps the paper readable');
        await page.locator('#typewriterExit').click();
        if (process.env.TYPEWRITER_SCREENSHOT) {
            await page.locator('#pageEditor p').first().click();
            await page.keyboard.press('End');
            await page.screenshot({path:process.env.TYPEWRITER_SCREENSHOT.replace('.png',`-${width}.png`)});
        }
        assert.deepEqual(errors, []);
        await context.close();
        console.log('Writing modes passed at',width);
    }
    // Existing Quill preferences migrate, and explicit Regular overrides the old flag.
    const context = await browser.newContext();
    const page = await context.newPage();
    await page.route('https://**/*', route => route.abort());
    await page.addInitScript(() => localStorage.setItem('alysum:editor:quill:device','1'));
    await page.goto(`http://127.0.0.1:${server.address().port}/fixture`);
    await page.waitForFunction(() => window.ready);
    assert.equal(await page.locator('#quillMode').getAttribute('aria-pressed'),'true');
    await page.getByRole('button',{name:'Regular',exact:true}).click();
    await page.reload();
    await page.waitForFunction(() => window.ready);
    assert.equal(await page.getByRole('button',{name:'Regular',exact:true}).getAttribute('aria-pressed'),'true');
    await context.close();
    console.log('Writing-mode migration passed');
} finally { await browser.close(); await new Promise(done => server.close(done)); }
