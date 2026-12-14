import {supabase} from '/core/authentication/client.js';
import {requireStudioSession} from '/core/desktop/studio-session.js';
import {wireLogoutButtons} from '/core/authentication/logout.js';
import {loadWorkspaceProfile} from '/core/account/workspace-profile.js';
import {createMagicSystemStore} from '/core/worldbuilding/store.js';
import {mountWorkspace} from './workspace.js';

const menu=document.getElementById('welcomePfpMenu'), button=document.getElementById('welcomePfpBtn'), dropdown=document.getElementById('welcomePfpDropdown');
function setMenuOpen(open) {dropdown.hidden=!open; button.setAttribute('aria-expanded',String(open)); menu.classList.toggle('is-open',open);}
button.addEventListener('click',()=>setMenuOpen(dropdown.hidden));
document.addEventListener('click',event=>{if(!menu.contains(event.target))setMenuOpen(false);});
document.addEventListener('keydown',event=>{if(event.key==='Escape'&&!dropdown.hidden){setMenuOpen(false);button.focus();}});
button.addEventListener('keydown',event=>{if(event.key==='ArrowDown'){event.preventDefault();setMenuOpen(true);dropdown.querySelector('[role=menuitem]')?.focus();}});
wireLogoutButtons(document);

try {
    const session=await requireStudioSession(supabase,'/worldbuilding');
    if(session?.user) {
        let storage;
        try {storage=globalThis.localStorage;} catch {storage=null;}
        const store=createMagicSystemStore({userId:session.user.id,client:session.mode==='local'?null:supabase,storage});
        const workspace=mountWorkspace({store});
        supabase.auth.onAuthStateChange((event,next)=>{
            const isOfflineHint=event==='INITIAL_SESSION'&&!next?.user&&navigator.onLine===false;
            if(session.mode==='cloud'&&!isOfflineHint&&next?.user?.id!==session.user.id) {
                workspace.destroy();
                document.getElementById('library-status').textContent='Your account changed. Reload to open that account’s encyclopedia. Your device copies have been retained.';
                document.querySelector('.world-library').hidden=true;
            }
        });
        void loadWorkspaceProfile(supabase,session).then(profile=>{
            document.getElementById('welcomePfpInitial').textContent=String(profile.name||'A').charAt(0).toUpperCase();
            if(profile.imageUrl) {const image=document.getElementById('welcomePfpImg');image.onload=()=>{image.hidden=false;document.getElementById('welcomePfpInitial').hidden=true;};image.src=profile.imageUrl;}
        }).catch(()=>{});
    }
} catch(error) {document.getElementById('library-status').textContent='The encyclopedia could not open. '+error.message;}
