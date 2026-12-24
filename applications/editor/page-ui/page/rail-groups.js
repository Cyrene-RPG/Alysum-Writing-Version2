const GROUPS = [
    { id: "session", title: "Session", ids: ["focusMode", "writing-timer", "break-reminders"] },
    { id: "mode", title: "", ids: ["quillMode"] },
    { id: "atmosphere", title: "Atmosphere", ids: ["editorSound", "writer-background"] },
    { id: "references", title: "References", ids: ["open-story-bible", "compare-drafts", "writing-companion"] },
    { id: "tools", title: "Tools", ids: ["custom-dictionaries", "share-snippet"] },
];

const SOUND_FOLLOWERS = ["editorSoundControls", "editorSoundPanel"];

function headingId(groupId) {
    return `rail-${groupId}-title`;
}

function placeable(id) {
    const node = document.getElementById(id);
    if (!node) return null;
    if (id === "quillMode") return node.closest(".writer-mode-panel") || node;
    return node;
}

function ensureActionsHost(rail) {
    const mobile = document.getElementById("writerMobileActions");
    const parent = mobile || rail;
    if (!parent) return null;
    const copies = [...document.querySelectorAll("#editorActions")];
    let actions = copies.reduce((best, node) => (!best || node.childElementCount > best.childElementCount ? node : best), null);
    if (!actions) {
        actions = document.createElement("div");
        actions.id = "editorActions";
        actions.className = "snippet-editor-action";
        parent.prepend(actions);
        return actions;
    }
    for (const extra of copies) {
        if (extra === actions) continue;
        extra.remove();
    }
    if (actions.parentNode !== parent) parent.prepend(actions);
    return actions;
}

function ensureGroup(host, spec) {
    let group = host.querySelector(`[data-rail-group="${spec.id}"]`);
    if (!group) {
        group = document.createElement("section");
        group.className = "writer-rail-group";
        if (spec.id === "mode") group.classList.add("writer-rail-group--mode");
        group.dataset.railGroup = spec.id;
        host.append(group);
    }
    if (spec.title) {
        group.setAttribute("aria-labelledby", headingId(spec.id));
        let heading = group.querySelector(".writer-rail-heading");
        if (!heading) {
            heading = document.createElement("h3");
            heading.className = "writer-rail-heading";
            heading.id = headingId(spec.id);
            heading.textContent = spec.title;
            group.prepend(heading);
        } else {
            heading.id = headingId(spec.id);
            heading.textContent = spec.title;
        }
    }
    return group;
}

function appendSoundFollowers(group) {
    if (document.documentElement.classList.contains("is-typewriter")) return;
    for (const id of SOUND_FOLLOWERS) {
        const node = document.getElementById(id);
        if (node && !group.contains(node)) group.append(node);
    }
}

export function atmosphereGroup(root = document) {
    return root.querySelector('[data-rail-group="atmosphere"]');
}

function alreadyArranged(host) {
    const expected = GROUPS.map((spec) => spec.id).join();
    const found = [...host.querySelectorAll(":scope > [data-rail-group]")].map((el) => el.dataset.railGroup).join();
    if (found !== expected) return false;
    return GROUPS.every((spec) => {
        const group = host.querySelector(`[data-rail-group="${spec.id}"]`);
        return spec.ids.every((id) => {
            const node = placeable(id);
            return !node || group.contains(node);
        });
    });
}

export function arrangeRailGroups(rail = document.getElementById("writerRail")) {
    const host = ensureActionsHost(rail);
    if (!host) return;
    if (alreadyArranged(host)) return;
    for (const spec of GROUPS) {
        const group = ensureGroup(host, spec);
        for (const id of spec.ids) {
            const node = placeable(id);
            if (!node || group.contains(node)) continue;
            group.append(node);
            if (id === "editorSound") appendSoundFollowers(group);
        }
        const heading = group.querySelector(".writer-rail-heading");
        if (heading && group.firstElementChild !== heading) group.prepend(heading);
    }
    for (const spec of GROUPS) {
        const group = host.querySelector(`[data-rail-group="${spec.id}"]`);
        if (group) host.append(group);
    }
}

let watchedHost = null;

export function watchRailGroups(rail = document.getElementById("writerRail")) {
    arrangeRailGroups(rail);
    const host = document.getElementById("editorActions") || rail;
    if (!host || watchedHost === host) return;
    watchedHost = host;
    const observer = new MutationObserver(() => arrangeRailGroups(rail));
    observer.observe(host, { childList: true, subtree: true });
    queueMicrotask(() => arrangeRailGroups(rail));
    requestAnimationFrame(() => arrangeRailGroups(rail));
}
