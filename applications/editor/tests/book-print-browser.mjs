import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {readFile,mkdir} from 'node:fs/promises';
import {resolve,extname} from 'node:path';

const root=resolve(new URL('../../../',import.meta.url).pathname);
const fixture=`<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="/applications/editor/editor-css/book-designer.css"><script type="module">
import {openBookDesigner} from '/applications/editor/page-ui/book-designer.js';
const book={title:'Print test edition',sections:{body:[{id:'chapter',title:'Opening',content:'<p>'+Array.from({length:1800},(_,i)=>'word'+i).join(' ')+'</p>'}]}};
window.printTestBook=book;window.printTestBefore=JSON.stringify(book);
await openBookDesigner(book,JSON.stringify(['print-test','book']),'Sample Author');
</script>`;
const server=createServer(async(req,res)=>{
    try{
        const path=new URL(req.url,'http://localhost').pathname;
        if(path==='/fixture'){res.setHeader('Content-Type','text/html');res.end(fixture);return;}
        const file=resolve(root,'.'+path);if(!file.startsWith(root+'/'))throw Error();
        res.setHeader('Content-Type',({'.html':'text/html','.js':'text/javascript','.css':'text/css','.svg':'image/svg+xml'}[extname(path)]||'application/octet-stream'));
        res.end(await readFile(file));
    }catch{res.statusCode=404;res.end();}
});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
const base='http://127.0.0.1:'+server.address().port;
const {chromium}=await import(process.env.PLAYWRIGHT_MODULE_PATH||'playwright');
const browser=await chromium.launch();
await mkdir('test-results/book-print',{recursive:true});
try{
    for(const mobile of [true,false]){
        const context=await browser.newContext({viewport:{width:mobile?390:1280,height:950},isMobile:mobile,hasTouch:mobile});
        const errors=[];
        context.on('page',page=>page.on('pageerror',error=>errors.push(error.message)));
        await context.route('**/*',route=>new URL(route.request().url()).origin===base?route.continue():route.abort());
        await context.addInitScript(()=>{
            window.__printCalls=[];
            window.print=()=>{
                window.__printCalls.push({top:window===window.top,active:navigator.userActivation.isActive,pages:document.querySelectorAll('.page').length,sheets:document.querySelectorAll('.sheet').length,title:document.title});
                window.dispatchEvent(new Event('beforeprint'));
            };
        });
        const page=await context.newPage();page.setDefaultTimeout(7000);
        await page.goto(base+'/fixture');
        await page.locator('.book-designer').waitFor();
        if(mobile)await page.getByRole('button',{name:'Tools ▾',exact:true}).click();
        await page.getByRole('button',{name:'Export',exact:true}).click();
        await page.locator('[data-key="sheet"]').selectOption('Tabloid');
        await page.locator('[data-key="signaturePages"]').selectOption('4');
        const interior=page.frameLocator('iframe[title="Interior page proof"]');

        async function print(action,{selection=false,indices=[1,3]}={}){
            if(selection){
                await page.locator('[data-action="'+action+'"]').click();
                const picker=page.locator('.bd-print-picker');
                await picker.locator('[data-none]').click();
                assert.equal(await picker.locator('[data-print]').isDisabled(),true);
                for(const i of indices)await picker.locator('[data-pages] input').nth(i).check();
            }
            const event=mobile?page.waitForEvent('popup'):null;
            await page.locator(selection?'.bd-print-picker [data-print]':'[data-action="'+action+'"]').click();
            let target;
            if(mobile){
                target=await event;
                await target.waitForFunction(()=>window.__printCalls?.length>0);
                assert.equal(await target.evaluate(()=>window.__printCalls.at(-1).top),true,'mobile prints the top-level document');
                assert.match(target.url(),/\/applications\/editor\/pages\/book-print\.html/);
                assert.equal(await target.evaluate(()=>window.opener),null);
            }else{
                const copy=page.frameLocator('iframe[title="Book print copy"]');
                await copy.locator('body').waitFor({state:'attached'});
                target=await page.locator('iframe[title="Book print copy"]').evaluateHandle(node=>node.contentWindow);
                await page.waitForFunction(()=>document.querySelector('iframe[title="Book print copy"]')?.contentWindow.__printCalls?.length>0);
            }
            assert.equal(await interior.locator('body').evaluate(()=>window.__printCalls.length),0,'the live preview is never used as the mobile print target');
            return target;
        }
        async function finish(target){
            if(mobile){
                await target.evaluate(()=>window.dispatchEvent(new Event('afterprint')));
                assert.equal(target.isClosed(),false,'the printable tab remains available after the print dialog closes');
                await target.getByRole('button',{name:'Print / Save PDF',exact:true}).click();
                assert.equal(await target.evaluate(()=>window.__printCalls.at(-1).active),true,'manual retry uses a fresh tap');
                await target.close();
            }else{
                await target.evaluate(win=>win.dispatchEvent(new Event('afterprint')));
                await page.locator('iframe[title="Book print copy"]').waitFor({state:'detached'});
                await target.dispose();
            }
        }
        const full=await print('print');
        if(mobile){
            const count=await full.locator('.page').count();
            assert.ok(count>=4);
            assert.equal(await full.locator('.home-sheet').count(),count,'each interior page prints on one home sheet');
            assert.match(await full.locator('body').innerText(),/word1799/,'the last manuscript words are preserved');
            const pdf=await full.pdf({preferCSSPageSize:true,printBackground:true});
            const text=pdf.toString('latin1');
            assert.equal([...text.matchAll(/\/Type\s*\/Page\b/g)].length,count,'printing adds no toolbar page or blank trailing page');
            assert.match(text,/\/MediaBox\s*\[0 0 792 1224\]/,'home interior printing uses the selected Tabloid sheet');
            await full.screenshot({path:'test-results/book-print/mobile-interior.png'});
        }
        await finish(full);
        const trim=await print('pdf');
        if(mobile){
            const pdf=await trim.pdf({preferCSSPageSize:true,printBackground:true});
            assert.match(pdf.toString('latin1'),/\/MediaBox\s*\[0 0 432 648\]/,'interior trim size is preserved');
        }
        await finish(trim);
        const cover=await print('wrap');
        if(mobile){
            assert.ok(await cover.locator('.home-sheet').count()>=1);
            const pdf=await cover.pdf({preferCSSPageSize:true,printBackground:true});
            assert.match(pdf.toString('latin1'),/\/MediaBox\s*\[0 0 792 1224\]/,'home cover printing uses the selected Tabloid sheet');
        }
        await finish(cover);
        const wrapPdf=await print('wrap-pdf');
        if(mobile){assert.equal(await wrapPdf.locator('.wrap').count(),1);const pdf=await wrapPdf.pdf({preferCSSPageSize:true,printBackground:true});assert.equal([...pdf.toString('latin1').matchAll(/\/Type\s*\/Page\b/g)].length,1,'cover PDF stays a single wrap');}
        await finish(wrapPdf);
        const selected=await print('print-selected',{selection:true});
        if(mobile){
            assert.equal(await selected.locator('.page').count(),2);
            assert.equal(await selected.locator('.home-sheet').count(),2);
            const expected=await interior.locator('.page').nth(1).evaluate(node=>getComputedStyle(node).paddingLeft);
            assert.equal(await selected.locator('.page').first().evaluate(node=>getComputedStyle(node).paddingLeft),expected,'selected pages retain their original margin parity');
        }
        await finish(selected);
        for(const action of ['signatures','signature-pages','signature-batches']){
            const target=await print(action,{selection:action!=='signatures',indices:action==='signature-batches'?[0]:[0,2]});
            if(mobile){
                assert.ok(await target.locator('.sheet').count()>=2);
                const pdf=await target.pdf({preferCSSPageSize:true,printBackground:true});
                assert.match(pdf.toString('latin1'),/\/MediaBox\s*\[0 0 1224 792\]/,'folded signatures retain the chosen landscape sheet size');
            }
            await finish(target);
        }
        if(mobile){
            await page.evaluate(()=>{window.realOpen=window.open;window.open=()=>null;});
            await page.locator('[data-action="print"]').click();
            await page.getByText('The print window was blocked. Allow pop-ups for Alysum and tap Print again.',{exact:true}).waitFor();
            assert.equal(await page.locator('[data-action="print"]').isEnabled(),true);
            await page.evaluate(()=>window.open=window.realOpen);
        }
        assert.equal(await page.evaluate(()=>JSON.stringify(window.printTestBook)===window.printTestBefore),true,'printing leaves the manuscript unchanged');
        assert.deepEqual(errors,[]);
        await context.close();
    }
    console.log('Mobile top-level printing and retry, desktop printing, page subsets, margin parity, cover, folded signatures, PDF sizes and blocked-popup recovery passed.');
}finally{await browser.close();server.close();}
