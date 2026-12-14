import { MAGIC_SECTIONS, MAGIC_QUESTIONS } from './questions.js';
import { normalizeNotebook, packNotebook } from './notebook.js';

export const createId = () => globalThis.crypto.randomUUID();
export const DOCUMENT_KIND = 'alysum-magic-system';
export const MAX_DOCUMENT_BYTES = 1500000;
const isObject = value => value && typeof value === 'object' && !Array.isArray(value);

/** Validate without truncating a writer's answers or silently changing future versions. */
export function normalizeDocument(value = {}) {
    if (!isObject(value) || (value.kind != null && value.kind !== DOCUMENT_KIND)) throw Error('Choose an Alysum magic-system backup.');
    if (value.schemaVersion != null && value.schemaVersion !== 1) throw Error('This backup needs a newer version of Alysum. Keep the original file.');
    const readText = (key, limit) => {
        const text = value[key] ?? '';
        if (typeof text !== 'string' || text.length > limit) throw Error(`${key} exceeds the supported length. Your original text has not been replaced.`);
        return text;
    };
    const answers = {};
    if (value.answers != null && !isObject(value.answers)) throw Error('The answers in this backup are not valid.');
    for (const [id, answer] of Object.entries(value.answers || {})) {
        if (!/^[a-z][a-z0-9-]{0,99}$/.test(id) || !isObject(answer) || typeof answer.text !== 'string') throw Error('An answer in this backup is not valid.');
        if (answer.text.length > 100000) throw Error('One answer exceeds 100,000 characters. Export your work before splitting it.');
        // Preserve unknown question IDs so newer prompts survive an older client.
        answers[id] = {text: answer.text, revisit: answer.revisit === true, notApplicable: answer.notApplicable === true};
    }
    const document = {kind:DOCUMENT_KIND, schemaVersion:1, title:readText('title', 200), world:readText('world', 200),
        summary:readText('summary', 10000), ...normalizeNotebook(value),
        lastSectionId:MAGIC_SECTIONS.some(section => section.id === value.lastSectionId) ? value.lastSectionId : MAGIC_SECTIONS[0].id, answers};
    const section = MAGIC_SECTIONS.find(section => section.id === document.lastSectionId);
    document.lastQuestionId = section.questions.some(question => question.id === value.lastQuestionId)
        ? value.lastQuestionId : section.questions[0].id;
    if (new TextEncoder().encode(JSON.stringify(packNotebook(document))).length > MAX_DOCUMENT_BYTES) throw Error('This system exceeds the 1.5 MB save limit. Download a backup before moving notes into another system.');
    return document;
}

export const createDocument = () => normalizeDocument({title:'Untitled magic system'});
export const displayTitle = document => document.title.trim() || 'Untitled magic system';
export const isAnswered = answer => !!(answer?.text?.trim() || answer?.notApplicable);
export function getProgress(document, questions = MAGIC_QUESTIONS) {
    const completed = questions.filter(question => isAnswered(document.answers[question.id])).length;
    return {completed, total:questions.length, revisit:questions.filter(question => document.answers[question.id]?.revisit).length};
}
export function matchesQuestion(question, answer, search = '', filter = 'all') {
    if (filter === 'unanswered' && isAnswered(answer)) return false;
    if (filter === 'answered' && !isAnswered(answer)) return false;
    if (filter === 'revisit' && !answer?.revisit) return false;
    const term = search.trim().toLocaleLowerCase();
    return !term || [question.prompt, question.guidance, answer?.text || ''].some(text => text.toLocaleLowerCase().includes(term));
}
export function exportBackup(document) {
    // Also allow downloading an in-memory edit that exceeds a save limit.
    return JSON.stringify({format:'alysum-worldbuilding-backup', version:1, exportedAt:new Date().toISOString(), document}, null, 2);
}
export function importBackup(text) {
    let value;
    try { value = JSON.parse(text); } catch { throw Error('This file is not valid JSON. Your current system has not been replaced.'); }
    if (value?.format !== 'alysum-worldbuilding-backup' || value.version !== 1) throw Error('Choose an Alysum World Building Encyclopedia backup.');
    if (value.document?.kind !== DOCUMENT_KIND || value.document?.schemaVersion !== 1) throw Error('This backup does not contain a magic system.');
    return normalizeDocument(value.document);
}
export function exportMarkdown(document) {
    const doc = normalizeDocument(document);
    const lines = [`# ${displayTitle(doc)}`, '', `World / project: ${doc.world}`, '', doc.summary, ''];
    for (const section of MAGIC_SECTIONS) {
        lines.push(`## ${section.title}`, '');
        for (const question of section.questions) {
            const answer = doc.answers[question.id];
            lines.push(`### ${question.prompt}`, '', question.guidance, '', answer?.text || (answer?.notApplicable ? 'Not applicable.' : 'Unanswered.'), '');
            if (answer?.revisit) lines.push('Flagged to revisit.', '');
            if (answer?.notApplicable && answer.text) lines.push('Marked not applicable; existing answer retained.', '');
        }
    }
    lines.push('## Free notes', '');
    for (const page of doc.notePages) {
        lines.push(`### ${page.title.trim() || 'Untitled note'}`, '', ...(page.archived ? ['Archived note.', ''] : []), page.text, '');
    }
    return lines.join('\n');
}
