// Local, synchronous defense in depth. Not authentication: UA strings can be spoofed.
// Keep in sync with robots.txt. Google-Extended is a policy token, not a distinct crawler.
export const AI_AGENTS = ["GPTBot","ChatGPT-User","OAI-SearchBot","ClaudeBot","Claude-SearchBot","Claude-User","anthropic-ai","Claude-Web","PerplexityBot","Perplexity-User","Bytespider","CCBot","cohere-ai","Diffbot","Meta-ExternalAgent","Meta-ExternalFetcher","Google-Extended","Amazonbot","Applebot-Extended","YouBot","ImagesiftBot","omgili","omgilibot","Webzio-Extended","Ai2Bot","Timpibot","VelenPublicWebCrawler","IAB-Tech-Lab","MistralAI-User","DuckAssistBot","PetalBot","GrokBot","xAI-Grok","cohere-training-data-crawler"];
const aiPattern = new RegExp('(?:^|[^a-z0-9])(?:'+AI_AGENTS.join('|')+')(?:$|[^a-z0-9])','i');
export function isKnownAiAgent(userAgent=''){return aiPattern.test(String(userAgent));}
export function aiCrawlerResponse(request){
 const path=new URL(request.url).pathname.toLowerCase();
 if(path==='/robots.txt'||path==='/applications/main-site/public/robots.txt')return null;
 if(!isKnownAiAgent(request.headers.get('user-agent')||''))return null;
 return new Response('Automated AI access is not permitted.',{status:403,headers:{'Content-Type':'text/plain; charset=utf-8','Cache-Control':'private, no-store','X-Robots-Tag':'noindex, nofollow, noarchive, nosnippet','Vary':'User-Agent'}});
}
export function privateContentPath(path){
 return /^\/(?:studio|editor|settings|publish|beta-read[^/]*|shared-section|book-invite|story-bible|screenplay-studio|audiobook-studio|inbox)(?:[/.]|$)/i.test(path)
 || /^\/applications\/(?:editor|studio|excerpts)\/pages\//i.test(path)
 || /^\/api\//i.test(path);
}
export async function enforceAiPolicy(context,next){
 const blocked=aiCrawlerResponse(context.request);
 if(blocked)return blocked;
 const response=await next(context);
 if(!privateContentPath(new URL(context.request.url).pathname))return response;
 // Preserve bodies and existing authentication/cache headers; add indexing restrictions.
 const headers=new Headers(response.headers);
 headers.set('X-Robots-Tag','noindex, nofollow, noarchive, nosnippet');
 return new Response(response.body,{status:response.status,statusText:response.statusText,headers});
}
