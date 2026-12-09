export async function fetchSharedExcerpt(token,fetcher=fetch,accessToken=''){
 if(!/^[a-f0-9]{48}$/.test(token))return null;
 const response=await fetcher('/api/excerpt-content',{method:'POST',credentials:'same-origin',cache:'no-store',headers:{'Content-Type':'application/json',...(accessToken?{Authorization:'Bearer '+accessToken}:{})},body:JSON.stringify({token,acknowledged:true}),signal:AbortSignal.timeout(25000)});
 if(response.status===404)return null;
 if(response.status===403||response.status===401){const info=await response.json().catch(()=>({}));throw Object.assign(Error(info.error||'Reading access unavailable.'),{requiresAccount:!!info.requiresAccount||response.status===401});}
 if(!response.ok)throw Error(response.status===429?'Too many reading requests. Try again in a minute.':'Reading temporarily unavailable.');
 return (await response.json()).section||null;
}
