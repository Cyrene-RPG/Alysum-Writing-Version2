import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { readFile, mkdir } from 'node:fs/promises';
import { resolve, extname } from 'node:path';

const root = resolve(new URL('../../../', import.meta.url).pathname);
const book = { id: 'mine', user_id: 'me', title: 'The Silver Moon', sections: {
    body: [{ id: 'one', title: 'Chapter One', content: '<p>The <em>silver</em> moon rose.</p>' }]
} };
const stubs = {
    '/core/desktop/studio-session.js': `export async function requireStudioSession(){return {mode:'cloud',user:{id:'me'}};}`,
    '/core/synchronization-engine/books.js': `export function createBooksApi(){return {listBooks:async()=>window.fixture.empty?[]:[${JSON.stringify(book)}],getBook:async()=>(${JSON.stringify(book)})};}`,
    '/core/authentication/client.js': `export const supabase={from(){
        let operation='list', patch, signal, filters={};
        const q={select(){return q},eq(key,value){filters[key]=value;return q},order(){return q},
            maybeSingle(){operation=operation==='list'?'read':operation;return q},
            abortSignal(value){signal=value;return q},
            insert(value){operation='write';patch=value;return q},
            update(value){operation='write';patch=value;return q},
            then(ok,fail){return (async()=>{
                if(window.fixture['hold'+operation]) await new Promise((resolve,reject)=>{
                    window.release=resolve;
                    signal?.addEventListener('abort',()=>reject(new Error('aborted')),{once:true});
                });
                const error=window.fixture[operation+'Error'];
                if(error)return {error};
                if(operation==='list')return {data:window.fixture.row?[{book_id:'mine'}]:[]};
                if(operation==='read')return {data:window.fixture.row||null};
                if(filters.revision&&filters.revision!==window.fixture.row?.revision)return {data:null};
                window.fixture.row={document:patch.document,revision:patch.revision};
                localStorage.setItem('testCloud',JSON.stringify(window.fixture.row));
                return {data:{revision:patch.revision}};
            })().then(ok,fail)}
        };return q;
    }};`,
};
const server = createServer(async (req, res) => {
    try {
        let path = new URL(req.url, 'http://localhost').pathname;
        if (path === '/edit-books') path = '/applications/edit-books/index.html';
        res.setHeader('Content-Type', ({'.html':'text/html','.js':'text/javascript','.css':'text/css','.svg':'image/svg+xml'}[extname(path)] || 'application/octet-stream'));
        const file = resolve(root, '.' + path);
        if (!file.startsWith(root + '/')) throw Error('Invalid path');
        res.end(stubs[path] || await readFile(file));
    } catch { res.statusCode = 404; res.end(); }
});
await new Promise(r => server.listen(0, '127.0.0.1', r));
const base = process.env.EDIT_BOOKS_TEST_URL || 'http://127.0.0.1:' + server.address().port;
const { chromium } = await import(process.env.PLAYWRIGHT_MODULE_PATH || 'playwright');
const browser = await chromium.launch();
await mkdir('test-results/edit-books', {recursive:true});
try {
    for (const width of [390, 1280]) {
        const page = await browser.newPage({viewport:{width,height:900}});
        page.setDefaultTimeout(4000);
        const errors = [];
        page.on('pageerror', e => errors.push(e.message));
        await page.route('**/*', route => {
            const url = new URL(route.request().url());
            if (url.origin !== base) return route.abort();
            const stub = stubs[url.pathname];
            return stub ? route.fulfill({contentType:'text/javascript',body:stub}) : route.continue();
        });
        await page.addInitScript(() => {
            window.fixture = { ...JSON.parse(sessionStorage.getItem('scenario') || '{}'), row: JSON.parse(localStorage.getItem('testCloud') || 'null') };
        });
        async function scenario(config, query = '?book=mine') {
            await page.goto(base + '/edit-books');
            await page.evaluate(config => {
                sessionStorage.setItem('scenario', JSON.stringify(config));
                localStorage.removeItem('testCloud');
            }, config);
            await page.goto(base + '/edit-books' + query);
        }
        await scenario({holdread:true});
        await page.waitForFunction(() => typeof window.release === 'function');
        assert.equal(await page.locator('#message').isVisible(), true, 'loading remains visible while a cloud draft opens');
        assert.match(await page.locator('#message').innerText(), /opening|loading/i);
        await page.evaluate(() => window.release());
        await page.locator('#paper').waitFor();
        assert.match(await page.locator('#paper').innerText(), /silver moon/);
        assert.match(await page.locator('#saved').innerText(), /Saved/);
        assert.ok(await page.evaluate(() => { getSelection().removeAllRanges(); return window.find('silver moon', true); }));
        await page.evaluate(() => document.dispatchEvent(new Event('selectionchange')));
        await page.click('[data-tool=Revise]');
        await page.fill('#writing', 'golden sun');
        await page.fill('#body', 'Change the time of day.');
        await page.click('#apply');
        await page.waitForSelector('#composer', {state:'hidden'});
        await page.evaluate(() => sessionStorage.setItem('scenario','{}'));
        await page.reload();
        await page.waitForSelector('#paper ins');
        assert.equal(await page.locator('#paper ins').textContent(), 'golden sun');
        assert.match(await page.locator('#cards').innerText(), /Change the time of day/);
        await page.screenshot({path:`test-results/edit-books/cloud-${width}.png`});
        await scenario({readError:{message:'Cloud is temporarily unavailable.'}});
        await page.getByRole('button', {name:'Try again'}).waitFor();
        assert.match(await page.locator('#message').innerText(), /unavailable/);
        await page.evaluate(() => delete window.fixture.readError);
        await page.getByRole('button', {name:'Try again'}).click();
        await page.locator('#paper').waitFor();
        await scenario({holdwrite:true});
        await page.waitForFunction(() => typeof window.release === 'function');
        assert.equal(await page.locator('#message').isVisible(), true, 'creating the edit copy keeps progress visible');
        await page.evaluate(() => window.release());
        await page.locator('#paper').waitFor();
        await scenario({empty:true}, '');
        await page.getByRole('heading', {name:'Choose a book to edit'}).waitFor();
        assert.match(await page.locator('#message').innerText(), /manuscript/);
        assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
        if (width === 390) {
            await page.clock.install();
            await scenario({holdread:true});
            await page.waitForFunction(() => typeof window.release === 'function');
            await page.clock.fastForward(15001);
            await page.getByRole('button', {name:'Try again'}).waitFor();
            assert.match(await page.locator('#message').innerText(), /too long/);
            await page.screenshot({path:'test-results/edit-books/recovery-phone.png'});
            await scenario({holdwrite:true});
            await page.waitForFunction(() => typeof window.release === 'function');
            await page.clock.fastForward(25001);
            await page.getByRole('button', {name:'Try again'}).waitFor();
            assert.match(await page.locator('#message').innerText(), /could not be confirmed/);
            await page.clock.resume();
        }
        assert.deepEqual(errors, []);
        await page.close();
    }
    console.log('Cloud loading, copy creation, red edits, reload, recovery and empty shelves passed on phone and desktop.');
} finally { await browser.close(); server.close(); }
