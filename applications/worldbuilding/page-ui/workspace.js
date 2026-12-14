import {MAGIC_SECTIONS, MAGIC_QUESTIONS, QUESTION_COUNT} from '/core/worldbuilding/questions.js';
import {createDocument, createId, displayTitle, getProgress, isAnswered, matchesQuestion, exportBackup, importBackup, exportMarkdown} from '/core/worldbuilding/model.js';
import {createAutosave} from '/core/worldbuilding/autosave.js';
import {TOPIC_GROUPS, sectionForQuestion} from './structure.js';
import {createNote} from '/core/worldbuilding/notebook.js';
import {mountNotebook} from './notebook.js';

const VIEWS = ['overview','guide','notes','read','search'];

export function mountWorkspace({root = document, store, download = downloadFile}) {
    const $ = id => root.getElementById(id), ownerDocument = root.ownerDocument || root, browser = ownerDocument.defaultView;
    const node = (tag,text,className) => {
        const element = ownerDocument.createElement(tag);
        if(text != null) element.textContent = text;
        if(className) element.className = className;
        return element;
    };
    const button = (text,action,className) => {
        const element = node('button',text,className); element.type='button'; element.addEventListener('click',action); return element;
    };
    function icon(name) {
        const svg=ownerDocument.createElementNS('http://www.w3.org/2000/svg','svg'), use=ownerDocument.createElementNS('http://www.w3.org/2000/svg','use');
        svg.setAttribute('aria-hidden','true'); use.setAttribute('href','#world-'+name); svg.append(use); return svg;
    }
    const rows=new Map(), controllers=new Map(), statuses=new Map(), topicButtons=new Map(), topicOptions=new Map();
    let route={view:'library'}, sequence=0, destroyed=false, detailsMode='create', createDestination='overview', recoveryRows=[];
    const current=()=>controllers.get(route.systemId), currentDocument=()=>current()?.document;
    const showError=error=>{$('world-error').textContent=error?.message||String(error);$('world-error').hidden=false;};
    const clearError=()=>{$('world-error').hidden=true;};
    function parseRoute() {
        const parameters=new URLSearchParams(browser.location.hash.slice(1)), systemId=parameters.get('system');
        return systemId&&systemId.length<100 ? {systemId,view:VIEWS.includes(parameters.get('view'))?parameters.get('view'):'overview',questionId:parameters.get('question'),noteId:parameters.get('note')} : {view:'library'};
    }
    function navigate(view,systemId=route.systemId,questionId,noteId,focus=true) {
        const next=view==='library'?{view}:{view,systemId,questionId,noteId};
        const parameters=new URLSearchParams();
        if(next.systemId){parameters.set('system',next.systemId);parameters.set('view',view);if(questionId)parameters.set('question',questionId);if(noteId)parameters.set('note',noteId);}
        const hash=parameters.size?'#'+parameters:'';
        if(browser.location.hash!==hash)browser.history.pushState(null,'',browser.location.pathname+browser.location.search+hash);
        return showRoute(next,focus);
    }
    function paintStatus(id,state) {
        statuses.set(id,state);if(id!==route.systemId)return;
        const sync=root.querySelector('.world-sync');sync.dataset.state=state.state;
        $('save-status').textContent=state.state==='pending'&&!store.isLocal?'Saved on device · sync pending':state.message;
        $('save-status').title=state.message;
        $('retry-save').hidden=state.state!=='error';$('save-now').disabled=state.state==='conflict';
    }
    function attach(row) {
        rows.set(row.id,row);
        if(controllers.has(row.id))return controllers.get(row.id);
        const controller=createAutosave({store,row,onStatus:state=>paintStatus(row.id,state),onSaved:saved=>{
            rows.set(row.id,saved);if(route.view==='library')renderLibrary();
        }});
        controllers.set(row.id,controller);return controller;
    }
    function edit(transform) {
        if(destroyed||!current())return;
        const document=transform(currentDocument());current().change(document);
        const old=rows.get(route.systemId);rows.set(route.systemId,{...old,document,pending:true,updatedAt:new Date().toISOString()});
        paintProgress();
    }
    function paintProgress() {
        const document=currentDocument();if(!document)return;
        const progress=getProgress(document);
        $('system-heading').textContent=displayTitle(document);
        $('system-world-label').textContent=document.world||'MAGIC SYSTEM / YOUR ENCYCLOPEDIA';
        $('total-progress').textContent=`${progress.completed} of ${QUESTION_COUNT} explored · ${progress.revisit} to revisit`;
        $('system-progress').value=progress.completed;
        $('system-progress').setAttribute('aria-valuetext',`${progress.completed} of ${QUESTION_COUNT} questions explored`);
        $('metric-answered').textContent=progress.completed;$('metric-revisit').textContent=progress.revisit;
        let completedTopics=0;
        for(const section of MAGIC_SECTIONS) {
            const part=getProgress(document,section.questions);if(part.completed===part.total)completedTopics++;
            topicButtons.get(section.id).querySelector('small').textContent=`${part.completed}/${part.total}`;
            topicButtons.get(section.id).setAttribute('aria-current',document.lastSectionId===section.id?'step':'false');
            topicOptions.get(section.id).textContent=`${section.title} (${part.completed}/10)`;
        }
        $('metric-topics').textContent=`${completedTopics} / ${MAGIC_SECTIONS.length}`;
        $('topic-picker').value=document.lastSectionId;
        if(route.view==='guide') {
            const section=sectionForQuestion(route.questionId)||MAGIC_SECTIONS.find(s=>s.id===document.lastSectionId);
            const part=getProgress(document,section.questions);$('topic-progress').textContent=`${part.completed} of 10 explored in this topic`;
            for(const step of $('question-steps').children)step.dataset.answered=String(isAnswered(document.answers[step.dataset.question]));
        }
    }
    function renderLibrary() {
        const term=$('library-search').value.trim().toLocaleLowerCase();
        const all=[...rows.values()].sort((a,b)=>b.updatedAt.localeCompare(a.updatedAt));
        $('library-view').dataset.hasSystems=String(all.length>0);$('library-count').textContent=all.length;$('world-empty').hidden=all.length>0;$('library-search-wrap').hidden=all.length===0;
        const visible=all.filter(row=>[row.document.title,row.document.world,row.document.summary].some(text=>text.toLocaleLowerCase().includes(term)));
        $('library-no-results').hidden=!all.length||visible.length>0;$('system-cards').replaceChildren();
        for(const row of visible) {
            const document=controllers.get(row.id)?.document||row.document, progress=getProgress(document);
            const card=node('article',null,'world-system-card');card.dataset.system=row.id;
            const top=node('div',null,'world-system-card-top'), mark=node('div',null,'world-book-mark');mark.append(icon('book'));
            top.append(mark,node('span',progress.completed===QUESTION_COUNT?'FULLY EXPLORED':'MAGIC SYSTEM'));
            const copy=node('div');copy.append(node('h3',displayTitle(document)),node('p',document.world||'An independent world','world-card-world'));
            copy.append(node('p',document.summary||'Every world begins with an idea. Keep yours here.','world-card-summary'));
            const footer=node('div',null,'world-card-progress'), caption=node('div');caption.append(node('span',`${progress.completed} / ${QUESTION_COUNT} explored`),node('span',`${Math.round(progress.completed/QUESTION_COUNT*100)}%`));
            const bar=node('progress');bar.max=QUESTION_COUNT;bar.value=progress.completed;bar.setAttribute('aria-label',`${displayTitle(document)} completion`);footer.append(caption,bar);
            const actions=node('div',null,'world-actions');actions.append(button('Open system',()=>void navigate('overview',row.id)),button('Continue →',()=>void navigate('guide',row.id,document.lastQuestionId),'world-quiet'));
            card.append(top,copy,footer,actions);$('system-cards').append(card);
        }
    }
    function renderOverview() {
        const document=currentDocument(), question=MAGIC_QUESTIONS.find(q=>q.id===document.lastQuestionId)||MAGIC_QUESTIONS[0];
        const section=sectionForQuestion(question.id), total=getProgress(document);
        $('resume-topic').textContent=section.title;$('resume-question').textContent=question.prompt;
        $('continue-writing').textContent=total.completed||question.id!==MAGIC_QUESTIONS[0].id?'Continue writing':'Start guided writing';
        $('overview-summary').hidden=!document.summary;$('overview-summary-text').textContent=document.summary;
        $('topic-groups').replaceChildren();
        for(const group of TOPIC_GROUPS) {
            const details=node('details',null,'world-topic-group');details.open=group.sections.includes(section);
            const summary=node('summary'), heading=node('span',null,'world-group-heading');heading.append(node('strong',group.title),node('small',group.description));
            const part=getProgress(document,group.sections.flatMap(s=>s.questions));
            summary.append(node('span',String(group.number).padStart(2,'0'),'world-group-number'),heading,node('span',`${part.completed}/40`,'world-group-progress'),node('span','⌄','world-group-chevron'));
            const topics=node('div',null,'world-group-topics');
            for(const topic of group.sections) {
                const count=getProgress(document,topic.questions).completed;
                const open=button(null,()=>openTopic(topic.id),'world-overview-topic');open.dataset.topic=topic.id;
                open.append(node('span',topic.title),node('small',`${count}/10 →`));topics.append(open);
            }
            details.append(summary,topics);$('topic-groups').append(details);
        }
    }
    function openTopic(id) {
        const document=currentDocument(), section=MAGIC_SECTIONS.find(s=>s.id===id);if(!section)return;
        const question=section.questions.find(q=>q.id===document.lastQuestionId)||section.questions.find(q=>!isAnswered(document.answers[q.id]))||section.questions[0];
        void navigate('guide',route.systemId,question.id);
    }
    function renderGuide() {
        const document=currentDocument();
        const question=MAGIC_QUESTIONS.find(q=>q.id===route.questionId)||MAGIC_QUESTIONS.find(q=>q.id===document.lastQuestionId)||MAGIC_QUESTIONS[0];
        route.questionId=question.id;
        const section=sectionForQuestion(question.id), group=TOPIC_GROUPS.find(group=>group.sections.includes(section));
        if(document.lastQuestionId!==question.id||document.lastSectionId!==section.id)edit(doc=>({...doc,lastSectionId:section.id,lastQuestionId:question.id}));
        $('topic-number').textContent=`${String(group.number).padStart(2,'0')} / ${group.title.toUpperCase()}`;
        $('topic-heading').textContent=section.title;$('topic-description').textContent=section.description;
        $('question-steps').replaceChildren();
        for(const [index,item] of section.questions.entries()) {
            const step=button(String(index+1),()=>void navigate('guide',route.systemId,item.id),'world-question-step');
            step.dataset.question=item.id;step.setAttribute('aria-label',`Question ${index+1}`);step.title=item.prompt;
            step.setAttribute('aria-current',item.id===question.id?'step':'false');$('question-steps').append(step);
        }
        const answer=currentDocument().answers[question.id]||{}, card=node('section',null,'world-question');card.dataset.question=question.id;
        card.append(node('p',`QUESTION ${String(MAGIC_QUESTIONS.indexOf(question)+1).padStart(3,'0')} / ${QUESTION_COUNT}`,'world-question-number'));
        const label=node('label',question.prompt);label.htmlFor='answer-'+question.id;label.id='question-title';label.tabIndex=-1;
        const guidance=node('p',question.guidance,'world-guidance');guidance.id='question-guidance';
        const textarea=node('textarea');textarea.id=label.htmlFor;textarea.rows=8;textarea.maxLength=100000;textarea.value=answer.text||'';
        textarea.placeholder='Your ideas, examples, and possibilities…';textarea.setAttribute('aria-describedby',guidance.id);
        const patch=changes=>edit(doc=>({...doc,answers:{...doc.answers,[question.id]:{text:'',revisit:false,notApplicable:false,...doc.answers[question.id],...changes}}}));
        textarea.addEventListener('input',()=>patch({text:textarea.value}));card.append(label,guidance,textarea);
        const flags=node('div',null,'world-question-flags');
        for(const [key,text] of [['revisit','Flag to revisit'],['notApplicable','Not applicable to this system']]) {
            const flag=node('label'), input=node('input');input.type='checkbox';input.checked=answer[key]===true;
            input.addEventListener('change',()=>patch({[key]:input.checked}));flag.append(input,ownerDocument.createTextNode(text));flags.append(flag);
        }
        card.append(flags);$('question-list').replaceChildren(card);
        const index=MAGIC_QUESTIONS.indexOf(question);$('previous-question').disabled=index===0;
        $('next-question').textContent=index===MAGIC_QUESTIONS.length-1?'Back to overview →':'Next question →';
        paintProgress();
    }
    function moveQuestion(direction) {
        const index=MAGIC_QUESTIONS.findIndex(q=>q.id===route.questionId), next=MAGIC_QUESTIONS[index+direction];
        if(next)void navigate('guide',route.systemId,next.id);else if(direction>0)void navigate('overview');
    }
    function renderReading() {
        const document=currentDocument(), view=$('reading-view');view.replaceChildren();
        view.append(node('p','MAGIC SYSTEM / YOUR ENCYCLOPEDIA','world-eyebrow'),node('h2',displayTitle(document)));
        if(document.world)view.append(node('p',document.world,'world-muted'));
        if(document.summary)view.append(node('p',document.summary,'world-answer-text'));
        let count=0;
        for(const section of MAGIC_SECTIONS) {
            const questions=section.questions.filter(q=>isAnswered(document.answers[q.id])||document.answers[q.id]?.revisit);if(!questions.length)continue;
            view.append(node('h3',section.title));
            for(const question of questions) {
                count++;const answer=document.answers[question.id], block=node('section');block.append(node('h4',question.prompt));
                if(answer.revisit||answer.notApplicable)block.append(node('p',[answer.revisit?'Flagged to revisit':'',answer.notApplicable?'Not applicable':''].filter(Boolean).join(' · '),'world-muted'));
                block.append(node('p',answer.text||(answer.notApplicable?'Not applicable to this system.':'An open question to return to.'),'world-answer-text'));view.append(block);
            }
        }
        const notes=document.notePages.filter(page=>!page.archived);
        if(notes.length)view.append(node('h3','Free notes'));
        for(const page of notes){view.append(node('h4',page.title.trim()||'Untitled note'),node('p',page.text,'world-answer-text'));}
        if(!count&&!notes.length)view.append(node('p','Your answers and free notes will collect here. Start wherever an idea takes you.'));
    }
    function renderSearch() {
        const document=currentDocument(), search=$('question-search').value, filter=$('question-filter').value;
        const questions=search.trim()||filter!=='all'?MAGIC_QUESTIONS.filter(q=>matchesQuestion(q,document.answers[q.id],search,filter)):[];
        $('search-count').textContent=!search.trim()&&filter==='all'?'Search all 240 questions and your answers, or choose a filter.':`${questions.length} matching ${questions.length===1?'question':'questions'}`;
        $('search-results').replaceChildren();
        for(const question of questions) {
            const result=button(null,()=>void navigate('guide',route.systemId,question.id),'world-search-result');
            result.append(node('span',sectionForQuestion(question.id).title,'world-eyebrow'),node('strong',question.prompt),node('small',(document.answers[question.id]?.text||question.guidance).slice(0,230)));
            $('search-results').append(result);
        }
    }
    async function showRoute(next,focus=false) {
        const ticket=++sequence;if(destroyed)return;
        try {
            clearError();
            if(next.systemId&&!controllers.has(next.systemId)) {
                const row=await store.get(next.systemId);if(destroyed||ticket!==sequence)return;attach(row);
            }
            if(destroyed||ticket!==sequence)return;
            for(const id of ['details-dialog','recovery-dialog'])if($(id).open)$(id).close();
            if(route.systemId&&route.systemId!==next.systemId)void current()?.flush();
            route=next;ownerDocument.body.dataset.worldView=route.view;
            $('library-view').hidden=route.view!=='library';$('system-workspace').hidden=route.view==='library';
            for(const view of VIEWS)$(view==='guide'?'guided-view':view==='read'?'reading-view':view+'-view').hidden=route.view!==view;
            for(const tab of root.querySelectorAll('[data-view]'))tab.setAttribute('aria-current',tab.dataset.view===route.view?'page':'false');
            $('system-actions').open=false;
            if(route.view==='library')renderLibrary();
            else {
                paintProgress();if(statuses.has(route.systemId))paintStatus(route.systemId,statuses.get(route.systemId));
                if(route.view==='overview')renderOverview();
                if(route.view==='guide')renderGuide();
                if(route.view==='notes')notebook.render({systemId:route.systemId,noteId:route.noteId,focus});
                if(route.view==='read')renderReading();
                if(route.view==='search')renderSearch();
            }
            if(focus&&route.view!=='notes') {
                const heading=route.view==='library'?$('library-heading'):route.view==='guide'?$('topic-heading'):$('system-heading');
                heading.tabIndex=-1;heading.focus({preventScroll:true});
                if(route.view==='guide')heading.scrollIntoView({block:'start'});else browser.scrollTo(0,0);
            }
        }catch(error){showError(error);route={view:'library'};$('library-view').hidden=false;$('system-workspace').hidden=true;renderLibrary();}
    }
    function openDetails(mode,destination='overview') {
        if(destroyed)return;detailsMode=mode;createDestination=destination;
        const document=mode==='edit'?currentDocument():createDocument();
        $('details-heading').textContent=mode==='edit'?'System details':destination==='notes'?'Start with a blank page':'Create a magic system';
        $('details-description').textContent=mode==='edit'?'A name, a world, and the idea at the heart of it.':'Give your ideas a home. The questions are there whenever you want them.';
        $('system-title').value=mode==='edit'?document.title:'';$('system-world').value=document.world;$('system-summary').value=document.summary;
        $('save-details').textContent=mode==='edit'?'Save changes':'Create system';$('details-dialog').showModal();$('system-title').focus();
    }
    async function createSystem(document,destination='overview') {
        if(destroyed)return;
        try {
            if(destination==='notes'&&!document.notePages.length)document=createNote(document);
            const row=store.stage(createId(),document,0);attach(row);await navigate(destination,row.id,document.lastQuestionId,destination==='notes'?document.activeNoteId:undefined);
        }
        catch(error){showError(error);}
    }
    for(const group of TOPIC_GROUPS) {
        const block=node('div',null,'world-rail-group');block.append(node('h4',`${String(group.number).padStart(2,'0')}  ${group.title}`));
        const optgroup=node('optgroup');optgroup.label=group.title;
        for(const section of group.sections) {
            const open=button(null,()=>openTopic(section.id),'world-topic-button');open.append(node('span',section.title),node('small','0/10'));topicButtons.set(section.id,open);block.append(open);
            const option=node('option',section.title);option.value=section.id;topicOptions.set(section.id,option);optgroup.append(option);
        }
        $('topic-links').append(block);$('topic-picker').append(optgroup);
    }
    $('new-system').addEventListener('click',()=>openDetails('create'));
    $('start-notes').addEventListener('click',()=>openDetails('create','notes'));
    $('edit-details').addEventListener('click',()=>{ $('system-actions').open=false;openDetails('edit'); });
    $('cancel-details').addEventListener('click',()=>$('details-dialog').close());
    $('details-form').addEventListener('submit',event=>{
        event.preventDefault();if(destroyed||!$('details-dialog').open)return;
        const fields={title:$('system-title').value||'Untitled magic system',world:$('system-world').value,summary:$('system-summary').value};
        $('details-dialog').close();
        if(detailsMode==='create')void createSystem({...createDocument(),...fields},createDestination);
        else {edit(document=>({...document,...fields}));if(route.view==='overview')renderOverview();}
    });
    $('back-library').addEventListener('click',()=>void navigate('library'));
    $('library-search').addEventListener('input',renderLibrary);
    for(const tab of root.querySelectorAll('[data-view]'))tab.addEventListener('click',()=>void navigate(tab.dataset.view,route.systemId,currentDocument()?.lastQuestionId));
    $('continue-writing').addEventListener('click',()=>void navigate('guide',route.systemId,currentDocument().lastQuestionId));
    $('overview-notes').addEventListener('click',()=>void navigate('notes'));
    $('review-questions').addEventListener('click',()=>{$('question-search').value='';$('question-filter').value='revisit';void navigate('search');});
    $('topic-picker').addEventListener('change',()=>openTopic($('topic-picker').value));
    $('previous-question').addEventListener('click',()=>moveQuestion(-1));$('next-question').addEventListener('click',()=>moveQuestion(1));$('skip-question').addEventListener('click',()=>moveQuestion(1));
    $('question-search').addEventListener('input',renderSearch);$('question-filter').addEventListener('change',renderSearch);
    for(const id of ['save-now','retry-save'])$(id).addEventListener('click',()=>{ $('system-actions').open=false;void current()?.flush(); });
    const filename=()=>displayTitle(currentDocument()).replace(/[^\p{L}\p{N}_-]+/gu,'-').slice(0,80)||'magic-system';
    $('export-backup').addEventListener('click',()=>{try{download(exportBackup(currentDocument()),filename()+'.json','application/json');$('system-actions').open=false;}catch(error){showError(error);}});
    $('export-markdown').addEventListener('click',()=>{try{download(exportMarkdown(currentDocument()),filename()+'.md','text/markdown');$('system-actions').open=false;}catch(error){showError(error);}});
    $('import-backup').addEventListener('click',()=>{$('backup-file').value='';$('backup-file').click();});
    $('backup-file').addEventListener('change',async()=>{
        const file=$('backup-file').files?.[0];if(!file)return;
        try{if(file.size>3000000)throw Error('This backup exceeds the import limit. Keep the original file.');await createSystem(importBackup(await file.text()));}catch(error){showError(error);}
    });
    $('open-recoveries').addEventListener('click',()=>{
        try {
            $('system-actions').open=false;recoveryRows=store.recoveries(route.systemId);$('recovery-picker').replaceChildren();
            recoveryRows.forEach((row,index)=>{const option=node('option',`${displayTitle(row.document)} — ${new Date(row.updatedAt).toLocaleString()}${row.pending?' · pending sync':''}`);option.value=String(index);$('recovery-picker').append(option);});
            $('restore-copy').disabled=!recoveryRows.length;$('recovery-notice').textContent=recoveryRows.length?'Private copies for this account on this device.':'No separate recovery copies are stored on this device yet.';
            $('recovery-dialog').showModal();
        }catch(error){showError(error);}
    });
    $('close-recoveries').addEventListener('click',()=>$('recovery-dialog').close());
    $('restore-copy').addEventListener('click',()=>{const row=recoveryRows[Number($('recovery-picker').value)];if(!row)return;$('recovery-dialog').close();void createSystem({...row.document,title:displayTitle(row.document).slice(0,189)+' (recovery)'});});
    const notebook=mountNotebook({root:ownerDocument,getDocument:currentDocument,onChange:edit,onOpen:id=>navigate('notes',route.systemId,undefined,id,false),download});
    const onMenuClick=event=>{if(!$('system-actions').contains(event.target))$('system-actions').open=false;};
    const onEscape=event=>{if(event.key==='Escape')$('system-actions').open=false;};
    const flushAll=()=>{for(const controller of controllers.values())void controller.flush();};
    const onVisibility=()=>{if(ownerDocument.visibilityState==='hidden')flushAll();};
    const onBeforeUnload=event=>{if([...controllers.values()].some(controller=>controller.hasUnsavedDevice)){event.preventDefault();event.returnValue='';}};
    const onHash=()=>{void showRoute(parseRoute(),true);};
    ownerDocument.addEventListener('click',onMenuClick);ownerDocument.addEventListener('keydown',onEscape);ownerDocument.addEventListener('visibilitychange',onVisibility);
    browser.addEventListener('online',flushAll);browser.addEventListener('pagehide',flushAll);browser.addEventListener('beforeunload',onBeforeUnload);browser.addEventListener('hashchange',onHash);
    const ready=(async()=>{
        let listed;
        try{listed=await store.list();$('library-status').textContent=store.isLocal?'Saved on this device · local workspace':'Your private library · answers and notes save automatically';}
        catch(error){$('library-status').textContent=error.message;try{listed=store.cached();}catch(deviceError){listed=[];showError(deviceError);}}
        if(destroyed)return;for(const row of listed)rows.set(row.id,row);
        for(const id of ['new-system','start-notes','import-backup'])$(id).disabled=false;
        renderLibrary();await showRoute(parseRoute());
    })().catch(showError);
    return {ready,flush:flushAll,destroy(){
        destroyed=true;notebook.destroy();sequence++;for(const controller of controllers.values())controller.stop();
        ownerDocument.removeEventListener('click',onMenuClick);ownerDocument.removeEventListener('keydown',onEscape);ownerDocument.removeEventListener('visibilitychange',onVisibility);
        browser.removeEventListener('online',flushAll);browser.removeEventListener('pagehide',flushAll);browser.removeEventListener('beforeunload',onBeforeUnload);browser.removeEventListener('hashchange',onHash);
        for(const id of ['details-dialog','recovery-dialog'])if($(id).open)$(id).close();
        recoveryRows=[];rows.clear();$('system-cards').replaceChildren();$('recovery-picker').replaceChildren();
        for(const id of ['system-notes','system-title','system-world','system-summary'])$(id).value='';
        for(const id of ['reading-view','question-list','search-results','topic-groups'])$(id).replaceChildren();
        $('library-view').hidden=true;$('system-workspace').hidden=true;for(const id of ['new-system','start-notes','import-backup'])$(id).disabled=true;
        route={view:'library'};
    }};
}
function downloadFile(text,filename,type) {
    const url=URL.createObjectURL(new Blob([text],{type})),link=document.createElement('a');link.href=url;link.download=filename;document.body.append(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);
}
