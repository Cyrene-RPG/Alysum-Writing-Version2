// Case-insensitive custom spellings. Preserve the writer's display spelling.
export const MAX_WORDS=5000;
export function normalizeWord(value){
 const word=String(value??'').trim().normalize('NFC').replace(/’/g,"'");
 return word.length<=100&&/^[\p{L}\p{M}]+(?:['-][\p{L}\p{M}]+)*$/u.test(word)&&/\p{L}/u.test(word)?word:null;
}
export const wordKey=value=>normalizeWord(value)?.toLowerCase()||'';
export function cleanWords(values){
 const unique=new Map();
 for(const value of Array.isArray(values)?values:[]){const word=normalizeWord(value);if(word&&!unique.has(wordKey(word)))unique.set(wordKey(word),word);if(unique.size>=MAX_WORDS)break;}
 return [...unique.values()].sort((a,b)=>a.localeCompare(b));
}
export function dictionaryKey(userId,bookId){
 return 'alysum:custom-dictionary:v1:'+encodeURIComponent(String(userId||'device'))+':'+(bookId==null?'personal':'book:'+encodeURIComponent(String(bookId)));
}
export function loadWords(storage,key){const value=storage.getItem(key);return value?cleanWords(JSON.parse(value)):[];}
export function saveWords(storage,key,words){const cleaned=cleanWords(words);storage.setItem(key,JSON.stringify(cleaned));return cleaned;}
export function scanSpelling(text,custom,checker,{limit=300}={}){
 const known=new Set(custom.map(wordKey));const misses=new Map();let truncated=false;
 for(const match of String(text||'').matchAll(/[\p{L}\p{M}]+(?:['’\-][\p{L}\p{M}]+)*/gu)){
  const word=normalizeWord(match[0]);if(!word)continue;const key=wordKey(word);
  if(known.has(key))continue;
  const existing=misses.get(key);if(existing){existing.count++;continue;}
  if(checker.check(word)|| (word.includes('-')&&word.split('-').every(part=>known.has(wordKey(part))||checker.check(part))))continue;
  if(misses.size>=limit){truncated=true;continue;}
  misses.set(key,{word,count:1});
 }
 return {words:[...misses.values()],truncated};
}
