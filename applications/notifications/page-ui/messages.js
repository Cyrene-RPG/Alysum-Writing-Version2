import {supabase} from "/core/authentication/client.js";
const q=new URLSearchParams(location.search), $=id=>document.getElementById(id);
if(q.get("view")==="messages") {
 $("notification-view").hidden=true;$("direct-messages").hidden=false;
 let me,peer=q.get("to")||"",rows=[],names=new Map(),busy=false;
 const valid=x=>/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(x);
 if(!valid(peer))peer="";
 const rpc=async(name,args={})=>{const {data,error}=await supabase.rpc(name,args);if(error)throw error;return data;};
 const status=t=>$("dm-status").textContent=t;
 async function refresh(){
  const {data,error}=await supabase.from("alysum_direct_messages").select("id,sender_id,recipient_id,body,created_at").or("sender_id.eq."+me+",recipient_id.eq."+me).order("created_at",{ascending:false}).limit(500);
  if(error)throw error;rows=data||[];
  const ids=[...new Set([...rows.map(r=>r.sender_id===me?r.recipient_id:r.sender_id),...(peer?[peer]:[])])];
  if(ids.length){const {data:users}=await supabase.from("users").select("id,username,display_name").in("id",ids);for(const u of users||[])names.set(u.id,u.display_name||u.username||"Alysum user");}
  $("dm-threads").replaceChildren();
  for(const id of ids){const b=document.createElement("button");b.type="button";b.textContent=names.get(id)||"Alysum user";b.style.margin="8px";b.onclick=()=>{peer=id;paint().catch(e=>status(e.message));};$("dm-threads").append(b);}
  await paint();status(ids.length?"":"No conversations yet.");
 }
 async function paint(){ $("dm-chat").hidden=!peer||peer===me;if(!peer||peer===me)return;$("dm-peer").textContent=names.get(peer)||"Alysum user";$("dm-history").replaceChildren();for(const r of rows.filter(r=>r.sender_id===peer||r.recipient_id===peer).reverse()){const p=document.createElement("div");p.style.cssText="padding:12px;border:1px solid var(--border);border-radius:10px;white-space:pre-wrap";const label=document.createElement("strong");label.textContent=(r.sender_id===me?"You":names.get(peer)||"Alysum user")+" · "+new Date(r.created_at).toLocaleString();const body=document.createElement("p");body.textContent=r.body;p.append(label,body);$("dm-history").append(p);}const current=peer;const st=await rpc("dm_state",{p_peer:current});if(peer!==current)return;for(const r of st.replies||[]){const p=document.createElement("p");p.textContent="Alysum Moderation · "+new Date(r.created_at).toLocaleString()+" — "+r.body;$("dm-history").append(p);}let tools=$("dm-safety");if(!tools){tools=document.createElement("div");tools.id="dm-safety";$("dm-form").before(tools);}tools.replaceChildren();for(const [label,fn] of [[st.blocked?"Unblock user":"Block user",async()=>{await rpc("dm_block",{p_peer:current,p_block:!st.blocked});await paint();}],["Report conversation",async()=>{const reason=prompt("Describe the concern (including suspected AI, theft or harassment). Reporting allows staff to join this conversation.");if(reason?.trim()){await rpc("dm_report",{p_peer:current,p_reason:reason.trim()});status("Report sent to moderation.");}}]]){const b=document.createElement("button");b.type="button";b.textContent=label;b.onclick=()=>fn().catch(e=>status(e.message));tools.append(b);} $("dm-form").hidden=st.blocked;if(!st.accepted&&!st.blocked){if(await agreement())await rpc("dm_accept");else $("dm-form").hidden=true;}}
 async function agreement(){
 const d=document.createElement("dialog");d.style.cssText="max-width:min(600px,90vw);max-height:85vh;overflow:auto;background:#19191c;color:#fff;border:1px solid #666;border-radius:14px;padding:24px";
 d.innerHTML='<h2>Artist communication agreement</h2><p>No harassment, threats, bullying, unwanted sexual advances, slurs, hate speech or discrimination. No theft, plagiarism, unauthorized tracing, redistribution or claiming others’ work. AI is prohibited in all capacities: no AI-generated or AI-assisted content, editing, enhancement, upscaling, training, requests or commissions. Disclosure does not make AI permissible. No scams, impersonation, spam, doxxing, payment fraud or bypassing blocks. Report suspected AI or theft to staff rather than harassing others. Authorized moderators and administrators can read all interactions and may join a conversation after a participant reports it. Violations may lead to restrictions, suspension or bans.</p><label><input type="checkbox"> I have read and agree</label><p><button disabled>Agree and continue</button> <button>Cancel</button></p>';
 document.body.append(d);const [yes,no]=d.querySelectorAll("button");d.querySelector("input").onchange=e=>yes.disabled=!e.target.checked;
 return new Promise(resolve=>{d.onclose=()=>{d.remove();resolve(d.returnValue==="yes");};yes.onclick=()=>d.close("yes");no.onclick=()=>d.close("no");d.showModal();});
 }
 async function boot(){const {data}=await supabase.auth.getUser();me=data.user?.id;if(!me){const link=document.createElement("a");link.href="/login?next="+encodeURIComponent(location.pathname+location.search);link.textContent="Sign in to send messages";$("dm-status").replaceChildren(link);$("dm-refresh").hidden=true;return;}await refresh();}
 $("dm-refresh").onclick=()=>refresh().catch(e=>status(e.message||"Unable to load messages."));
 $("dm-form").onsubmit=async e=>{e.preventDefault();if(busy||!me||!valid(peer)||peer===me)return;const body=$("dm-body").value.trim();if(!body)return;busy=true;const button=e.currentTarget.querySelector("button");button.disabled=true;try{const st=await rpc("dm_state",{p_peer:peer});if(!st.accepted){if(!await agreement())return;await rpc("dm_accept");}await rpc("dm_send",{p_peer:peer,p_body:body});$("dm-body").value="";await refresh();}catch(e){status(e.message||"Unable to send message.");}finally{busy=false;button.disabled=false;}};
 boot().catch(e=>status("Messaging unavailable: "+(e.message||"Could not load messages.")));
}
