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
export function isBackBurner(book,drafts=[],now=Date.now()){
 if(isStudioComplete(book)||isRecoveryBook(book))return false;
 const meta=book?.publish_meta||{};
 if(meta.studioBackBurner===true)return true;
 const recent=Math.max(lastWorkedAt(book),...drafts.map(lastWorkedAt),Number(meta.studioResumedAt)||0);
 return recent>0&&now-recent>=BACK_BURNER_AGE;
}
export function backBurnerPatch(book,drafts=[],now=Date.now()){
 const parked=!isBackBurner(book,drafts,now);
 return {...(book?.publish_meta||{}),studioBackBurner:parked,studioResumedAt:parked?0:now};
}
export function splitStudioGroups(groups,now=Date.now()){
 const out={ongoing:[],backBurner:[],completed:[],recovery:[]};
 for(const group of groups)out[isRecoveryBook(group.book)?"recovery":isStudioComplete(group.book)?"completed":isBackBurner(group.book,group.drafts||[],now)?"backBurner":"ongoing"].push(group);
 return out;
}
export function studioCompletionPatch(book){
 return {...(book?.publish_meta||{}),studioComplete:!isStudioComplete(book),studioBackBurner:false,studioResumedAt:Date.now()};
}
