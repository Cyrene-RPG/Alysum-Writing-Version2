import {aiCrawlerResponse} from '../../core/server/http-handlers/ai-protection.mjs';
export async function onRequest({request,params}){
 const blocked=aiCrawlerResponse(request);if(blocked)return blocked;
 const headers={'Cache-Control':'private, no-store','CDN-Cache-Control':'no-store','Referrer-Policy':'no-referrer','X-Robots-Tag':'noindex, nofollow, noarchive, nosnippet','X-Content-Type-Options':'nosniff'};
 if(!['GET','HEAD'].includes(request.method))return new Response(null,{status:405,headers:{...headers,Allow:'GET, HEAD'}});
 const token=String(params.token||'');
 if(!/^[a-f0-9]{64}$/i.test(token))return new Response('Not found',{status:404,headers});
 const destination='/applications/editor/pages/beta-read.html?token='+token;
 const html=`<!doctype html><html><head><meta charset="utf-8"><meta name="robots" content="noindex,nofollow,noarchive,nosnippet"><meta name="referrer" content="no-referrer"><title>Beta Read invitation — Alysum</title><meta property="og:title" content="Beta Read invitation — Alysum"><meta property="og:description" content="A privately shared reading invitation."><meta property="og:image" content="https://alysumwriting.com/Alysum-3.png"><meta http-equiv="refresh" content="0;url=${destination}"></head><body><a href="${destination}">Open invitation</a></body></html>`;
 return new Response(request.method==='HEAD'?null:html,{headers:{...headers,'Content-Type':'text/html; charset=utf-8'}});
}
