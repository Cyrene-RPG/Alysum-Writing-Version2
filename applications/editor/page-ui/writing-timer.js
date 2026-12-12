const twoDigits = number => String(number).padStart(2, "0");
const units = ["Hours", "Minutes", "Seconds"];
const presets = [10, 15, 20, 30, 45];
const goals = [250, 500, 1000, 2000];

function clock(seconds) {
    const hours = Math.floor(seconds / 3600);
    return [hours, Math.floor(seconds / 60) % 60, seconds % 60].map(twoDigits).join(":");
}

function makeWheel(label, limit) {
    const values = Array.from({ length: limit }, (_, i) => `<span aria-hidden="true">${twoDigits(i)}</span>`);
    return `<div><div class="wt-wheel" role="spinbutton" aria-label="${label}" tabindex="0"
        aria-valuemin="0" aria-valuemax="${limit - 1}">${values.join("")}</div>${label}</div>`;
}

export function mountWritingTimer(userId, bookId) {
    const button = document.getElementById("writing-timer");
    if (!button) return { record() {} };
    const key = JSON.stringify(["alysum-writing-timer", userId || "local", bookId]);
    const status = document.createElement("button");
    status.type = "button";
    status.className = "quote-button wt-status";
    status.setAttribute("aria-haspopup", "dialog");
    status.hidden = true;
    document.getElementById("editorPrimaryActions").prepend(status);

    const notice = document.createElement("div");
    notice.className = "wt-notice";
    notice.setAttribute("popover", "manual");
    notice.innerHTML = `
        <button type="button" aria-label="Dismiss results">×</button>
        <div role="status" aria-atomic="true"></div>
        <div class="wt-confetti" aria-hidden="true"></div>`;
    const confetti = notice.querySelector(".wt-confetti");
    for (let i = 0; i < 24; i++) {
        const piece = document.createElement("i");
        piece.style.setProperty("--x", (i * 37 % 100) + "%");
        piece.style.setProperty("--delay", (i % 7) * 95 + "ms");
        piece.style.setProperty("--angle", i * 53 + "deg");
        confetti.append(piece);
    }
    notice.hidden = true;
    document.body.append(notice);
    let noticeTimeout;

    const dialog = document.createElement("dialog");
    dialog.className = "writing-timer";
    dialog.setAttribute("aria-labelledby", "wt-title");
    dialog.innerHTML = `
        <header><h2 id="wt-title">Timer</h2><button type="button" data-close aria-label="Close timer">×</button></header>
        <div data-setup>
            <div class="wt-modes">
                <button data-mode="countdown">Countdown</button><button data-mode="stopwatch">Stopwatch</button>
            </div>
            <div data-duration>
                <div class="wt-wheels">${units.map((label, i) => makeWheel(label, i ? 60 : 24)).join("")}</div>
                <div class="wt-row">${presets.map(n => `<button data-minutes="${n}">${n}m</button>`).join("")}</div>
            </div>
            <div class="wt-clock" data-zero hidden>00:00:00</div>
            <fieldset>
                <legend>Word target <small>(optional)</small></legend>
                <div class="wt-row">
                    ${goals.map(n => `<button data-goal="${n}">${n.toLocaleString("en-US")}</button>`).join("")}
                    <button data-custom aria-label="Custom word target">✎</button>
                </div>
                <input hidden type="number" min="1" max="999999" step="1" inputmode="numeric"
                    placeholder="Enter a word target" aria-label="Word target">
            </fieldset>
        </div>
        <div data-session hidden>
            <p data-state></p>
            <div class="wt-clock" role="timer"></div>
            <div data-summary hidden></div>
            <p data-words></p>
            <progress hidden aria-label="Word target progress"></progress>
        </div>
        <footer><button data-reset hidden>Reset</button><button data-action>Start</button></footer>`;
    document.body.append(dialog);
    const find = selector => dialog.querySelector(selector);
    const wheels = [...dialog.querySelectorAll(".wt-wheel")];
    const custom = find("input");
    const action = find("[data-action]");
    const reset = find("[data-reset]");
    const progress = find("progress");
    let mode = "countdown";
    let duration = 1200;
    let goal = 0;
    let session = null;
    let tick;
    try { session = JSON.parse(sessionStorage.getItem(key)); } catch { /* Use this page only. */ }

    if (session) {
        // Earlier timers only retained the net total.
        if (session.written == null) {
            session.partial = true;
            session.written = 0;
            session.deleted = 0;
        }
        mode = session.limit ? "countdown" : "stopwatch";
        if (session.limit) duration = session.limit / 1000;
        goal = session.goal;
        if (goal && !goals.includes(goal)) {
            custom.hidden = false;
            custom.value = String(goal);
        }
    }

    function save() {
        try {
            if (session) sessionStorage.setItem(key, JSON.stringify(session));
            else sessionStorage.removeItem(key);
        } catch { /* The timer also works without storage. */ }
    }

    function updateSetup() {
        const countdown = mode === "countdown";
        find("[data-duration]").hidden = !countdown;
        find("[data-zero]").hidden = countdown;
        for (const item of dialog.querySelectorAll("[data-mode]")) {
            item.setAttribute("aria-pressed", String(item.dataset.mode === mode));
        }
        for (const item of dialog.querySelectorAll("[data-minutes]")) {
            item.setAttribute("aria-pressed", String(Number(item.dataset.minutes) * 60 === duration));
        }
        for (const item of dialog.querySelectorAll("[data-goal]")) {
            item.setAttribute("aria-pressed", String(custom.hidden && Number(item.dataset.goal) === goal));
        }
        find("[data-custom]").setAttribute("aria-pressed", String(!custom.hidden));
        action.disabled = (countdown && !duration) || (!custom.hidden && !custom.validity.valid);
    }

    function positionWheels() {
        if (!dialog.open || mode !== "countdown" || session) return;
        clock(duration).split(":").forEach((value, i) => {
            const wheel = wheels[i];
            wheel.scrollTop = Number(value) * wheel.firstElementChild.offsetHeight;
            wheel.setAttribute("aria-valuenow", String(Number(value)));
        });
    }

    wheels.forEach((wheel, index) => {
        const step = [3600, 60, 1][index];
        function select(value) {
            const next = Math.max(0, Math.min(value, wheel.childElementCount - 1));
            duration += (next - Math.floor(duration / step) % wheel.childElementCount) * step;
            wheel.setAttribute("aria-valuenow", String(next));
            updateSetup();
        }
        wheel.addEventListener("scroll", () => {
            const height = wheel.firstElementChild.offsetHeight;
            if (height) select(Math.round(wheel.scrollTop / height));
        });
        wheel.addEventListener("click", event => {
            if (event.target === wheel) return;
            select(Number(event.target.textContent));
            positionWheels();
        });
        wheel.addEventListener("keydown", event => {
            if (!["ArrowUp", "ArrowDown", "Home", "End"].includes(event.key)) return;
            event.preventDefault();
            const current = Number(wheel.getAttribute("aria-valuenow"));
            const values = { ArrowUp: current + 1, ArrowDown: current - 1, Home: 0, End: wheel.childElementCount - 1 };
            select(values[event.key]);
            positionWheels();
        });
    });
    dialog.querySelectorAll("[data-mode]").forEach(item => item.onclick = () => {
        mode = item.dataset.mode;
        updateSetup();
        positionWheels();
    });
    dialog.querySelectorAll("[data-minutes]").forEach(item => item.onclick = () => {
        duration = Number(item.dataset.minutes) * 60;
        updateSetup();
        positionWheels();
    });
    dialog.querySelectorAll("[data-goal]").forEach(item => item.onclick = () => {
        const value = Number(item.dataset.goal);
        goal = custom.hidden && goal === value ? 0 : value;
        custom.hidden = true;
        updateSetup();
    });
    find("[data-custom]").onclick = () => {
        custom.hidden = !custom.hidden;
        goal = 0;
        if (!custom.hidden) custom.focus();
        updateSetup();
    };
    custom.oninput = updateSetup;
    find("[data-close]").onclick = () => dialog.close();

    function elapsed() {
        return session.elapsed + (session.started === null ? 0 : Math.max(0, Date.now() - session.started));
    }

    function dismiss() {
        clearTimeout(noticeTimeout);
        if (notice.hidePopover && notice.matches(":popover-open")) notice.hidePopover();
        notice.hidden = true;
    }
    notice.querySelector("button").onclick = dismiss;

    function results() {
        const card = document.createElement("div");
        card.className = "wt-results";
        const reached = session.goal > 0 && session.words >= session.goal;
        card.innerHTML = `
            <div class="wt-medal" aria-hidden="true"><span>★</span></div>
            <div class="wt-kicker">Time’s up</div>
            <strong class="wt-headline">${reached ? "Goal smashed!" : "Sprint complete!"}</strong>
            <div class="wt-scores">
                <div><b>${session.written.toLocaleString()}</b> ${session.written === 1 ? "word" : "words"} written</div>
                <div><b>${session.deleted.toLocaleString()}</b> ${session.deleted === 1 ? "word" : "words"} deleted</div>
            </div>
            ${session.partial ? "<small>Counts since the update</small>" : ""}`;
        return card;
    }

    function render() {
        clearTimeout(tick);
        find("[data-setup]").hidden = !!session;
        find("[data-session]").hidden = reset.hidden = status.hidden = !session;
        if (!session) {
            action.textContent = "Start";
            updateSetup();
            positionWheels();
            return;
        }
        const ms = elapsed();
        const done = session.limit > 0 && ms >= session.limit;
        if (done && !session.announced && !document.hidden) {
            session.announced = true;
            save();
            notice.querySelector("[role=status]").replaceChildren(results());
            notice.hidden = false;
            if (dialog.open) {
                notice.hidden = true;
            } else {
                notice.showPopover?.();
                noticeTimeout = setTimeout(dismiss, 10000);
            }
        }
        const running = session.started !== null && !done;
        const seconds = session.limit ? Math.max(0, Math.ceil((session.limit - ms) / 1000)) : Math.floor(ms / 1000);
        const time = clock(seconds);
        const words = Math.max(0, session.words);
        const reached = session.goal && words >= session.goal;
        const label = session.limit ? "Countdown" : "Stopwatch";
        const state = done ? "Time’s up" : running ? label : "Paused";
        status.textContent = done ? state : (running ? "" : "Paused · ") + time;
        if (reached) status.textContent += " ✓";
        if (running) tick = setTimeout(render, 1000 - ms % 1000);
        if (!dialog.open) return;
        find("[data-state]").textContent = state;
        find("[role=timer]").textContent = time;
        find("[data-summary]").hidden = !done;
        find("[data-state]").hidden = find("[role=timer]").hidden = done;
        if (done) find("[data-summary]").replaceChildren(results());
        find("[data-words]").hidden = done && !session.goal;
        find("[data-words]").textContent = words.toLocaleString() +
            (session.goal ? " / " + session.goal.toLocaleString() : "") + " words" + (reached ? " · Target reached" : "");
        progress.hidden = !session.goal;
        progress.max = session.goal || 1;
        progress.value = words;
        action.disabled = false;
        action.textContent = done ? "Done" : running ? "Pause" : "Resume";
    }

    function open() {
        dismiss();
        dialog.showModal();
        render();
    }
    button.onclick = status.onclick = open;
    reset.onclick = () => {
        dismiss();
        session = null;
        save();
        render();
    };
    action.onclick = () => {
        if (!session) {
            session = { limit: mode === "countdown" ? duration * 1000 : 0, started: Date.now(),
                elapsed: 0, words: 0, written: 0, deleted: 0, goal: custom.hidden ? goal : Number(custom.value) };
            dialog.close();
        } else if (session.limit && elapsed() >= session.limit) {
            reset.click();
            dialog.close();
            return;
        } else if (session.started === null) {
            session.started = Date.now();
            dialog.close();
        } else {
            session.elapsed = elapsed();
            session.started = null;
        }
        save();
        render();
    };
    document.addEventListener("visibilitychange", render);
    window.addEventListener("pageshow", render);
    render();
    return {
        record(delta) {
            if (!session || session.started === null || (session.limit && elapsed() >= session.limit)) return;
            session.written += Math.max(0, delta);
            session.deleted += Math.max(0, -delta);
            session.words += delta;
            save();
        }
    };
}
