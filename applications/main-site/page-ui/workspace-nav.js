import { mountCommunityBanner } from "/applications/main-site/page-ui/community-banner.js?v=1";
import { supabase as notificationSupabase } from "/core/authentication/client.js";
import { createNotificationService } from "/core/notifications/service.js";
import { mountNotificationBell } from "/site-appearance/js-runtime/notification-bell.js";
import { wireLogoutButtons } from "@alysum/authentication/logout.js";
import { openRoadmap } from "@alysum/authentication/open-roadmap.js";
import { initWelcomePfpMenu } from "/js/welcome-bar.js";
import { initAppearanceLoadoutMenu } from "@alysum/site-appearance/js-runtime/appearance-loadout-menu.js?v=8";
import { applyModeChrome } from "/js/mode-chrome.js";

function navHref(page) {
    return page;
}

function activeClass(key, current) {
    return key === current ? ' class="is-active"' : "";
}

function detectActivePage() {
    const file = (window.location.pathname || "").replace(/\\/g, "/").split("/").pop() || "index";
    const key = file.replace(/\.html$/i, "") || "index";
    if (key === "overview") return "overview";
    if (key === "settings") return "settings";
    if (key === "studio") return "studio";
    if (key === "leaderboard") return "leaderboard";
    if (key === "editor") return "editor";
    if (key === "word-wars-lobby" || key === "word-wars") return "word-wars";
    if (key === "art-marketplace") return "art-gallery";
    if (key === "library") return "library";
    if (key === "resources") return "resources";
    if (key === "updates") return "updates";
    if (key === "index" || key === "") return "index";
    if (key === "login") return "login";
    return "";
}

function renderNavHtml(active) {
    return `
        <header class="wd-welcome-bar ui-bar" aria-label="Welcome">
            <div class="wd-welcome-inner">
                <div class="wd-pfp-menu" id="welcomePfpMenu">
                    <button type="button" class="wd-pfp-btn" id="welcomePfpBtn" aria-haspopup="menu" aria-expanded="false" aria-controls="welcomePfpDropdown" aria-label="Account menu">
                        <span class="wd-pfp" id="welcomePfp">
                            <img id="welcomePfpImg" alt="" hidden />
                            <span class="wd-pfp-initial" id="welcomePfpInitial" aria-hidden="true"></span>
                        </span>
                    </button>
                    <div class="wd-pfp-dropdown" id="welcomePfpDropdown" role="menu" hidden>
                        <a role="menuitem" href="/library" data-close-pfp-menu>Home</a>
                        <a role="menuitem" href="/overview" data-close-pfp-menu>Profile</a>
                        <a role="menuitem" href="/settings" data-close-pfp-menu>Settings</a>
                        <a role="menuitem" href="/login?separateAccount=1" target="_blank" rel="noopener noreferrer" data-close-pfp-menu>Open another account ↗</a>
                        <button type="button" role="menuitem" class="settings-nav-logout" data-logout-btn data-close-pfp-menu>Log out</button>
                    </div>
                </div>
                <div class="wd-welcome-copy">
                    <h1 class="wd-welcome-title" id="welcomeTitle">Welcome back.</h1>
                    <p class="wd-welcome-sub" id="welcomeSubtitle"></p>
                </div>
            </div>
        </header>
        <nav class="wd-nav-wrap ui-bar" aria-label="Workspace">
                <div class="wd-nav">
                <a href="${navHref("/studio")}"${activeClass("studio", active)}>Studio</a>
                <a href="${navHref("/word-wars-lobby")}"${activeClass("word-wars", active)}>Word Wars</a>
                <a href="/leaderboard"${activeClass("leaderboard", active)}>Leaderboards</a>
                <a href="${navHref("/library")}"${activeClass("library", active)}>Library</a>
                <a href="/art-marketplace"${activeClass("art-gallery", active)}>Art Gallery</a>
                <a href="${navHref("/updates")}"${activeClass("updates", active)}>What’s New</a>
                <a href="/resources"${activeClass("resources", active)}>Resources</a>
            </div>
        </nav>
    `;
}

export function mountWorkspaceNav(options = {}) {
    const mountEl =
        typeof options.mount === "string"
            ? document.querySelector(options.mount)
            : options.mount || document.getElementById("alysum-workspace-nav");

    if (!mountEl) return initWorkspaceNav(options);

    const active = options.active || mountEl.dataset.active || detectActivePage();
    mountEl.insertAdjacentHTML("beforebegin", renderNavHtml(active));
    mountEl.remove();

    return initWorkspaceNav({ ...options, active });
}

export function initWorkspaceNav() {
    const navWrap = document.querySelector(".wd-nav-wrap");
    if (!navWrap) return null;
    const nav = navWrap.querySelector(".wd-nav");
    if (nav && !nav.querySelector('a[href="/worldbuilding"]')) { const a=document.createElement("a"); a.href="/worldbuilding"; a.textContent="World Building"; const studio=nav.querySelector('a[href="/studio"]'); if(studio) studio.after(a); else nav.append(a); if(location.pathname.replace(/\/$/,"")==="/worldbuilding"){a.classList.add("is-active");a.setAttribute("aria-current","page");} }
    if (nav && !nav.querySelector('a[href="/studio?view=book-designer"]')) { const a=document.createElement("a"); a.href="/studio?view=book-designer"; a.textContent="Book Designer"; const studio=nav.querySelector('a[href="/studio"]'); if(studio) studio.after(a); else nav.prepend(a); }
    if (nav && !nav.querySelector('a[href="/leaderboard"]')) { const a=document.createElement("a"); a.href="/leaderboard"; a.textContent="Leaderboards"; const wars=nav.querySelector('a[href="/word-wars-lobby"]'); if(wars) wars.after(a); else nav.append(a); }
    if (nav && !nav.querySelector('a[href="/art-marketplace"]')) { const a=document.createElement("a"); a.href="/art-marketplace"; a.textContent="Art Gallery"; nav.insertBefore(a,nav.querySelector('a[href="/updates"]')); }

    if(nav){let a=nav.querySelector('a[href="/resources"]');if(!a){a=document.createElement("a");a.href="/resources";a.textContent="Resources";nav.append(a);}if(location.pathname.replace(/\/$/,"")==="/resources"){a.classList.add("is-active");a.setAttribute("aria-current","page");}}
    wireLogoutButtons(document);
    initWelcomePfpMenu();
    initAppearanceLoadoutMenu({ openRoadmap });
    mountNotificationBell({ service: createNotificationService(notificationSupabase) });
    applyModeChrome({ writerNavId: navWrap.id || undefined });
    mountCommunityBanner();
    return navWrap;
}

function bootWorkspaceNav() {
    if (document.querySelector(".wd-nav-wrap")) {
        initWorkspaceNav();
        return;
    }
    const mountEl = document.getElementById("alysum-workspace-nav");
    if (mountEl) mountWorkspaceNav({ mount: mountEl });
}

if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", bootWorkspaceNav);
} else {
    bootWorkspaceNav();
}
