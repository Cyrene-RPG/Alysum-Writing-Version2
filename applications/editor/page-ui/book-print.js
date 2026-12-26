/** Wait for print resources in the document that will actually be printed. */
export async function waitForBookPrintAssets(doc) {
    let timeout;
    try {
        await Promise.race([
            (async () => {
                await Promise.all([...doc.querySelectorAll('link[rel="stylesheet"]')].map(link => link.sheet ? null : new Promise(resolve => {
                    link.addEventListener('load', resolve, {once:true});
                    // Retain the browser's normal font fallback if a web font is unavailable.
                    link.addEventListener('error', resolve, {once:true});
                })));
                doc.body.getBoundingClientRect();
                await doc.fonts.ready;
                await Promise.all([...doc.images].map(image => image.decode()));
            })(),
            new Promise((_, reject) => { timeout = setTimeout(() => reject(new Error('Print resources are taking too long to load. Please try again.')), 20000); })
        ]);
    } finally { clearTimeout(timeout); }
}

/** Reserve the mobile print tab during the tap, before layout or asset waits. */
export function createBookPrintJob({title = 'Alysum book', mobile = matchMedia('(max-width:660px), (max-width:950px) and (pointer:coarse)').matches} = {}) {
    let frame, win, doc, ready, readyTimer, receive, disposed = false;
    if (mobile) {
        const jobId = crypto.randomUUID();
        const url = new URL('/applications/editor/pages/book-print.html', location.origin);
        url.hash = jobId;
        ready = new Promise((resolve, reject) => {
            receive = event => {
                if (event.origin !== location.origin || event.source !== win || event.data?.type !== 'alysum:book-print-ready' || event.data.jobId !== jobId) return;
                clearTimeout(readyTimer); window.removeEventListener('message', receive);
                win.opener = null;
                resolve();
            };
            window.addEventListener('message', receive);
            readyTimer = setTimeout(() => reject(new Error('The print page could not load. Check your connection and try again.')), 20000);
        });
        // A validation failure can cancel before anyone awaits the loading tab.
        void ready.catch(() => {});
        win = window.open(url.href, '_blank');
        if (!win) {
            clearTimeout(readyTimer); window.removeEventListener('message', receive);
            throw new Error('The print window was blocked. Allow pop-ups for Alysum and tap Print again.');
        }
        doc = document.implementation.createHTMLDocument(title);
    } else {
        frame = document.createElement('iframe');
        frame.title = 'Book print copy';
        frame.style.cssText = 'position:fixed;left:-20000px;top:0;width:1200px;height:1200px;border:0';
        document.body.append(frame);
        win = frame.contentWindow;
        doc = win.document;
        doc.title = title;
    }
    function cancel() {
        if (disposed) return;
        disposed = true;
        clearTimeout(readyTimer);
        if (receive) window.removeEventListener('message', receive);
        if (frame) frame.remove();
        else if (!win.closed) win.close();
    }
    return {
        document: doc, window: win, mobile, cancel,
        async print() {
            try {
                if (disposed || win.closed) throw new Error('The print window was closed. Tap Print again.');
                if (mobile) {
                    await ready;
                    if (disposed || win.closed) throw new Error('The print window was closed. Tap Print again.');
                    await win.AlysumBookPrint.prepare(doc);
                } else {
                    const style = doc.createElement('style');
                    style.textContent = '@media print{html,body{margin:0!important;padding:0!important;zoom:1!important}.page:last-of-type,.sheet:last-of-type{break-after:auto!important}}';
                    doc.head.append(style);
                    await waitForBookPrintAssets(doc);
                    // Keep the print document alive after the dialog closes so the printer can finish the job.
                    win.addEventListener('afterprint', () => setTimeout(cancel, 60000), {once:true});
                    win.focus(); win.print();
                    if (!disposed) setTimeout(cancel, 600000);
                }
            } catch (error) { cancel(); throw error; }
        }
    };
}

export function copyBookPrintStyles(source, target) {
    target.documentElement.lang = source.documentElement.lang;
    for (const node of source.head.querySelectorAll('style:not([data-preview-appearance]),link[rel="stylesheet"]')) {
        if (node.hasAttribute('data-book-print-controls')) continue;
        const clone = target.importNode(node, true);
        if (node.tagName === 'LINK') clone.href = node.href;
        target.head.append(clone);
    }
}
