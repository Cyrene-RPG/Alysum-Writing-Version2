import {waitForBookPrintAssets} from './book-print.js?v=1';

const controls = document.getElementById('book-print-controls');
const status = controls.querySelector('[role="status"]');
const button = controls.querySelector('button');
let ready = false, eventSeen = false;

function requestPrint() {
    if (!ready) return;
    eventSeen = false;
    status.textContent = 'Opening the print screen…';
    try { window.focus(); window.print(); }
    catch { status.textContent = 'Use this browser’s Print option to print this page.'; }
    setTimeout(() => {
        if (!eventSeen) status.textContent = 'If no print screen appeared, tap Print again or use your browser’s Print option.';
    }, 1500);
}
button.onclick = requestPrint;
window.addEventListener('beforeprint', () => { eventSeen = true; });
window.addEventListener('afterprint', () => {
    eventSeen = true;
    status.textContent = 'Your print copy is ready. You can print again or close this tab.';
});

window.AlysumBookPrint = {
    async prepare(source) {
        ready = false; button.disabled = true;
        document.title = source.title;
        document.documentElement.lang = source.documentElement.lang || 'en';
        for (const node of source.head.querySelectorAll('style,link[rel="stylesheet"]')) {
            const clone = document.importNode(node, true);
            if (node.tagName === 'LINK') clone.href = node.href;
            document.head.append(clone);
        }
        // Controls follow the book pages, preserving left/right page parity.
        document.body.replaceChildren(...[...source.body.childNodes].map(node => document.importNode(node, true)), controls);
        await waitForBookPrintAssets(document);
        ready = true; button.disabled = false;
        requestPrint();
    }
};

function announceReady() {
    if (!window.opener) {
        status.textContent = 'Open Book Designer and choose Print to prepare your book here.';
        return;
    }
    window.opener.postMessage({type:'alysum:book-print-ready',jobId:location.hash.slice(1)},location.origin);
}
if (document.readyState === 'complete') setTimeout(announceReady, 0);
else window.addEventListener('load', () => setTimeout(announceReady, 0), {once:true});
