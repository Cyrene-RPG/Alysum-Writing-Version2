import { supabase } from "@alysum/authentication/client.js";
import { requireStudioSession } from "@alysum/desktop/studio-session.js";
import { loadWorkspaceProfile } from "@alysum/account/workspace-profile.js";
import { createBetaReadApi } from "/applications/editor/page-ui/beta-read-api.js?v=access1";
import { initWorkspaceShell } from "./shell.js";

const WELCOME = { lead: "Writing ", accent: "Studio", subtitle: "Open a book and keep writing." };
const DOCUMENT_PATH = "/beta-read-document";
const REVIEW_LABEL = { pending: "Pending review", accepted: "Accepted", rejected: "Rejected" };
const REVIEW_ACTIONS = {
    pending: [["accepted", "Accept suggestion"], ["rejected", "Reject suggestion"]],
    accepted: [["pending", "Reopen suggestion"]],
    rejected: [["pending", "Reopen suggestion"]],
};

function el(tag, text) {
    const node = document.createElement(tag);
    if (text) node.textContent = text;
    return node;
}

function authorName(read) {
    return read.authorUsername || read.author_username || "Unknown author";
}

function showMessage(root, text) {
    root.replaceChildren();
    const message = el("p", text);
    message.className = "beta-reads-empty";
    message.setAttribute("role", "status");
    root.append(message);
}

function paintFeedback(section, chapters, read, api, reload) {
    section.replaceChildren();
    let hasItems = false;
    for (const chapter of chapters) {
        const threads = chapter.threads || [];
        const suggestions = chapter.suggestions || [];
        if (!threads.length && !suggestions.length) continue;
        hasItems = true;
        section.append(el("h3", chapter.title));
        for (const suggestion of suggestions) {
            const quote = el("blockquote", suggestion.quote);
            quote.className = "beta-reads-suggestion";
            section.append(quote);
            const comparison = el("p");
            comparison.className = "beta-reads-diff";
            comparison.append(
                el("del", suggestion.quote),
                document.createTextNode(" → "),
                el("ins", suggestion.replacement || "∅ (delete selection)")
            );
            section.append(comparison);
            if (suggestion.note) section.append(el("p", suggestion.authorLabel + ": " + suggestion.note));
            const state = el("p", (REVIEW_LABEL[suggestion.status] || suggestion.status) + " · Does not modify manuscript");
            state.className = "beta-reads-review-state";
            section.append(state);
            for (const [status, label] of REVIEW_ACTIONS[suggestion.status] || REVIEW_ACTIONS.pending) {
                const button = el("button", label);
                button.addEventListener("click", async () => {
                    button.disabled = true;
                    try {
                        await api.reviewSuggestion(read.id, suggestion.id, status);
                        await reload();
                    } catch (error) {
                        button.disabled = false;
                        alert(error.message);
                    }
                });
                section.append(button);
            }
        }
        for (const thread of threads) {
            section.append(el("blockquote", thread.quote));
            for (const comment of thread.comments) section.append(el("p", comment.authorLabel + ": " + comment.body));
            const toggle = el("button", thread.resolvedAt ? "Reopen" : "Resolve");
            toggle.addEventListener("click", async () => {
                toggle.disabled = true;
                try {
                    await api.moderate(read.id, thread.id, thread.resolvedAt ? "reopen" : "resolve");
                    await reload();
                } catch (error) {
                    toggle.disabled = false;
                    alert(error.message);
                }
            });
            section.append(toggle);
        }
    }
    if (!hasItems) section.append(el("p", "No comments or suggested edits yet."));
}

function mountAccessPanel(card,read,api){
    const panel=el("section");panel.dataset.accessPanel="yes";panel.className="beta-reads-access";
    const note=el("p");note.setAttribute("role","status");panel.append(note);
    card.append(panel);
    const dateLabel=value=>value?new Date(value).toLocaleString():"Never";
    async function load(){
        note.textContent="Loading access settings…";
        try{
            const info=await api.access(read.id);
            panel.replaceChildren(el("h3","Reader access"),note);
            const form=el("form");
            const expiryLabel=el("label","Expires (your local time, optional) ");
            const expiry=el("input");expiry.type="datetime-local";
            if(info.expiresAt){const d=new Date(info.expiresAt);expiry.value=new Date(d.getTime()-d.getTimezoneOffset()*60000).toISOString().slice(0,16);}
            expiryLabel.append(expiry);
            const emailLabel=el("label","Require this verified email (optional) ");
            const email=el("input");email.type="email";email.maxLength=254;email.value=info.invitedEmail||"";emailLabel.append(email);
            const save=el("button","Save access settings");save.type="submit";
            form.append(expiryLabel,emailLabel,save);
            form.addEventListener("submit",async event=>{
                event.preventDefault();save.disabled=true;
                try{await api.setAccess(read.id,expiry.value?new Date(expiry.value).toISOString():null,email.value);await load();note.textContent="Access settings saved.";}
                catch(error){note.textContent=error.message;}finally{save.disabled=false;}
            });
            panel.append(form,el("p","A blank email permits anyone with the link. Revoking a signed-in reader blocks that account; anonymous guests can return with a new identity. Rotate the link to invalidate old invitations."));
            const rotate=el("button","Replace reading link");rotate.type="button";
            rotate.addEventListener("click",async()=>{
                if(!confirm("Invalidate the current link and generate a new one? Existing feedback stays intact."))return;
                rotate.disabled=true;
                try{
                    const {url}=await api.rotateLink(read.id);
                    const box=el("input");box.type="url";box.readOnly=true;box.value=url;box.setAttribute("aria-label","New reading link");
                    const copy=el("button","Copy new link");copy.type="button";copy.addEventListener("click",async()=>{try{await navigator.clipboard.writeText(url);note.textContent="New link copied.";}catch{box.select();}});
                    rotate.after(box,copy);note.textContent="Old link is now invalid. Copy the new link.";
                }catch(error){note.textContent=error.message;}finally{rotate.disabled=false;}
            });
            panel.append(rotate,el("h3","Readers"));
            const names=new Map();
            for(const guest of info.guests||[]){
                const name=guest.authenticated_username||"Guest "+guest.guest_number;names.set(guest.id,name);
                const row=el("div");row.append(el("p",name+" · "+(guest.signedIn?"Signed in":"Guest")+" · "+(guest.revoked_at?"Revoked":"Allowed")),el("p","Joined: "+dateLabel(guest.acknowledged_at)+" · Last opened: "+dateLabel(guest.last_access_at)));
                const toggle=el("button",guest.revoked_at?"Restore access":"Revoke access");toggle.type="button";
                toggle.addEventListener("click",async()=>{
                    if(!guest.revoked_at&&!confirm("Revoke this reader's access? Their feedback will be preserved."))return;
                    toggle.disabled=true;
                    try{await (guest.revoked_at?api.restoreReader(read.id,guest.id):api.revokeReader(read.id,guest.id));await load();}
                    catch(error){note.textContent=error.message;toggle.disabled=false;}
                });row.append(toggle);panel.append(row);
            }
            if(!info.guests?.length)panel.append(el("p","No readers have joined."));
            const history=el("details");history.append(el("summary","Recent access history (up to 200 openings)"));
            for(const event of info.events||[])history.append(el("p",(names.get(event.guest_id)||"Reader")+" · "+dateLabel(event.accessed_at)));
            if(!info.events?.length)history.append(el("p","No recorded openings yet."));
            panel.append(history);note.textContent="";
        }catch(error){note.textContent=error.message;}
    }
    void load();
}
function paintRead(root, read, api, refreshList) {
    const card = el("article");
    card.className = "beta-reads-card";
    const badge = el("span", read.status === "closed" ? "Archived" : "Beta Read");
    badge.className = "studio-coeditor-badge";
    const title = el("h2", read.title || "Untitled book");
    const status = el("p", read.status === "closed" ? "Link closed · Feedback preserved" : "Active · Private feedback copy");
    status.className = "studio-book-meta";
    const by = el("p", "By " + authorName(read));
    by.className = "studio-book-meta";
    card.append(badge, title, by, status);

    const actions = el("div");
    actions.className = "beta-reads-actions";

    const open = el("a", "Open document");
    open.href = DOCUMENT_PATH + "?id=" + encodeURIComponent(read.id);

    const review = el("button", "Review feedback");
    review.addEventListener("click", async () => {
        const existing = card.querySelector("[data-feedback]");
        if (existing) {
            existing.remove();
            review.textContent = "Review feedback";
            return;
        }
        review.disabled = true;
        try {
            const { chapters } = await api.threads(read.id);
            const section = el("section");
            section.dataset.feedback = "yes";
            const reload = async () => {
                const next = await api.threads(read.id);
                paintFeedback(section, next.chapters || [], read, api, reload);
            };
            paintFeedback(section, chapters || [], read, api, reload);
            card.append(section);
            review.textContent = "Hide feedback";
        } catch (error) {
            const message = el("p", error.message);
            message.setAttribute("role", "alert");
            card.append(message);
        } finally {
            review.disabled = false;
        }
    });

    const access=el("button","Manage access");access.type="button";
    access.addEventListener("click",()=>{const existing=card.querySelector("[data-access-panel]");if(existing){existing.remove();return;}mountAccessPanel(card,read,api);});
    actions.append(open, review, access);

    if (read.status === "active") {
        const close = el("button", "Close and archive");
        close.addEventListener("click", async () => {
            if (!confirm("Close this link? Feedback will be preserved.")) return;
            close.disabled = true;
            try {
                await api.close(read.id);
                await refreshList();
            } catch (error) {
                alert(error.message);
                close.disabled = false;
            }
        });
        actions.append(close);
    }

    const remove = el("button", "Delete permanently");
    remove.className = "beta-reads-delete";
    remove.title = "Delete this beta copy and its feedback permanently";
    remove.addEventListener("click", async () => {
        const confirmed = prompt("Permanently delete this beta copy and all its feedback? This cannot be undone.\n\nType the exact title to confirm:\n" + (read.title || ""));
        if (confirmed === null) return;
        if (confirmed !== read.title) {
            alert("Title did not match. Nothing was deleted.");
            return;
        }
        remove.disabled = true;
        try {
            await api.delete(read.id, confirmed);
            await refreshList();
        } catch (error) {
            alert(error.message);
            remove.disabled = false;
        }
    });
    actions.append(remove);
    card.append(actions);
    root.append(card);
}

async function refresh(root, api) {
    root.textContent = "Loading your beta reads…";
    try {
        const { reads } = await api.list();
        root.replaceChildren();
        if (!reads.length) {
            showMessage(root, "No beta reads yet. Create one from the editor's Share → Beta Read tab.");
            return;
        }
        for (const read of reads) paintRead(root, read, api, () => refresh(root, api));
    } catch (error) {
        showMessage(root, error.message);
    }
}

function showLocalGuest(root) {
    root.replaceChildren();
    const message = el("p");
    message.className = "beta-reads-empty";
    message.append("Beta Reads are cloud copies. Sign in to an Alysum account to manage them. ");
    const link = el("a", "Sign in");
    link.href = "/login?next=" + encodeURIComponent("/beta-reads");
    message.append(link);
    root.append(message);
}

async function boot() {
    const root = document.getElementById("beta-reads-list");
    if (location.pathname !== "/beta-reads") {
        history.replaceState({}, "", "/beta-reads" + location.search + location.hash);
    }
    initWorkspaceShell(WELCOME);
    const session = await requireStudioSession(supabase, "/beta-reads" + location.search);
    if (!session) return;
    void loadWorkspaceProfile(supabase, session).then((profile) => {
        initWorkspaceShell({ ...WELCOME, name: profile.name, imageUrl: profile.imageUrl });
    }).catch(() => {});
    if (session.mode !== "cloud") {
        showLocalGuest(root);
        return;
    }
    await refresh(root, createBetaReadApi(supabase));
}

boot().catch((error) => {
    const root = document.getElementById("beta-reads-list");
    if (root) showMessage(root, error.message);
});
