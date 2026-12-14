let tutorialCount = 0;
/** Nonmodal tutorial chrome shared by Studio and the editor. No product state. */
export function mountTutorial({ onPause, guideUrl = "/tutorial", label = "FIRST CHAPTER" } = {}) {
    const titleId = `tutorial-title-${++tutorialCount}`;
    const copyId = `tutorial-copy-${tutorialCount}`;
    const card = document.createElement("section");
    card.className = "tutorial-card";
    card.hidden = true;
    card.setAttribute("role", "dialog");
    card.setAttribute("aria-modal", "false");
    card.setAttribute("aria-labelledby", titleId);
    card.setAttribute("aria-describedby", copyId);
    card.innerHTML = `
        <div class="tutorial-card-top"><span class="tutorial-eyebrow">FIRST CHAPTER</span><button type="button" class="tutorial-close" aria-label="Pause tutorial">×</button></div>
        <p class="tutorial-progress" role="status" aria-live="polite"></p>
        <progress class="tutorial-meter" aria-label="Tutorial progress" max="7" value="1"></progress>
        <h2 id="${titleId}" tabindex="-1"></h2>
        <p id="${copyId}" class="tutorial-copy"></p>
        <p class="tutorial-error" role="alert" hidden></p>
        <div class="tutorial-actions"><button type="button" class="tutorial-back">Back</button><button type="button" class="tutorial-secondary" hidden></button><button type="button" class="tutorial-next"></button></div>
        <a class="tutorial-guide">Read the getting-started guide ↗</a>`;
    card.querySelector(".tutorial-guide").href = guideUrl;
    card.querySelector(".tutorial-eyebrow").textContent = label;
    // Keep the current editor open while consulting the guide.
    card.querySelector(".tutorial-guide").target = "_blank";
    card.querySelector(".tutorial-guide").rel = "noopener";
    document.body.append(card);
    const title = card.querySelector("h2");
    const copy = card.querySelector(".tutorial-copy");
    const next = card.querySelector(".tutorial-next");
    const secondary = card.querySelector(".tutorial-secondary");
    const back = card.querySelector(".tutorial-back");
    const error = card.querySelector(".tutorial-error");
    let target, targetSelector, opener, renderTurn = 0;

    function clearTarget() {
        target?.classList.remove("tutorial-target");
        target = null;
    }
    function position() {
        if (card.hidden) return;
        if (targetSelector && document.querySelector(targetSelector) !== target) {
            clearTarget();
            target = document.querySelector(targetSelector);
            target?.classList.add("tutorial-target");
        }
        const viewport = window.visualViewport;
        const left = viewport?.offsetLeft || 0;
        const top = viewport?.offsetTop || 0;
        const width = viewport?.width || window.innerWidth;
        const height = viewport?.height || window.innerHeight;
        const margin = 16;
        card.style.maxHeight = `${Math.max(120, height - margin * 2)}px`;
        card.style.width = `${Math.min(352, width - margin * 2)}px`;
        const box = card.getBoundingClientRect();
        let x = left + width - box.width - margin;
        let y = top + height - box.height - margin;
        const anchor = target?.getBoundingClientRect();
        if (anchor) {
            if (anchor.right + box.width + margin * 2 <= left + width) {
                x = anchor.right + margin;
                y = Math.max(top + margin, Math.min(anchor.top, y));
            } else if (anchor.left - box.width - margin >= left + margin) {
                x = anchor.left - box.width - margin;
                y = Math.max(top + margin, Math.min(anchor.top, y));
            } else if (anchor.bottom > y && anchor.top - box.height - margin >= top + margin) {
                y = anchor.top - box.height - margin;
            }
        }
        card.style.left = `${Math.max(left + margin, x)}px`;
        card.style.top = `${Math.max(top + margin, y)}px`;
    }
    function hide({ restoreFocus = false } = {}) {
        renderTurn++;
        card.hidden = true;
        clearTarget();
        targetSelector = null;
        document.body.append(card);
        if (restoreFocus && opener?.isConnected) opener.focus();
    }
    function pause() {
        if (card.hidden) return;
        onPause?.();
        hide({ restoreFocus: true });
    }
    card.querySelector(".tutorial-close").addEventListener("click", pause);
    function onKeydown(event) {
        if (card.hidden || event.key !== "Escape") return;
        // Let an unrelated modal handle its own Escape key.
        const modal = document.querySelector("dialog[open]");
        if (modal && !modal.contains(card)) return;
        event.preventDefault();
        event.stopPropagation();
        pause();
    }
    document.addEventListener("keydown", onKeydown, true);
    window.addEventListener("resize", position);
    document.addEventListener("scroll", position, true);
    window.visualViewport?.addEventListener("resize", position);
    window.visualViewport?.addEventListener("scroll", position);
    const resizeObserver = typeof window.ResizeObserver === "function" ? new window.ResizeObserver(position) : null;
    resizeObserver?.observe(card);

    return {
        hide,
        refresh: position,
        show({ step, heading, body, target: anchor, host = document.body, nextLabel = "Next", onNext, onBack, secondaryLabel, onSecondary, focus = true, scrollTarget = true }) {
            const turn = ++renderTurn;
            if (card.hidden) opener = document.activeElement;
            clearTarget();
            host.append(card); // A native modal's tutorial must live inside its top layer.
            card.hidden = false;
            title.textContent = heading;
            copy.textContent = body;
            card.querySelector(".tutorial-progress").textContent = `Step ${step + 1} of 7`;
            card.querySelector("progress").value = step + 1;
            error.hidden = true;
            next.hidden = !nextLabel;
            next.textContent = nextLabel || "";
            next.disabled = false;
            secondary.hidden = !secondaryLabel;
            secondary.textContent = secondaryLabel || "";
            secondary.disabled = false;
            back.hidden = !onBack;
            back.disabled = false;
            back.onclick = onBack || null;
            const perform = async action => {
                next.disabled = true;
                back.disabled = true;
                secondary.disabled = true;
                error.hidden = true;
                try { await action?.(); }
                catch (issue) {
                    error.textContent = issue?.message || "Please try this step again.";
                    error.hidden = false;
                    position();
                } finally {
                    if (turn === renderTurn) { next.disabled = false; back.disabled = false; secondary.disabled = false; }
                }
            };
            next.onclick = () => perform(onNext);
            secondary.onclick = () => perform(onSecondary);
            targetSelector = typeof anchor === "string" ? anchor : null;
            target = targetSelector ? document.querySelector(targetSelector) : anchor;
            if (target && target.getClientRects().length) {
                target.classList.add("tutorial-target");
                const bounds = target.getBoundingClientRect();
                if (scrollTarget && (bounds.top < -1 || bounds.top > window.innerHeight - 80)) target.scrollIntoView({ block: "center" });
            }
            position();
            if (focus) title.focus({ preventScroll: true });
        },
        destroy() {
            hide();
            card.remove();
            document.removeEventListener("keydown", onKeydown, true);
            window.removeEventListener("resize", position);
            document.removeEventListener("scroll", position, true);
            window.visualViewport?.removeEventListener("resize", position);
            window.visualViewport?.removeEventListener("scroll", position);
            resizeObserver?.disconnect();
        },
    };
}
