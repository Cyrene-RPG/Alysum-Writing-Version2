import { aiCrawlerResponse } from './ai-protection.mjs';

const BASE_URL='https://jrfxgpkpbacajhcwimgz.supabase.co';
const headers={'Cache-Control':'private, no-store','CDN-Cache-Control':'no-store','X-Robots-Tag':'noindex, nofollow, noarchive, nosnippet','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer'};
const reply=(data,status=200,extra={})=>Response.json(data,{status,headers:{...headers,...extra}});
const validBookId=id=>/^[a-zA-Z0-9_-]{1,160}$/.test(id||'');
const record=value=>value&&typeof value==='object'&&!Array.isArray(value);
// Keep the reader's existing metadata shape while returning only known public fields.
const publicFields='id bookId title author summary purchaseUrl notesBefore notes_before notesAfter notes_after genre genres rating warnings warningMeta tags coverUrl cover_url coverCrop cover_crop coverMini cover_mini coverWide cover_wide coverWideEnabled cover_wide_enabled pageLook page_look pageLookSaved page_look_saved pageLookCustom page_look_custom pageBgId page_bg_id pageBg page_bg textColor text_color textColorMain text_color_main textColorAccent text_color_accent siteAccent site_accent isPublished isAnonymous is_anonymous serializationStatus serialization_status publishedChapterIds published_chapter_ids plannedChapterCount planned_chapter_count chapterCount wordCount followers ratingScore rating_score updated publishedAt published_at createdAt type workType fandom fandoms relationships characters additionalTags archiveWarnings category categories mediaFormat media_format editionFormat'.split(' ');
export function publicReadingRow(row,id){
 if(!record(row)||String(row.id)!==id||!record(row.data))return null;
 const source=row.data;
 if(source.isPublished===false||source.isPublished==='false')return null;
 const data=Object.fromEntries(publicFields.filter(key=>Object.hasOwn(source,key)).map(key=>[key,source[key]]));
 const anonymous=source.isAnonymous===true||source.is_anonymous===true||source.isAnonymous==='true'||source.is_anonymous==='true';
 if(anonymous){data.isAnonymous=true;data.author='Anonymous';}
 const released=source.publishedChapterIds??source.published_chapter_ids;
 const allowed=Array.isArray(released)?new Set(released.map(String)):null;
 data.chapters=(Array.isArray(source.chapters)?source.chapters:[]).filter(record).filter(ch=>!allowed||allowed.has(String(ch.id))).map(ch=>{
  const locked=Boolean(ch.locked);
  return {id:ch.id,title:ch.title,wordCount:ch.wordCount??ch.word_count,locked,purchaseUrl:ch.purchaseUrl,content:locked?'':typeof ch.content==='string'?ch.content:''};
 });
 return {id,user_id:anonymous?null:row.user_id??null,data};
}
export async function handlePublicReading(request,env,{fetcher=fetch,ip,hash}={}){
 const blocked=aiCrawlerResponse(request);if(blocked)return blocked;
 if(request.method!=='GET')return reply({error:'Method not allowed.'},405,{Allow:'GET'});
 const url=new URL(request.url);
 if(request.headers.get('Origin')&&request.headers.get('Origin')!==url.origin)return reply({error:'Request came from another site.'},403);
 const id=url.searchParams.get('book');
 if(!validBookId(id))return reply({error:'Invalid book.'},400);
 // The Pages wrapper supplies only a Cloudflare-authenticated address. Never accept a query parameter or X-Forwarded-For.
 if(!ip||!env.SUPABASE_SERVICE_ROLE_KEY)return reply({error:'Reading gateway not configured.'},503);
 const base=env.SUPABASE_URL||BASE_URL;
 if(!/^https:\/\/[a-z0-9-]+\.supabase\.co$/.test(base))return reply({error:'Reading gateway not configured.'},503);
 const key=env.SUPABASE_SERVICE_ROLE_KEY;
 async function rpc(name,body){
  const response=await fetcher(base+'/rest/v1/rpc/'+name,{method:'POST',headers:{apikey:key,Authorization:'Bearer '+key,'Content-Type':'application/json'},body:JSON.stringify(body),signal:AbortSignal.timeout(10000)});
  if(!response.ok)throw Error('upstream');
  return response.json();
 }
 try{
  // A keyed digest avoids storing the raw address. No request logs or manuscript storage.
  const addressKey=hash?await hash(ip):Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(key+'\n'+ip)))).map(n=>n.toString(16).padStart(2,'0')).join('');
  const allowed=await rpc('allow_library_read_request',{p_key:addressKey});
  if(allowed===false)return reply({error:'Too many reading requests. Try again in a minute.'},429,{'Retry-After':'60'});
  if(allowed!==true)throw Error('invalid limiter response');
  // Use the existing moderation-aware publication RPC, not a service-role raw table query.
  const rows=await rpc('get_published_book',{p_book_id:id});
  if(!Array.isArray(rows)||rows.length>1)throw Error('invalid upstream');
  const row=publicReadingRow(rows[0],id);
  return row?reply({book:row}):reply({error:'Book unavailable.'},404);
 }catch{return reply({error:'Reading temporarily unavailable. Please try again.'},503);}
}
