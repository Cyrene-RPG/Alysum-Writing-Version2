import { mountKeyboardViewport } from "./keyboard-viewport.js";

const TREE_COLLAPSE_KEY = "alysum:editor:chapters-collapsed";
const RAIL_COLLAPSE_KEY = "alysum:editor:rail-collapsed";
const MATTER_COLLAPSE_KEY = "alysum:editor:matter-collapsed";
const TREE_TAB_KEY = "alysum:editor:sidebar-tab";

function storedTab() {
    try {
        return localStorage.getItem(TREE_TAB_KEY) === "book" ? "book" : "chapters";
    } catch {
        return "chapters";
    }
}

export function mountWriterChrome({
    shell,
    treeToggle,
    settingsCollapse,
    railToggle,
    tabChapters,
    tabBook,
    chaptersPane,
    bookPane,
    bookTree,
    settingsPane,
    settingsTopbar,
    writerTabs,
    bookFootSettings,
    tabSettings,
    settingsBackTop,
    tree,
    onBookViewChange,
    mobileTreeOpen,
    mobileRailOpen,
    backdrop,
}) {
    const mobileQuery = window.matchMedia("(max-width: 720px)");
    let treeDrawerOpen = false;
    let railDrawerOpen = false;
    let drawerOpener = null;

    // Older cached documents predate the Focus button. Upgrade that shell in place.
    let actionRow = document.getElementById("editorActionRow");
    const toolbar = document.getElementById("writerToolbar");
    if (!actionRow && toolbar) {
        actionRow = document.createElement("div");
        actionRow.id = "editorActionRow";
        actionRow.className = "writer-editor-actions";
        toolbar.before(actionRow);
        const existingActions = document.getElementById("editorActions");
        if (existingActions) actionRow.append(existingActions);
    }
    if (actionRow && !document.getElementById("focusMode")) {
        const focus = document.createElement("button");
        focus.type = "button";
        focus.id = "focusMode";
        focus.className = "quote-button quote-primary";
        focus.textContent = "Focus mode";
        focus.title = "Focus mode";
        actionRow.append(focus);
    }
    ensurePrimaryActions(actionRow);
    const soundBtn = document.getElementById("editorSound");
    const soundControls = document.getElementById("editorSoundControls");
    if (actionRow && soundBtn && soundBtn.parentElement !== actionRow) {
        actionRow.append(soundBtn);
    }
    if (actionRow && soundControls && !document.documentElement.classList.contains("is-typewriter")) {
        if (soundControls.parentElement !== actionRow) actionRow.append(soundControls);
    }
    function ensurePrimaryActions(row) {
        if (!row) return null;
        let primaryNode = document.getElementById("editorPrimaryActions");
        if (!primaryNode) {
            primaryNode = document.createElement("div");
            primaryNode.id = "editorPrimaryActions";
            primaryNode.className = "writer-editor-primary";
        }
        if (row.firstElementChild !== primaryNode) row.prepend(primaryNode);
        const focus = document.getElementById("focusMode");
        const sync = document.getElementById("forceEditorSync");
        if (focus) {
            focus.classList.add("quote-primary");
            if (focus.parentElement !== primaryNode) primaryNode.append(focus);
        }
        if (sync) {
            sync.classList.add("quote-primary");
            if (sync.parentElement !== primaryNode) primaryNode.append(sync);
        }
        return primaryNode;
    }
    const editorActions = document.getElementById("editorActions");
    const mobileActions = document.getElementById("writerMobileActions");
    const railTitle = document.querySelector("#writerRail .writer-rail-title");
    const desktopRailTitle = railTitle?.textContent;
    const actionsAnchor = editorActions ? document.createComment("Editor action row") : null;
    if (actionsAnchor) editorActions.before(actionsAnchor);
    function syncEditorActions() {
        const inDrawer = !document.documentElement.classList.contains("is-typewriter");
        if (editorActions && mobileActions && actionsAnchor?.parentNode) {
            if (inDrawer && editorActions.parentNode !== mobileActions) mobileActions.prepend(editorActions);
            else if (!inDrawer && editorActions.parentNode !== actionsAnchor.parentNode) actionsAnchor.after(editorActions);
        }
        if (railTitle) railTitle.textContent = !mobileQuery.matches && shell?.classList.contains("is-preview") ? desktopRailTitle : "Editor tools";
    }
    syncEditorActions();
    // Typewriter hides the sidebars; keep the existing action row available there.
    const actionObserver = new MutationObserver(syncEditorActions);
    actionObserver.observe(document.documentElement, { attributes: true, attributeFilter: ["class"] });
    mobileActions?.addEventListener("click", (event) => {
        if (mobileQuery.matches && event.target.closest("#open-story-bible, #compare-drafts, #share-snippet, #break-reminders, #writer-background, #writing-companion, #writing-timer")) setRailDrawerOpen(false);
    }, true);

    function syncBackdrop() {
        if (mobileActions) mobileActions.inert = mobileQuery.matches && !railDrawerOpen;
        if (!backdrop) return;
        backdrop.hidden = !(treeDrawerOpen || railDrawerOpen);
    }
    function setTreeDrawerOpen(open, opener) {
        if (!mobileQuery.matches && open) return;
        treeDrawerOpen = open;
        if (open) railDrawerOpen = false;
        shell?.classList.toggle("is-tree-drawer-open", treeDrawerOpen);
        shell?.classList.toggle("is-rail-drawer-open", railDrawerOpen);
        treeToggle?.setAttribute("aria-expanded", treeDrawerOpen ? "true" : "false");
        mobileTreeOpen?.setAttribute("aria-expanded", treeDrawerOpen ? "true" : "false");
        railToggle?.setAttribute("aria-expanded", railDrawerOpen ? "true" : "false");
        mobileRailOpen?.setAttribute("aria-expanded", railDrawerOpen ? "true" : "false");
        syncBackdrop();
        if (treeDrawerOpen) {
            drawerOpener = opener || mobileTreeOpen;
            treeToggle?.focus();
        } else if (!railDrawerOpen) {
            drawerOpener?.focus();
            drawerOpener = null;
        }
    }
    function setRailDrawerOpen(open, opener) {
        if (!mobileQuery.matches && open) return;
        railDrawerOpen = open;
        if (open) treeDrawerOpen = false;
        shell?.classList.toggle("is-rail-drawer-open", railDrawerOpen);
        shell?.classList.toggle("is-tree-drawer-open", treeDrawerOpen);
        railToggle?.setAttribute("aria-expanded", railDrawerOpen ? "true" : "false");
        mobileRailOpen?.setAttribute("aria-expanded", railDrawerOpen ? "true" : "false");
        treeToggle?.setAttribute("aria-expanded", treeDrawerOpen ? "true" : "false");
        mobileTreeOpen?.setAttribute("aria-expanded", treeDrawerOpen ? "true" : "false");
        syncBackdrop();
        if (railDrawerOpen) {
            drawerOpener = opener || mobileRailOpen;
            railToggle?.focus();
        } else if (!treeDrawerOpen) {
            drawerOpener?.focus();
            drawerOpener = null;
        }
    }
    function closeDrawers() {
        setTreeDrawerOpen(false);
        setRailDrawerOpen(false);
    }
    const pageEl = document.getElementById("pageEditor");
    if (pageEl && !pageEl.parentElement?.classList.contains("writer-page-scroll")) {
        const wrap = document.createElement("div");
        wrap.className = "writer-page-scroll";
        wrap.id = "writerPageScroll";
        pageEl.before(wrap);
        wrap.append(pageEl);
    }
    const keyboardViewport = mountKeyboardViewport({
        pageEl,
        isPhone: () => mobileQuery.matches,
        onOpen: closeDrawers,
    });
    mobileTreeOpen?.addEventListener("click", (event) => setTreeDrawerOpen(true, event.currentTarget));
    mobileRailOpen?.addEventListener("click", (event) => setRailDrawerOpen(true, event.currentTarget));
    backdrop?.addEventListener("click", (event) => {
        if (event.target === backdrop) closeDrawers();
    });
    window.addEventListener("keydown", (event) => {
        if (event.key !== "Escape") return;
        if (!mobileQuery.matches) return;
        if (!treeDrawerOpen && !railDrawerOpen) return;
        closeDrawers();
    });
    tree?.addEventListener("click", (event) => {
        if (!mobileQuery.matches) return;
        if (event.target.closest("[data-tree-open]")) setTreeDrawerOpen(false);
    });
    mobileQuery.addEventListener("change", (event) => {
        if (!event.matches) closeDrawers();
        else syncBackdrop();
        syncEditorActions();
        keyboardViewport.sync();
        setTreeCollapsed(treeCollapsed());
        setRailCollapsed(railCollapsed());
    });
    function treeCollapsed() {
        try {
            return localStorage.getItem(TREE_COLLAPSE_KEY) === "1";
        } catch {
            return false;
        }
    }
    function setTreeCollapsed(collapsed) {
        shell?.classList.toggle("is-tree-collapsed", collapsed && !mobileQuery.matches);
        [treeToggle, settingsCollapse].forEach((btn) => {
            if (!btn) return;
            btn.setAttribute("aria-expanded", collapsed ? "false" : "true");
            btn.title = collapsed ? "Show sidebar" : "Hide sidebar";
            btn.textContent = collapsed ? "›" : "‹";
        });
        try {
            localStorage.setItem(TREE_COLLAPSE_KEY, collapsed ? "1" : "0");
        } catch {
            /* ignore */
        }
    }
    setTreeCollapsed(treeCollapsed());
    function toggleTreeCollapsed() {
        if (mobileQuery.matches) {
            setTreeDrawerOpen(false);
            return;
        }
        setTreeCollapsed(!shell?.classList.contains("is-tree-collapsed"));
    }
    treeToggle?.addEventListener("click", toggleTreeCollapsed);
    settingsCollapse?.addEventListener("click", toggleTreeCollapsed);

    function railCollapsed() {
        try {
            return localStorage.getItem(RAIL_COLLAPSE_KEY) === "1";
        } catch {
            return false;
        }
    }
    function setRailCollapsed(collapsed) {
        shell?.classList.toggle("is-rail-collapsed", collapsed && !mobileQuery.matches);
        if (railToggle) {
            railToggle.setAttribute("aria-expanded", collapsed ? "false" : "true");
            railToggle.title = collapsed ? "Show sidebar" : "Hide sidebar";
            railToggle.textContent = collapsed ? "‹" : "›";
        }
        try {
            localStorage.setItem(RAIL_COLLAPSE_KEY, collapsed ? "1" : "0");
        } catch {
            /* ignore */
        }
    }
    setRailCollapsed(railCollapsed());
    railToggle?.addEventListener("click", () => {
        if (mobileQuery.matches) {
            setRailDrawerOpen(false);
            return;
        }
        setRailCollapsed(!shell?.classList.contains("is-rail-collapsed"));
    });
    function setPreviewMode(on) {
        shell?.classList.toggle("is-preview", Boolean(on));
        syncEditorActions();
        const rail = document.getElementById("writerRail");
        if (rail) rail.hidden = false;
    }
    setPreviewMode(false);

    function matterCollapsedMap() {
        try {
            const raw = JSON.parse(localStorage.getItem(MATTER_COLLAPSE_KEY) || "{}");
            return raw && typeof raw === "object" ? raw : {};
        } catch {
            return {};
        }
    }
    function setMatterCollapsed(section, collapsed) {
        if (!section?.dataset.matter) return;
        section.classList.toggle("is-collapsed", collapsed);
        const toggle = section.querySelector("[data-matter-toggle]");
        const chevron = section.querySelector(".writer-matter-chevron");
        if (toggle) toggle.setAttribute("aria-expanded", collapsed ? "false" : "true");
        if (chevron) chevron.textContent = collapsed ? "▸" : "▾";
        const next = matterCollapsedMap();
        next[section.dataset.matter] = collapsed;
        try {
            localStorage.setItem(MATTER_COLLAPSE_KEY, JSON.stringify(next));
        } catch {
            /* ignore */
        }
    }
    document.querySelectorAll(".writer-matter[data-matter]").forEach((section) => {
        const stored = matterCollapsedMap()[section.dataset.matter] === true;
        setMatterCollapsed(section, stored);
        section.querySelector("[data-matter-toggle]")?.addEventListener("click", () => {
            setMatterCollapsed(section, !section.classList.contains("is-collapsed"));
        });
    });
    function expandMatter(key) {
        const section = document.querySelector(`.writer-matter[data-matter="${key}"]`);
        if (section) setMatterCollapsed(section, false);
    }

    let bookView = "tree";

    function setBookView(view) {
        bookView = view === "settings" ? "settings" : "tree";
        const settings = bookView === "settings";
        shell?.classList.toggle("is-settings", settings);
        tree?.classList.toggle("is-settings", settings);
        if (bookTree) bookTree.classList.toggle("hidden", settings);
        settingsPane?.classList.toggle("hidden", !settings);
        settingsTopbar?.classList.toggle("hidden", !settings);
        writerTabs?.classList.toggle("hidden", settings);
        bookFootSettings?.classList.toggle("hidden", settings);
        if (settings) {
            chaptersPane.hidden = true;
            bookPane.hidden = false;
            tabChapters?.classList.remove("is-active");
            tabBook?.classList.add("is-active");
            tabChapters?.setAttribute("aria-selected", "false");
            tabBook?.setAttribute("aria-selected", "true");
        }
        onBookViewChange?.(bookView);
    }

    function setTab(tab) {
        if (bookView === "settings") setBookView("tree");
        const bookTab = tab === "book";
        chaptersPane.hidden = bookTab;
        bookPane.hidden = !bookTab;
        tabChapters?.classList.toggle("is-active", !bookTab);
        tabBook?.classList.toggle("is-active", bookTab);
        tabChapters?.setAttribute("aria-selected", bookTab ? "false" : "true");
        tabBook?.setAttribute("aria-selected", bookTab ? "true" : "false");
        try {
            localStorage.setItem(TREE_TAB_KEY, bookTab ? "book" : "chapters");
        } catch {
            /* ignore */
        }
    }
    setTab(storedTab());
    setBookView("tree");
    setTreeDrawerOpen(false);
    setRailDrawerOpen(false);
    tabChapters?.addEventListener("click", () => setTab("chapters"));
    tabBook?.addEventListener("click", () => setTab("book"));
    tabSettings?.addEventListener("click", () => setBookView("settings"));
    settingsBackTop?.addEventListener("click", () => setTab("book"));

    return { setTab, expandMatter, setBookView, getBookView: () => bookView, setPreviewMode, syncKeyboardViewport: keyboardViewport.sync };
}
