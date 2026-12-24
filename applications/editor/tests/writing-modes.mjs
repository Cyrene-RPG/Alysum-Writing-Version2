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
import {mountToolbar} from '/applications/editor/page-ui/toolbar.js';
import {mountWriterChrome} from '/applications/editor/page-ui/page/chrome.js';
import {mountTypewriter} from '/applications/editor/page-ui/page/typewriter.js';
import {mountTypewriterSound} from '/applications/editor/page-ui/typewriter-sound.js';
import '/applications/editor/page-ui/quill.js';
import '/applications/editor/page-ui/writing-modes.js';
import '/applications/editor/page-ui/writing-skins.js';
window.soundStarts = 0;
window.penDecoded = false;
const decode = AudioContext.prototype.decodeAudioData;
AudioContext.prototype.decodeAudioData = function(...args) {
 return decode.apply(this,args).then(buffer => {
  if (buffer.duration > 10) window.penDecoded = true;
  return buffer;
 });
};
const originalSource = AudioContext.prototype.createBufferSource;
AudioContext.prototype.createBufferSource = function() {
 const source = originalSource.call(this), start=source.start.bind(source);
 source.start = (...args) => { window.soundStarts++; return start(...args); };
 return source;
};
const pageEl = document.querySelector('#pageEditor');
document.querySelector('#writerShell').classList.remove('hidden');
document.querySelector('#loadingPanel').classList.add('hidden');
pageEl.style.fontFamily = 'Georgia'; pageEl.style.fontSize = '19px';
window.editor = mountDocument({pageEl, onInput: html => {window.savedHtml=html;}});
editor.setHtml('<p>The letter lay beside the old machine.</p><p>Every word waited for its turn.</p><p><br></p>');
window.savedHtml = editor.getHtml();
window.originalToolbar = document.getElementById('writerToolbar');
const ids=['treeToggle','settingsCollapse','railToggle','tabChapters','tabBook','chaptersPane','bookPane','bookTree','settingsPane','settingsTopbar','writerTabs','bookFootSettings','tabSettings','settingsBackTop','mobileTreeOpen','mobileRailOpen'];
const args=Object.fromEntries(ids.map(id=>[id,document.getElementById(id)]));
window.chrome=mountWriterChrome({...args,shell:document.getElementById('writerShell'),tree:document.getElementById('chapterTree'),backdrop:document.getElementById('writerShellBackdrop')});
window.keyboard={sync:window.chrome.syncKeyboardViewport};
window.focusMode = mountTypewriter({pageEl,editor,typewriterExit:document.querySelector('#typewriterExit')});
mountTypewriterSound(pageEl);
window.toolbar = mountToolbar({mount:window.originalToolbar, editor, pageEl});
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
        res.setHeader('Content-Type', {'.mp3':'audio/mpeg','.css':'text/css','.svg':'image/svg+xml','.ttf':'font/ttf','.png':'image/png','.woff2':'font/woff2'}[extname(path)] || 'text/javascript');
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
        async function openTools() {
            if (width === 390 && !await page.locator('#writerShell').evaluate(el => el.classList.contains('is-rail-drawer-open'))) await page.locator('#mobileRailOpen').click();
        }
        async function closeTools() {
            if (width === 390 && await page.locator('#writerShell').evaluate(el => el.classList.contains('is-rail-drawer-open'))) await page.locator('#railToggle').click();
            await page.evaluate(() => window.editor.focus());
        }
        async function choose(button) { await openTools(); await button.click(); await closeTools(); }
        await openTools();
        const original = await page.locator('#pageEditor').innerHTML();
        const originalSaved = await page.evaluate(() => window.savedHtml);
        const regular = page.getByRole('button', {name:'Regular',exact:true});
        const typewriter = page.locator('#typewriterMode');
        const quill = page.locator('#quillMode');
        const sound = page.getByRole('button', {name:'Typewriter sounds',exact:true});
        assert.equal(await regular.getAttribute('aria-pressed'), 'true');
        assert.equal(await page.locator('.writer-mode-panel [aria-label="Typewriter sounds"]').count(), 1, 'Related sound control shares one mode card');
        const buttonTops = await page.locator('.writer-mode-buttons button').evaluateAll(els => els.map(el => Math.round(el.getBoundingClientRect().top)));
        assert.ok(buttonTops.length >= 15, 'All exclusive skins appear in the writing-mode panel');
        assert.ok(new Set(buttonTops).size > 1, 'Mode choices wrap onto more than one row');
        await sound.click();
        await closeTools();
        const soundPreference = await page.evaluate(() => localStorage.getItem('alysum-typewriter-sounds'));
        await page.locator('#pageEditor p').first().click();
        await page.keyboard.press('End');
        const skins = [
            ['Letterpress', 'is-letterpress-page', 'is-letterpress-mode', '.writer-letterpress'],
            ['Sumi', 'is-sumi-page', 'is-sumi-mode', '.writer-sumi'],
            ['Arcane', 'is-arcane-page', 'is-arcane-mode', '.writer-arcane'],
            ['Dot matrix', 'is-dotmatrix-page', 'is-dotmatrix-mode', '.writer-dotmatrix-caret'],
            ['Chalkboard', 'is-chalkboard-page', 'is-chalkboard-mode', '.writer-chalkboard'],
            ['Watercolor', 'is-watercolor-page', 'is-watercolor-mode', '.writer-watercolor'],
            ['Phosphor', 'is-phosphor-page', 'is-phosphor-mode', '.writer-phosphor-caret'],
            ['Firebrand', 'is-firebrand-page', 'is-firebrand-mode', '.writer-firebrand'],
            ['Clay', 'is-clay-page', 'is-clay-mode', '.writer-clay'],
            ['Goldwork', 'is-goldwork-page', 'is-goldwork-mode', '.writer-goldwork'],
            ['Holoscript', 'is-holoscript-page', 'is-holoscript-mode', '.writer-holoscript-bar'],
            ['Papyrus', 'is-papyrus-page', 'is-papyrus-mode', '.writer-papyrus'],
        ];
        for (const [name, pageClass, htmlClass, overlay] of skins) {
            await choose(page.getByRole('button', { name, exact: true }));
            assert.equal(await page.locator('#pageEditor').evaluate((el, cls) => el.classList.contains(cls), pageClass), true, `${name} paints the page`);
            assert.equal(await page.evaluate(cls => document.documentElement.classList.contains(cls), htmlClass), true, `${name} flags the document`);
            assert.equal(await page.locator('#pageEditor').innerHTML(), original, `${name} does not mutate chapter HTML`);
            assert.equal(await page.evaluate(() => window.savedHtml), originalSaved);
            assert.equal(await page.locator(`#pageEditor ${overlay}`).count(), 0, `${name} overlay stays outside the manuscript`);
            assert.equal(await page.locator(overlay).evaluate(el => el.parentElement === document.body || el.closest('.writer-main') !== null), true, `${name} overlay lives on body or the writing pane`);
            await page.waitForFunction(sel => {
                const el = document.querySelector(sel);
                return Boolean(el) && !el.hidden;
            }, overlay);
            const photoHost = overlay === '.writer-dotmatrix-caret' ? '.writer-dotmatrix-head' : overlay;
            if (!['.writer-phosphor-caret', '.writer-holoscript-bar'].includes(overlay)) {
                const photo = page.locator(`${photoHost} img.writer-skin-photo`);
                assert.ok(await photo.count() >= 1, `${name} uses a photographed tool`);
                assert.match(await photo.first().getAttribute('src'), /\.png$/);
            }
            if (!['.writer-phosphor-caret', '.writer-holoscript-bar', '.writer-dotmatrix-caret'].includes(overlay)) {
                const deg = await page.locator(overlay).evaluate(el => {
                    const matrix = new DOMMatrix(getComputedStyle(el).transform);
                    return Math.atan2(matrix.b, matrix.a) * 180 / Math.PI;
                });
                assert.ok(Math.abs(deg) >= 9, `${name} sits at a writing angle, not hanging vertical (${deg.toFixed(1)}deg)`);
                const tip = await page.evaluate(async (sel) => {
                    const el = document.querySelector(sel);
                    const img = el.querySelector('img.writer-skin-photo');
                    const selection = document.getSelection();
                    const range = document.createRange();
                    range.setStart(selection.focusNode, selection.focusOffset);
                    range.collapse(true);
                    const caret = range.getClientRects()[0] || range.getBoundingClientRect();
                    const st = getComputedStyle(el);
                    const [ox, oy] = st.transformOrigin.split(' ').map(parseFloat);
                    const originX = parseFloat(el.style.left) + parseFloat(st.marginLeft) + ox;
                    const originY = parseFloat(el.style.top) + parseFloat(st.marginTop) + oy;
                    await img.decode();
                    const canvas = document.createElement('canvas');
                    canvas.width = img.naturalWidth;
                    canvas.height = img.naturalHeight;
                    const ctx = canvas.getContext('2d');
                    ctx.drawImage(img, 0, 0);
                    const { data, width: iw } = ctx.getImageData(0, 0, canvas.width, canvas.height);
                    const wide = el.clientWidth > el.clientHeight * 1.6;
                    let edge = wide ? iw : 0;
                    for (let i = 0; i < data.length; i += 4) {
                        if (data[i + 3] <= 24) continue;
                        const x = (i / 4) % iw, y = Math.floor((i / 4) / iw);
                        if (wide) edge = Math.min(edge, x); else edge = Math.max(edge, y);
                    }
                    let sx = 0, sy = 0, n = 0;
                    for (let i = 0; i < data.length; i += 4) {
                        if (data[i + 3] <= 24) continue;
                        const x = (i / 4) % iw, y = Math.floor((i / 4) / iw);
                        if (wide ? x <= edge + 8 : y >= edge - 8) { sx += x; sy += y; n++; }
                    }
                    const boxW = el.clientWidth, boxH = el.clientHeight;
                    const fit = Math.min(boxW / img.naturalWidth, boxH / img.naturalHeight);
                    const pos = getComputedStyle(img).objectPosition.split(' ').map(v => v.endsWith('%') ? parseFloat(v) / 100 : 0.5);
                    return {
                        ox, oy, originX, originY,
                        tipX: pos[0] * (boxW - img.naturalWidth * fit) + (sx / n) * fit,
                        tipY: pos[1] * (boxH - img.naturalHeight * fit) + (sy / n) * fit,
                        caretLeft: caret.left, caretTop: caret.top, caretBottom: caret.bottom,
                    };
                }, overlay);
                assert.ok(Math.abs(tip.ox - tip.tipX) < 10, `${name} origin tracks the photo tip x (${tip.ox.toFixed(1)} vs ${tip.tipX.toFixed(1)})`);
                assert.ok(Math.abs(tip.oy - tip.tipY) < 10, `${name} origin tracks the photo tip y (${tip.oy.toFixed(1)} vs ${tip.tipY.toFixed(1)})`);
                assert.ok(Math.abs(tip.originX - tip.caretLeft) < 12, `${name} tip sits on the caret (${tip.originX.toFixed(1)} vs ${tip.caretLeft.toFixed(1)})`);
                assert.ok(tip.originY >= tip.caretTop - 10 && tip.originY <= tip.caretBottom + 10, `${name} tip sits on the writing line`);
            }
            if (name === 'Clay') {
                const look = await page.locator('#pageEditor').evaluate(el => {
                    const st = getComputedStyle(el);
                    return { borderImage: st.borderImageSource, repeat: st.backgroundRepeat, shadow: st.textShadow, size: st.backgroundSize };
                });
                assert.equal(look.borderImage, 'none', 'Clay is a tablet, not an oak picture frame');
                assert.match(look.repeat, /repeat/, 'Clay texture tiles as wet clay');
                assert.ok((look.shadow.match(/rgb/g) || []).length >= 2, 'Clay glyphs are impressed, not flat ink');
                assert.match(look.size, /220px/, 'Clay pits stay visible instead of stretching like paper');
            }
            if (name === 'Papyrus') {
                const painted = await page.locator('#pageEditor').evaluate(el => ({
                    images: [getComputedStyle(el).backgroundImage, getComputedStyle(el, '::before').backgroundImage, getComputedStyle(el, '::after').backgroundImage].join(' '),
                    size: getComputedStyle(el).backgroundSize,
                }));
                assert.doesNotMatch(painted.images, /oak\.svg/, 'Papyrus is plant-strip, not oak-framed gold');
                assert.match(painted.size, /240px/, 'Papyrus tiles crossed pith strips');
                const pith = await page.evaluate(async () => (await fetch('/applications/editor/assets/skins/pith.svg')).text());
                assert.match(pith, /<rect y="/, 'Papyrus has horizontal plant strips');
                assert.match(pith, /<rect x="/, 'Papyrus has vertical plant strips');
            }
            assert.equal(await typewriter.getAttribute('aria-pressed'), 'false');
            assert.equal(await quill.getAttribute('aria-pressed'), 'false');
        }
        async function checkExclusiveSound(name, aria, key) {
            await choose(page.getByRole('button', { name, exact: true }));
            const toggle = page.locator(`[aria-label="${aria}"]`);
            assert.equal(await toggle.evaluate(el => !el.hidden), true, `${name} sound toggle is gated to that skin`);
            assert.equal(await toggle.getAttribute('aria-pressed'), 'false');
            const quiet = await page.evaluate(() => window.soundStarts);
            await page.keyboard.type(' Silent');
            assert.equal(await page.evaluate(() => window.soundStarts), quiet, `${name} is quiet until the toggle is on`);
            await openTools(); await toggle.click(); await closeTools();
            assert.equal(await toggle.getAttribute('aria-pressed'), 'true');
            assert.equal(await page.evaluate(storageKey => localStorage.getItem(storageKey), key), 'on');
            const before = await page.evaluate(() => window.soundStarts);
            await page.keyboard.type(' Loud', { delay: 50 });
            assert.ok(await page.evaluate(() => window.soundStarts) > before, `${name} plays while enabled`);
            await page.emulateMedia({ reducedMotion: 'reduce' });
            const reduced = await page.evaluate(() => window.soundStarts);
            await page.keyboard.type(' Still', { delay: 50 });
            assert.ok(await page.evaluate(() => window.soundStarts) > reduced, `${name} still plays under reduced motion`);
            await page.emulateMedia({ reducedMotion: 'no-preference' });
            await page.evaluate(() => document.getElementById('pageEditor').blur());
            const afterBlur = await page.evaluate(() => window.soundStarts);
            await page.waitForTimeout(40);
            assert.equal(await page.evaluate(() => window.soundStarts), afterBlur, `${name} stops voices on blur`);
            await page.locator('#pageEditor p').first().click();
            await page.keyboard.press('End');
            await openTools(); await toggle.click(); await closeTools();
            const muted = await page.evaluate(() => window.soundStarts);
            await page.keyboard.type(' Mute');
            assert.equal(await page.evaluate(() => window.soundStarts), muted, `${name} off switch mutes`);
            await page.evaluate(html => { window.editor.setHtml(html); window.savedHtml = html; }, original);
            await page.locator('#pageEditor p').first().click();
            await page.keyboard.press('End');
            return toggle;
        }
        const letterpressSound = await checkExclusiveSound('Letterpress', 'Letterpress clank', 'alysum:editor:letterpress-sound');
        await choose(page.getByRole('button', { name: 'Chalkboard', exact: true }));
        assert.equal(await letterpressSound.evaluate(el => el.hidden), true, 'Leaving a skin hides its sound toggle');
        await checkExclusiveSound('Chalkboard', 'Chalk squeak', 'alysum:editor:chalkboard-sound');
        await choose(page.getByRole('button', { name: 'Phosphor', exact: true }));
        await page.evaluate(() => window.focusMode.setTypewriter(true));
        assert.equal(await page.locator('.writer-main-scroll').evaluate(el => getComputedStyle(el).maskImage), 'none', 'Focus keeps phosphor readable');
        await page.locator('#typewriterExit').click();
        await choose(regular);
        assert.equal(await page.locator('#pageEditor').evaluate(el => [
            'is-quill-page', 'is-typewriter-paper', 'is-letterpress-page', 'is-sumi-page', 'is-arcane-page',
            'is-dotmatrix-page', 'is-chalkboard-page', 'is-watercolor-page', 'is-phosphor-page', 'is-firebrand-page',
            'is-clay-page', 'is-goldwork-page', 'is-holoscript-page', 'is-papyrus-page',
        ].some(cls => el.classList.contains(cls))), false, 'Regular restores chapter typography classes');
        await choose(typewriter);
        await page.waitForFunction(() => !document.querySelector('.writer-carriage-caret').hidden);
        await page.evaluate(() => document.fonts.ready);
        assert.match(await page.locator('#pageEditor').evaluate(el => getComputedStyle(el).fontFamily), /Alysum Typewriter/);
        assert.equal(await page.evaluate(() => document.fonts.check('21px "Alysum Typewriter"')), true);
        assert.equal(await quill.getAttribute('aria-pressed'), 'false');
        assert.equal(await page.locator('.quill-color-trigger').isVisible(), false);
        assert.equal(await page.locator('.writer-quill').isVisible(), false);
        assert.equal(await page.locator('.writer-carriage').isVisible(), true, 'A physical roller/carriage is visible');
        const dock = await page.locator('.writer-carriage').boundingBox();
        const pane = await page.locator('.writer-main').boundingBox();
        const paper = await page.locator('.writer-main-scroll').boundingBox();
        if (width === 390) {
            const toolbar = await page.locator('#writerToolbar').boundingBox();
            assert.ok(dock.y + dock.height <= toolbar.y + 1, 'Mobile formatting bar is beneath the carriage');
            assert.ok(Math.abs(toolbar.y + toolbar.height - pane.y - pane.height) < 2, 'Formatting stays at the bottom of the mobile pane');
            assert.equal(await page.evaluate(() => document.getElementById('writerToolbar') === window.originalToolbar), true, 'The live toolbar is moved rather than recreated');
        } else assert.ok(Math.abs(dock.y + dock.height - pane.y - pane.height) < 2, 'Carriage sits at the bottom of the writing pane');
        assert.ok(paper.y + paper.height <= dock.y + 1, 'Carriage reserves space instead of obscuring the page');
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
        if (width === 390) {
            const dock = await page.locator('.writer-carriage').boundingBox();
            const toolbar = await page.locator('#writerToolbar').boundingBox();
            assert.ok(dock.y + dock.height <= toolbar.y + 1, 'Carriage precedes formatting while typing');
            assert.ok(toolbar.y + toolbar.height <= 421, 'Formatting stays above the phone keyboard');
        }
        await page.emulateMedia({reducedMotion:'reduce'});
        await page.keyboard.type(' Ink');
        assert.equal(await page.locator('#pageEditor').evaluate(el => el.getAnimations().filter(a => a.playState==='running').length), 0);
        await page.keyboard.press('Control+z');
        if (width === 390) await page.evaluate(() => keyboard.sync({innerHeight:900,visualHeight:900,forceClose:true}));
        await page.emulateMedia({media:'print'});
        assert.match(await page.locator('#pageEditor').evaluate(el => getComputedStyle(el).fontFamily), /Georgia/);
        assert.equal(await page.locator('.writer-carriage-caret').isVisible(), false);
        assert.equal(await page.locator('.writer-carriage').isVisible(), false, 'Physical carriage is absent from print');
        await page.emulateMedia({media:'screen'});
        await choose(quill);
        assert.equal(await typewriter.getAttribute('aria-pressed'), 'false');
        assert.equal(await page.locator('.writer-carriage').isVisible(), false, 'Switching to Quill hides the carriage');
        assert.equal(await page.locator('#writerToolbar').evaluate(el => el.parentElement.classList.contains('writer-main-scroll')), true, 'Other modes restore the toolbar position');
        assert.equal(await page.locator('#pageEditor').evaluate(el => el.classList.contains('is-typewriter-paper')), false);
        assert.equal(await page.locator('.quill-color-trigger').evaluate(el => !el.hidden), true);
        assert.equal(await page.locator('.writer-mode-panel .quill-color-trigger').count(), 1, 'Feather settings share the same mode card');
        const scratch = page.locator('[aria-label="Quill scratching sound"]');
        const beforeMuted = await page.evaluate(() => window.soundStarts);
        await page.keyboard.type(' Silent');
        assert.equal(await page.evaluate(() => window.soundStarts), beforeMuted, 'Quill is quiet by default and suppresses mechanical clicks');
        await page.keyboard.press('Control+z');
        await openTools(); await scratch.click(); await closeTools();
        assert.equal(await scratch.getAttribute('aria-pressed'), 'true');
        assert.equal(await page.evaluate(() => localStorage.getItem('alysum:editor:quill-sound')), 'on');
        await page.waitForFunction(() => window.penDecoded);
        const beforeScratch = await page.evaluate(() => window.soundStarts);
        await page.keyboard.type(' Pen', {delay:60});
        assert.ok(await page.evaluate(() => window.soundStarts) > beforeScratch, 'Native typing plays scratching strokes');
        await page.waitForTimeout(250);
        const beforeRub = await page.evaluate(() => window.soundStarts);
        await page.keyboard.press('Backspace');
        assert.ok(await page.evaluate(() => window.soundStarts) > beforeRub, 'Native deletion plays paper rubbing with Quill sound enabled');
        await page.keyboard.press('Control+z');
        assert.equal(await page.evaluate(() => window.soundStarts), beforeRub + 1, 'Undo is silent');
        await page.keyboard.press('Control+z');
        const beforePaste = await page.evaluate(() => window.soundStarts);
        await page.locator('#pageEditor').dispatchEvent('input', {inputType:'insertFromPaste',data:'Pasted paragraph'});
        assert.equal(await page.evaluate(() => window.soundStarts), beforePaste, 'Pasting is silent');
        await page.locator('#pageEditor').evaluate(el => {
            const clipboardData = new DataTransfer(); clipboardData.setData('text/plain','Pasted manuscript');
            el.dispatchEvent(new ClipboardEvent('paste',{clipboardData,bubbles:true,cancelable:true}));
        });
        assert.equal(await page.evaluate(() => window.soundStarts), beforePaste, 'Plain-text paste insertion is silent too');
        await page.keyboard.press('Control+z');
        await openTools(); await scratch.click(); await closeTools();
        const beforeOff = await page.evaluate(() => window.soundStarts);
        await page.keyboard.type(' Quiet');
        assert.equal(await page.evaluate(() => window.soundStarts), beforeOff, 'The off switch mutes quill strokes');
        await page.keyboard.press('Backspace');
        assert.equal(await page.evaluate(() => window.soundStarts), beforeOff, 'The same off switch mutes erasing');
        await page.keyboard.press('Control+z');
        await page.keyboard.press('Control+z');
        await choose(regular);
        assert.match(await page.locator('#pageEditor').evaluate(el => getComputedStyle(el).fontFamily), /Georgia/);
        assert.equal(await page.locator('#pageEditor').innerHTML(), original);
        assert.equal(await page.evaluate(() => localStorage.getItem('alysum-typewriter-sounds')), soundPreference, 'Visual modes never change sound preference');
        await choose(typewriter);
        await page.reload();
        await page.waitForFunction(() => window.ready);
        assert.equal(await typewriter.getAttribute('aria-pressed'), 'true', 'Typewriter mode survives reload');
        assert.equal(await quill.getAttribute('aria-pressed'), 'false');
        await page.locator('#pageEditor p').first().click();
        await page.evaluate(() => window.focusMode.setTypewriter(true));
        assert.equal(await page.locator('.writer-main-scroll').evaluate(el => getComputedStyle(el).maskImage), 'none', 'Focus mode keeps the paper readable');
        await page.locator('#typewriterExit').click();
        if (width === 390) {
            await page.setViewportSize({width:1000,height:900});
            assert.equal(await page.locator('#writerToolbar').evaluate(el => el.parentElement.classList.contains('writer-main-scroll')), true, 'Desktop restores toolbar placement');
            await page.setViewportSize({width:390,height:900});
            await page.waitForFunction(() => document.querySelector('#writerToolbar').parentElement.classList.contains('writer-main'));
        }
        if (process.env.TYPEWRITER_SCREENSHOT) {
            await page.locator('#pageEditor p').first().click();
            await page.keyboard.press('End');
            await page.screenshot({path:process.env.TYPEWRITER_SCREENSHOT.replace('.png',`-${width}.png`)});
            await openTools();
            await page.screenshot({path:process.env.TYPEWRITER_SCREENSHOT.replace('.png',`-tools-${width}.png`)});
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
