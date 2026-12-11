import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {readFile, mkdir} from 'node:fs/promises';
import {resolve, extname} from 'node:path';

const {chromium} = await import(process.env.PLAYWRIGHT_MODULE_PATH || 'playwright');
const root = resolve(new URL('../../../', import.meta.url).pathname);
const fixture = `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<link rel="stylesheet" href="/css/editor/snippets.css">
<link rel="stylesheet" href="/css/editor/page/actions.css">
<link rel="stylesheet" href="/css/editor/sound.css">
<link rel="stylesheet" href="/css/editor/writing-companion.css">
<style>
:root{--text:#eee;--muted:#aaa;--accent:#8047c8;--border:#444;--alysum-ui-panel:#191919;--alysum-ui-raised:#292929}
body{margin:0;background:#111;color:#eee;font-family:Arial,sans-serif}
.writer-main-scroll{display:flex;flex-direction:column;height:100vh;overflow:hidden}
.writer-page{flex:1;min-height:0;overflow:auto}
html.is-typewriter .writer-editor-actions{display:none!important}
</style></head><body>
<div class="writer-main-scroll" id="writerWritePane">
<div class="writer-editor-actions" id="editorActionRow">
  <div class="writer-editor-primary" id="editorPrimaryActions">
    <button type="button" id="focusMode" class="quote-button quote-primary">Focus mode</button>
    <button type="button" id="forceEditorSync" class="quote-button quote-primary">Force sync</button>
  </div>
  <div class="snippet-editor-action" id="editorActions">
    <button type="button" id="writing-companion">Writing Companion</button>
    <button type="button" id="break-reminders" class="quote-button">Break reminders</button>
  </div>
  <button type="button" id="editorSound" class="quote-button" aria-expanded="false" aria-controls="editorSoundPanel">Sound</button>
</div>
<div class="writer-page" id="pageEditor" contenteditable="true">Draft</div>
</div>
<script type="module">
import {mountTypewriterSound} from '/js/editor/typewriter-sound.js';
import {mountWritingCompanion} from '/js/editor/writing-companion.js';
import {mountEditorSound} from '/js/editor/sound.js';
import {mountKeyboardViewport} from '/js/editor/page/keyboard-viewport.js';
window.sound = mountEditorSound({actions: document.getElementById('editorActions')});
window.keyboard = mountKeyboardViewport({
  pageEl: document.getElementById('pageEditor'),
  isPhone: () => matchMedia('(max-width: 720px)').matches,
});
mountTypewriterSound(document.getElementById('pageEditor'));
mountWritingCompanion({pageEl: document.getElementById('pageEditor')});
window.ready = true;
</script></body></html>`;

const redirectRules = (await readFile(resolve(root, '_redirects'), 'utf8'))
    .split('\n').map((line) => line.trim().split(/\s+/))
    .filter((parts) => parts.length === 3 && parts[2] === '200');

function staticPath(path) {
    for (const [source, target] of redirectRules) {
        if (source === path) return target;
        if (source.endsWith('*') && path.startsWith(source.slice(0, -1))) {
            return target.replace(':splat', path.slice(source.length - 1));
        }
    }
    return path;
}

const server = createServer(async (req, res) => {
    try {
        const url = new URL(req.url, 'http://localhost');
        if (url.pathname === '/fixture') {
            res.setHeader('Content-Type', 'text/html');
            res.end(fixture);
            return;
        }
        let path = staticPath(url.pathname);
        path = resolve(root, '.' + path);
        if (!path.startsWith(root + '/')) throw new Error('Outside fixture');
        const content = await readFile(path);
        res.setHeader('Content-Type', ({
            '.css': 'text/css',
            '.html': 'text/html',
            '.js': 'text/javascript',
        }[extname(path)]) || 'text/javascript');
        res.end(content);
    } catch {
        res.statusCode = 404;
        res.end();
    }
});
await new Promise((done) => server.listen(0, '127.0.0.1', done));
const base = `http://127.0.0.1:${server.address().port}/fixture`;
const browser = await chromium.launch({ headless: true });

try {
    await mkdir('test-results/editor-sound', { recursive: true });
    for (const width of [1440, 390, 320]) {
        const page = await browser.newPage({ viewport: { width, height: 900 } });
        const errors = [];
        const requests = [];
        page.on('pageerror', (error) => errors.push(error.message));
        page.on('request', (request) => requests.push(request.url()));
        await page.addInitScript(() => {
            window.strikes = [];
            const start = AudioBufferSourceNode.prototype.start;
            AudioBufferSourceNode.prototype.start = function (...args) {
                window.strikes.push(this.buffer.duration);
                if (this.buffer.duration > 0.2) {
                    const startSample = Math.floor(this.buffer.sampleRate * 0.2);
                    window.bellTail = this.buffer.getChannelData(0).slice(startSample).some(x => Math.abs(x) > 0.06);
                }
                const meter = this.context.createAnalyser();
                meter.fftSize = 8192;
                this.connect(meter);
                window.meter = meter;
                return start.apply(this, args);
            };
            function FakePlayer(el) {
                this.playVideo = function playVideo() {};
                this.pauseVideo = function pauseVideo() {};
                this.unMute = function unMute() {};
                this.setVolume = function setVolume() {};
                this.destroy = function destroy() {};
                this.getIframe = () => el;
            }
            window.YT = { Player: FakePlayer };
        });
        await page.goto(base);
        await page.waitForFunction(() => window.ready);
        assert.equal(await page.evaluate(() => document.getElementById('editorSound').parentElement.id), 'editorActionRow');
        assert.equal(await page.evaluate(() => document.getElementById('focusMode').parentElement.id), 'editorPrimaryActions');
        assert.equal(await page.evaluate(() => document.getElementById('editorPrimaryActions').parentElement.id), 'editorActionRow');
        assert.equal(await page.evaluate(() => document.getElementById('editorActionRow').firstElementChild.id), 'editorPrimaryActions');
        assert.equal(await page.evaluate(() => document.getElementById('focusMode').classList.contains('quote-primary')), true);
        assert.equal(await page.evaluate(() => document.getElementById('forceEditorSync').classList.contains('quote-primary')), true);
        assert.ok(await page.evaluate(() => {
            const focus = document.getElementById('focusMode').getBoundingClientRect();
            const sound = document.getElementById('editorSound').getBoundingClientRect();
            return focus.left < sound.left;
        }), 'Focus sits left of Sound');
        assert.equal(await page.locator('#editorSound').isVisible(), true);
        assert.equal(await page.getByRole('button', { name: 'Rain' }).count(), 0);
        const companion = page.locator('#writing-companion');
        const toggle = page.getByRole('button', { name: 'Typewriter sounds' });
        assert.equal(await toggle.evaluate(node => node.previousElementSibling.id), 'writing-companion');
        assert.equal(await toggle.getAttribute('aria-pressed'), 'false');
        await toggle.click();
        assert.match(await toggle.innerText(), /On$/);
        await page.waitForFunction(() => {
            const samples = new Float32Array(window.meter.fftSize);
            window.meter.getFloatTimeDomainData(samples);
            return samples.some(sample => Math.abs(sample) > 0.1);
        }, null, { timeout: 3000 });
        await page.reload();
        await page.waitForFunction(() => window.ready);
        const draft = page.locator('#pageEditor');
        await draft.focus();
        await page.keyboard.press('End');
        await page.keyboard.type('a ');
        await page.keyboard.press('Backspace');
        await page.keyboard.press('Enter');
        assert.deepEqual(await page.evaluate(() => window.strikes.map(duration => duration > 0.2)), [false, false, false, true]);
        assert.match(await draft.innerText(), /Drafta/);
        const keyboard = await page.context().newCDPSession(page);
        await keyboard.send('Input.imeSetComposition', { text: 'h', selectionStart: 1, selectionEnd: 1 });
        await keyboard.send('Input.imeSetComposition', { text: 'hi', selectionStart: 2, selectionEnd: 2 });
        assert.equal(await page.evaluate(() => window.strikes.length), 6);
        await keyboard.send('Input.insertText', { text: 'hi' });
        assert.equal(await page.evaluate(() => window.bellTail), true);
        const beforeReturns = await page.evaluate(() => window.strikes.length);
        await page.keyboard.press('Shift+Enter');
        await draft.evaluate(editor => {
            const newline = {inputType: 'insertText', data: '\n'};
            editor.dispatchEvent(new InputEvent('beforeinput', newline));
            editor.dispatchEvent(new InputEvent('input', newline));
            editor.dispatchEvent(new InputEvent('input', {inputType: 'insertParagraph'}));
            editor.dispatchEvent(new InputEvent('beforeinput', {inputType: 'insertLineBreak'}));
        });
        assert.deepEqual(await page.evaluate(n => window.strikes.slice(n).map(t => t > 0.6), beforeReturns),
            [true, true, true, true]);
        const beforeMute = await page.evaluate(() => window.strikes.length);
        await companion.click();
        await page.locator('[data-pref="enabled"]').uncheck();
        assert.equal(await page.getByRole('dialog').getByText('Typewriter sounds').count(), 0);
        await page.getByRole('button', { name: 'Done' }).click();
        assert.equal(await toggle.getAttribute('aria-pressed'), 'true');
        await toggle.click();
        await draft.focus();
        await page.keyboard.type('b');
        await page.keyboard.press('Enter');
        assert.equal(await page.evaluate(() => window.strikes.length), beforeMute);
        await page.reload();
        await page.waitForFunction(() => window.ready);
        assert.match(await toggle.innerText(), /Off$/);
        await page.locator('#editorSound').click();
        assert.equal(await page.locator('#editorSoundPanel input[type=checkbox]').count(), 0);
        await page.locator('#editorSoundSong').fill('javascript:alert(1)');
        await page.locator('#editorSoundSong').evaluate((input) => input.dispatchEvent(new Event('change', { bubbles: true })));
        assert.match(await page.locator('[data-sound-error]').innerText(), /YouTube, Spotify, or Apple Music/);
        assert.equal(await page.locator('#editorSoundOpen').isVisible(), false);
        await page.locator('#editorSoundSong').fill('https://open.spotify.com/track/demo');
        await page.locator('#editorSoundSong').evaluate((input) => input.dispatchEvent(new Event('change', { bubbles: true })));
        assert.equal(await page.locator('#editorSoundOpen').innerText(), 'Open in Spotify');
        assert.equal(await page.locator('#editorSoundEmbed iframe').count(), 0);
        await page.locator('#editorSoundSong').fill('https://youtu.be/lZdzxqh-rao?si=JlgpfaEfge');
        await page.locator('#editorSoundSong').evaluate((input) => input.dispatchEvent(new Event('input', { bubbles: true })));
        await page.getByRole('button', { name: '+ Song', exact: true }).click();
        assert.equal(await page.locator('[data-sound-link]').count(), 2);
        await page.locator('[data-sound-link]').nth(1).fill('https://youtu.be/dQw4w9wgGcQ');
        await page.locator('[data-sound-link]').nth(1).evaluate((input) => input.dispatchEvent(new Event('input', { bubbles: true })));
        const embedSrc = await page.locator('#editorSoundEmbed iframe').evaluate((node) => node.dataset.embed || node.getAttribute('src') || '');
        assert.match(embedSrc, /\/embed\/lZdzxqh-rao/);
        assert.match(embedSrc, /playlist=lZdzxqh-rao%2CdQw4w9wgGcQ/);
        assert.match(embedSrc, /index=0/);
        assert.ok(!(await page.locator('#editorSoundEmbed iframe').getAttribute('src')), 'YouTube stays unloaded until Play');
        assert.equal(await page.evaluate(() => document.getElementById('editorSoundControls').parentElement.id), 'editorActionRow');
        assert.equal(await page.locator('#editorSoundPlay').isVisible(), true);
        assert.equal(await page.locator('#editorSoundOpen').isVisible(), false);
        assert.match(await page.locator('.writer-sound-copy').innerText(), /Tap Play/);
        assert.equal(await page.locator('#editorSoundPlay').evaluate((node) => node.classList.contains('quote-button')), true);
        const embedBox = await page.locator('#editorSoundEmbed').boundingBox();
        assert.ok(embedBox && embedBox.width <= 80 && embedBox.height <= 50, 'player stays on the Focus bar');
        await page.getByRole('button', { name: 'Remove song' }).nth(1).click();
        assert.equal(await page.locator('[data-sound-link]').count(), 1);
        assert.match(await page.locator('#editorSoundSong').inputValue(), /lZdzxqh-rao/);
        await page.getByRole('button', { name: '+ Song', exact: true }).click();
        await page.locator('[data-sound-link]').nth(1).fill('https://youtu.be/dQw4w9wgGcQ');
        await page.locator('[data-sound-link]').nth(1).evaluate((input) => input.dispatchEvent(new Event('input', { bubbles: true })));
        await page.locator('#editorSoundPlay').click();
        const playState = await page.locator('#editorSoundPlay').getAttribute('aria-pressed');
        const playSrc = await page.locator('#editorSoundEmbed iframe').getAttribute('src');
        assert.equal(playState, 'true');
        assert.match(playSrc, /autoplay=1/, 'first Play starts the song with a user gesture');
        await page.evaluate(() => {
            const root = document.documentElement;
            for (let i = 0; i < 30; i += 1) root.classList.toggle('is-editor-keyboard');
            root.classList.remove('is-editor-keyboard');
        });
        assert.equal(await page.locator('#editorSoundEmbed iframe').getAttribute('src'), playSrc, 'editor class changes do not reload the player');
        await page.locator('#editorSoundPlay').click();
        assert.equal(await page.locator('#editorSoundPlay').getAttribute('aria-pressed'), 'false');
        assert.equal(await page.locator('#editorSoundEmbed iframe').getAttribute('src'), playSrc, 'Pause does not reload the player');
        await page.locator('#editorSoundPlay').click();
        assert.equal(await page.locator('#editorSoundPlay').getAttribute('aria-pressed'), 'true');
        await page.getByRole('button', { name: 'Hide video', exact: true }).click();
        assert.equal(await page.locator('#editorSoundPanel').isVisible(), false);
        assert.equal(await page.evaluate(() => document.getElementById('editorSoundControls').parentElement.id), 'editorActionRow');
        assert.equal(await page.locator('#editorSoundPlay').isVisible(), true);
        const dockBox = await page.locator('#editorSoundEmbed').boundingBox();
        const pageBox = await page.locator('#pageEditor').boundingBox();
        assert.ok(dockBox && dockBox.width <= 80 && dockBox.height <= 50, 'player stays a tiny bar control');
        assert.ok(pageBox && dockBox.y + dockBox.height <= pageBox.y + 1, 'player must not cover the manuscript');
        if (width <= 720) {
            const bar = await page.locator('#editorActionRow').evaluate((node) => {
                const style = getComputedStyle(node);
                return { overflowX: style.overflowX, flexWrap: style.flexWrap };
            });
            assert.equal(bar.overflowX, 'auto');
            assert.equal(bar.flexWrap, 'nowrap');
        }
        await page.getByRole('button', { name: /Sound/ }).click();
        if (width <= 720) {
            await page.locator('#editorSoundSong').focus();
            await page.evaluate(() => window.keyboard.sync({ visualHeight: 400, innerHeight: 844 }));
            assert.equal(await page.evaluate(() => document.documentElement.classList.contains('is-editor-keyboard-sound')), true);
            assert.equal(await page.locator('#editorSoundSong').isVisible(), true);
            assert.equal(await page.locator('#editorSoundSong').evaluate((node) => getComputedStyle(node).fontSize), '16px');
            await page.evaluate(() => document.body.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true })));
            assert.equal(await page.locator('#editorSoundPanel').evaluate((node) => node.hidden), false);
            await page.locator('#pageEditor').focus();
            await page.evaluate(() => window.keyboard.sync({ visualHeight: 400, innerHeight: 844 }));
            assert.equal(await page.evaluate(() => document.documentElement.classList.contains('is-editor-keyboard-sound')), false);
            assert.equal(await page.locator('#editorSoundPanel').isVisible(), false);
            await page.evaluate(() => window.keyboard.sync({ visualHeight: 844, innerHeight: 844, forceClose: true }));
        }
        await page.screenshot({ path: `test-results/editor-sound/panel-${width}.png`, fullPage: true });
        await page.evaluate(() => document.documentElement.classList.add('is-typewriter'));
        assert.equal(await page.locator('#editorSoundChip').count(), 0);
        assert.equal(await page.locator('#editorSoundEmbed iframe').isVisible(), true);
        await page.screenshot({ path: `test-results/editor-sound/focus-${width}.png`, fullPage: true });
        assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
        assert.equal(requests.some((url) => /open\.spotify|music\.apple/.test(url)), false, 'Alysum never fetches Spotify or Apple Music');
        assert.deepEqual(errors, []);
        await page.close();
        console.log(`PASS editor sound dock at ${width}px`);
    }
} finally {
    await browser.close();
    await new Promise((done) => server.close(done));
}
