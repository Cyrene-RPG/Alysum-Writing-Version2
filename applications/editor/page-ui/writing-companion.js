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
    // Check every sliding 250-word window, not only the end of the chapter.
    const peak = new Map(), windowCounts = new Map();
    for (let i = 0; i < words.length; i++) {
        const word = words[i];
        chapterCounts.set(word, (chapterCounts.get(word) || 0) + 1);
        if (i >= 250) { const old = words[i - 250]; windowCounts.set(old, windowCounts.get(old) - 1); }
        const n = (windowCounts.get(word) || 0) + 1;
        windowCounts.set(word, n);
        peak.set(word, Math.max(peak.get(word) || 0, n));
    }
    const candidates = scan ? [...new Set([...counts.keys(), ...chapterCounts.keys()])] : [words.at(-1)];
    return candidates.filter(word => word && !STOP.has(word) && !exclude.has(word) && word.length >= 4)
        .map(word => {
            const local = (scan ? peak : counts).get(word) || 0, chapter = chapterCounts.get(word) || 0;
            if (TAGS.has(word) && local >= 3) return { word, count: local, scope: scan ? "a 250-word passage" : "recent writing", score: local / 3 };
            if (TAGS.has(word) && chapter >= Math.max(4, Math.ceil(words.length / 250) * 3)) return { word, count: chapter, scope: "chapter", score: chapter / Math.max(4, Math.ceil(words.length / 250) * 3) };
            if (local >= 5) return { word, count: local, scope: "recent writing", score: local / 5 };
            return null;
        }).filter(Boolean).sort((a,b) => b.score-a.score)[0] || null;
}
// Original illustrated companion: matching proportions and palette across poses.
const INK = "#27232e", FUR = "#696477", LIGHT = "#8b8499", DARK = "#494453", CREAM = "#f2e8dc", PINK = "#d99ca8";
const stroke = `stroke="${INK}" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"`;
const face = (open = false) => `<path d="M-24 -9 Q-28 -24 -24 -34 Q-12 -32 -4 -23 Q7 -26 15 -22 Q24 -34 31 -32 Q35 -17 30 -6 Q36 4 29 14 Q19 26 1 25 Q-19 25 -29 13 Q-37 3 -24 -9Z" fill="${FUR}" ${stroke}/>
<path d="M-23 -28 Q-15 -26 -10 -21 L-21 -16Z M28 -27 L20 -20 L29 -14Z" fill="${PINK}"/>
<path d="M-5 -21 L1 -13 M5 -22 L8 -15" stroke="${DARK}" stroke-width="2.3" stroke-linecap="round"/>
<path d="M-18 9 Q-12 1 -3 8 Q1 4 7 8 Q18 1 23 10 Q22 20 3 22 Q-15 23 -18 9Z" fill="${CREAM}"/>
${open ? `<ellipse cx="-13" cy="-3" rx="6.7" ry="8" fill="#ecc879" ${stroke}/><ellipse cx="17" cy="-3" rx="6.7" ry="8" fill="#ecc879" ${stroke}/><ellipse cx="-12" cy="-3" rx="3.5" ry="6" fill="${INK}"/><ellipse cx="16" cy="-3" rx="3.5" ry="6" fill="${INK}"/><circle cx="-14" cy="-6" r="2" fill="white"/><circle cx="14" cy="-6" r="2" fill="white"/>` : `<path d="M-20 -2 Q-13 6 -6 -2 M10 -2 Q17 6 24 -2" fill="none" stroke="${INK}" stroke-width="2.3" stroke-linecap="round"/>`}
<path d="M-3 9 Q2 6 7 9 Q6 13 2 14 Q-2 13 -3 9Z" fill="${PINK}" stroke="${INK}" stroke-width="1"/>
<path d="M2 14 Q-2 19 -7 15 M2 14 Q6 19 11 15" stroke="${INK}" stroke-width="1.3" fill="none" stroke-linecap="round"/>
<path d="M-21 10 L-32 7 M-21 14 L-33 15 M23 10 L34 7 M23 14 L35 15" stroke="${INK}" stroke-width="1.1" opacity=".85" stroke-linecap="round"/>
<ellipse cx="-23" cy="6" rx="4" ry="2.5" fill="${PINK}" opacity=".65"/><ellipse cx="26" cy="6" rx="4" ry="2.5" fill="${PINK}" opacity=".65"/>`;
const paw = (x,y) => `<g transform="translate(${x} ${y})"><ellipse rx="12" ry="7" fill="${CREAM}" ${stroke}/><path d="M-5 3v-4 M1 4v-4 M6 2v-3" stroke="#b6a6a2" stroke-width="1.2" stroke-linecap="round"/></g>`;
const CAT = `<svg viewBox="0 0 120 80" aria-hidden="true">
<ellipse cx="62" cy="72" rx="50" ry="5" fill="#17141c" opacity=".18"/>
<g class="wc-tail"><path d="M91 53 C121 47 119 73 95 70 Q81 69 73 65" stroke="${INK}" stroke-width="16" stroke-linecap="round" fill="none"/><path d="M91 53 C121 47 119 73 95 70 Q81 69 73 65" stroke="${FUR}" stroke-width="12" stroke-linecap="round" fill="none"/><path d="M106 56l4 5 M98 68l-1 -5" stroke="${DARK}" stroke-width="3" stroke-linecap="round"/></g>
<g class="wc-body"><path d="M40 54 Q44 30 73 29 Q98 28 105 47 Q113 69 86 72 L48 71 Q31 69 40 54Z" fill="${FUR}" ${stroke}/>
<path d="M66 34 Q61 44 73 51 M82 32 Q79 42 90 47 M96 39 Q93 45 100 50" stroke="${DARK}" stroke-width="4" fill="none" stroke-linecap="round"/>
<path d="M55 61 Q70 49 83 62 Q87 69 68 71 L48 70" fill="${CREAM}"/>
<path d="M49 38 Q68 27 85 34" stroke="${LIGHT}" stroke-width="2.6" fill="none" stroke-linecap="round"/>
<g class="wc-head"><g transform="translate(33 42) scale(.79)">${face(false)}</g></g>
<g class="wc-paw">${paw(42,67)}</g></g></svg>`;
const AWAKE = `<svg class="wc-awake" viewBox="0 0 140 100" aria-hidden="true">
<ellipse cx="70" cy="91" rx="57" ry="5" fill="#17141c" opacity=".18"/>
<g class="wc-standing">
<path class="wc-stand-tail" d="M105 49 Q131 45 128 23 Q126 12 117 17" fill="none" stroke="${INK}" stroke-width="13" stroke-linecap="round"/><path d="M105 49 Q131 45 128 23 Q126 12 117 17" fill="none" stroke="${FUR}" stroke-width="9" stroke-linecap="round"/>
<path d="M54 57 L50 84 Q55 91 65 86 L73 58 M91 56 L92 84 Q99 91 108 86 L109 57" fill="${DARK}" ${stroke}/>
<path d="M39 44 Q57 33 79 36 Q108 30 115 48 Q119 61 106 66 L63 68 Q48 67 39 57Z" fill="${FUR}" ${stroke}/>
<path d="M68 39 Q62 49 71 54 M83 37 Q78 47 88 53 M99 38 Q94 47 103 50" stroke="${DARK}" stroke-width="4" stroke-linecap="round" fill="none"/>
<path d="M50 59 Q70 72 92 62" stroke="${CREAM}" stroke-width="6" fill="none" stroke-linecap="round"/>
<g class="wc-walk-legs"><path d="M52 58 L48 83 Q49 89 61 87 L68 61 M98 60 L103 82 Q104 89 116 87 L113 58" fill="${FUR}" ${stroke}/>${paw(54,86)}${paw(111,86)}</g>
<g class="wc-awake-head" transform="translate(33 42) scale(.9)">${face(true)}</g>
</g>
<g class="wc-bow"><path d="M108 36 Q133 29 126 10" stroke="${INK}" stroke-width="13" stroke-linecap="round" fill="none"/><path d="M108 36 Q133 29 126 10" stroke="${FUR}" stroke-width="9" stroke-linecap="round" fill="none"/>
<path d="M36 65 Q58 57 73 37 Q89 13 108 28 Q120 39 111 61 L116 83 Q110 92 98 86 L94 54 Q75 68 60 73 L29 89 Q16 93 13 85 L38 70Z" fill="${FUR}" ${stroke}/>
<path d="M80 34 Q83 45 93 49 M94 29 Q99 40 108 42" stroke="${DARK}" stroke-width="4" stroke-linecap="round" fill="none"/>
<path d="M53 72 L31 89 Q22 95 14 89 M111 59 L116 85" stroke="${LIGHT}" stroke-width="7" fill="none" stroke-linecap="round"/>${paw(20,88)}${paw(109,87)}
<g transform="translate(29 68) scale(.82)">${face(true)}</g></g>
<g class="wc-awake-swat"><path d="M106 64 Q137 56 125 25" stroke="${INK}" stroke-width="13" stroke-linecap="round" fill="none"/><path d="M106 64 Q137 56 125 25" stroke="${FUR}" stroke-width="9" stroke-linecap="round" fill="none"/>
<path d="M60 41 Q90 30 103 54 Q121 82 99 89 L55 88 Q40 83 51 62Z" fill="${FUR}" ${stroke}/><path d="M61 53 Q54 62 59 80 L73 88 Q84 82 79 64" fill="${CREAM}"/>
<path d="M97 54 Q87 58 95 68 M103 67 Q94 71 102 78" stroke="${DARK}" stroke-width="4" stroke-linecap="round" fill="none"/>
<path d="M60 62 L49 85" stroke="${INK}" stroke-width="14" stroke-linecap="round"/><path d="M60 62 L49 85" stroke="${FUR}" stroke-width="10" stroke-linecap="round"/>${paw(48,86)}${paw(97,87)}
<g class="wc-extended-paw"><path d="M65 58 Q39 49 14 44" stroke="${INK}" stroke-width="15" stroke-linecap="round" fill="none"/><path d="M65 58 Q39 49 14 44" stroke="${FUR}" stroke-width="11" stroke-linecap="round" fill="none"/>${paw(13,44)}</g>
<g transform="translate(41 36) scale(.9)">${face(true)}</g></g>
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
    pet.innerHTML = CAT.replace("</svg>", `<g class="wc-zzz" fill="#a69bb8" font-family="sans-serif" font-weight="bold"><text x="55" y="25" font-size="10">z</text><text x="66" y="16" font-size="13">Z</text></g><ellipse class="wc-yawn" cx="35" cy="53" rx="5" ry="7" fill="#302d37"/></svg>`) + AWAKE;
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
    dialog.innerHTML = `<h2 id="wc-title">Writing Companion</h2><p>A little company while you write.</p><label><input type="checkbox" data-pref="enabled"> Enable writing companion</label><label><input type="checkbox" data-pref="idle"> Idle animations</label><label><input type="checkbox" data-pref="repeats"> Overused word interactions</label><label><input type="checkbox" data-pref="reduced"> Reduced motion</label><p class="wc-motion-status" role="status"></p><button type="button" class="quote-button" data-preview>Preview animation</button><button type="button" class="quote-button" data-swat-preview>Test word swat</button><button type="button" class="quote-button" data-scan>Scan chapter now</button><p class="wc-scan-status" role="status"></p><form method="dialog"><button class="quote-button">Done</button></form>`;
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
    function hideNotice() { clearTimeout(noticeTimer); notice.hidden = true; pet.querySelector(".wc-word")?.remove(); }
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
        if (prefs.enabled && prefs.repeats && (name === "enabled" || name === "repeats")) inspect({ force: true });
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
    let chapterSignature = null;
    let scanTimer;
    function alertWord(result, preview = false) {
        if (!preview) seen.set(result.word, Date.now());
        if (seen.size > 100) seen.delete(seen.keys().next().value);
        hideNotice();
        message.textContent = preview ? 'Swat preview: “' + result.word + '”' : '“' + result.word + '” appears ' + result.count + ' times in ' + result.scope + '. Check whether the repetition is intentional.';
        notice.hidden = false;
        if (!reduced()) {
            const copy = document.createElement("span");
            copy.className = "wc-word" + (motionOverride ? " wc-motion-override" : "");
            copy.textContent = result.word; copy.setAttribute("aria-hidden", "true");
            // Put the flying word beside the actual paw, not inside the notice.
            pet.append(copy);
            pose("swat", 1900);
            copy.addEventListener("animationend", () => copy.remove(), { once: true });
        }
        noticeTimer = setTimeout(hideNotice, 8000);
    }
    function inspect({ force = false } = {}) {
        if (!visible() || !prefs.repeats || !pageEl.isContentEditable) return false;
        const text = pageEl.innerText || pageEl.textContent || "";
        const excluded = force ? new Set() : new Set([...seen].filter(([, time]) => Date.now() - time < 30000).map(([word]) => word));
        const result = repeatedWord(text, { scan: true, exclude: excluded });
        if (!result) return false;
        if (pet.dataset.pose === "swat" && !force) {
            clearTimeout(scanTimer);
            scanTimer = setTimeout(() => inspect(), 1950);
            return true;
        }
        alertWord(result);
        return true;
    }
    function queueScan() {
        clearTimeout(inputTimer);
        // No caret dependency: mobile keyboards and rich text can temporarily lose selection.
        inputTimer = setTimeout(() => {
            const text = pageEl.innerText || pageEl.textContent || "";
            if (text === chapterSignature) return;
            chapterSignature = text;
            inspect();
        }, 100);
    }
    pageEl.addEventListener("input", event => { if (!event.isComposing) queueScan(); });
    pageEl.addEventListener("compositionend", queueScan);
    const chapterObserver = new MutationObserver(queueScan);
    chapterObserver.observe(pageEl, { childList: true, subtree: true, characterData: true });
    dialog.querySelector("[data-swat-preview]").addEventListener("click", () => {
        if (!prefs.enabled) return;
        dialog.close();
        alertWord({ word: "smirked", count: 3, scope: "preview" }, true);
    });
    dialog.querySelector("[data-scan]").addEventListener("click", () => {
        if (!prefs.enabled || !prefs.repeats) {
            dialog.querySelector(".wc-scan-status").textContent = "Enable the companion and overused word interactions first.";
            return;
        }
        if (inspect({ force: true })) dialog.close();
        else dialog.querySelector(".wc-scan-status").textContent = "No repeated words reached the warning threshold in this chapter.";
    });
    setTimeout(queueScan, 250);
    document.addEventListener("visibilitychange", refresh);
    motion.addEventListener("change", () => { refresh(); schedule(); });
    const observer = new MutationObserver(refresh);
    for (let el = pageEl; el; el = el.parentElement) observer.observe(el, { attributes: true, attributeFilter: ["class", "hidden", "style"] });
    pet.dataset.pose = "sleep"; refresh(); schedule();
}
