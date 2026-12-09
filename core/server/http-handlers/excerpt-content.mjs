import {aiCrawlerResponse} from './ai-protection.mjs';
import {normalizeExcerpt} from '../../publishing/excerpts.js';
const headers={'Cache-Control':'private, no-store','CDN-Cache-Control':'no-store','Referrer-Policy':'no-referrer','X-Robots-Tag':'noindex, nofollow, noarchive, nosnippet','X-Content-Type-Options':'nosniff'};
const reply=(data,status=200,extra={})=>Response.json(data,{status,headers:{...headers,...extra}});
export async function handleExcerptContent(request,env,{ip,fetcher=fetch,hash}={}){
 const blocked=aiCrawlerResponse(request);if(blocked)return blocked;
 if(request.method!=='POST')return reply({error:'Method not allowed.'},405,{Allow:'POST'});
 if(request.headers.get('Origin')!==new URL(request.url).origin)return reply({error:'Same-origin reading required.'},403);
 if(!/^application\/json(?:;|$)/i.test(request.headers.get('Content-Type')||''))return reply({error:'Invalid request.'},400);
 let data;
 try{
  const reader=request.body.getReader();let size=0;const decoder=new TextDecoder();let raw='';
  while(true){const part=await reader.read();if(part.done)break;size+=part.value.length;if(size>1024){await reader.cancel();return reply({error:'Invalid request.'},400);}raw+=decoder.decode(part.value,{stream:true});}
  data=JSON.parse(raw+decoder.decode());
 }catch{return reply({error:'Invalid request.'},400);}
 if(!/^[a-f0-9]{48}$/.test(data?.token||'')||data?.acknowledged!==true)return reply({error:'Invalid link or acknowledgment.'},400);
 const key=env.SUPABASE_SERVICE_ROLE_KEY,base=env.SUPABASE_URL||'https://jrfxgpkpbacajhcwimgz.supabase.co';
 if(!key||!ip||!/^https:\/\/[a-z0-9-]+\.supabase\.co$/.test(base))return reply({error:'Reading temporarily unavailable.'},503);
 async function rpc(name,body){const res=await fetcher(base+'/rest/v1/rpc/'+name,{method:'POST',headers:{apikey:key,Authorization:'Bearer '+key,'Content-Type':'application/json'},body:JSON.stringify(body),signal:AbortSignal.timeout(10000)});if(!res.ok){const error=await res.json().catch(()=>({}));throw Object.assign(Error('upstream'),{code:error.code});}return res.json();}
 try{
  const address=hash?await hash(ip):Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(key+'\nexcerpt\n'+ip)))).map(n=>n.toString(16).padStart(2,'0')).join('');
  const allowed=await rpc('allow_library_read_request',{p_key:address});
  if(allowed===false)return reply({error:'Too many reading requests. Try again in a minute.'},429,{'Retry-After':'60'});
  if(allowed!==true)throw Error('limiter');
  let reader=null;
  const auth=request.headers.get('Authorization')||'';
  if(/^Bearer \S+$/.test(auth)){
   const user=await fetcher(base+'/auth/v1/user',{headers:{apikey:key,Authorization:auth},signal:AbortSignal.timeout(10000)});
   if(!user.ok)return reply({error:'Sign in again to read this section.'},401);
   reader=(await user.json()).id||null;
  }
  let section;
  try{section=await rpc('secure_wip_excerpt',{p_token:data.token,p_reader:reader});}
  catch(error){
   // Compatibility only before migration. After migration old RPC returns null.
   if(error.code!=='PGRST202'&&error.code!=='42883')throw error;
   section=await rpc('get_wip_excerpt',{p_token:data.token});
  }
  if(section?.requiresAccount)return reply({error:'Sign in using the verified email invited by the author.',requiresAccount:true},403);
  return section&&!section.revoked_at?reply({section:normalizeExcerpt(section)}):reply({error:'Section unavailable.'},404);
 }catch{return reply({error:'Reading temporarily unavailable.'},503);}
}
