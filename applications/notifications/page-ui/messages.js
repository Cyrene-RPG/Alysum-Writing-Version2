import {supabase} from "/core/authentication/client.js";
const q=new URLSearchParams(location.search), $=id=>document.getElementById(id);
if(q.get("view")==="messages") {
 $("notification-view").hidden=true;$("direct-messages").hidden=false;
 let me,peer=q.get("to")||"",rows=[],names=new Map(),busy=false;
 const valid=x=>/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(x);
 if(!valid(peer))peer="";
 const status=t=>$("dm-status").textContent=t;
 async function refresh(){
  const {data,error}=await supabase.from("alysum_direct_messages").select("id,sender_id,recipient_id,body,created_at").or("sender_id.eq."+me+",recipient_id.eq."+me).order("created_at",{ascending:false}).limit(500);
  if(error)throw error;rows=data||[];
  const ids=[...new Set([...rows.map(r=>r.sender_id===me?r.recipient_id:r.sender_id),...(peer?[peer]:[])])];
  if(ids.length){const {data:users}=await supabase.from("users").select("id,username,display_name").in("id",ids);for(const u of users||[])names.set(u.id,u.display_name||u.username||"Alysum user");}
  $("dm-threads").replaceChildren();
  for(const id of ids){const b=document.createElement("button");b.type="button";b.textContent=names.get(id)||"Alysum user";b.style.margin="8px";b.onclick=()=>{peer=id;paint();};$("dm-threads").append(b);}
  paint();status(ids.length?"":"No conversations yet.");
 }
 function paint(){ $("dm-chat").hidden=!peer||peer===me;if(!peer||peer===me)return;$("dm-peer").textContent=names.get(peer)||"Alysum user";$("dm-history").replaceChildren();for(const r of rows.filter(r=>r.sender_id===peer||r.recipient_id===peer).reverse()){const p=document.createElement("div");p.style.cssText="padding:12px;border:1px solid var(--border);border-radius:10px;white-space:pre-wrap";const label=document.createElement("strong");label.textContent=(r.sender_id===me?"You":names.get(peer)||"Alysum user")+" · "+new Date(r.created_at).toLocaleString();const body=document.createElement("p");body.textContent=r.body;p.append(label,body);$("dm-history").append(p);}}
 async function boot(){const {data}=await supabase.auth.getUser();me=data.user?.id;if(!me){const link=document.createElement("a");link.href="/login?next="+encodeURIComponent(location.pathname+location.search);link.textContent="Sign in to send messages";$("dm-status").replaceChildren(link);$("dm-refresh").hidden=true;return;}await refresh();}
 $("dm-refresh").onclick=()=>refresh().catch(e=>status(e.message||"Unable to load messages."));
 $("dm-form").onsubmit=async e=>{e.preventDefault();if(busy||!me||!valid(peer)||peer===me)return;const body=$("dm-body").value.trim();if(!body)return;busy=true;const button=e.currentTarget.querySelector("button");button.disabled=true;try{const {error}=await supabase.from("alysum_direct_messages").insert({sender_id:me,recipient_id:peer,body});if(error)throw error;$("dm-body").value="";await refresh();}catch(e){status(e.message||"Unable to send message.");}finally{busy=false;button.disabled=false;}};
 boot().catch(e=>status("Messaging unavailable: "+(e.message||"Could not load messages.")));
}
