import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { readFile, mkdir } from 'node:fs/promises';
import { resolve, extname } from 'node:path';

const root = resolve(new URL('../../../', import.meta.url).pathname);
const book = { id: 'mine', user_id: 'me', title: 'The Silver Moon', sections: {
    body: [{ id: 'one', title: 'Chapter One', content: '<p>The <em>silver</em> moon rose.</p><p>The harbor lights flickered on beneath the clouds.</p><p>She folded the letter and stepped outside.</p>' },
        { id: 'two', title: 'Chapter Two', content: '<p>Morning arrived.</p><p>The harbor was quiet.</p>' }]
} };
const stubs = {
    '/core/desktop/studio-session.js': `export async function requireStudioSession(){return {mode:'cloud',user:{id:'me'}};} export const resolveStudioSession=requireStudioSession;`,
    '/core/account/workspace-profile.js': `const profile={name:'Sample Writer',imageUrl:'data:image/svg+xml;base64,PHN2ZyB4bWxucz0iaHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmciIHdpZHRoPSI2NCIgaGVpZ2h0PSI2NCI+PHJlY3Qgd2lkdGg9IjY0IiBoZWlnaHQ9IjY0IiBmaWxsPSIjNzA1NTg4Ii8+PC9zdmc+'};export const peekWorkspaceProfile=()=>profile;export async function loadWorkspaceProfile(){return profile;}`,
    '/core/notifications/service.js': `export function createNotificationService(){return {subscribe(fn){fn({userId:'me',recent:[],unreadCount:0,loading:false,error:''});return ()=>{}},async refresh(){}};}`,
    '/core/synchronization-engine/books.js': `export function createBooksApi(){return {listBooks:async()=>window.fixture.empty?[]:[${JSON.stringify(book)}],getBook:async()=>(${JSON.stringify(book)})};}`,
    '/core/authentication/client.js': `export const supabase={from(table){
        if(table==='users'){const q={select(){return q},eq(){return q},async maybeSingle(){return {data:{account_type:'both'}}}};return q;}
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
        await page.locator('#welcomePfpImg:not([hidden])').waitFor();
        assert.match(await page.locator('#welcomeTitle').innerText(), /Writing Studio/);
        await page.getByRole('button', {name:'Account menu',exact:true}).click();
        await page.getByRole('menuitem', {name:'Themes',exact:true}).waitFor();
        await page.getByRole('menuitem', {name:'Profile',exact:true}).waitFor();
        await page.click('#welcomeTitle');
        await page.locator('[data-mode-trigger]').click();
        await page.getByRole('menuitem', {name:'Reader',exact:true}).waitFor();
        await page.click('#welcomeTitle');
        await page.getByRole('button', {name:'Notifications',exact:true}).click();
        await page.locator('#notification-bell-panel').waitFor();
        assert.match(await page.locator('#notification-bell-panel').innerText(), /caught up/);
        await page.keyboard.press('Escape');
        const studioHtml = await readFile(resolve(root, 'applications/studio/pages/studio.html'), 'utf8');
        const studioNav = studioHtml.slice(studioHtml.indexOf('<nav class="wd-nav-wrap'), studioHtml.indexOf('</nav>'));
        const studioLinks = [...studioNav.matchAll(/<a href="([^"]+)"/g)].map(match => match[1]);
        assert.deepEqual(await page.locator('.wd-nav > a').evaluateAll(links => links.map(link => link.getAttribute('href'))), studioLinks, 'editing uses all Studio navigation destinations in the same order');
        assert.equal(await page.locator('.wd-nav .is-active').getAttribute('href'), '/edit-books');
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
        async function markArrow(from, to, action, comment) {
            await page.click('#arrowTool');
            await page.locator('#paper p').nth(from).click();
            await page.locator('#paper p').nth(to).click();
            await page.selectOption('#arrowAction', action);
            await page.fill('#body', comment);
            await page.click('#apply');
            await page.waitForSelector('#composer', {state:'hidden'});
            await page.locator('.paragraph-connector').first().waitFor();
        }
        await page.click('#arrowTool');
        await page.keyboard.press('Escape');
        assert.equal(await page.locator('#arrowPrompt').isVisible(), false, 'Escape cancels paragraph picking');
        await page.click('#arrowTool');
        await page.locator('#paper p').first().click();
        await page.locator('#paper p').first().click();
        assert.equal(await page.locator('#composer').isVisible(), false, 'an arrow needs two different paragraphs');
        assert.match(await page.locator('#arrowPrompt').innerText(), /different paragraph/);
        await page.locator('#paper p').nth(2).click();
        await page.selectOption('#arrowAction', 'before');
        await page.fill('#body', 'Move this opening before she leaves.');
        await page.click('#apply');
        await page.waitForSelector('#composer', {state:'hidden'});
        await page.locator('.paragraph-connector').waitFor();
        const move = page.locator('.paragraph-connector').first();
        assert.equal(await move.locator('.arrow-line').getAttribute('marker-start'), null, 'a move has a single arrow head');
        assert.ok(await move.locator('.arrow-line').getAttribute('marker-end'));
        await move.locator('.arrow-hit').click();
        const moveCard = page.locator('#cards .card').filter({hasText:'Move this opening'});
        assert.match(await page.locator('#cards .selected').innerText(), /Move this opening/);
        await moveCard.getByRole('button', {name:'Edit',exact:true}).click();
        await page.selectOption('#arrowAction', 'after');
        await page.click('#apply');
        await page.waitForSelector('#composer', {state:'hidden'});
        await markArrow(2, 1, 'swap', 'Switch these two to build suspense.');
        await page.reload();
        await page.locator('.paragraph-connector').nth(1).waitFor();
        assert.equal(await page.locator('.paragraph-connector').count(), 2, 'both arrow types survive reload');
        assert.equal(await page.locator('.arrow-line[marker-start]').count(), 1, 'a switch has two arrow heads');
        assert.match(await page.locator('#cards').innerText(), /Move paragraph 1 after paragraph 3/);
        assert.match(await page.locator('#cards').innerText(), /Switch these two to build suspense/);
        assert.equal((await page.locator('#paper s').allTextContents()).join(''), 'silver moon', 'arrows do not strike entire paragraphs');
        assert.equal(await page.locator('#paper ins').innerText(), 'golden sun', 'arrows preserve other red edits');
        await page.selectOption('#chapter', '1');
        await page.waitForFunction(() => document.querySelectorAll('.paragraph-connector').length === 0);
        await page.selectOption('#chapter', '0');
        await page.locator('.paragraph-connector').nth(1).waitFor();
        await page.setViewportSize({width:width === 390 ? 1280 : 390,height:900});
        await page.evaluate(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))));
        assert.ok(await page.evaluate(() => {
            const path = document.querySelector('.paragraph-connector .arrow-line');
            const endpoint = path.getPointAtLength(path.getTotalLength()).matrixTransform(path.getScreenCTM());
            return Math.abs(endpoint.y - document.querySelectorAll('#paper p')[2].getBoundingClientRect().bottom - 6) < 1.5;
        }), 'the destination follows paragraph reflow after resizing');
        await page.setViewportSize({width,height:900});
        await page.locator('#paper').scrollIntoViewIfNeeded();
        await page.screenshot({path:`test-results/edit-books/arrows-${width}.png`});
        await moveCard.getByRole('button', {name:'Edit',exact:true}).click();
        await page.fill('#body', 'Updated move comment');
        await page.evaluate(() => window.fixture.writeError = {message:'Save unavailable. Please retry.'});
        await page.click('#apply');
        await page.getByText('Save unavailable. Please retry.', {exact:true}).waitFor();
        assert.equal(await page.locator('#composer').isVisible(), true, 'failed saves preserve the comment for retry');
        await page.evaluate(() => delete window.fixture.writeError);
        await page.click('#apply');
        await page.waitForSelector('#composer', {state:'hidden'});
        await page.locator('#cards .card').filter({hasText:'Updated move comment'}).getByRole('button', {name:'Edit',exact:true}).click();
        await page.click('#remove');
        await page.waitForSelector('#composer', {state:'hidden'});
        await page.reload();
        await page.locator('.paragraph-connector').waitFor();
        assert.equal(await page.locator('.paragraph-connector').count(), 1, 'arrow removal persists');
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
        await scenario({listError:{code:'PGRST205'}});
        await page.locator('#paper').waitFor();
        await page.click('#arrowTool');
        await page.locator('#paper p').nth(0).focus();
        await page.keyboard.press('Enter');
        await page.locator('#paper p').nth(1).focus();
        await page.keyboard.press('Enter');
        await page.fill('#body', 'Keep this move on this device.');
        await page.click('#apply');
        await page.waitForSelector('#composer', {state:'hidden'});
        await page.reload();
        await page.locator('.paragraph-connector').waitFor();
        assert.match(await page.locator('#saved').innerText(), /This browser/);
        assert.match(await page.locator('#cards').innerText(), /Keep this move on this device/);
        assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
        assert.deepEqual(errors, []);
        await page.close();
    }
    console.log('Cloud and browser saves, move/switch arrows, comments, reflow, keyboard controls, red edits and loading recovery passed on phone and desktop.');
} finally { await browser.close(); server.close(); }
