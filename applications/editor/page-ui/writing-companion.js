// Companion is deliberately outside the editable manuscript.
const STOP = new Set("a an the and or but if to of in on at for from with by as is was were are be been being it its he she they them his her their you your i me my we our that this these those not had has have do did so then than there here who what when where which would could should can will just".split(" "));
const TAGS = new Set("said smirked growled snarled hissed whispered muttered murmured chuckled laughed sighed grinned frowned nodded shrugged snapped yelled shouted cried replied asked retorted scoffed groaned gasped breathed glared stared looked suddenly".split(" "));
const tokenize = text => text.toLowerCase().match(/[\p{L}]+(?:['’][\p{L}]+)*/gu) || [];
export function repeatedWord(text, { scan = false, exclude = new Set() } = {}) {
    const words = tokenize(text);
    const recent = words.slice(-250);
    const counts = new Map();
    for (const word of recent) counts.set(word, (counts.get(word) || 0) + 1);
    const chapterCounts = new Map();
    for (const word of words) if (TAGS.has(word)) chapterCounts.set(word, (chapterCounts.get(word) || 0) + 1);
    const candidates = scan ? [...new Set([...counts.keys(), ...chapterCounts.keys()])] : [words.at(-1)];
    return candidates.filter(word => word && !STOP.has(word) && !exclude.has(word) && word.length >= 4)
        .map(word => {
            const local = counts.get(word) || 0, chapter = chapterCounts.get(word) || 0;
            if (TAGS.has(word) && local >= 3) return { word, count: local, scope: "recent writing", score: local / 3 };
            if (TAGS.has(word) && chapter >= Math.max(4, Math.ceil(words.length / 250) * 3)) return { word, count: chapter, scope: "chapter", score: chapter / Math.max(4, Math.ceil(words.length / 250) * 3) };
            if (local >= 5) return { word, count: local, scope: "recent writing", score: local / 5 };
            return null;
        }).filter(Boolean).sort((a,b) => b.score-a.score)[0] || null;
}
const CAT = `<svg viewBox="0 0 120 80" aria-hidden="true"><g class="wc-tail"><path d="M89 53 Q119 63 112 37 Q108 27 100 35" fill="none" stroke="#575463" stroke-width="12" stroke-linecap="round"/></g><g class="wc-body"><ellipse cx="66" cy="54" rx="36" ry="21" fill="#575463"/><ellipse cx="67" cy="60" rx="26" ry="10" fill="#686574"/><g class="wc-head"><path d="M15 39 L14 15 L34 27 L50 14 L53 40" fill="#575463"/><path d="M19 22 L21 34 L30 29 M46 22 L39 29 L48 33" fill="#bd899c"/><ellipse cx="34" cy="44" rx="25" ry="20" fill="#575463"/><path d="M21 43 q5 5 10 0 M39 43 q5 5 10 0" fill="none" stroke="#e9dfd2" stroke-width="2.4" stroke-linecap="round"/><path d="M32 49 h6 l-3 3z" fill="#e1a4af"/></g><g class="wc-paw"><path d="M47 61 Q32 69 21 65" fill="none" stroke="#777483" stroke-width="10" stroke-linecap="round"/></g></g></svg>`;

// Each awake pose has its own anatomy, rather than scaling the sleeping drawing.
const AWAKE = `<svg class="wc-awake" viewBox="0 0 140 100" aria-hidden="true">
<g class="wc-standing"><path class="wc-stand-tail" d="M107 46 Q132 45 130 20 Q129 10 121 13" fill="none" stroke="#575463" stroke-width="10" stroke-linecap="round"/>
<path d="M49 53 Q68 28 104 42 Q117 49 111 65 L105 85 Q104 90 94 89 L92 64 L66 65 L59 87 Q52 92 46 87 L49 63" fill="#454350"/>
<path d="M45 45 Q65 32 91 37 Q112 36 114 53 Q113 64 99 66 L64 65 Q54 65 45 55Z" fill="#575463"/>
<path d="M67 62 L64 84 Q60 91 51 88 L53 60 M105 60 L111 84 Q108 91 99 89 L94 61" fill="#777483"/>
<g class="wc-awake-head"><path d="M12 42 L13 13 L33 25 L50 12 L54 43Z" fill="#575463"/><path d="M17 20 L19 31 L28 27 M46 19 L39 27 L49 31" fill="#bd899c"/><ellipse cx="33" cy="43" rx="25" ry="20" fill="#575463"/><ellipse cx="23" cy="41" rx="5" ry="7" fill="#e7cb85"/><ellipse cx="41" cy="41" rx="5" ry="7" fill="#e7cb85"/><ellipse cx="23" cy="41" rx="2" ry="6" fill="#302d37"/><ellipse cx="41" cy="41" rx="2" ry="6" fill="#302d37"/><path d="M29 49 h8 l-4 4z" fill="#e1a4af"/><path d="M33 53 q-4 5-8 1 M33 53 q4 5 8 1" fill="none" stroke="#302d37" stroke-width="1.4"/></g>
</g>
<g class="wc-bow"><path d="M105 31 Q132 27 129 9" stroke="#575463" stroke-width="10" stroke-linecap="round" fill="none"/><path d="M36 66 Q60 50 80 28 Q98 17 112 35 L112 52 L111 83 Q107 89 98 86 L94 52 Q77 62 62 73 L32 89 Q21 92 17 86 L37 71Z" fill="#575463"/><path d="M51 73 L29 91 Q18 95 12 89 L33 75 M108 49 L118 85 Q111 91 104 85 L98 53" fill="#777483"/><g><path d="M10 66 L8 45 L25 53 L41 44 L45 68Z" fill="#575463"/><path d="M13 51 L15 59 L23 55 M38 51 L31 55 L40 59" fill="#bd899c"/><ellipse cx="27" cy="68" rx="23" ry="17" fill="#575463"/><ellipse cx="18" cy="67" rx="4" ry="5" fill="#e7cb85"/><ellipse cx="34" cy="67" rx="4" ry="5" fill="#e7cb85"/><path d="M18 63v8 M34 63v8" stroke="#302d37" stroke-width="2"/><path d="M24 74h6l-3 3z" fill="#e1a4af"/></g></g>
<g class="wc-awake-swat"><path d="M107 46 Q133 39 127 18" stroke="#575463" stroke-width="10" stroke-linecap="round" fill="none"/><ellipse cx="84" cy="61" rx="29" ry="25" fill="#575463"/><ellipse cx="95" cy="86" rx="15" ry="6" fill="#777483"/><path d="M52 57 L60 85 Q53 92 44 87 L42 59" fill="#777483"/><path class="wc-extended-paw" d="M61 57 Q38 49 11 42" fill="none" stroke="#777483" stroke-width="12" stroke-linecap="round"/><path d="M20 39 L20 13 L38 24 L55 12 L59 39Z" fill="#575463"/><ellipse cx="39" cy="42" rx="25" ry="20" fill="#575463"/><ellipse cx="30" cy="40" rx="5" ry="7" fill="#e7cb85"/><ellipse cx="47" cy="40" rx="5" ry="7" fill="#e7cb85"/><path d="M30 34v12 M47 34v12" stroke="#302d37" stroke-width="2.5"/><path d="M35 49h7l-3 4z" fill="#e1a4af"/></g>
</svg>`;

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
    pet.innerHTML = CAT.replace("</svg>", `<g class="wc-zzz" fill="#a69bb8" font-family="sans-serif" font-weight="bold"><text x="55" y="25" font-size="10">z</text><text x="66" y="16" font-size="13">Z</text></g><ellipse class="wc-yawn" cx="35" cy="52" rx="6" ry="8" fill="#302d37"/></svg>`) + AWAKE;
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
    dialog.innerHTML = `<h2 id="wc-title">Writing Companion</h2><p>A little company while you write.</p><label><input type="checkbox" data-pref="enabled"> Enable writing companion</label><label><input type="checkbox" data-pref="idle"> Idle animations</label><label><input type="checkbox" data-pref="repeats"> Overused word interactions</label><label><input type="checkbox" data-pref="reduced"> Reduced motion</label><p class="wc-motion-status" role="status"></p><button type="button" class="quote-button" data-preview>Preview animation</button><form method="dialog"><button class="quote-button">Done</button></form>`;
    document.body.append(dialog);
    let idleTimer, poseTimer, inputTimer, noticeTimer, lastAlert = 0;
    let firstIdle = true, nextIdle = 0;
    const seen = new Map();
    function visible() { return prefs.enabled && pageEl.getClientRects().length > 0 && !document.hidden; }
    function pose(name, duration) {
        clearTimeout(poseTimer);
        pet.dataset.pose = name;
        poseTimer = setTimeout(() => { pet.dataset.pose = "sleep"; }, duration);
    }
    function schedule() {
        clearTimeout(idleTimer);
        if (!prefs.enabled || !prefs.idle || reduced()) return;
        idleTimer = setTimeout(() => {
            if (visible() && pet.dataset.pose !== "swat") {
                pose(["stretch", "stand", "groom", "yawn", "walk"][nextIdle++ % 5], 4200);
                firstIdle = false;
            }
            schedule();
        }, firstIdle ? 4000 : 12000 + Math.random() * 15000);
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
        if (prefs.enabled && prefs.repeats && (name === "enabled" || name === "repeats")) inspect({ scan: true });
    });
    button.addEventListener("click", () => { refresh(); if (!dialog.open) dialog.showModal(); });
    dismiss.addEventListener("click", hideNotice);
    dialog.querySelector("[data-preview]").addEventListener("click", () => {
        if (!prefs.enabled || reduced() || !prefs.idle) return;
        dialog.close(); pose("stretch", 4200); schedule();
    });
    pet.addEventListener("keydown", event => { if (event.key === "Enter" || event.key === " ") { event.preventDefault(); pet.click(); } });
    pet.addEventListener("click", () => {
        if (visible() && prefs.idle && !reduced() && pet.dataset.pose !== "swat") { pose(["stretch", "stand", "groom", "yawn", "walk"][nextIdle++ % 5], 4200); schedule(); }
    });
    let chapterSignature = "";
    function inspect({ scan = false, chapterChanged = false } = {}) {
        if (!visible() || !prefs.repeats || pageEl.contentEditable !== "true") return;
        if (chapterChanged) { seen.clear(); lastAlert = 0; }
        const text = pageEl.innerText || pageEl.textContent || "";
        let source = text;
        if (!scan) {
            const selection = document.getSelection();
            if (!selection?.rangeCount || !pageEl.contains(selection.anchorNode) || !selection.isCollapsed) return;
            const range = document.createRange();
            range.selectNodeContents(pageEl);
            range.setEnd(selection.anchorNode, selection.anchorOffset);
            source = range.toString();
        }
        const excluded = new Set([...seen].filter(([, time]) => Date.now() - time < 120000).map(([word]) => word));
        const result = repeatedWord(source, { scan, exclude: excluded });
        if (!result) return;
        // Do not interrupt an active swat; unrelated words may trigger the next notice immediately afterward.
        if (pet.dataset.pose === "swat") { clearTimeout(inputTimer); inputTimer = setTimeout(() => inspect({ scan }), 1550); return; }
        lastAlert = Date.now(); seen.set(result.word, lastAlert);
        if (seen.size > 100) seen.delete(seen.keys().next().value);
        hideNotice();
        message.textContent = '“' + result.word + '” appears ' + result.count + ' times in your ' + result.scope + '. Consider whether the repetition is intentional.';
        notice.hidden = false;
        if (!reduced()) {
            const copy = document.createElement("span");
            copy.className = "wc-word" + (motionOverride ? " wc-motion-override" : "");
            copy.textContent = result.word; copy.setAttribute("aria-hidden", "true");
            notice.append(copy); pose("swat", 1500);
            copy.addEventListener("animationend", () => copy.remove(), { once: true });
        }
        noticeTimer = setTimeout(hideNotice, 8000);
    }
    function scanChapter() {
        const signature = (pageEl.innerText || pageEl.textContent || "");
        if (signature === chapterSignature) return;
        chapterSignature = signature;
        inspect({ scan: true, chapterChanged: true });
    }
    pageEl.addEventListener("input", event => {
        clearTimeout(inputTimer);
        chapterSignature = pageEl.innerText || pageEl.textContent || "";
        if (!event.isComposing && prefs.enabled && prefs.repeats) inputTimer = setTimeout(() => inspect(), 80);
    });
    pageEl.addEventListener("compositionend", () => {
        clearTimeout(inputTimer);
        chapterSignature = pageEl.innerText || pageEl.textContent || "";
        inputTimer = setTimeout(() => inspect(), 80);
    });
    const chapterObserver = new MutationObserver(() => {
        clearTimeout(chapterObserver.timer);
        chapterObserver.timer = setTimeout(scanChapter, 120);
    });
    chapterObserver.observe(pageEl, { childList: true, subtree: true, characterData: true });
    setTimeout(scanChapter, 250);
    document.addEventListener("visibilitychange", refresh);
    motion.addEventListener("change", () => { refresh(); schedule(); });
    const observer = new MutationObserver(refresh);
    for (let el = pageEl; el; el = el.parentElement) observer.observe(el, { attributes: true, attributeFilter: ["class", "hidden", "style"] });
    pet.dataset.pose = "sleep"; refresh(); schedule();
}
