const SVG = 'http://www.w3.org/2000/svg';
const BLOCKS = 'p,li,blockquote,div,pre,h1,h2,h3,h4,h5,h6';

function svg(tag, attributes = {}) {
    const node = document.createElementNS(SVG, tag);
    for (const [key, value] of Object.entries(attributes)) node.setAttribute(key, value);
    return node;
}

export function arrowLabel(entry) {
    const { from, to, action } = entry.arrow;
    return action === 'swap' ? `Switch paragraphs ${from.number} ↔ ${to.number}`
        : `Move paragraph ${from.number} ${action} paragraph ${to.number}`;
}

export function createParagraphArrows({ paper, host, button, prompt, onCreate, onSelect, onMessage }) {
    let blocks = [], entries = [], choosing = false, source = null, frame, selectedId;
    const layer = svg('svg', { class: 'paragraph-arrows', 'aria-label': 'Paragraph arrows' });
    host.append(layer);

    function stop() {
        choosing = false;
        source = null;
        button.setAttribute('aria-pressed', 'false');
        prompt.hidden = true;
        paper.classList.remove('choosing-paragraphs');
        for (const { node } of blocks) {
            node.classList.remove('arrow-source');
            node.removeAttribute('tabindex');
            node.removeAttribute('role');
            node.removeAttribute('aria-label');
        }
    }

    function anchor(block) {
        return { start: block.start, end: block.end, number: block.number, quote: block.quote };
    }

    function choose(block) {
        if (!block) return;
        if (!source) {
            source = block;
            block.node.classList.add('arrow-source');
            prompt.querySelector('span').textContent = `Paragraph ${block.number} selected. Now choose the destination paragraph.`;
            return;
        }
        if (source === block) {
            prompt.querySelector('span').textContent = 'Choose a different paragraph for the other end of the arrow.';
            return;
        }
        const from = anchor(source), to = anchor(block);
        stop();
        onCreate({ start: from.start, end: from.end, quote: from.quote, change: 'Arrow', kind: 'Comment',
            arrow: { from, to, action: 'before' } });
    }

    function draw() {
        frame = null;
        layer.replaceChildren();
        if (!blocks.length || !entries.length) return;
        const bounds = host.getBoundingClientRect();
        layer.setAttribute('viewBox', `0 0 ${bounds.width} ${bounds.height}`);
        const defs = svg('defs');
        const marker = svg('marker', { id: 'paragraph-arrow-head', viewBox: '0 0 10 10', refX: 9, refY: 5,
            markerWidth: 6, markerHeight: 6, orient: 'auto-start-reverse', markerUnits: 'strokeWidth' });
        marker.append(svg('path', { d: 'M1 1L9 5L1 9', class: 'arrow-head' }));
        defs.append(marker);
        layer.append(defs);
        const lanes = [];
        for (const entry of entries) {
            const from = blocks.find(block => block.start === entry.arrow.from.start && block.end === entry.arrow.from.end);
            const to = blocks.find(block => block.start === entry.arrow.to.start && block.end === entry.arrow.to.end);
            if (!from || !to) continue;
            const a = from.node.getBoundingClientRect(), b = to.node.getBoundingClientRect();
            const startY = a.top - bounds.top + Math.min(a.height / 2, 38);
            const action = entry.arrow.action;
            const endY = action === 'swap' ? b.top - bounds.top + Math.min(b.height / 2, 38)
                : (action === 'after' ? b.bottom - bounds.top + 6 : b.top - bounds.top - 6);
            const top = Math.min(startY, endY), bottom = Math.max(startY, endY);
            let lane = 0;
            while (lanes[lane]?.some(span => span.top <= bottom && span.bottom >= top)) lane++;
            (lanes[lane] ||= []).push({top, bottom});
            // All connectors stay in the reserved margin, including on phones.
            const edge = Math.max(10, Math.min(a.left, b.left) - bounds.left - 12);
            const bend = Math.max(3, edge - 12 - Math.min(lane, 3) * 5);
            const path = `M${edge} ${startY} C${bend} ${startY},${bend} ${endY},${edge} ${endY}`;
            const group = svg('g', { class: 'paragraph-connector', 'data-link': entry.id, tabindex: 0, role: 'button',
                'aria-label': arrowLabel(entry) + (entry.body ? '. ' + entry.body : '. Open the linked review card') });
            group.classList.toggle('selected', selectedId === entry.id);
            const title = svg('title');
            title.textContent = arrowLabel(entry);
            const line = svg('path', { d: path, class: 'arrow-line', 'marker-end': 'url(#paragraph-arrow-head)' });
            if (action === 'swap') line.setAttribute('marker-start', 'url(#paragraph-arrow-head)');
            const hit = svg('path', { d: path, class: 'arrow-hit' });
            group.append(title, hit, line);
            if (action !== 'swap') group.append(svg('path', { d: `M${edge - 2} ${endY}h15`, class: 'arrow-destination' }));
            group.addEventListener('click', () => onSelect(entry.id));
            group.addEventListener('keydown', event => {
                if (!['Enter', ' '].includes(event.key)) return;
                event.preventDefault();
                onSelect(entry.id);
            });
            layer.append(group);
        }
    }

    function schedule() {
        if (!frame) frame = requestAnimationFrame(draw);
    }
    new ResizeObserver(schedule).observe(host);
    paper.addEventListener('load', schedule, true);
    document.fonts?.ready.then(schedule);
    prompt.querySelector('button').onclick = stop;
    document.addEventListener('keydown', event => {
        if (!choosing) return;
        if (event.key === 'Escape') { stop(); return; }
        if (!['Enter', ' '].includes(event.key)) return;
        const block = blocks.find(item => item.node === event.target);
        if (block) { event.preventDefault(); choose(block); }
    });

    return {
        prepare() {
            stop();
            selectedId = null;
            blocks = [];
            // Paragraph identities use the same immutable text offsets as red edits.
            const byNode = new Map();
            for (const node of paper.querySelectorAll(BLOCKS)) {
                if (node.querySelector(BLOCKS) || !node.textContent.trim()) continue;
                const block = { node, quote: node.textContent, number: blocks.length + 1 };
                blocks.push(block);
                byNode.set(node, block);
            }
            const walker = document.createTreeWalker(paper, NodeFilter.SHOW_TEXT);
            let offset = 0;
            while (walker.nextNode()) {
                const node = walker.currentNode;
                const block = byNode.get(node.parentElement.closest(BLOCKS));
                if (block) { block.start ??= offset; block.end = offset + node.length; }
                offset += node.length;
            }
        },
        render(rows) {
            entries = rows.filter(entry => entry.change === 'Arrow' && entry.arrow);
            host.classList.toggle('has-paragraph-arrows', entries.length > 0);
            schedule();
        },
        start() {
            if (choosing) { stop(); return; }
            if (blocks.length < 2) { onMessage('Add at least two paragraphs in the writing editor to connect them.'); return; }
            onMessage();
            choosing = true;
            source = null;
            button.setAttribute('aria-pressed', 'true');
            prompt.hidden = false;
            prompt.querySelector('span').textContent = 'Choose the paragraph to move, then choose the destination paragraph. You can also mark a switch.';
            paper.classList.add('choosing-paragraphs');
            for (const block of blocks) {
                block.node.setAttribute('tabindex', '0');
                block.node.setAttribute('role', 'button');
                block.node.setAttribute('aria-label', `Choose paragraph ${block.number}`);
            }
        },
        pick(event) {
            if (!choosing) return false;
            choose(blocks.find(block => block.node.contains(event.target)));
            return true;
        },
        highlight(id, scroll) {
            selectedId = id;
            const entry = entries.find(row => row.id === id);
            for (const block of blocks) {
                const selected = entry && [entry.arrow.from, entry.arrow.to].some(anchor => anchor.start === block.start && anchor.end === block.end);
                block.node.classList.toggle('arrow-linked', Boolean(selected));
            }
            if (entry && scroll) blocks.find(block => block.start === entry.arrow.from.start)?.node.scrollIntoView({ block: 'center' });
            return Boolean(entry);
        },
        stop
    };
}
