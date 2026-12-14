import {createNote, updateNote, duplicateNote, selectNote, listNotes, exportNote} from '/core/worldbuilding/notebook.js';

export function mountNotebook({root, getDocument, onChange, onOpen, download}) {
    const $=id=>root.getElementById(id), browser=root.defaultView;
    const element=(tag,text,className)=>{const node=root.createElement(tag);if(text!=null)node.textContent=text;if(className)node.className=className;return node;};
    let systemId='', selectedId='', routeNoteId='', stopped=false;
    const selected=()=>getDocument()?.notePages.find(page=>page.id===selectedId);
    const words=text=>text.trim().match(/\S+/gu)?.length||0;
    function refreshList() {
        const document=getDocument();if(!document)return;
        const pages=listNotes(document,{search:$('notes-search').value,filter:$('notes-filter').value});
        $('notes-total').textContent=document.notePages.length;
        $('notes-total').setAttribute('aria-label',`${document.notePages.length} notes in this notebook`);
        const filter=$('notes-filter').value;
        const archived=document.notePages.filter(page=>page.archived).length;
        $('notes-list-count').textContent=`${pages.length} ${filter==='pinned'?'pinned ':filter==='archived'?'archived ':''}${pages.length===1?'note':'notes'}${filter==='all'&&!$('notes-search').value.trim()&&archived?' · '+archived+' archived':''}`;
        $('notes-list').replaceChildren();$('notes-list-empty').hidden=pages.length>0;
        $('notes-list-empty').textContent=$('notes-search').value.trim()?'No notes match this search.':filter==='archived'?'Archived notes will stay here until you restore them.':filter==='pinned'?'Pin a note to keep it close.':'No notes yet. Start a fresh page with New note.';
        for(const page of pages) {
            const row=element('button',null,'notes-list-item');row.type='button';row.dataset.note=page.id;
            row.setAttribute('aria-label',`Open note: ${page.title.trim()||'Untitled note'}`);
            row.setAttribute('aria-current',page.id===selectedId?'page':'false');
            row.append(element('strong',page.title.trim()||'Untitled note'),element('span',page.text.trim().replace(/\s+/gu,' ').slice(0,95)||'A fresh page, ready for an idea.','notes-preview'));
            const count=words(page.text);row.append(element('small',`${page.pinned?'Pinned · ':''}${count} ${count===1?'word':'words'}`));
            row.addEventListener('click',()=>{
                onChange(document=>selectNote(document,page.id));void onOpen(page.id);
            });$('notes-list').append(row);
        }
    }
    function paintEditor() {
        const page=selected();
        $('notes-editor').hidden=!page;$('notes-placeholder').hidden=!!page;
        if(!page)return;
        $('note-state').textContent=page.archived?'Archived note':'';
        $('note-title').readOnly=page.archived;$('system-notes').readOnly=page.archived;
        $('pin-note').setAttribute('aria-pressed',String(page.pinned));$('pin-note').textContent=page.pinned?'★ Pinned':'☆ Pin';$('pin-note').disabled=page.archived;
        $('archive-note').textContent=page.archived?'Restore note':'Archive note';
        $('note-save-hint').textContent=page.archived?'Archived · restore to edit':'Autosave is on';
        const count=words(page.text);$('notes-word-count').textContent=`${count} ${count===1?'word':'words'}`;
    }
    function render({systemId:nextSystemId,noteId,focus=false}) {
        if(stopped)return;
        const changed=nextSystemId!==systemId, oldId=selectedId, oldRouteId=routeNoteId;
        systemId=nextSystemId;routeNoteId=noteId||'';
        const document=getDocument();if(!document)return;
        if(changed){$('notes-search').value='';$('notes-filter').value='all';}
        const explicit=document.notePages.find(page=>page.id===noteId);
        if(explicit?.archived)$('notes-filter').value='archived';
        else if(explicit&&$('notes-filter').value==='archived')$('notes-filter').value='all';
        const visible=listNotes(document,{search:$('notes-search').value,filter:$('notes-filter').value});
        selectedId=explicit?.id||visible.find(page=>page.id===document.activeNoteId)?.id||visible[0]?.id||'';
        $('notebook-layout').dataset.editorOpen=String(!!explicit);
        const page=selected();
        if(page){$('note-title').value=page.title;$('system-notes').value=page.text;}
        else{$('note-title').value='';$('system-notes').value='';}
        $('note-actions').open=false;refreshList();paintEditor();
        if(focus||oldId!==selectedId||oldRouteId!==routeNoteId) {
            if(browser.matchMedia('(max-width:800px)').matches) {
                (routeNoteId&&page?$('notes-editor'):$('notes-view')).scrollIntoView({block:'start'});
            }
        }
    }
    function openFresh(transform) {
        if(stopped||!getDocument())return;
        $('notes-search').value='';$('notes-filter').value='all';
        onChange(transform);
        const id=getDocument().activeNoteId;
        Promise.resolve(onOpen(id)).then(()=>{if(stopped)return;$('note-title').focus();$('note-title').select();});
    }
    $('new-note').addEventListener('click',()=>openFresh(document=>createNote(document)));
    $('duplicate-note').addEventListener('click',()=>{const page=selected();if(page){$('note-actions').open=false;openFresh(document=>duplicateNote(document,page.id));}});
    $('back-notes').addEventListener('click',()=>void onOpen(null));
    for(const [id,field] of [['note-title','title'],['system-notes','text']])$(id).addEventListener('input',()=>{
        const page=selected();if(stopped||!page||page.archived)return;
        onChange(document=>updateNote(document,page.id,{[field]:$(id).value}));refreshList();paintEditor();
    });
    $('pin-note').addEventListener('click',()=>{const page=selected();if(!page||page.archived)return;onChange(document=>updateNote(document,page.id,{pinned:!page.pinned}));refreshList();paintEditor();});
    $('archive-note').addEventListener('click',()=>{
        const page=selected();if(!page)return;
        $('note-actions').open=false;$('notes-search').value='';
        onChange(document=>updateNote(document,page.id,{archived:!page.archived}));void onOpen(page.id);
    });
    $('download-note').addEventListener('click',()=>{
        const page=selected();if(!page)return;
        const name=(page.title.trim()||'Untitled note').replace(/[^\p{L}\p{N}_-]+/gu,'-').slice(0,80)||'note';
        download(exportNote(getDocument(),page.id),name+'.md','text/markdown');$('note-actions').open=false;
    });
    $('notes-search').addEventListener('input',refreshList);$('notes-filter').addEventListener('change',()=>{
        refreshList();
        if(!routeNoteId){const document=getDocument(), visible=listNotes(document,{search:$('notes-search').value,filter:$('notes-filter').value});selectedId=visible[0]?.id||'';if(selected()){$('note-title').value=selected().title;$('system-notes').value=selected().text;}paintEditor();}
    });
    const closeMenu=event=>{if(!$('note-actions').contains(event.target))$('note-actions').open=false;};
    const onEscape=event=>{if(event.key==='Escape')$('note-actions').open=false;};
    root.addEventListener('click',closeMenu);root.addEventListener('keydown',onEscape);
    return {render,destroy(){
        stopped=true;selectedId='';$('notes-list').replaceChildren();$('note-title').value='';$('system-notes').value='';$('note-actions').open=false;
        root.removeEventListener('click',closeMenu);root.removeEventListener('keydown',onEscape);
    }};
}
