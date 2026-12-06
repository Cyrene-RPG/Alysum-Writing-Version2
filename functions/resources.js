import {resourcePath,resourceId} from "../applications/resources/resource-urls.js";
const api="https://jrfxgpkpbacajhcwimgz.supabase.co/rest/v1/resource_posts";
const key="sb_publishable_FnVMe0O37DKb87PCYdg6-g_DbI28pcE";
const origin="https://alysumwriting.com";
const esc=s=>String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const validUrl=s=>{try{const u=new URL(s);return u.protocol==="https:"?u.href:"";}catch{return "";}};
async function posts(id){
 const q=new URLSearchParams({select:id?"id,title,summary,category,tags,cover,body,body_format,publish_at,updated_at":"id,title,summary,category,publish_at",deleted_at:"is.null",status:"in.(published,scheduled)",publish_at:"lte."+new Date().toISOString(),order:"publish_at.desc"});
 if(id)q.set("id","eq."+id);
 const res=await fetch(api+"?"+q,{headers:{apikey:key}});if(!res.ok)throw Error("Resources unavailable");return res.json();
}
async function safeBody(p){
 if(p.body_format!=="html")return String(p.body||"").split(/\n\s*\n/).map(s=>"<p>"+esc(s).replace(/\n/g,"<br>")+"</p>").join("");
 const allowed=new Set("p div br h2 h3 h4 b strong i em u ul ol li blockquote a img".split(" "));
 const rw=new HTMLRewriter().on("*",{element(e){
  const tag=e.tagName;
  if(["script","style","iframe","object","svg","math","template","textarea","noscript","xmp","plaintext"].includes(tag)){e.remove();return;}
  if(!allowed.has(tag)){e.removeAndKeepContent();return;}
  const href=tag==="a"?validUrl(e.getAttribute("href")):"",src=tag==="img"?validUrl(e.getAttribute("src")):"",alt=e.getAttribute("alt")||"";
  for(const [name] of [...e.attributes])e.removeAttribute(name);
  if(href)e.setAttribute("href",href);
  if(tag==="img"){if(!src){e.remove();return;}e.setAttribute("src",src);e.setAttribute("alt",alt);}
 }}).onDocument({comments(c){c.remove();}});
 return rw.transform(new Response(String(p.body||""),{headers:{"content-type":"text/html"}})).text();
}
export async function onRequestGet(context){
 const {request,env}=context,u=new URL(request.url),legacy=u.searchParams.get("post"),id=resourceId(u.pathname)||legacy;
 if((id&&!/^[0-9a-f-]{36}$/i.test(id))||(!id&&u.pathname.replace(/\/$/,"")!=="/resources"))return new Response("Article not found",{status:404});
 try{
  const rows=await posts(id),p=id?rows[0]:null;
  if(id&&!p)return new Response("Article not found",{status:404,headers:{"X-Robots-Tag":"noindex"}});
  if(p&&(legacy||u.pathname!==resourcePath(p)))return Response.redirect(new URL(resourcePath(p),u.origin),301);
  const asset=await env.ASSETS.fetch(new Request(new URL("/applications/resources/pages/resources.html",u.origin)));
  if(!asset.ok)throw Error("Template unavailable");
  const canonical=origin+(p?resourcePath(p):"/resources"),title=p?p.title+" — Alysum Resources":"Resources — Alysum",description=p?p.summary||p.title:"Helpful writing guides and creative resources from Alysum.";
  const cover=p&&validUrl(p.cover),meta='<link rel="canonical" href="'+esc(canonical)+'"><meta property="og:title" content="'+esc(title)+'"><meta property="og:description" content="'+esc(description)+'"><meta property="og:url" content="'+esc(canonical)+'"><meta property="og:type" content="'+(p?"article":"website")+'"><meta name="twitter:card" content="'+(cover?"summary_large_image":"summary")+'">'+(cover?'<meta property="og:image" content="'+esc(cover)+'">':"");
  const schema=p?'<script type="application/ld+json">'+JSON.stringify({"@context":"https://schema.org","@type":"Article",headline:p.title,description,datePublished:p.publish_at,dateModified:p.updated_at,mainEntityOfPage:canonical,author:{"@type":"Organization",name:"Alysum"},publisher:{"@type":"Organization",name:"Alysum"},...(cover?{image:cover}:{})}).replace(/</g,"\\u003c")+'</script>':"";
  let rw=new HTMLRewriter().on("title",{element(e){e.setInnerContent(title);}}).on('meta[name="description"]',{element(e){e.setAttribute("content",description);}}).on("head",{element(e){e.append(meta+schema,{html:true});}});
  if(p){
   const body=await safeBody(p);
   const content='<header class="article-heading"><span>'+esc(p.category)+'</span><h1 id="article-title">'+esc(p.title)+'</h1><p>'+esc(p.summary)+'</p><time datetime="'+esc(p.publish_at)+'">'+esc(p.publish_at.slice(0,10))+'</time></header>'+(cover?'<img src="'+esc(cover)+'" alt="">':"")+'<div class="resource-body rich">'+body+'</div>';
   rw=rw.on("#resource-index",{element(e){e.setAttribute("hidden","");}}).on("#article",{element(e){e.removeAttribute("hidden");}}).on("#article-content",{element(e){e.setInnerContent(content,{html:true});}});
  }else rw=rw.on("#posts",{element(e){e.setInnerContent(rows.map(p=>'<article class="resource-card"><h3><a href="'+esc(resourcePath(p))+'">'+esc(p.title)+'</a></h3><p>'+esc(p.summary)+'</p></article>').join(""),{html:true});}});
  const response=rw.transform(asset);const headers=new Headers(response.headers);headers.set("Cache-Control","no-store");if(u.hostname!=="alysumwriting.com")headers.set("X-Robots-Tag","noindex");return new Response(response.body,{status:200,headers});
 }catch(e){console.error("resource SEO",e);return new Response("Resources temporarily unavailable",{status:503,headers:{"Retry-After":"60"}});}
}
