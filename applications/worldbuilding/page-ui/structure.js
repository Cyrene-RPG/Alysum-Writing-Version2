import {MAGIC_SECTIONS} from '/core/worldbuilding/questions.js';

const names = [
    ['Define the system', 'Its beginnings, source, and practitioners.'],
    ['Understand the rules', 'Perception, casting, and the limits of possibility.'],
    ['Develop the practice', 'Costs, risks, learning, and traditions.'],
    ['Explore its power', 'Tools, spells, bodies, and minds.'],
    ['Shape the world', 'Distance, nature, communities, and livelihoods.'],
    ['Test the consequences', 'Law, belief, conflict, and story consistency.'],
];
export const TOPIC_GROUPS = names.map(([title,description],index)=>({
    title, description, number:index+1, sections:MAGIC_SECTIONS.slice(index*4,index*4+4),
}));
export const sectionForQuestion = id => MAGIC_SECTIONS.find(section=>section.questions.some(question=>question.id===id));
