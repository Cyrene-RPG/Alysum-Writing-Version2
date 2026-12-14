import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {readFile,mkdir} from 'node:fs/promises';
import {resolve,extname} from 'node:path';
const playwright=await import(process.env.PLAYWRIGHT_MODULE_PATH||'playwright');
const engine=process.env.WORLDBUILDING_BROWSER||'chromium';
const root=resolve(new URL('../../../',import.meta.url).pathname);
const redirects=(await readFile(resolve(root,'_redirects'),'utf8')).split('\n').map(line=>line.trim().split(/\s+/)).filter(parts=>parts.length===3&&parts[2]==='200');
const types={'.html':'text/html','.js':'text/javascript','.css':'text/css','.json':'application/json','.png':'image/png','.svg':'image/svg+xml','.woff2':'font/woff2','.woff':'font/woff'};
const server=createServer(async(request,response)=>{
    try {
        let path=new URL(request.url,'http://localhost').pathname;
        for(const [source,destination] of redirects) {
            if(source===path){path=destination;break;}
            if(source.endsWith('*')&&path.startsWith(source.slice(0,-1))){path=destination.replace(':splat',path.slice(source.length-1));break;}
        }
        if(path.startsWith('/applications/')&&!extname(path))path+='.html';
        const file=resolve(root,'.'+path);if(!file.startsWith(root+'/'))throw Error('Outside test server');
        response.setHeader('Content-Type',types[extname(file)]||'application/octet-stream');response.end(await readFile(file));
    }catch{response.statusCode=404;response.end();}
});
await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
const origin=`http://127.0.0.1:${server.address().port}`;
const browser=await playwright[engine].launch({headless:true,...(process.env.BROWSER_EXECUTABLE?{executablePath:process.env.BROWSER_EXECUTABLE}:{} )});

// Synthetic account/database only. This harness never connects to the live service.
const fixture=`
const databaseKey='test:worldbuilding:database';
const account=()=>localStorage.getItem('test:worldbuilding:account')||'writer-one';
const read=()=>JSON.parse(localStorage.getItem(databaseKey)||'{}');
const callbacks=[];
addEventListener('test:worldbuilding:account-change',()=>{for(const callback of callbacks)callback('SIGNED_IN',{user:{id:account()}});});
const error=()=>localStorage.getItem('test:worldbuilding:missing')==='1'?{code:'PGRST202'}:localStorage.getItem('test:worldbuilding:offline-hint')==='1'?{message:'Offline'}:null;
const session=()=>localStorage.getItem('test:worldbuilding:offline-hint')==='1'?null:{user:{id:account()}};
export const supabase={auth:{getSession:async()=>({data:{session:session()}}),getUser:async()=>({data:{user:{id:account()}}}),onAuthStateChange:callback=>{callbacks.push(callback);queueMicrotask(()=>callback('INITIAL_SESSION',session()));return {data:{subscription:{unsubscribe(){}}}};},signOut:async()=>({})},
from(table){if(table!=='magic_systems')throw Error('Unexpected table: '+table);let id,owner;return {select(){return this;},eq(key,value){if(key==='id')id=value;if(key==='owner_id')owner=value;return this;},order(){return this;},maybeSingle(){this.single=true;return this;},then(resolve){const rows=Object.values(read()).filter(row=>row.owner_id===owner&&(!id||row.id===id));return Promise.resolve({data:this.single?rows[0]||null:rows,error:error()}).then(resolve);}};},
async rpc(name,args){if(name!=='save_magic_system')throw Error('Unexpected RPC');if(error())return {error:error()};if(args.p_owner_id!==account())return {error:{code:'42501',message:'Wrong account'}};const database=read(),old=database[args.p_id];if(old&&old.owner_id!==account())return {error:{code:'42501'}};if(old?.request_id===args.p_request_id)return {data:old};if((old?.version||0)!==args.p_expected_version)return {error:{code:'P0002'}};const row={id:args.p_id,owner_id:account(),version:(old?.version||0)+1,request_id:args.p_request_id,document:args.p_document,updated_at:new Date().toISOString()};database[row.id]=row;localStorage.setItem(databaseKey,JSON.stringify(database));return {data:row};}};`;

async function contextFor(width,setup) {
    const context=await browser.newContext({viewport:{width,height:900},acceptDownloads:true});
    await context.route('**/core/authentication/client.js*',route=>route.fulfill({contentType:'text/javascript',body:fixture}));
    await context.route('**/core/account/workspace-profile.js*',route=>route.fulfill({contentType:'text/javascript',body:'export const loadWorkspaceProfile=async()=>({name:"Test writer"});'}));
    await context.route('**/*.supabase.co/**',route=>route.abort());
    if(setup)await context.addInitScript(setup);
    return context;
}
const saved=page=>page.waitForFunction(()=>document.getElementById('save-status').textContent==='Saved to your account.');
try {
    await mkdir('test-results/worldbuilding',{recursive:true});
    for(const width of [1440,390,320]) {
        const context=await contextFor(width,()=>{
            localStorage.setItem('alysum-gradient-theme','mocha');localStorage.setItem('alysum-gradient-style','flat');
        });
        const page=await context.newPage(),errors=[];page.on('pageerror',error=>errors.push(error.message));
        await page.goto(origin+'/worldbuilding');
        await page.getByRole('button',{name:'New magic system',exact:true}).waitFor();
        await page.waitForFunction(()=>!document.getElementById('new-system').disabled);
        await page.getByRole('button',{name:'New magic system',exact:true}).click();
        await page.getByLabel('Magic system name',{exact:true}).fill('Tides of memory');
        await page.getByLabel('World or project',{exact:true}).fill('The Salt Archive');
        await page.getByLabel('Overview',{exact:true}).fill('A pact with the returning tide.');
        const first=page.locator('[data-question="foundations-01"]');
        await first.locator('textarea').fill('Tidal memory exchange\n<script>window.unwanted=true</script>');
        await first.getByLabel('Flag to revisit',{exact:true}).check();
        await first.getByLabel('Not applicable to this system',{exact:true}).check();
        await page.getByLabel('Free notes',{exact:true}).fill('Keep this note\n私の世界');
        await saved(page);
        assert.match(await page.locator('#total-progress').textContent(),/1 of 240 explored · 1 to revisit/);
        await page.reload();await saved(page);
        assert.equal(await page.getByLabel('Magic system name',{exact:true}).inputValue(),'Tides of memory');
        assert.match(await first.locator('textarea').inputValue(),/Tidal memory/);
        assert.equal(await first.getByLabel('Flag to revisit',{exact:true}).isChecked(),true);
        assert.equal(await first.getByLabel('Not applicable to this system',{exact:true}).isChecked(),true);
        assert.match(await page.getByLabel('Free notes',{exact:true}).inputValue(),/私の世界/);
        await page.getByLabel('Search questions and answers',{exact:true}).fill('Tidal memory exchange');
        assert.equal(await page.locator('.world-question').count(),1);
        await page.getByRole('button',{name:'Read encyclopedia',exact:true}).click();
        assert.match(await page.locator('#reading-view').innerText(),/Tidal memory exchange/);
        assert.match(await page.locator('#reading-view').innerText(),/私の世界/);
        assert.equal(await page.evaluate(()=>window.unwanted),undefined,'Answers render as text, never executable markup');
        await page.screenshot({path:`test-results/worldbuilding/${engine}-${width}-reading.png`});
        await page.getByRole('button',{name:'Back to questions',exact:true}).click();
        if(width<850)await page.getByLabel('Topic',{exact:true}).selectOption('costs');
        else await page.getByRole('button',{name:/Costs and consequences/}).click();
        const topicBounds=await page.locator('#topic-heading').boundingBox(), navBounds=await page.locator('.wd-nav-wrap').boundingBox();
        assert.ok(topicBounds.y>=navBounds.y+navBounds.height-1,'Topic heading stays below the sticky site menu');
        await page.locator('[data-question="costs-01"] textarea').fill('Every spell consumes a remembered sound.');
        await saved(page);await page.reload();await saved(page);
        assert.equal(await page.locator('#topic-heading').textContent(),'Costs and consequences');
        assert.equal(await page.locator('[data-question="costs-01"] textarea').inputValue(),'Every spell consumes a remembered sound.');
        assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),true,'No horizontal overflow');
        await page.screenshot({path:`test-results/worldbuilding/${engine}-${width}-questions.png`});
        const downloadPromise=page.waitForEvent('download');await page.getByRole('button',{name:'Download backup',exact:true}).click();
        const download=await downloadPromise;const backupPath=await download.path();
        await page.locator('#backup-file').setInputFiles(backupPath);
        await page.waitForFunction(()=>document.getElementById('system-picker').options.length===2);
        await saved(page);
        assert.equal(await page.locator('#system-picker option').count(),2,'Import creates a separate system');
        assert.equal(await page.locator('[data-question="costs-01"] textarea').inputValue(),'Every spell consumes a remembered sound.');
        await page.getByRole('button',{name:'Recovery copies',exact:true}).click();
        await page.getByRole('dialog').waitFor({state:'visible'});
        await page.getByRole('button',{name:'Open as a new system',exact:true}).click();
        await page.waitForFunction(()=>document.getElementById('system-picker').options.length===3);await saved(page);
        assert.equal(await page.locator('[data-question="costs-01"] textarea').inputValue(),'Every spell consumes a remembered sound.');
        await page.getByRole('button',{name:'New magic system',exact:true}).click();await saved(page);
        assert.equal(await page.locator('#system-picker option').count(),4);
        assert.equal(await page.locator('[data-question="foundations-01"] textarea').inputValue(),'');
        await page.getByRole('button',{name:'Recovery copies',exact:true}).click();
        await page.getByRole('dialog').waitFor({state:'visible'});
        await page.evaluate(()=>{localStorage.setItem('test:worldbuilding:account','writer-two');dispatchEvent(new Event('test:worldbuilding:account-change'));});
        assert.equal(await page.locator('#system-workspace').isVisible(),false,'Account change closes the previous account workspace');
        assert.equal(await page.getByRole('dialog').isVisible(),false,'Account change also closes private recovery details');
        await page.reload();await page.waitForFunction(()=>!document.getElementById('new-system').disabled);
        assert.equal(await page.locator('#world-empty').isVisible(),true,'Another account has its own empty library');
        assert.deepEqual(errors,[]);
        await context.close();console.log(`PASS ${engine} ${width}: original prompts, saves/reload, flags, notes, search, reading, backup round-trip, multiple systems, account isolation, layout`);
    }
    const context=await contextFor(390,()=>{localStorage.setItem('test:worldbuilding:missing','1');});
    const page=await context.newPage();await page.goto(origin+'/worldbuilding');await page.waitForFunction(()=>!document.getElementById('new-system').disabled);
    await page.getByRole('button',{name:'New magic system',exact:true}).click();
    await page.locator('[data-question="foundations-01"] textarea').fill('Survives an immediate reload before account sync.');
    await page.reload();await page.locator('[data-question="foundations-01"] textarea').waitFor();
    assert.equal(await page.locator('[data-question="foundations-01"] textarea').inputValue(),'Survives an immediate reload before account sync.');
    await page.waitForFunction(()=>document.getElementById('save-status').textContent.includes('syncing is not enabled'));
    assert.equal(await page.locator('#save-status').textContent().then(text=>text.includes('Saved to your account')),false);
    await page.evaluate(()=>localStorage.removeItem('test:worldbuilding:missing'));await page.getByRole('button',{name:'Retry save',exact:true}).click();await saved(page);
    await context.close();console.log(`PASS ${engine}: missing storage and immediate reload retain answers; explicit retry syncs later`);

    const offlineContext=await contextFor(390,()=>{
        Object.defineProperty(navigator,'onLine',{configurable:true,get:()=>localStorage.getItem('test:worldbuilding:offline-hint')!=='1'});
    });
    const offlinePage=await offlineContext.newPage();await offlinePage.goto(origin+'/worldbuilding');
    await offlinePage.waitForFunction(()=>!document.getElementById('new-system').disabled);
    await offlinePage.getByRole('button',{name:'New magic system',exact:true}).click();
    await offlinePage.locator('[data-question="foundations-01"] textarea').fill('Saved before connectivity was lost.');await saved(offlinePage);
    await offlinePage.evaluate(()=>localStorage.setItem('test:worldbuilding:offline-hint','1'));await offlinePage.reload();
    await offlinePage.locator('[data-question="foundations-01"] textarea').waitFor();
    assert.equal(await offlinePage.locator('[data-question="foundations-01"] textarea').inputValue(),'Saved before connectivity was lost.');
    await offlinePage.locator('[data-question="foundations-01"] textarea').fill('Edited offline with an expired session.');await offlinePage.reload();
    await offlinePage.locator('[data-question="foundations-01"] textarea').waitFor();
    assert.equal(await offlinePage.locator('[data-question="foundations-01"] textarea').inputValue(),'Edited offline with an expired session.');
    await offlinePage.evaluate(()=>localStorage.removeItem('test:worldbuilding:offline-hint'));
    await offlinePage.getByRole('button',{name:/Save now|Retry save/}).click();await saved(offlinePage);
    await offlineContext.close();console.log(`PASS ${engine}: offline session hints reopen device answers and reconnect syncs the pending edit`);

    const localContext=await contextFor(390,()=>localStorage.setItem('alysum-desktop-local-host','1'));
    const localPage=await localContext.newPage();await localPage.goto(origin+'/worldbuilding');await localPage.waitForFunction(()=>!document.getElementById('new-system').disabled);
    await localPage.getByRole('button',{name:'New magic system',exact:true}).click();
    await localPage.locator('[data-question="foundations-01"] textarea').fill('A local-only system');await localPage.reload();
    await localPage.locator('[data-question="foundations-01"] textarea').waitFor();
    assert.equal(await localPage.locator('[data-question="foundations-01"] textarea').inputValue(),'A local-only system');
    assert.match(await localPage.locator('#save-status').textContent(),/Saved on this device/);
    assert.equal(await localPage.evaluate(()=>localStorage.getItem('test:worldbuilding:database')),null);
    await localContext.close();console.log(`PASS ${engine}: local mode saves without account writes`);
} finally {await browser.close();await new Promise(resolve=>server.close(resolve));}
