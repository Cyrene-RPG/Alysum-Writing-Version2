const SVG_NS = 'http://www.w3.org/2000/svg';
const ASSET = '/applications/editor/assets/quill/feather-real.png';
let nextId = 0;

function svgElement(name, attributes) {
    const el = document.createElementNS(SVG_NS, name);
    for (const [key, value] of Object.entries(attributes)) el.setAttribute(key, value);
    return el;
}

// The photographic nib is at (16, 1432). Anchor it exactly at the caret,
// independently of the PNG's transparent margins and the user's feather color.
export function createQuillFeather() {
    const motion = document.createElement('div');
    motion.className = 'writer-quill-motion';
    const svg = svgElement('svg', { viewBox: '0 0 1086 1448', preserveAspectRatio: 'none', 'aria-hidden': 'true', focusable: 'false' });
    const id = `quill-tint-${++nextId}`;
    const defs = svgElement('defs', {});
    const filter = svgElement('filter', { id, 'color-interpolation-filters': 'sRGB' });
    const matrix = svgElement('feColorMatrix', { type: 'matrix' });
    filter.append(matrix);
    const gradient = svgElement('linearGradient', { id: `${id}-fade`, x1: '0', y1: '0', x2: '0', y2: '1' });
    gradient.append(svgElement('stop', {offset:'0.7', 'stop-color':'white'}), svgElement('stop', {offset:'0.86', 'stop-color':'black'}));
    const mask = svgElement('mask', {id: `${id}-vane`});
    mask.append(svgElement('rect', {width:'1086', height:'1448', fill:`url(#${id}-fade)`}));
    defs.append(filter, gradient, mask);
    svg.append(defs);
    svg.append(svgElement('image', {href: ASSET, x: '-16', y: '16', width:'1086', height:'1448'}));
    const image = svgElement('image', { href: ASSET, x: '-16', y: '16', width: '1086', height: '1448', filter: `url(#${id})`, mask: `url(#${id}-vane)` });
    svg.append(image);
    motion.append(svg);
    return {
        element: motion,
        setColor(hex) {
            const [r, g, b] = hex.match(/[a-f\d]{2}/gi).map(value => parseInt(value, 16) / 255);
            // Multiply the original photographic luminance by the dye color.
            // The dark ink nib stays dark, and barbs retain their tonal detail.
            matrix.setAttribute('values', [r, g, b].map(c => `${0.2126*c} ${0.7152*c} ${0.0722*c} 0 0`).join(' ') + ' 0 0 0 1 0');
        },
    };
}
