// Companion is deliberately outside the editable manuscript.
const STOP = new Set("a an the and or but if to of in on at for from with by as is was were are be been being it its he she they them his her their you your i me my we our that this these those not had has have do did so then than there here who what when where which would could should can will just".split(" "));
export function repeatedWord(text) {
    const words = text.toLowerCase().match(/[\p{L}]+(?:['’][\p{L}]+)*/gu) || [];
    const last = words.at(-1);
    if (!last || last.length < 4 || STOP.has(last)) return null;
    const recent = words.slice(-250);
    const count = recent.filter(word => word === last).length;
    return count >= 5 ? { word: last, count } : null;
}
export const IDLE_POSES = ["stretch", "groom", "yawn", "sit", "roll", "walk", "pounce", "scratch", "peek"];
const CAT = `<svg viewBox="0 0 120 80" aria-hidden="true"><g class="wc-tail"><path d="M89 53 Q119 63 112 37 Q108 27 100 35" fill="none" stroke="#575463" stroke-width="12" stroke-linecap="round"/></g><g class="wc-body"><ellipse cx="66" cy="54" rx="36" ry="21" fill="#575463"/><ellipse cx="67" cy="60" rx="26" ry="10" fill="#686574"/><g class="wc-head"><path d="M15 39 L14 15 L34 27 L50 14 L53 40" fill="#575463"/><path d="M19 22 L21 34 L30 29 M46 22 L39 29 L48 33" fill="#bd899c"/><ellipse cx="34" cy="44" rx="25" ry="20" fill="#575463"/><path d="M21 43 q5 5 10 0 M39 43 q5 5 10 0" fill="none" stroke="#e9dfd2" stroke-width="2.4" stroke-linecap="round"/><path d="M32 49 h6 l-3 3z" fill="#e1a4af"/></g><g class="wc-paw"><path d="M47 61 Q32 69 21 65" fill="none" stroke="#777483" stroke-width="10" stroke-linecap="round"/></g></g></svg>`;
export function mountWritingCompanion({ pageEl, userId }) {
    const button = document.getElementById("writing-companion");
    if (!button || !pageEl || document.getElementById("writingCompanionPet")) return;
    const key = "alysum:writing-companion:" + (userId || "local");
    const prefs = { enabled: true, idle: true, repeats: true, reduced: false };
    try { Object.assign(prefs, JSON.parse(localStorage.getItem(key) || "{}")); } catch {}
    const motion = matchMedia("(prefers-reduced-motion: reduce)");
    // A deliberate user choice can override the OS default; otherwise respect it.
    let motionOverride = prefs.motionOverride === true;
    const reduced = () => prefs.reduced || (motion.matches && !motionOverride);
    const pet = document.createElement("div");
    pet.id = "writingCompanionPet";
    pet.className = "wc-pet";
    pet.setAttribute("role", "button");
    pet.setAttribute("aria-label", "Wake writing companion");
    pet.tabIndex = 0;
    pet.title = "Tap for a little stretch";
    pet.innerHTML = CAT.replace('<g class="wc-head">', '<g class="wc-legs" fill="none" stroke="#575463" stroke-width="11" stroke-linecap="round"><path class="wc-leg-front" d="M48 51 L44 72 L32 72"/><path class="wc-leg-back" d="M86 52 L91 72 L102 72"/></g><g class="wc-head">').replace('<path d="M32 49 h6 l-3 3z"', '<g class="wc-open-eyes" fill="#e7c778"><ellipse cx="25" cy="42" rx="4" ry="5"/><ellipse cx="44" cy="42" rx="4" ry="5"/><path d="M25 39v6 M44 39v6" stroke="#302d37" stroke-width="1.6"/></g><path d="M32 49 h6 l-3 3z"').replace("</svg>", `<g class="wc-zzz" fill="#a69bb8" font-family="sans-serif" font-weight="bold"><text x="55" y="25" font-size="10">z</text><text x="66" y="16" font-size="13">Z</text></g><ellipse class="wc-yawn" cx="35" cy="52" rx="6" ry="8" fill="#302d37"/></svg>`);
    const notice = document.createElement("div");
    notice.className = "wc-notice";
    notice.hidden = true;
    const message = document.createElement("span");
    message.setAttribute("role", "status");
    const dismiss = document.createElement("button");
    dismiss.type = "button"; dismiss.textContent = "Dismiss";
    notice.append(message, dismiss);
    document.body.append(pet, notice);
    const dialog = document.createElement("dialog");
    dialog.className = "wc-dialog";
    dialog.setAttribute("aria-labelledby", "wc-title");
    dialog.innerHTML = `<h2 id="wc-title">Writing Companion</h2><p>A little company while you write.</p><label><input type="checkbox" data-pref="enabled"> Enable writing companion</label><label><input type="checkbox" data-pref="idle"> Idle animations</label><label><input type="checkbox" data-pref="repeats"> Overused word interactions</label><label><input type="checkbox" data-pref="reduced"> Reduced motion</label><p class="wc-motion-status" role="status"></p><label>Animation preview <select data-pose-select><option value="stretch">Stretch</option><option value="groom">Groom</option><option value="yawn">Yawn</option><option value="sit">Sit</option><option value="roll">Roll</option><option value="walk">Walk</option><option value="pounce">Pounce</option><option value="scratch">Scratch</option><option value="peek">Peek</option></select></label><button type="button" class="quote-button" data-preview>Preview animation</button><form method="dialog"><button class="quote-button">Done</button></form>`;
    document.body.append(dialog);
    let idleTimer, poseTimer, inputTimer, noticeTimer, lastAlert = 0;
    let firstIdle = true, nextIdle = 0;
    function nextPose() { return IDLE_POSES[nextIdle++ % IDLE_POSES.length]; }
    const seen = new Map();
    function visible() { return prefs.enabled && pageEl.getClientRects().length > 0 && !document.hidden; }
    function pose(name, duration) {
        clearTimeout(poseTimer);
        pet.dataset.pose = "sleep";
        // Restart even if the same pose is requested twice in a row.
        void pet.offsetWidth;
        pet.dataset.pose = name;
        poseTimer = setTimeout(() => { pet.dataset.pose = "sleep"; }, duration);
    }
    function schedule() {
        clearTimeout(idleTimer);
        if (!prefs.enabled || !prefs.idle || reduced()) return;
        idleTimer = setTimeout(() => {
            if (visible() && pet.dataset.pose !== "swat") {
                pose(nextPose(), 3600);
                firstIdle = false;
            }
            schedule();
        }, firstIdle ? 4000 : 8500 + Math.random() * 12500);
    }
    function hideNotice() { clearTimeout(noticeTimer); notice.hidden = true; notice.querySelector(".wc-word")?.remove(); }
    function refresh() {
        pet.hidden = !visible();
        pet.classList.toggle("wc-still", reduced() || !prefs.idle);
        pet.classList.toggle("wc-motion-override", motionOverride && !prefs.reduced);
        if (!prefs.enabled || !prefs.repeats || !visible()) hideNotice();
        if (!prefs.enabled || reduced() || (!prefs.idle && pet.dataset.pose !== "swat")) { clearTimeout(poseTimer); pet.dataset.pose = "sleep"; }
        dialog.querySelector(".wc-motion-status").textContent = reduced() ? "Motion is paused by your settings or device. Turn Reduced motion on, then off to explicitly enable motion." : "Animations enabled.";
        for (const input of dialog.querySelectorAll("[data-pref]")) {
            input.checked = !!prefs[input.dataset.pref];
            input.disabled = input.dataset.pref !== "enabled" && !prefs.enabled;
        }
    }
    dialog.addEventListener("change", event => {
        const name = event.target.dataset.pref;
        if (!Object.hasOwn(prefs, name)) return;
        prefs[name] = event.target.checked;
        if (name === "reduced") { motionOverride = !prefs.reduced; prefs.motionOverride = motionOverride; }
        try { localStorage.setItem(key, JSON.stringify(prefs)); } catch {}
        refresh(); schedule();
    });
    button.addEventListener("click", () => { refresh(); if (!dialog.open) dialog.showModal(); });
    dismiss.addEventListener("click", hideNotice);
    dialog.querySelector("[data-preview]").addEventListener("click", () => {
        if (!prefs.enabled || reduced() || !prefs.idle) return;
        const selected = dialog.querySelector("[data-pose-select]").value;
        dialog.close(); pose(IDLE_POSES.includes(selected) ? selected : nextPose(), 3600); schedule();
    });
    pet.addEventListener("keydown", event => { if (event.key === "Enter" || event.key === " ") { event.preventDefault(); pet.click(); } });
    pet.addEventListener("click", () => {
        if (visible() && prefs.idle && !reduced() && pet.dataset.pose !== "swat") { pose(nextPose(), 3600); schedule(); }
    });
    function inspect() {
        if (!visible() || !prefs.repeats || Date.now() - lastAlert < 45000) return;
        const selection = document.getSelection();
        if (!selection?.rangeCount || !pageEl.contains(selection.anchorNode) || !selection.isCollapsed) return;
        // Read only the text preceding the caret; never change selection or DOM.
        const range = document.createRange();
        range.selectNodeContents(pageEl);
        range.setEnd(selection.anchorNode, selection.anchorOffset);
        const result = repeatedWord(range.toString());
        if (!result || Date.now() - (seen.get(result.word) || 0) < 300000) return;
        lastAlert = Date.now(); seen.set(result.word, lastAlert);
        if (seen.size > 100) seen.delete(seen.keys().next().value);
        hideNotice();
        message.textContent = '“' + result.word + '” appears ' + result.count + ' times in your recent writing.';
        notice.hidden = false;
        if (!reduced()) {
            const copy = document.createElement("span");
            copy.className = "wc-word" + (motionOverride ? " wc-motion-override" : ""); copy.textContent = result.word; copy.setAttribute("aria-hidden", "true");
            notice.append(copy); pose("swat", 1300);
            copy.addEventListener("animationend", () => copy.remove(), { once: true });
        }
        noticeTimer = setTimeout(hideNotice, 8000);
    }
    pageEl.addEventListener("input", event => {
        clearTimeout(inputTimer);
        if (!event.isComposing && prefs.enabled && prefs.repeats) inputTimer = setTimeout(inspect, 700);
    });
    pageEl.addEventListener("compositionend", () => { clearTimeout(inputTimer); inputTimer = setTimeout(inspect, 700); });
    document.addEventListener("visibilitychange", refresh);
    motion.addEventListener("change", () => { refresh(); schedule(); });
    const observer = new MutationObserver(refresh);
    for (let el = pageEl; el; el = el.parentElement) observer.observe(el, { attributes: true, attributeFilter: ["class", "hidden", "style"] });
    pet.dataset.pose = "sleep"; refresh(); schedule();
}
