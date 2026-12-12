import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {readFile,mkdir} from 'node:fs/promises';
import {resolve,extname} from 'node:path';

const root=resolve(new URL('../../../',import.meta.url).pathname);
const rules=JSON.parse(await readFile(resolve(root,'vercel.json'),'utf8')).rewrites;
const setup=`
import {createBooksApi} from '/core/synchronization-engine/books.js?v=15';
import {editStore} from '/applications/edit-books/store.js?v=2';
import {mountDraftRevisions} from '/applications/editor/page-ui/draft-revisions.js?v=3';
import {createAutosave} from '/applications/editor/page-ui/autosave.js';
const session={mode:'local',user:{id:'alysum-local-guest'}},api=createBooksApi(session,{});
const first='The old road curved.',second='Lanterns burned in the rain.';
const original={id:'source',title:'Test manuscript',sections:{front:[],body:[
    {id:'chapter-one',title:'Chapter One',kind:'chapter',content:'<p>'+first+'</p><p>'+second+'</p>'},
    {id:'chapter-two',title:'Chapter Two',kind:'chapter',content:'<p>Morning arrived.</p>'}],back:[]}};
if(!(await api.getBook('source')))await api.insertBook(original);
const store=await editStore(session,{});
const document={chapters:[{section:'body',title:'Chapter One',html:original.sections.body[0].content,entries:[
    {id:'red',change:'Revise',kind:'Comment',start:4,end:7,quote:'old',replacement:'winding',body:'Make the road feel less familiar.'},
    {id:'comment',kind:'Comment',start:first.length,end:first.length+second.length,quote:second,body:'Keep the lanterns in the rewrite.'},
    {id:'arrow',change:'Arrow',kind:'Comment',start:0,end:first.length,quote:first,body:'Move this after the lanterns.',arrow:{action:'after',from:{start:0,end:first.length,number:1,quote:first},to:{start:first.length,end:first.length+second.length,number:2,quote:second}}}
]},{section:'body',title:'Chapter Two',html:original.sections.body[1].content,entries:[]}]};
if(!(await store.read('source')))await store.write('source',document,undefined);
const id=new URLSearchParams(location.search).get('book')||'source';
const book=await api.getBook(id);
const editor=documentElement('pageEditor');
function documentElement(id){return window.document.getElementById(id);}
documentElement('loadingPanel').classList.add('hidden');documentElement('writerShell').classList.remove('hidden');
documentElement('bookTitle').value=book.title;documentElement('chapterTitle').value=book.sections.body[0].title;
editor.contentEditable='true';editor.innerHTML=book.sections.body[0].content;
const autosave=createAutosave({delay:30,save:async html=>{const sections=structuredClone(book.sections);sections.body[0].content=html;await api.updateBook(book.id,{sections});}});
editor.addEventListener('input',()=>autosave.schedule(editor.innerHTML));
window.referenceTest={api,store,book,original,document,flush:()=>autosave.flush()};
mountDraftRevisions({button:documentElement('compare-drafts'),shell:documentElement('writerShell'),writePane:documentElement('writerWritePane'),
    getBook:()=>book,api,session,supabase:{},saveCurrent:()=>window.failSave?'error':autosave.flush()});
`;
const server=createServer(async(req,res)=>{
    try{
        let path=new URL(req.url,'http://localhost').pathname;
        if(path==='/core/authentication/client.js'){res.setHeader('Content-Type','text/javascript');res.end('export const supabase={};');return;}
        if(path==='/core/desktop/studio-session.js'){res.setHeader('Content-Type','text/javascript');res.end("export async function requireStudioSession(){return {mode:'local',user:{id:'alysum-local-guest'}};}");return;}
        for(const rule of rules){const match=path.match(new RegExp('^'+rule.source.replace(/:path\*/g,'(.*)')+'$'));if(match){path=rule.destination.replace(/:path\*/g,match[1]||'');break;}}
        const file=resolve(root,'.'+path);if(!file.startsWith(root+'/'))throw Error();
        res.setHeader('Content-Type',({'.html':'text/html','.js':'text/javascript','.css':'text/css','.svg':'image/svg+xml'}[extname(path)]||'application/octet-stream'));
        let content=await readFile(file);
        if(path==='/applications/editor/pages/editor.html')content=String(content).replace(/<script src="\/js\/pwa-register[^>]*><\/script>/g,'').replace(/<script[^>]*type="module"[^>]*>[\s\S]*?<\/script>/g,'').replace('</body>','<script type="module">'+setup+'</script></body>');
        res.end(content);
    }catch{res.statusCode=404;res.end();}
});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
const base='http://127.0.0.1:'+server.address().port;
const {chromium}=await import(process.env.PLAYWRIGHT_MODULE_PATH||'playwright');
const browser=await chromium.launch();
await mkdir('test-results/edit-books-reference',{recursive:true});
try{
    for(const width of [390,1280]){
        const page=await browser.newPage({viewport:{width,height:1000}}),errors=[];
        page.setDefaultTimeout(5000);page.on('pageerror',e=>errors.push(e.message));
        await page.route('**/*',r=>new URL(r.request().url()).origin===base?r.continue():r.abort());
        await page.goto(base+'/editor?book=source&referenceBook=source&referenceVersion=edit-books&startRewrite=1');
        const dialog=page.locator('.draft-setup');
        await dialog.waitFor();
        await page.waitForFunction(()=>document.querySelector('[data-version]').value==='edit-books');
        assert.equal(await dialog.locator('[data-action]').inputValue(),'blank');
        assert.equal(await dialog.locator('[data-name]').inputValue(),'Rewrite');
        await page.evaluate(()=>window.failSave=true);
        await dialog.getByRole('button',{name:'Open workspace',exact:true}).click();
        await dialog.getByText('Save your current edits before creating another draft.',{exact:true}).waitFor();
        assert.equal((await page.evaluate(()=>window.referenceTest.api.listBooks())).length,1,'a failed save does not create a rewrite');
        await page.evaluate(()=>window.failSave=false);
        await dialog.getByRole('button',{name:'Open workspace',exact:true}).click();
        await page.waitForURL(url=>url.searchParams.get('book')!=='source'&&!url.searchParams.has('startRewrite'));
        await page.locator('.draft-workspace').waitFor();
        assert.equal(await page.locator('#pageEditor').innerText(),'','the writing side starts empty');
        if(width<720)await page.getByRole('tab',{name:'Reference',exact:true}).click();
        const reference=page.frameLocator('.draft-edit-reference');
        await reference.locator('#paper ins').waitFor();
        assert.equal(await reference.locator('#paper ins').innerText(),'winding');
        assert.match(await reference.locator('#cards').innerText(),/Keep the lanterns/);
        await reference.locator('.paragraph-connector').waitFor();
        assert.equal(await reference.getByRole('button',{name:'Edit',exact:true}).count(),0,'reference has no editing controls');
        assert.equal(await reference.locator('.tools').isVisible(),false);
        if(width>=720)assert.ok(await page.evaluate(()=>document.querySelector('.draft-reference').getBoundingClientRect().right<=document.querySelector('#writerWritePane').getBoundingClientRect().left),'marked copy sits left of the writing pane');
        await reference.locator('#paper [data-link="comment"]').click();
        assert.match(await reference.locator('#cards .selected').innerText(),/Keep the lanterns/);
        if(width<720)await page.getByRole('tab',{name:'Write',exact:true}).click();
        await page.locator('#pageEditor').fill('This is my fresh rewrite.');
        await page.waitForFunction(async()=>{const t=window.referenceTest;return (await t.api.getBook(t.book.id)).sections.body[0].content.includes('fresh rewrite');});
        assert.equal(await page.evaluate(async()=>{const t=window.referenceTest;return (await t.api.getBook('source')).sections.body[0].content;}),'<p>The old road curved.</p><p>Lanterns burned in the rain.</p>');
        assert.deepEqual(await page.evaluate(async()=>{const t=window.referenceTest;return (await t.store.read('source')).document;}),await page.evaluate(()=>window.referenceTest.document),'rewriting leaves red edits, comments and arrows unchanged');
        await page.evaluate(()=>window.referenceTest.flush());
        await page.reload();
        await page.locator('.draft-workspace').waitFor();
        assert.match(await page.locator('#pageEditor').innerText(),/fresh rewrite/);
        if(width<720)await page.getByRole('tab',{name:'Reference',exact:true}).click();
        await reference.locator('#paper ins').waitFor();
        await page.screenshot({path:'test-results/edit-books-reference/rewrite-'+width+'.png'});
        if(width<720)await page.getByRole('tab',{name:'Write',exact:true}).click();
        await page.locator('[data-choose]').click();
        await page.waitForFunction(()=>document.querySelector('[data-version]').value==='edit-books');
        assert.ok(await dialog.locator('[data-version] option[value="edit-books"]').count(),'marked-up drafts are offered in the existing reference picker');
        await dialog.getByRole('button',{name:'Cancel',exact:true}).click();
        assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'layout fits the viewport');
        await page.locator('[data-end]').click();
        assert.match(await page.locator('#pageEditor').innerText(),/fresh rewrite/,'closing reference keeps the writing editor');
        await page.locator('#compare-drafts').click();
        await page.waitForFunction(()=>document.querySelector('[data-version]').value==='edit-books');
        await dialog.locator('[data-version]').selectOption('');
        await dialog.getByRole('button',{name:'Open workspace',exact:true}).click();
        assert.equal(await page.locator('.draft-edit-reference').isVisible(),false,'ordinary references still use the existing text reader');
        assert.match(await page.locator('.draft-reference-text').textContent(),/old road curved/);
        const rewriteId=await page.evaluate(()=>window.referenceTest.book.id);
        await page.goto(base+'/edit-books?book='+encodeURIComponent(rewriteId)+'&reference=1');
        await page.getByText('No saved edit draft is available for this book. Open Edit books to prepare one first.',{exact:true}).waitFor();
        assert.equal(await page.evaluate(async id=>{
            const {editStore}=await import('/applications/edit-books/store.js?v=2');
            return (await (await editStore({mode:'local',user:{id:'alysum-local-guest'}},{})).list()).includes(id);
        },rewriteId),false,'read-only viewing never creates an edit draft');
        assert.deepEqual(errors,[]);await page.close();
    }
    console.log('Marked-up split references, comments, arrows, blank rewrite creation, independent autosave, reload, failed-save protection and phone tabs passed.');
}finally{await browser.close();server.close();}
