import { mountTypewriterSound } from './typewriter-sound.js?v=2';

// Companion is deliberately outside the editable manuscript.
const STOP = new Set("a an the and or but if to of in on at for from with by as is was were are be been being it its he she they them his her their you your i me my we our that this these those not had has have do did so then than there here who what when where which would could should can will just".split(" "));
const TAGS = new Set("said smirked growled snarled hissed whispered muttered murmured chuckled laughed sighed grinned frowned nodded shrugged snapped yelled shouted cried replied asked retorted scoffed groaned gasped breathed glared stared looked suddenly".split(" "));
export const NO_NO_WORDS = new Set(TAGS);
export function normalizeNoNoWord(value) {
    const word = String(value ?? "").trim().toLowerCase().replace(/’/g, "'");
    return /^[\p{L}]+(?:'[\p{L}]+)*$/u.test(word) && word.length <= 64 ? word : null;
}
export function personalNoNoWords(saved) {
    return new Set(Array.isArray(saved) ? saved.map(normalizeNoNoWord).filter(Boolean) : NO_NO_WORDS);
}
export function noNoWordAtCaret(text, offset, words = NO_NO_WORDS) {
    const before = text.slice(0, offset);
    const hit = before.match(/([\p{L}]+(?:[\u0027’][\p{L}]+)*)([^\p{L}\p{N}\u0027’]*)$/u);
    if (!hit || !words.has(normalizeNoNoWord(hit[1]))) return null;
    const start = before.length - hit[0].length, end = start + hit[1].length;
    if (/[\p{L}\p{N}\u0027’]/u.test(text.charAt(start - 1)) || /[\p{L}\p{N}\u0027’]/u.test(text.charAt(end))) return null;
    return { word: hit[1], start, end, completed: end < offset };
}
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


// Original little cream-and-caramel goat. The same coordinate system is used
// for every pose so the mouth can meet the manuscript word at contact.
const GINK="#514038", GCREAM="#f1e4cb", GTAN="#c49a72", GSHADOW="#ddc6a6";
const goatHead = (awake=true) => `<g>
<path d="M-13 -15 Q-22 -30 -14 -39 Q-8 -29 -4 -20 M6 -20 Q11 -39 19 -40 Q15 -27 17 -15" fill="#ac8c67" stroke="${GINK}" stroke-width="1.8" stroke-linejoin="round"/>
<path class="wg-ear" d="M-14 -11 Q-32 -21 -35 -10 Q-33 0 -16 0 M14 -11 Q30 -22 35 -12 Q34 -1 17 0" fill="${GTAN}" stroke="${GINK}" stroke-width="1.7"/>
<path d="M-28 -10 L-17 -5 M28 -11 L18 -5" stroke="#e5b0a1" stroke-width="3" stroke-linecap="round"/>
<path d="M-19 -12 Q-11 -24 4 -22 Q19 -21 22 -5 Q24 10 15 20 Q8 25 -6 22 Q-20 17 -23 3Z" fill="${GCREAM}" stroke="${GINK}" stroke-width="1.8"/>
<path d="M-10 -20 Q-2 -10 9 -16 L14 -20 Q3 -26 -10 -20" fill="${GTAN}"/>
${awake?`<ellipse cx="-11" cy="0" rx="6" ry="5" fill="#e4b65d" stroke="${GINK}" stroke-width="1.2"/><rect x="-15" y="-1.6" width="8" height="3.4" rx="1.7" fill="${GINK}"/><ellipse cx="12" cy="0" rx="6" ry="5" fill="#e4b65d" stroke="${GINK}" stroke-width="1.2"/><rect x="8" y="-1.6" width="8" height="3.4" rx="1.7" fill="${GINK}"/>`:`<path d="M-17 0 Q-11 6 -5 0 M6 0 Q12 6 18 0" fill="none" stroke="${GINK}" stroke-width="2" stroke-linecap="round"/>`}
<g class="wg-jaw"><ellipse cx="0" cy="16" rx="15" ry="10" fill="#e7c9ad" stroke="${GINK}" stroke-width="1.3"/><path d="M-5 13 Q0 17 5 13 M0 17 Q-4 22 -8 18 M0 17 Q4 22 8 18" fill="none" stroke="${GINK}" stroke-width="1.3" stroke-linecap="round"/><path d="M-5 24 L0 34 L6 24" fill="${GSHADOW}" stroke="${GINK}" stroke-width="1.2" stroke-linejoin="round"/></g>
</g>`;
const goatLegs = `<g class="wg-legs" stroke="${GINK}" stroke-width="1.7" stroke-linejoin="round"><path d="M56 56 L53 83 L64 86 L71 58 M99 55 L102 83 L113 86 L113 55" fill="${GSHADOW}"/><path d="M48 57 L45 86 Q51 91 60 87 L66 59 M91 58 L92 86 Q98 91 107 87 L108 59" fill="${GCREAM}"/><path d="M45 82 L45 87 Q51 92 60 87 L60 82 M92 82 L92 87 Q99 92 107 87 L107 82" fill="${GINK}"/></g>`;
const goatBody = `<path d="M47 42 Q66 31 91 36 Q109 32 118 48 Q123 64 104 70 L64 69 Q48 68 43 58Z" fill="${GCREAM}" stroke="${GINK}" stroke-width="1.8"/><path d="M89 36 Q76 48 88 62 Q99 68 109 63 Q119 52 110 42Z" fill="${GTAN}"/><path class="wg-tail" d="M112 43 Q132 34 126 25 Q114 26 111 40" fill="${GCREAM}" stroke="${GINK}" stroke-width="1.6"/><path d="M62 39 Q72 35 83 38" fill="none" stroke="#fff6e7" stroke-width="2.5" stroke-linecap="round"/>`;
const GOAT = `<svg class="wg-goat" viewBox="0 0 140 100" aria-hidden="true">
<ellipse cx="70" cy="91" rx="52" ry="5" fill="#20151b" opacity=".16"/>
<g class="wg-rest"><g class="wg-breathe"><path d="M42 64 Q48 42 80 45 Q108 42 119 62 Q130 85 100 89 L51 88 Q32 83 42 64Z" fill="${GCREAM}" stroke="${GINK}" stroke-width="1.8"/><path d="M91 46 Q82 61 91 79 Q106 89 116 77 Q124 63 110 51Z" fill="${GTAN}"/><path d="M55 77 Q68 73 74 84 L55 89 L43 86 M86 82 Q96 77 107 86" fill="${GSHADOW}" stroke="${GINK}" stroke-width="1.7" stroke-linecap="round"/><g transform="translate(35 63) scale(.82)">${goatHead(false)}</g></g><g class="wg-zzz" fill="#a69bb8" font-size="12" font-weight="bold"><text x="61" y="31">z</text><text x="76" y="21">Z</text></g></g>
<g class="wg-standing">${goatLegs}${goatBody}<g class="wg-neck"><path d="M48 54 Q37 48 38 31 L57 30 L69 53Z" fill="${GCREAM}" stroke="${GINK}" stroke-width="1.7"/><g transform="translate(36 38) scale(.87)">${goatHead(true)}</g></g></g>
<g class="wg-feeding">${goatLegs}${goatBody}<g class="wg-lower"><path d="M65 49 Q51 45 38 64 L22 70 L37 84 Q55 79 73 62Z" fill="${GCREAM}" stroke="${GINK}" stroke-width="1.8"/><g transform="translate(30 66) rotate(-26) scale(.84)">${goatHead(true)}</g></g></g>
</svg>`;
const CAT_ART = CAT.replace("</svg>", '<g class="wc-zzz" fill="#a69bb8" font-family="sans-serif" font-weight="bold"><text x="55" y="25" font-size="10">z</text><text x="66" y="16" font-size="13">Z</text></g><ellipse class="wc-yawn" cx="35" cy="53" rx="5" ry="7" fill="#302d37"/></svg>') + AWAKE;

export function mountWritingCompanion({ pageEl, userId, onRemoval }) {
    const button = document.getElementById("writing-companion");
    if (!button || !pageEl || document.getElementById("writingCompanionPet")) return;
    const key = "alysum:writing-companion:" + (userId || "local");
    const prefs = { enabled: true, idle: true, repeats: true, reduced: false, pet: "cat" };
    try { Object.assign(prefs, JSON.parse(localStorage.getItem(key) || "{}")); } catch {}
    prefs.pet = prefs.pet === "goat" ? "goat" : "cat";
    let personalWords = personalNoNoWords(prefs.noNoWords);
    const savePrefs = () => {
        try { localStorage.setItem(key, JSON.stringify(prefs)); return true; } catch { return false; }
    };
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
    function paintPet() {
        pet.dataset.animal = prefs.pet;
        pet.innerHTML = prefs.pet === "goat" ? GOAT : CAT_ART;
        pet.dataset.pose = "sleep";
        pet.setAttribute("aria-label", "Wake your "+prefs.pet+" companion");
    }
    paintPet();
    const notice = document.createElement("div");
    notice.className = "wc-notice wc-silent-notice";
    notice.hidden = true;
    const message = document.createElement("span");
    message.setAttribute("role", "status");
    message.className = "wc-live-announcement";
    document.body.append(message);
    const dismiss = document.createElement("button");
    dismiss.type = "button"; dismiss.textContent = "Dismiss";
    notice.append(dismiss);
    document.body.append(pet, notice);
    const dialog = document.createElement("dialog");
    dialog.className = "wc-dialog";
    dialog.setAttribute("aria-labelledby", "wc-title");
    dialog.innerHTML = `<h2 id="wc-title">Writing Companion</h2><p>A little company while you write.</p><label><input type="checkbox" data-pref="enabled"> Enable writing companion</label><label class="wc-pet-choice" for="wc-animal">Companion <select id="wc-animal"><option value="cat">Cat — swats words</option><option value="goat">Goat — eats words</option></select></label><label><input type="checkbox" data-pref="idle"> Idle animations</label><label><input type="checkbox" data-pref="repeats"> No-no word interactions (automatically removes listed words)</label><p class="wc-scan-status">Only newly typed words are removed. Existing chapters are not changed. Use Undo to restore a removed word.</p><details class="wc-list-editor"><summary>My no-no words <span data-word-count></span></summary><p class="wc-scan-status">Only words on your personal list are removed by your pet. Remove words you want to keep, or add your own. Saved for your account in this browser.</p><label class="wc-add-label" for="wc-new-word">Add a word</label><div class="wc-add-row"><input id="wc-new-word" type="text" maxlength="64" autocomplete="off" autocapitalize="none" spellcheck="false" placeholder="e.g. actually"><button type="button" class="quote-button" data-add-word>Add</button></div><p class="wc-list-status" role="status"></p><div class="wc-list" role="list" aria-label="Your no-no words"></div><div class="wc-list-actions"><button type="button" data-clear-words>Clear all</button><button type="button" data-reset-words>Restore default list</button></div></details><label><input type="checkbox" data-pref="reduced"> Reduced motion</label><p class="wc-motion-status" role="status"></p><button type="button" class="quote-button" data-preview>Preview animation</button><button type="button" class="quote-button" data-swat-preview>Test word interaction</button><form method="dialog"><button class="quote-button">Done</button></form>`;
    mountTypewriterSound(pageEl, dialog);
    document.body.append(dialog);
    const list = dialog.querySelector(".wc-list");
    const wordInput = dialog.querySelector("#wc-new-word");
    const listStatus = dialog.querySelector(".wc-list-status");
    function renderWords() {
        list.replaceChildren();
        dialog.querySelector("[data-word-count]").textContent = "(" + personalWords.size + ")";
        if (!personalWords.size) list.textContent = "No words on your list. Add one whenever you like.";
        for (const word of [...personalWords].sort()) {
            const chip = document.createElement("span");
            chip.className = "wc-word-chip"; chip.setAttribute("role","listitem");
            const label = document.createElement("span"); label.textContent = word;
            const remove = document.createElement("button");
            remove.type = "button"; remove.textContent = "×"; remove.setAttribute("aria-label","Remove "+word);
            remove.addEventListener("click", () => {
                personalWords.delete(word); updateWords("Allowed again: "+word+"."); wordInput.focus();
            });
            chip.append(label,remove); list.append(chip);
        }
    }
    function updateWords(status) {
        prefs.noNoWords = [...personalWords];
        const saved = savePrefs();
        listStatus.textContent = saved ? status : status+" Browser storage is unavailable; changes may not survive a reload.";
        renderWords();
    }
    function addWord() {
        const word = normalizeNoNoWord(wordInput.value);
        if (!word) { listStatus.textContent = "Enter a single word (letters and internal apostrophes only)."; return; }
        if (personalWords.has(word)) { listStatus.textContent = word+" is already on your list."; return; }
        personalWords.add(word); wordInput.value = ""; updateWords("Added "+word+"."); wordInput.focus();
    }
    dialog.querySelector("[data-add-word]").addEventListener("click",addWord);
    wordInput.addEventListener("keydown",event => { if (event.key === "Enter") { event.preventDefault(); addWord(); } });
    dialog.querySelector("[data-clear-words]").addEventListener("click",() => { personalWords.clear(); updateWords("List cleared."); });
    dialog.querySelector("[data-reset-words]").addEventListener("click",() => { personalWords = personalNoNoWords(); updateWords("Default list restored."); });
    renderWords();
    let idleTimer, poseTimer, inputTimer, noticeTimer;
    let firstIdle = true, nextIdle = 0;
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
            if (visible() && !hunting && pet.dataset.pose !== "swat") {
                const poses = prefs.pet === "goat" ? ["stand","nibble","ear","walk"] : ["stretch","stand","groom","yawn","walk"];
                pose(poses[nextIdle++ % poses.length], 4200);
                firstIdle = false;
            }
            schedule();
        }, firstIdle ? 4000 : 12000 + Math.random() * 15000);
    }
    function hideNotice() { clearTimeout(noticeTimer); notice.hidden = true; pet.querySelector(".wc-word")?.remove(); }
    const toolbar = document.getElementById("writerToolbar");
    function perch(force = false) {
        if (hunting && !force) return;
        const rect = toolbar?.getBoundingClientRect();
        if (!rect || !rect.width || !rect.height) return;
        const width = pet.getBoundingClientRect().width || 94;
        pet.style.left = Math.max(4, Math.min(rect.left + 12, innerWidth - width - 4)) + "px";
        pet.style.right = "auto";
        pet.style.bottom = Math.max(0, innerHeight - rect.top - 3) + "px";
    }
    function refresh() {
        const picker = dialog.querySelector("#wc-animal");
        picker.value = prefs.pet;
        picker.disabled = hunting || !prefs.enabled;
        perch();
        pet.hidden = !visible();
        pet.classList.toggle("wc-still", reduced() || !prefs.idle);
        pet.classList.toggle("wc-motion-override", motionOverride && !prefs.reduced);
        if (!prefs.enabled || !prefs.repeats || !visible()) hideNotice();
        if (!prefs.enabled || reduced() || (!prefs.idle && !hunting && pet.dataset.pose !== "swat")) { clearTimeout(poseTimer); pet.dataset.pose = "sleep"; }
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
        savePrefs();
        refresh(); schedule();
        clearTimeout(inputTimer);
    });
    dialog.querySelector("#wc-animal").addEventListener("change", event => {
        if (hunting) { refresh(); return; }
        prefs.pet = event.target.value === "goat" ? "goat" : "cat";
        savePrefs(); clearTimeout(poseTimer); paintPet(); refresh(); schedule();
    });
    button.addEventListener("click", () => { refresh(); if (!dialog.open) dialog.showModal(); });
    dismiss.addEventListener("click", hideNotice);
    dialog.querySelector("[data-preview]").addEventListener("click", () => {
        if (!prefs.enabled || reduced() || !prefs.idle) return;
        dialog.close(); pose(prefs.pet === "goat" ? "nibble" : "stretch", 4200); schedule();
    });
    pet.addEventListener("keydown", event => { if (event.key === "Enter" || event.key === " ") { event.preventDefault(); pet.click(); } });
    pet.addEventListener("click", () => {
        if (visible() && !hunting && prefs.idle && !reduced() && pet.dataset.pose !== "swat") { pose(["stretch", "stand", "groom", "yawn", "walk"][nextIdle++ % 5], 4200); schedule(); }
    });
    let removing = false, hunting = false, draining = false, activeTarget = null, lastRemoval = null;
    const pending = [];
    const wait = ms => new Promise(resolve => setTimeout(resolve, ms));
    const undo = document.createElement("button");
    undo.type = "button"; undo.textContent = "Undo removal"; undo.hidden = true;
    notice.insertBefore(undo, dismiss);
    // A live range follows edits before the target, but is validated again at contact.
    function valid(target) {
        if (!target || !personalWords.has(normalizeNoNoWord(target.word)) || !visible() || !prefs.repeats || !pageEl.isContentEditable) return false;
        const r = target.range;
        if (!pageEl.contains(r.startContainer) || !pageEl.contains(r.endContainer) || r.toString() !== target.word) return false;
        if (r.startContainer !== r.endContainer || r.startContainer.nodeType !== Node.TEXT_NODE) return false;
        const t = r.startContainer.data;
        return !/[\p{L}\p{N}'’]/u.test(t.charAt(r.startOffset - 1)) && !/[\p{L}\p{N}'’]/u.test(t.charAt(r.endOffset));
    }
    function candidate() {
        if (!visible() || !prefs.repeats || !pageEl.isContentEditable || removing) return null;
        const sel = document.getSelection(), node = sel?.anchorNode;
        if (!sel?.isCollapsed || node?.nodeType !== Node.TEXT_NODE || !pageEl.contains(node)) return null;
        const hit = noNoWordAtCaret(node.data, sel.anchorOffset, personalWords);
        if (!hit) return null;
        const range = document.createRange();
        range.setStart(node, hit.start); range.setEnd(node, hit.end);
        return { word: hit.word, range, completed: hit.completed };
    }
    function stage(name) { clearTimeout(poseTimer); pet.dataset.pose = name; }
    // Explicitly animate viewport movement: do not rely on a CSS transition
    // surviving a sprite change or an editor-wide transition override.
    async function travel(x, y, duration = 760) {
        const computed = getComputedStyle(pet).transform;
        const from = computed === "none" ? "translate(0px,0px)" : computed;
        const to = "translate("+x+"px,"+y+"px)";
        pet.style.transition = "none";
        if (reduced()) { pet.style.transform = to; return; }
        const animation = pet.animate([{ transform: from }, { transform: to }], { duration, easing:"linear", fill:"forwards" });
        try { await animation.finished; } finally {
            pet.style.transform = to;
            animation.cancel();
        }
    }
    function travelTime(x,y) {
        const m = new DOMMatrixReadOnly(getComputedStyle(pet).transform === "none" ? undefined : getComputedStyle(pet).transform);
        return Math.max(500,Math.min(1800,Math.hypot(x-m.m41,y-m.m42)*4));
    }
    async function walkHome() {
        stage("walk");
        const before = pet.getBoundingClientRect();
        // Re-anchor to the current toolbar without changing the visible position.
        pet.style.transition = "none"; pet.style.transform = "none"; perch(true);
        const home = pet.getBoundingClientRect();
        pet.style.transform = "translate("+(before.left-home.left)+"px,"+(before.top-home.top)+"px)";
        await travel(0,0,travelTime(0,0));
        pet.style.removeProperty("transition"); pet.style.removeProperty("transform");
    }
    function pawprints(from, to) {
        const marks = [];
        const steps = Math.min(14, Math.max(2, Math.floor(Math.hypot(to.x-from.x,to.y-from.y)/32)));
        for (let i=1;i<steps;i++) {
            const mark = document.createElement("span");
            mark.className = "wc-pawprint";
            mark.setAttribute("aria-hidden","true");
            mark.innerHTML = prefs.pet === "goat" ? '<svg viewBox="0 0 20 20"><path d="M4 3 Q9 2 9 9 L8 16 Q3 17 3 11Z M11 9 Q11 2 16 3 L17 11 Q17 17 12 16Z"/></svg>' : '<svg viewBox="0 0 20 20"><ellipse cx="10" cy="13" rx="5" ry="4"/><circle cx="4" cy="7" r="2.4"/><circle cx="9" cy="4" r="2.4"/><circle cx="15" cy="6" r="2.4"/></svg>';
            mark.style.left = (from.x+(to.x-from.x)*i/steps) + "px";
            mark.style.top = (from.y+(to.y-from.y)*i/steps+ (i%2?5:-5)) + "px";
            mark.style.animationDelay = (i/steps*.7)+"s";
            document.body.append(mark); marks.push(mark);
        }
        return marks;
    }
    function targetRect(target) {
        const r = target.range.getBoundingClientRect();
        const editor = pageEl.getBoundingClientRect();
        const height = window.visualViewport?.height || innerHeight;
        if (!r.width || !r.height || r.bottom < Math.max(0,editor.top) || r.top > Math.min(height,editor.bottom)) return null;
        return r;
    }
    function fling(word, rect) {
        if (!rect || reduced()) return;
        const ghost = document.createElement("span");
        ghost.className = "wc-removed-word" + (prefs.pet === "goat" ? " wg-eaten-word" : "") + (motionOverride ? " wc-motion-override" : "");
        ghost.textContent = word; ghost.setAttribute("aria-hidden","true");
        const style = getComputedStyle(pageEl);
        ghost.style.font = style.font;
        ghost.style.color = style.color;
        ghost.style.left = rect.left+"px"; ghost.style.top = rect.top+"px";
        if (prefs.pet === "goat") {
            const g = pet.getBoundingClientRect();
            ghost.style.setProperty("--wg-bite-x", (g.left+g.width*.23-rect.left-rect.width/2)+"px");
            ghost.style.setProperty("--wg-bite-y", (g.top+g.height*.82-rect.top-rect.height/2)+"px");
        }
        document.body.append(ghost);
        ghost.addEventListener("animationend",()=>ghost.remove(),{once:true});
        setTimeout(()=>ghost.remove(),1800);
    }
    function deleteAtContact(target) {
        if (!valid(target)) return false;
        const range = target.range.cloneRange(), sel = document.getSelection();
        const saved = sel?.rangeCount && pageEl.contains(sel.anchorNode) && pageEl.contains(sel.focusNode) ? sel.getRangeAt(0).cloneRange() : null;
        const restore = range.cloneRange(); restore.collapse(true);
        const rect = range.getBoundingClientRect();
        removing = true;
        try {
            // Live saved range adjusts to deletion, so typing can continue during the hunt.
            range.deleteContents();
            if (saved && pageEl.contains(saved.startContainer) && pageEl.contains(saved.endContainer)) {
                sel.removeAllRanges(); sel.addRange(saved);
            }
            lastRemoval = { word: target.word, range: restore, html: pageEl.innerHTML, native: false };
            onRemoval?.();
            fling(target.word,rect);
            message.textContent = (prefs.pet === 'goat' ? 'Goat ate ' : 'Cat swatted ')+target.word+'.';
            // No visual notification: keep only an accessible announcement and keyboard undo.
            return true;
        } finally { removing = false; }
    }
    async function hunt(target) {
        if (!valid(target)) return;
        if (reduced()) { deleteAtContact(target); return; }
        let rect = targetRect(target);
        if (!rect) return; // Do not silently remove a word that the writer cannot see.
        hunting = true; clearTimeout(idleTimer); clearTimeout(poseTimer);
        pet.classList.add("wc-hunting");
        pet.style.transform = "";
        perch(true);
        const home = pet.getBoundingClientRect();
        const width = home.width, height = width*100/140;
        // Both sprite viewBoxes have different heights; preserve the bottom anchor.
        const baseTop = home.bottom-height;
        const destination = r => ({x: Math.max(4,Math.min(innerWidth-width-4,prefs.pet === "goat" ? r.left+r.width/2-width*.23 : r.right-6)), y: Math.max(4,Math.min((window.visualViewport?.height||innerHeight)-height-4,r.top-height*(prefs.pet === "goat" ? .72 : .43)))});
        let marks = [];
        try {
            stage("stand"); await wait(240);
            if (!valid(target) || reduced()) return;
            rect = targetRect(target); if (!rect) return;
            let dest = destination(rect);
            stage("walk");
            marks = pawprints({x:home.left+width*.5,y:home.bottom-7},{x:dest.x+width*.5,y:dest.y+height-7});
            await travel(dest.x-home.left,dest.y-baseTop,travelTime(dest.x-home.left,dest.y-baseTop));
            if (!valid(target) || reduced()) return;
            rect = targetRect(target); if (!rect) return;
            const next = destination(rect);
            if (Math.hypot(next.x-dest.x,next.y-dest.y)>12) {
                await travel(next.x-home.left,next.y-baseTop,travelTime(next.x-home.left,next.y-baseTop));
            }
            stage("crouch"); await wait(350);
            if (!valid(target) || !targetRect(target) || reduced()) return;
            stage(prefs.pet === "goat" ? "eat" : "swat"); await wait(480);
            const contact = valid(target) && targetRect(target);
            if (contact && !reduced()) {
                const point = destination(contact);
                if (Math.hypot(point.x-next.x,point.y-next.y)<=24) deleteAtContact(target);
                else pending.push(target);
            }
            await wait(prefs.pet === "goat" ? 950 : 500);
        } finally {
            await walkHome();
            pet.classList.remove("wc-hunting"); stage("sleep"); perch(true);
            marks.forEach(mark=>mark.remove());
            hunting = false; refresh(); schedule();
        }
    }
    async function drain() {
        if (hunting || removing || draining) return;
        draining = true;
        try {
            while (pending.length) {
                activeTarget = pending.shift();
                try { await hunt(activeTarget); } catch (err) { console.warn("[Writing Companion]",err); }
                activeTarget = null;
            }
        } finally { draining = false; }
    }
    function enqueue(target) {
        if (!valid(target)) return;
        if ([activeTarget,...pending].some(p=>p && p.range.startContainer===target.range.startContainer && p.range.startOffset===target.range.startOffset)) return;
        pending.push(target); void drain();
    }
    function checkTypedWord(event) {
        clearTimeout(inputTimer);
        if (removing || event?.isComposing || !prefs.enabled || !prefs.repeats) return;
        if (event?.inputType && !["insertText","insertCompositionText","insertReplacementText"].includes(event.inputType)) return;
        const hit = candidate();
        if (hit) inputTimer = setTimeout(()=>enqueue(hit),hit.completed?0:240);
    }
    pageEl.addEventListener("input",checkTypedWord);
    pageEl.addEventListener("compositionend",checkTypedWord);
    // Ctrl/Cmd+Z restores a just-swatted word without undoing unrelated typing.
    pageEl.addEventListener("keydown", event => {
        if (!(event.ctrlKey||event.metaKey) || event.shiftKey || event.key.toLowerCase()!=="z" || !lastRemoval || pageEl.innerHTML!==lastRemoval.html) return;
        event.preventDefault(); event.stopImmediatePropagation(); undo.click();
    },true);
    undo.addEventListener("click", () => {
        const item = lastRemoval;
        if (!item || pageEl.innerHTML !== item.html || !pageEl.contains(item.range.startContainer)) {
            message.textContent = "Use your editor’s Undo to restore the word."; return;
        }
        removing = true;
        try {
            pageEl.focus();
            const sel = document.getSelection(); sel.removeAllRanges(); sel.addRange(item.range);
            let restored = false;
            if (item.native) { try { restored = document.execCommand("undo", false, null); } catch {} }
            if (!restored || pageEl.innerHTML === item.html) {
                item.range.insertNode(document.createTextNode(item.word));
                item.range.collapse(false); sel.removeAllRanges(); sel.addRange(item.range);
            }
            onRemoval?.(); lastRemoval = null; hideNotice();
        } finally { removing = false; }
    });
    dialog.querySelector("[data-swat-preview]").addEventListener("click", () => {
        if (!prefs.enabled || reduced() || hunting) return;
        dialog.close();
        const preview = document.createElement("span");
        const sampleWord = personalWords.values().next().value || "smirked";
        preview.textContent = sampleWord; preview.className = "wc-preview-target"; document.body.append(preview);
        const range = document.createRange(); range.selectNodeContents(preview);
        // Preview never touches the manuscript.
        hunting = true; clearTimeout(idleTimer); pet.classList.add("wc-hunting");
        void (async()=>{
            try {
                stage("stand"); await wait(240);
                const h=pet.getBoundingClientRect(), q=preview.getBoundingClientRect();
                const x=(prefs.pet==="goat"?q.left+q.width/2-h.width*.23:q.right)-h.left;
                const y=q.top-h.top-(prefs.pet==="goat"?h.height*.72:18);
                stage("walk"); await travel(x,y,travelTime(x,y));
                stage("crouch"); await wait(350);
                stage(prefs.pet==="goat"?"eat":"swat"); await wait(480);
                fling(sampleWord,preview.getBoundingClientRect()); preview.remove();
                await wait(prefs.pet==="goat"?950:500);
            } finally {
                preview.remove(); await walkHome(); pet.classList.remove("wc-hunting");
                hunting=false; stage("sleep"); refresh(); schedule(); void drain();
            }
        })();
    });
    document.addEventListener("visibilitychange", refresh);
    motion.addEventListener("change", () => { refresh(); schedule(); });
    const observer = new MutationObserver(refresh);
    for (let el = pageEl; el; el = el.parentElement) observer.observe(el, { attributes: true, attributeFilter: ["class", "hidden", "style"] });
    let perchFrame = null;
    function schedulePerch() {
        if (perchFrame !== null || !prefs.enabled || hunting || document.hidden) return;
        perchFrame = requestAnimationFrame(() => {
            perchFrame = null;
            if (prefs.enabled && !document.hidden) perch();
        });
    }
    window.addEventListener("resize", schedulePerch);
    window.addEventListener("scroll", schedulePerch, { passive: true, capture: true });
    window.visualViewport?.addEventListener("resize", schedulePerch);
    window.visualViewport?.addEventListener("scroll", schedulePerch);
    if (toolbar && typeof ResizeObserver !== "undefined") new ResizeObserver(schedulePerch).observe(toolbar);
    pet.dataset.pose = "sleep"; refresh(); schedule();
}
