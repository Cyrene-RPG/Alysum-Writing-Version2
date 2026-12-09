// Studio organization only. Existing public completion remains a fallback.
export function isStudioComplete(book){
 const meta=book?.publish_meta||{};
 return typeof meta.studioComplete==="boolean"?meta.studioComplete:Boolean(meta.complete||meta.epubEdition);
}
export function isRecoveryBook(book){
 return / — recovery (?:from this tab|from online)$/i.test(String(book?.title||""));
}
export function splitStudioGroups(groups){
 const out={ongoing:[],completed:[],recovery:[]};
 for(const group of groups)out[isRecoveryBook(group.book)?"recovery":isStudioComplete(group.book)?"completed":"ongoing"].push(group);
 return out;
}
export function studioCompletionPatch(book){
 return {...(book?.publish_meta||{}),studioComplete:!isStudioComplete(book)};
}
