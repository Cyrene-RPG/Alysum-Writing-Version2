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
const tab=(page,view)=>page.locator(`[data-view="${view}"]`).click();
async function createSystem(page,title,{notes=false,wait=true}={}) {
    await page.locator(notes?'#start-notes':'#new-system').click();
    await page.getByRole('dialog',{name:notes?'Start with a blank page':'Create a magic system',exact:true}).waitFor();
    await page.getByLabel('Magic system name',{exact:true}).fill(title);
    await page.getByLabel('World or project',{exact:true}).fill('The Salt Archive');
    await page.getByLabel('Overview',{exact:true}).fill('A pact with the returning tide.');
    await page.locator('#save-details').click();
    await page.locator(notes?'#notes-view':'#overview-view').waitFor({state:'visible'});
    if(wait)await saved(page);
}
async function manage(page,buttonName) {
    await page.locator('#system-actions > summary').click();
    await page.getByRole('button',{name:buttonName,exact:true}).click();
}
try {
    await mkdir('test-results/worldbuilding',{recursive:true});
    for(const scenario of [{width:1440,name:'desktop',theme:'galaxy'}, {width:390,name:'phone',theme:'noir'}, {width:320,name:'narrow',theme:'mocha'}]) {
        const {width,name,theme}=scenario;
        const context=await contextFor(width);
        await context.addInitScript(theme=>{
            localStorage.setItem('alysum-gradient-theme',theme);
            if(theme!=='galaxy')localStorage.setItem('alysum-gradient-style','flat');
        },theme);
        const page=await context.newPage(),errors=[];page.on('pageerror',error=>errors.push(error.message));
        await page.goto(origin+'/worldbuilding');await page.waitForFunction(()=>!document.getElementById('new-system').disabled);
        assert.equal(await page.locator('#world-empty').isVisible(),true);
        const action=await page.locator('#new-system').boundingBox();assert.ok(action.y+action.height<900,'Create action is visible on entry');
        assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),true);
        await page.screenshot({path:`test-results/worldbuilding/${engine}-${name}-library-empty.png`});
        await createSystem(page,'Tides of memory');
        await manage(page,'Edit system details');await page.getByRole('dialog',{name:'System details',exact:true}).waitFor();
        await page.goBack();await page.locator('#library-view').waitFor({state:'visible'});
        assert.equal(await page.getByRole('dialog').isVisible(),false,'Back navigation closes the old system dialog');
        await page.getByRole('button',{name:'Open system',exact:true}).click();
        assert.equal(await page.locator('.world-topic-group').count(),6);
        assert.equal(await page.locator('textarea:visible').count(),0,'Overview is a dashboard, not a long form');
        await page.screenshot({path:`test-results/worldbuilding/${engine}-${name}-overview.png`});
        await page.locator('#continue-writing').click();
        assert.equal(await page.locator('.world-question').count(),1,'Guided writing presents exactly one question');
        assert.equal(await page.locator('#question-steps button').count(),10);
        assert.equal(await page.locator('.world-topic-rail').isVisible(),width>800);
        assert.equal(await page.locator('#topic-picker').isVisible(),width<=800);
        const first=page.locator('[data-question="foundations-01"]');
        await first.locator('textarea').fill('Tidal memory exchange\n<script>window.unwanted=true</script>');
        await first.getByLabel('Flag to revisit',{exact:true}).check();
        await first.getByLabel('Not applicable to this system',{exact:true}).check();
        await page.locator('#next-question').click();
        assert.equal(await page.locator('.world-question').getAttribute('data-question'),'foundations-02');
        assert.equal(await page.locator('.world-question textarea').inputValue(),'');
        await page.goBack();await page.waitForFunction(()=>document.querySelector('.world-question')?.dataset.question==='foundations-01');
        await page.goForward();await page.waitForFunction(()=>document.querySelector('.world-question')?.dataset.question==='foundations-02');
        await page.locator('#previous-question').click();assert.match(await first.locator('textarea').inputValue(),/Tidal memory/);
        assert.equal(await first.getByLabel('Flag to revisit',{exact:true}).isChecked(),true);
        await tab(page,'notes');await page.locator('#new-note').click();
        await page.getByLabel('Note title',{exact:true}).fill('World fragments');
        await page.getByLabel('Free notes',{exact:true}).fill('Keep this note\n私の世界');await saved(page);
        await page.locator('#new-note').click();await page.getByLabel('Note title',{exact:true}).fill('Spell sketches');
        await page.getByLabel('Free notes',{exact:true}).fill('Copper bells hold spare memories.');await page.getByRole('button',{name:'Pin note',exact:true}).click();await saved(page);
        assert.equal(await page.getByRole('button',{name:'Pin note',exact:true}).getAttribute('aria-pressed'),'true');
        await page.locator('#note-actions > summary').click();await page.getByRole('button',{name:'Duplicate note',exact:true}).click();await saved(page);
        assert.equal(await page.getByLabel('Note title',{exact:true}).inputValue(),'Spell sketches (copy)');
        assert.equal(await page.getByLabel('Free notes',{exact:true}).inputValue(),'Copper bells hold spare memories.');
        await page.locator('#note-actions > summary').click();await page.getByRole('button',{name:'Archive note',exact:true}).click();await saved(page);
        assert.equal(await page.getByLabel('Free notes',{exact:true}).getAttribute('readonly'),'');
        await page.locator('#note-actions > summary').click();await page.getByRole('button',{name:'Restore note',exact:true}).click();await saved(page);
        assert.equal(await page.getByLabel('Free notes',{exact:true}).getAttribute('readonly'),null);
        await page.locator('#note-actions > summary').click();await page.getByRole('button',{name:'Archive note',exact:true}).click();await saved(page);
        if(width<=800)await page.locator('#back-notes').click();
        await page.getByLabel('Notes filter',{exact:true}).selectOption('all');
        await page.getByLabel('Search notes',{exact:true}).fill('私の世界');assert.equal(await page.locator('.notes-list-item').count(),1);
        await page.getByLabel('Search notes',{exact:true}).fill('');
        await page.screenshot({path:`test-results/worldbuilding/${engine}-${name}-notes-list.png`});
        await page.getByRole('button',{name:'Open note: World fragments',exact:true}).click();
        assert.equal(await page.getByLabel('Free notes',{exact:true}).inputValue(),'Keep this note\n私の世界');
        const noteDownloadPromise=page.waitForEvent('download');await page.locator('#note-actions > summary').click();await page.getByRole('button',{name:'Download note',exact:true}).click();
        const noteDownload=await noteDownloadPromise;const noteText=await readFile(await noteDownload.path(),'utf8');assert.match(noteText,/# World fragments/);assert.match(noteText,/私の世界/);assert.doesNotMatch(noteText,/Unanswered/);
        assert.equal(await page.locator('#notes-total').textContent(),'3');await saved(page);
        await page.screenshot({path:`test-results/worldbuilding/${engine}-${name}-notes.png`});
        await page.reload();await saved(page);assert.equal(await page.locator('#notes-view').isVisible(),true);assert.equal(await page.getByLabel('Note title',{exact:true}).inputValue(),'World fragments');
        assert.match(await page.getByLabel('Free notes',{exact:true}).inputValue(),/私の世界/);
        await tab(page,'read');assert.match(await page.locator('#reading-view').innerText(),/Tidal memory exchange/);
        assert.match(await page.locator('#reading-view').innerText(),/私の世界/);assert.match(await page.locator('#reading-view').innerText(),/Spell sketches/);assert.doesNotMatch(await page.locator('#reading-view').innerText(),/Spell sketches \(copy\)/);assert.equal(await page.evaluate(()=>window.unwanted),undefined);
        await page.screenshot({path:`test-results/worldbuilding/${engine}-${name}-reading.png`});
        await tab(page,'search');await page.getByLabel('Search questions and answers',{exact:true}).fill('Tidal memory exchange');
        assert.equal(await page.locator('.world-search-result').count(),1);await page.locator('.world-search-result').click();
        assert.equal(await page.locator('.world-question').getAttribute('data-question'),'foundations-01');
        if(width<=800)await page.getByLabel('Topic',{exact:true}).selectOption('costs');
        else await page.locator('.world-topic-rail').getByRole('button',{name:/Costs and consequences/}).click();
        await page.getByRole('button',{name:'Question 5',exact:true}).click();
        await page.locator('[data-question="costs-05"] textarea').fill('Every spell consumes a remembered sound.');await saved(page);
        await page.reload();await saved(page);
        assert.equal(await page.locator('.world-question').getAttribute('data-question'),'costs-05','Exact guided position survives reload');
        assert.equal(await page.locator('.world-question textarea').inputValue(),'Every spell consumes a remembered sound.');
        assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),true,'No horizontal page overflow');
        await page.screenshot({path:`test-results/worldbuilding/${engine}-${name}-guided.png`});
        await tab(page,'overview');await page.locator('#back-library').click();
        assert.equal(await page.locator('.world-system-card').count(),1);
        await page.getByLabel('Find a magic system',{exact:true}).fill('Salt Archive');assert.equal(await page.locator('.world-system-card').count(),1);
        await page.getByLabel('Find a magic system',{exact:true}).fill('No such world');assert.equal(await page.locator('#library-no-results').isVisible(),true);
        await page.getByLabel('Find a magic system',{exact:true}).fill('');
        const openAction=await page.getByRole('button',{name:'Open system',exact:true}).boundingBox();assert.ok(openAction.y+openAction.height<900,'Saved systems can be opened without scrolling past an introduction');
        await page.screenshot({path:`test-results/worldbuilding/${engine}-${name}-library.png`});
        await page.getByRole('button',{name:'Continue →',exact:true}).click();assert.equal(await page.locator('.world-question').getAttribute('data-question'),'costs-05');
        const originalHash=page.url(),downloadPromise=page.waitForEvent('download');await manage(page,'Download backup');
        const download=await downloadPromise,backupPath=await download.path();
        await page.locator('#back-library').click();await page.locator('#backup-file').setInputFiles(backupPath);
        await page.waitForFunction(()=>!document.getElementById('overview-view').hidden);await saved(page);
        assert.notEqual(page.url(),originalHash);await page.locator('#continue-writing').click();
        assert.equal(await page.locator('[data-question="costs-05"] textarea').inputValue(),'Every spell consumes a remembered sound.');
        await manage(page,'Recovery copies');await page.getByRole('dialog',{name:'Recover your work',exact:true}).waitFor();
        await page.locator('#restore-copy').click();await page.locator('#overview-view').waitFor({state:'visible'});await saved(page);
        await page.locator('#back-library').click();assert.equal(await page.locator('.world-system-card').count(),3);
        await createSystem(page,'A notebook without questions',{notes:true});
        await page.getByLabel('Free notes',{exact:true}).fill('Only free notes. No questions required.');await saved(page);
        assert.match(await page.locator('#total-progress').textContent(),/0 of 240 explored/);
        assert.equal(await page.locator('.world-question:visible').count(),0);
        await page.reload();await saved(page);assert.equal(await page.getByLabel('Free notes',{exact:true}).inputValue(),'Only free notes. No questions required.');
        await tab(page,'read');assert.match(await page.locator('#reading-view').innerText(),/Only free notes/);
        await manage(page,'Recovery copies');await page.getByRole('dialog',{name:'Recover your work',exact:true}).waitFor();
        await page.evaluate(()=>{localStorage.setItem('test:worldbuilding:account','writer-two');dispatchEvent(new Event('test:worldbuilding:account-change'));});
        assert.equal(await page.locator('#system-workspace').isVisible(),false);
        assert.equal(await page.getByRole('dialog').isVisible(),false);
        await page.goto(origin+'/worldbuilding');await page.waitForFunction(()=>!document.getElementById('new-system').disabled);
        assert.equal(await page.locator('#world-empty').isVisible(),true);assert.equal(await page.locator('.world-system-card').count(),0);
        assert.deepEqual(errors,[]);await context.close();
        console.log(`PASS ${engine} ${width}: card library, overview, one-question guide, exact resume, multiple notes, title/body search, pin/archive/restore, note downloads, reading, backups/recovery, account separation, ${theme} appearance`);
    }
    const legacyContext=await contextFor(390,()=>{
        if(!localStorage.getItem('test:worldbuilding:database'))localStorage.setItem('test:worldbuilding:database',JSON.stringify({'legacy-system':{id:'legacy-system',owner_id:'writer-one',version:7,request_id:'legacy-request',updated_at:'2026-12-14T12:00:00.000Z',document:{kind:'alysum-magic-system',schemaVersion:1,title:'An older system',world:'',summary:'',notes:'Original words\n私の世界',answers:{},lastSectionId:'foundations'}}}));
    });
    const legacyPage=await legacyContext.newPage();await legacyPage.goto(origin+'/worldbuilding#system=legacy-system&view=notes');
    await legacyPage.getByRole('button',{name:'Open note: Free notes',exact:true}).click();
    assert.equal(await legacyPage.getByLabel('Free notes',{exact:true}).inputValue(),'Original words\n私の世界');
    await legacyPage.locator('#new-note').click();await legacyPage.getByLabel('Note title',{exact:true}).fill('A second page');
    await legacyPage.getByLabel('Free notes',{exact:true}).fill('New words, kept separately.');await saved(legacyPage);await legacyPage.reload();await saved(legacyPage);
    assert.equal(await legacyPage.getByLabel('Note title',{exact:true}).inputValue(),'A second page');
    await legacyPage.locator('#back-notes').click();await legacyPage.getByRole('button',{name:'Open note: Free notes',exact:true}).click();
    assert.equal(await legacyPage.getByLabel('Free notes',{exact:true}).inputValue(),'Original words\n私の世界');
    assert.equal(await legacyPage.locator('#notes-total').textContent(),'2');await legacyContext.close();
    console.log(`PASS ${engine}: original free notes migrate, remain intact, and coexist with a second saved page`);
    const context=await contextFor(390,()=>localStorage.setItem('test:worldbuilding:missing','1'));
    const page=await context.newPage();await page.goto(origin+'/worldbuilding');await page.waitForFunction(()=>!document.getElementById('new-system').disabled);
    await createSystem(page,'Device recovery',{wait:false});await page.locator('#continue-writing').click();
    await page.locator('.world-question textarea').fill('Survives an immediate reload before account sync.');await page.reload();
    await page.locator('.world-question textarea').waitFor();assert.equal(await page.locator('.world-question textarea').inputValue(),'Survives an immediate reload before account sync.');
    await page.waitForFunction(()=>document.getElementById('save-status').textContent.includes('syncing is not enabled'));
    await page.evaluate(()=>localStorage.removeItem('test:worldbuilding:missing'));await page.locator('#retry-save').click();await saved(page);await context.close();
    console.log(`PASS ${engine}: device recovery and explicit account retry`);
    const offlineContext=await contextFor(390,()=>Object.defineProperty(navigator,'onLine',{configurable:true,get:()=>localStorage.getItem('test:worldbuilding:offline-hint')!=='1'}));
    const offlinePage=await offlineContext.newPage();await offlinePage.goto(origin+'/worldbuilding');await offlinePage.waitForFunction(()=>!document.getElementById('new-system').disabled);
    await createSystem(offlinePage,'Offline notebook',{notes:true});await offlinePage.getByLabel('Free notes',{exact:true}).fill('Saved before connectivity was lost.');await saved(offlinePage);
    await offlinePage.evaluate(()=>localStorage.setItem('test:worldbuilding:offline-hint','1'));await offlinePage.reload();await offlinePage.getByLabel('Free notes',{exact:true}).waitFor();
    await offlinePage.getByLabel('Free notes',{exact:true}).fill('Edited offline with an expired session.');await offlinePage.reload();await offlinePage.getByLabel('Free notes',{exact:true}).waitFor();
    assert.equal(await offlinePage.getByLabel('Free notes',{exact:true}).inputValue(),'Edited offline with an expired session.');
    await offlinePage.evaluate(()=>localStorage.removeItem('test:worldbuilding:offline-hint'));await manage(offlinePage,'Save now');await saved(offlinePage);await offlineContext.close();
    console.log(`PASS ${engine}: offline notes reopen and reconnect`);
    const localContext=await contextFor(390,()=>localStorage.setItem('alysum-desktop-local-host','1'));
    const localPage=await localContext.newPage();await localPage.goto(origin+'/worldbuilding');await localPage.waitForFunction(()=>!document.getElementById('new-system').disabled);
    await createSystem(localPage,'Local notebook',{notes:true,wait:false});await localPage.getByLabel('Free notes',{exact:true}).fill('Local notes only');await localPage.reload();
    await localPage.getByLabel('Free notes',{exact:true}).waitFor();assert.equal(await localPage.getByLabel('Free notes',{exact:true}).inputValue(),'Local notes only');
    assert.match(await localPage.locator('#save-status').textContent(),/Saved on this device/);
    assert.equal(await localPage.evaluate(()=>localStorage.getItem('test:worldbuilding:database')),null);await localContext.close();
    console.log(`PASS ${engine}: local mode has no account writes`);
} finally {await browser.close();await new Promise(resolve=>server.close(resolve));}
