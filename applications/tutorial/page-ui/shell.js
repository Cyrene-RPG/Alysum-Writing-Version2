// Use Alysum's account behavior while keeping the written guide public.
const menu = document.getElementById("welcomePfpMenu");
const button = document.getElementById("welcomePfpBtn");
const dropdown = document.getElementById("welcomePfpDropdown");

function setMenuOpen(isOpen) {
    menu.classList.toggle("is-open", isOpen);
    button.setAttribute("aria-expanded", String(isOpen));
    dropdown.hidden = !isOpen;
}
button.addEventListener("click", () => setMenuOpen(dropdown.hidden));
document.addEventListener("click", event => { if (!menu.contains(event.target)) setMenuOpen(false); });
document.addEventListener("keydown", event => {
    if (event.key === "Escape" && !dropdown.hidden) { setMenuOpen(false); button.focus(); }
});
button.addEventListener("keydown", event => {
    if (event.key !== "ArrowDown") return;
    event.preventDefault(); setMenuOpen(true);
    dropdown.querySelector('[role="menuitem"]:not([hidden])')?.focus();
});
document.querySelectorAll("[data-close-pfp-menu]").forEach(item => item.addEventListener("click", () => setMenuOpen(false)));

function paintAvatar(profile) {
    const image = document.getElementById("welcomePfpImg");
    const initial = document.getElementById("welcomePfpInitial");
    initial.textContent = String(profile.name || "A").trim().charAt(0).toUpperCase() || "A";
    if (!profile.imageUrl) return;
    image.onload = () => { image.hidden = false; initial.hidden = true; };
    image.onerror = () => { image.hidden = true; initial.hidden = false; };
    image.src = profile.imageUrl;
}

async function loadAccountChrome() {
    const [{ supabase }, { resolveStudioSession }, profiles, { wireLogoutButtons }] = await Promise.all([
        import("/core/authentication/client.js"),
        import("/core/desktop/studio-session.js"),
        import("/core/account/workspace-profile.js"),
        import("/core/authentication/logout.js"),
    ]);
    const session = await resolveStudioSession(supabase);
    if (!session.user) return;
    document.querySelectorAll("[data-guest-menu]").forEach(item => { item.hidden = true; });
    document.querySelectorAll("[data-account-menu]").forEach(item => { item.hidden = false; });
    wireLogoutButtons(document);
    paintAvatar(profiles.peekWorkspaceProfile(session));
    paintAvatar(await profiles.loadWorkspaceProfile(supabase, session));
}
void loadAccountChrome().catch(() => { /* Account services must not block the guide. */ });
