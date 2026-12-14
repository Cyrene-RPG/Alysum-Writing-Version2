import {MAGIC_SECTIONS, MAGIC_QUESTIONS, QUESTION_COUNT} from '/core/worldbuilding/questions.js';
import {createDocument, createId, displayTitle, getProgress, isAnswered, matchesQuestion, exportBackup, importBackup, exportMarkdown} from '/core/worldbuilding/model.js';
import {createAutosave} from '/core/worldbuilding/autosave.js';

export function mountWorkspace({root = document, store, download = downloadFile}) {
    const $ = id => root.getElementById(id);
    const ownerDocument = root.ownerDocument || root;
    const node = (tag, text, className) => {
        const element = ownerDocument.createElement(tag);
        if (text != null) element.textContent = text;
        if (className) element.className = className;
        return element;
    };
    const rows = new Map(), controllers = new Map(), statuses = new Map();
    const topicButtons = new Map(), topicOptions = new Map();
    let activeId, isReading = false, recoveryRows = [], destroyed = false, openSequence = 0;
    const current = () => controllers.get(activeId);
    const currentDocument = () => current()?.document;
    const showError = error => { $('world-error').textContent = error?.message || String(error); $('world-error').hidden = false; };
    const clearError = () => { $('world-error').hidden = true; };

    function paintLibrary() {
        $('system-picker').replaceChildren();
        const sorted = [...rows.values()].sort((a,b) => b.updatedAt.localeCompare(a.updatedAt));
        for (const row of sorted) {
            const option = node('option', displayTitle(row.document)); option.value = row.id; $('system-picker').append(option);
        }
        if (activeId) $('system-picker').value = activeId;
        $('library-count').textContent = `${rows.size} ${rows.size === 1 ? 'system' : 'systems'}`;
        root.querySelector('.world-library').hidden = rows.size === 0;
        $('world-empty').hidden = rows.size > 0;
    }
    function paintStatus(id, state) {
        statuses.set(id, state);
        if (id !== activeId) return;
        $('save-status').textContent = state.message;
        root.querySelector('.world-savebar').dataset.state = state.state;
        $('save-now').textContent = ['error','conflict'].includes(state.state) ? 'Retry save' : 'Save now';
        $('save-now').disabled = state.state === 'conflict';
    }
    function paintProgress() {
        const document = currentDocument(); if (!document) return;
        const total = getProgress(document);
        $('total-progress').textContent = `${total.completed} of ${QUESTION_COUNT} explored · ${total.revisit} to revisit`;
        $('system-progress').value = total.completed;
        $('system-progress').setAttribute('aria-valuetext', `${total.completed} of ${QUESTION_COUNT} questions explored`);
        for (const section of MAGIC_SECTIONS) {
            const progress = getProgress(document, section.questions);
            topicButtons.get(section.id).querySelector('small').textContent = `${progress.completed}/${progress.total}`;
            topicButtons.get(section.id).setAttribute('aria-current', document.lastSectionId === section.id ? 'step' : 'false');
            topicOptions.get(section.id).textContent = `${section.title} (${progress.completed}/${progress.total})`;
        }
        $('topic-picker').value = document.lastSectionId;
        const section = MAGIC_SECTIONS.find(section => section.id === document.lastSectionId);
        if (!$('question-search').value.trim() && $('question-filter').value === 'all') {
            const progress = getProgress(document, section.questions);
            $('topic-progress').textContent = `${progress.completed} of ${progress.total} explored in this topic`;
        }
    }
    function edit(transform) {
        if (destroyed || !current()) return;
        clearError();
        const next = transform(currentDocument());
        current().change(next);
        const row = rows.get(activeId); row.document = next; row.pending = true; row.updatedAt = new Date().toISOString();
        const option = [...$('system-picker').options].find(option => option.value === activeId);
        if (option) option.textContent = displayTitle(next);
        paintProgress();
    }
    function editAnswer(id, patch) {
        edit(document => ({...document, answers:{...document.answers, [id]:{
            text:'', revisit:false, notApplicable:false, ...document.answers[id], ...patch,
        }}}));
    }
    function selectTopic(id, focus = true) {
        $('question-search').value = ''; $('question-filter').value = 'all'; isReading = false;
        edit(document => ({...document, lastSectionId:id}));
        renderQuestions();
        if (focus) { $('topic-heading').focus({preventScroll:true}); $('topic-heading').scrollIntoView({block:'start'}); }
    }
    function renderQuestions() {
        const document = currentDocument(); if (!document) return;
        $('reading-view').hidden = !isReading; $('question-editor').hidden = isReading;
        $('toggle-reading').textContent = isReading ? 'Back to questions' : 'Read encyclopedia';
        $('toggle-reading').setAttribute('aria-pressed', String(isReading));
        $('question-search').disabled = isReading; $('question-filter').disabled = isReading;
        if (isReading) { renderReading(); return; }
        const section = MAGIC_SECTIONS.find(section => section.id === document.lastSectionId), index = MAGIC_SECTIONS.indexOf(section);
        const search = $('question-search').value, filter = $('question-filter').value;
        const isSearching = !!search.trim() || filter !== 'all';
        const questions = (isSearching ? MAGIC_QUESTIONS : section.questions).filter(question => matchesQuestion(question, document.answers[question.id], search, filter));
        $('topic-number').textContent = isSearching ? 'ACROSS ALL TOPICS' : `TOPIC ${String(index + 1).padStart(2,'0')} / ${MAGIC_SECTIONS.length}`;
        $('topic-heading').textContent = isSearching ? 'Questions and answers' : section.title;
        $('topic-description').textContent = isSearching ? 'Search includes question text, guidance, and your saved answers.' : section.description;
        $('topic-progress').textContent = isSearching ? `${questions.length} matching ${questions.length === 1 ? 'question' : 'questions'}` : '';
        $('topic-navigation').hidden = isSearching;
        $('previous-topic').disabled = index === 0; $('next-topic').disabled = index === MAGIC_SECTIONS.length - 1;
        const list = $('question-list'); list.replaceChildren();
        if (!questions.length) list.append(node('p', 'No questions match. Try another search or show all questions.', 'world-panel'));
        for (const question of questions) {
            const answer = document.answers[question.id] || {};
            const card = node('section', null, 'world-panel world-question'); card.dataset.question = question.id;
            const topic = MAGIC_SECTIONS.find(section => section.questions.includes(question));
            card.append(node('p', `${String(MAGIC_QUESTIONS.indexOf(question) + 1).padStart(3,'0')} / ${QUESTION_COUNT}${isSearching ? ' · ' + topic.title : ''}`, 'world-question-number'));
            const label = node('label', question.prompt); label.htmlFor = 'answer-' + question.id;
            const guidance = node('p', question.guidance, 'world-guidance'); guidance.id = 'guidance-' + question.id;
            const textarea = node('textarea'); textarea.id = label.htmlFor; textarea.rows = 5; textarea.maxLength = 100000; textarea.value = answer.text || '';
            textarea.placeholder = 'Your answer, examples, and possibilities…'; textarea.setAttribute('aria-describedby', guidance.id);
            textarea.addEventListener('input', () => editAnswer(question.id, {text:textarea.value}));
            card.append(label, guidance, textarea);
            const flags = node('div', null, 'world-question-flags');
            for (const [key, text] of [['revisit','Flag to revisit'], ['notApplicable','Not applicable to this system']]) {
                const flagLabel = node('label'), checkbox = node('input'); checkbox.type = 'checkbox'; checkbox.checked = answer[key] === true;
                checkbox.addEventListener('change', () => editAnswer(question.id, {[key]:checkbox.checked}));
                flagLabel.append(checkbox, ownerDocument.createTextNode(text)); flags.append(flagLabel);
            }
            card.append(flags); list.append(card);
        }
        paintProgress();
    }
    function renderReading() {
        const document = currentDocument(), view = $('reading-view'); view.replaceChildren();
        view.append(node('p','MAGIC SYSTEM / YOUR ENCYCLOPEDIA','world-eyebrow'), node('h2',displayTitle(document)));
        if (document.world) view.append(node('p',document.world,'world-muted'));
        if (document.summary) view.append(node('p',document.summary,'world-answer-text'));
        let count = 0;
        for (const section of MAGIC_SECTIONS) {
            const questions = section.questions.filter(question => isAnswered(document.answers[question.id]) || document.answers[question.id]?.revisit);
            if (!questions.length) continue;
            view.append(node('h3',section.title));
            for (const question of questions) {
                count++;
                const answer = document.answers[question.id], block = node('section'); block.append(node('h4',question.prompt));
                if (answer.revisit || answer.notApplicable) block.append(node('p',[answer.revisit?'Flagged to revisit':'',answer.notApplicable?'Not applicable':''].filter(Boolean).join(' · '),'world-muted'));
                block.append(node('p', answer.text || (answer.notApplicable ? 'Not applicable to this system.' : 'An open question to return to.'), 'world-answer-text'));
                view.append(block);
            }
        }
        if (!count) view.append(node('p','Your answers will appear here as you explore the questions.'));
        if (document.notes) view.append(node('h3','Free notes'),node('p',document.notes,'world-answer-text'));
    }
    async function openSystem(id) {
        const sequence = ++openSequence;
        try {
            clearError();
            if (!controllers.has(id)) {
                const row = await store.get(id);
                if (destroyed || sequence !== openSequence) return;
                rows.set(id,row);
                const controller = createAutosave({store, row,
                    onStatus:state => paintStatus(id,state),
                    onSaved:saved => rows.set(id,saved),
                });
                controllers.set(id,controller);
            }
            if (destroyed || sequence !== openSequence) return;
            if (activeId && activeId !== id) void current()?.flush();
            activeId = id; isReading = false;
            const document = currentDocument();
            for (const [field,key] of [['system-title','title'],['system-world','world'],['system-summary','summary'],['system-notes','notes']]) $(field).value = document[key];
            $('question-search').value = ''; $('question-filter').value = 'all';
            $('system-workspace').hidden = false;
            paintLibrary(); renderQuestions();
            if (statuses.has(id)) paintStatus(id,statuses.get(id));
        } catch (error) { showError(error); $('system-picker').value = activeId || ''; }
    }
    async function createSystem(document = createDocument()) {
        if (destroyed) return;
        try {
            const id = createId(), row = store.stage(id,document,0);
            rows.set(id,row); paintLibrary();
            // Keep creation possible even when device storage is unavailable.
            const controller = createAutosave({store,row,onStatus:state => paintStatus(id,state),onSaved:saved => rows.set(id,saved)});
            controllers.set(id,controller);
            await openSystem(id); $('system-title').focus();
        } catch (error) { showError(error); }
    }
    for (const section of MAGIC_SECTIONS) {
        const button = node('button',null,'world-topic-button'); button.type = 'button'; button.append(node('span',section.title),node('small','0/10'));
        button.addEventListener('click', () => selectTopic(section.id)); topicButtons.set(section.id,button); $('topic-links').append(button);
        const option = node('option',section.title); option.value = section.id; topicOptions.set(section.id,option); $('topic-picker').append(option);
    }
    $('new-system').addEventListener('click', () => void createSystem());
    $('system-picker').addEventListener('change', () => void openSystem($('system-picker').value));
    $('topic-picker').addEventListener('change', () => selectTopic($('topic-picker').value));
    for (const [field,key] of [['system-title','title'],['system-world','world'],['system-summary','summary'],['system-notes','notes']]) $(field).addEventListener('input', () => edit(document => ({...document,[key]:$(field).value})));
    $('save-now').addEventListener('click', () => void current()?.flush());
    $('question-search').addEventListener('input',renderQuestions); $('question-filter').addEventListener('change',renderQuestions);
    $('toggle-reading').addEventListener('click', () => {isReading = !isReading; renderQuestions();});
    for (const [id,direction] of [['previous-topic',-1],['next-topic',1]]) $(id).addEventListener('click', () => {
        const index = MAGIC_SECTIONS.findIndex(section => section.id === currentDocument().lastSectionId);
        const next = MAGIC_SECTIONS[index + direction]; if (next) selectTopic(next.id);
    });
    const filename = () => displayTitle(currentDocument()).replace(/[^\p{L}\p{N}_-]+/gu,'-').slice(0,80) || 'magic-system';
    $('export-backup').addEventListener('click', () => {try {download(exportBackup(currentDocument()),filename()+'.json','application/json');} catch(error) {showError(error);}});
    $('export-markdown').addEventListener('click', () => {try {download(exportMarkdown(currentDocument()),filename()+'.md','text/markdown');} catch(error) {showError(error);}});
    $('import-backup').addEventListener('click', () => {$('backup-file').value=''; $('backup-file').click();});
    $('backup-file').addEventListener('change', async () => {
        const file = $('backup-file').files?.[0]; if (!file) return;
        try {if(file.size > 3000000) throw Error('This backup exceeds the import limit. Keep the original file.'); await createSystem(importBackup(await file.text()));}
        catch(error) {showError(error);}
    });
    $('open-recoveries').addEventListener('click', () => {
        try {
            recoveryRows = store.recoveries(activeId); $('recovery-picker').replaceChildren();
            recoveryRows.forEach((row,index) => {const option=node('option',`${displayTitle(row.document)} — ${new Date(row.updatedAt).toLocaleString()}${row.pending?' · pending sync':''}`); option.value=String(index); $('recovery-picker').append(option);});
            $('restore-copy').disabled = !recoveryRows.length;
            $('recovery-notice').textContent = recoveryRows.length ? 'Recovery copies belong to this account on this device.' : 'No separate recovery copies are stored on this device yet.';
            $('recovery-dialog').showModal();
        } catch(error) {showError(error);}
    });
    $('close-recoveries').addEventListener('click', () => $('recovery-dialog').close());
    $('restore-copy').addEventListener('click', () => {
        const row=recoveryRows[Number($('recovery-picker').value)]; if(!row)return;
        $('recovery-dialog').close(); void createSystem({...row.document,title:displayTitle(row.document).slice(0,189)+' (recovery)'});
    });
    const flushAll = () => {for(const controller of controllers.values()) void controller.flush();};
    const onVisibility = () => {if(ownerDocument.visibilityState === 'hidden') flushAll();};
    const onBeforeUnload = event => {
        if ([...controllers.values()].some(controller => controller.hasUnsavedDevice)) {event.preventDefault(); event.returnValue='';}
    };
    ownerDocument.addEventListener('visibilitychange',onVisibility);
    ownerDocument.defaultView?.addEventListener('online',flushAll);
    ownerDocument.defaultView?.addEventListener('pagehide',flushAll);
    ownerDocument.defaultView?.addEventListener('beforeunload',onBeforeUnload);
    const ready = (async () => {
        let listed;
        try {listed=await store.list(); $('library-status').textContent=store.isLocal?'Local mode · your encyclopedia is saved on this device. Use a backup to move it.':'Your encyclopedia is private to your account. Answers save automatically as you type.';}
        catch(error) {
            $('library-status').textContent=error.message;
            try {listed=store.cached();} catch (deviceError) {listed=[]; showError(deviceError);}
        }
        if(destroyed)return;
        for(const row of listed)rows.set(row.id,row);
        $('new-system').disabled=false; $('import-backup').disabled=false; paintLibrary();
        const first=[...rows.values()].sort((a,b)=>b.updatedAt.localeCompare(a.updatedAt))[0];
        if(first)await openSystem(first.id);
    })().catch(showError);
    return {ready, flush:flushAll, destroy() {
        destroyed=true; openSequence++; for(const controller of controllers.values())controller.stop();
        ownerDocument.removeEventListener('visibilitychange',onVisibility);
        ownerDocument.defaultView?.removeEventListener('online',flushAll);
        ownerDocument.defaultView?.removeEventListener('pagehide',flushAll);
        ownerDocument.defaultView?.removeEventListener('beforeunload',onBeforeUnload);
        if ($('recovery-dialog').open) $('recovery-dialog').close();
        recoveryRows=[]; $('recovery-picker').replaceChildren();
        activeId=null;
        $('system-workspace').hidden=true; $('new-system').disabled=true; $('import-backup').disabled=true;
    }};
}

function downloadFile(text, filename, type) {
    const url=URL.createObjectURL(new Blob([text],{type})), link=document.createElement('a');
    link.href=url; link.download=filename; document.body.append(link); link.click(); link.remove();
    setTimeout(()=>URL.revokeObjectURL(url),1000);
}
