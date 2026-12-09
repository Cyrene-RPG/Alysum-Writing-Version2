// Studio organization only. Existing public completion remains a fallback.
export function isStudioComplete(book){
 const meta=book?.publish_meta||{};
 return typeof meta.studioComplete==="boolean"?meta.studioComplete:Boolean(meta.complete||meta.epubEdition);
}
export function isRecoveryBook(book){
 return / — recovery (?:from this tab|from online)$/i.test(String(book?.title||""));
}
export const BACK_BURNER_AGE=30*24*60*60*1000;
export function lastWorkedAt(book){
 const stamp=value=>{const n=Number(value);return Number.isFinite(n)&&n>0?n:Date.parse(value)||0;};
 return Math.max(stamp(book?.updated),stamp(book?.created),stamp(book?.updated_at),stamp(book?.created_at));
}
export function splitStudioGroups(groups,now=Date.now()){
 const out={ongoing:[],backBurner:[],completed:[],recovery:[]};
 for(const group of groups){const recent=Math.max(lastWorkedAt(group.book),...(group.drafts||[]).map(lastWorkedAt));out[isRecoveryBook(group.book)?"recovery":isStudioComplete(group.book)?"completed":recent&&now-recent>=BACK_BURNER_AGE?"backBurner":"ongoing"].push(group);}
 return out;
}
export function studioCompletionPatch(book){
 return {...(book?.publish_meta||{}),studioComplete:!isStudioComplete(book)};
}
