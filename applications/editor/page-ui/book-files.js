import { escapeText as xml } from "./book-interior.js";

function zipFile() {
    if (!window.JSZip) throw new Error("The export library could not load. Reconnect and reload the editor.");
    return new window.JSZip();
}

function download(blob, filename) {
    const link = document.createElement("a");
    link.href = URL.createObjectURL(blob);
    link.download = filename.replace(/[<>:"/\\|?*]/g, "-");
    document.body.append(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(link.href), 30000);
}

const mimeTypes = { "image/jpeg": "jpg", "image/png": "png", "image/gif": "gif", "image/webp": "webp" };

async function imageAsset(url) {
    const response = await fetch(url, { credentials: "omit" });
    if (!response.ok) throw new Error("A book image could not be downloaded.");
    const blob = await response.blob();
    if (!mimeTypes[blob.type]) throw new Error("Export images must be PNG, JPEG, GIF, or WebP.");
    return blob;
}

export async function exportEpub(sections, d) {
    const zip = zipFile();
    zip.file("mimetype", "application/epub+zip", { compression: "STORE" });
    zip.file(
        "META-INF/container.xml",
        '<?xml version="1.0"?><container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container"><rootfiles><rootfile full-path="book/content.opf" media-type="application/oebps-package+xml"/></rootfiles></container>',
    );
    const files = zip.folder("book");
    const manifest = [],
        spine = [],
        toc = [],
        assets = new Map();
    const item = (id, path, type, props = "") =>
        manifest.push(`<item id="${id}" href="${path}" media-type="${type}" ${props}/>`);
    const xhtml = (title, body) =>
        `<?xml version="1.0" encoding="UTF-8"?><html xmlns="http://www.w3.org/1999/xhtml" xmlns:epub="http://www.idpf.org/2007/ops" xml:lang="${xml(d.language)}"><head><title>${xml(title)}</title><link rel="stylesheet" href="style.css"/></head><body>${body}</body></html>`;
    let fontRule = "";
    if (
        d.font === "Uploaded font" &&
        d.fontFile &&
        ["woff", "woff2", "otf", "ttf"].includes(d.fontExtension)
    ) {
        const path = "typeface." + d.fontExtension;
        files.file(path, d.fontFile.split(",")[1], { base64: true });
        item("font", path, "font/" + d.fontExtension);
        fontRule = '@font-face{font-family:"Uploaded font";src:url("' + path + '")}';
    }
    files.file(
        "style.css",
        fontRule +
            `body{font-family:"${d.font}",serif;line-height:${d.leading};text-align:${d.align}}p{text-indent:${d.indent}em;margin:0 0 ${d.spacing}pt}h1,.scene{text-align:center;text-indent:0}img{max-width:100%;height:auto}i,em{font-style:italic}b,strong{font-weight:700}u{text-decoration:underline}sup{font-size:.62em;line-height:0;vertical-align:super}`,
    );
    item("css", "style.css", "text/css");
    for (const [index, section] of sections.entries()) {
        const div = document.createElement("div");
        div.innerHTML = section.html;
        for (const [index, rule] of [...div.querySelectorAll("hr")].entries()) {
            const p = document.createElement("p");
            p.className = "scene";
            p.textContent = section.ornaments?.[index] || d.ornament || " ";
            rule.replaceWith(p);
        }
        for (const image of div.querySelectorAll("img")) {
            const src = image.src;
            if (!assets.has(src)) {
                const blob = await imageAsset(src);
                const id = "image" + assets.size;
                const path = id + "." + mimeTypes[blob.type];
                files.file(path, await blob.arrayBuffer());
                item(id, path, blob.type);
                assets.set(src, path);
            }
            image.setAttribute("src", assets.get(src));
        }
        const id = "section" + index,
            path = id + ".xhtml";
        const body = [...div.childNodes].map((n) => new XMLSerializer().serializeToString(n)).join("");
        files.file(path, xhtml(section.title, "<h1>" + xml(section.title) + "</h1>" + body));
        item(id, path, "application/xhtml+xml");
        spine.push(`<itemref idref="${id}"/>`);
        toc.push(`<li><a href="${path}">${xml(section.title)}</a></li>`);
    }
    files.file(
        "nav.xhtml",
        xhtml("Contents", '<nav epub:type="toc"><h1>Contents</h1><ol>' + toc.join("") + "</ol></nav>"),
    );
    item("nav", "nav.xhtml", "application/xhtml+xml", 'properties="nav"');
    files.file(
        "content.opf",
        `<?xml version="1.0" encoding="UTF-8"?><package xmlns="http://www.idpf.org/2007/opf" version="3.0" unique-identifier="uid"><metadata xmlns:dc="http://purl.org/dc/elements/1.1/"><dc:identifier id="uid">urn:uuid:${d.editionId}</dc:identifier><dc:title>${xml(d.title)}</dc:title><dc:creator>${xml(d.author)}</dc:creator><dc:language>${xml(d.language)}</dc:language><meta property="dcterms:modified">${new Date().toISOString().replace(/\.\d{3}Z$/, "Z")}</meta></metadata><manifest>${manifest.join("")}</manifest><spine>${spine.join("")}</spine></package>`,
    );
    download(await zip.generateAsync({ type: "blob", mimeType: "application/epub+zip" }), d.title + ".epub");
}

export async function exportWord(sections, d) {
    const lib = await import("https://cdn.jsdelivr.net/npm/docx@9.6.1/dist/index.mjs");
    const children = [];
    async function runs(node, style = {}, topLevel = false) {
        if (node.nodeType === 3) return [new lib.TextRun({ ...style, text: node.textContent })];
        if (node.nodeType !== 1) return [];
        if (node.matches("br")) return [new lib.TextRun({ break: 1 })];
        if (node.matches("img")) {
            const blob = await imageAsset(node.src);
            const bitmap = await createImageBitmap(blob);
            const scale = Math.min(
                1,
                ((d.width - d.inside - d.outside) * 96) / bitmap.width,
                ((d.height - d.top - d.bottom) * 96) / bitmap.height,
            );
            const width = Math.round(scale * bitmap.width),
                height = Math.round(scale * bitmap.height);
            const canvas = document.createElement("canvas");
            canvas.width = width;
            canvas.height = height;
            canvas.getContext("2d").drawImage(bitmap, 0, 0, width, height);
            bitmap.close();
            return [
                new lib.ImageRun({
                    type: "png",
                    data: await (await new Promise((resolve) => canvas.toBlob(resolve))).arrayBuffer(),
                    transformation: { width, height },
                }),
            ];
        }
        const next = { ...style };
        if (node.matches("b,strong") || ["bold", "700"].includes(node.style.fontWeight)) next.bold = true;
        if (node.matches("i,em") || node.style.fontStyle === "italic") next.italics = true;
        if (node.matches("u") || String(node.style.textDecoration || "").includes("underline")) next.underline = {};
        const nested = (await Promise.all([...node.childNodes].map((n) => runs(n, next)))).flat();
        if (!topLevel && node.matches("p,div,li,tr,figcaption")) nested.push(new lib.TextRun({ break: 1 }));
        return nested;
    }
    for (const [index, s] of sections.entries()) {
        children.push(
            new lib.Paragraph({
                text: s.title,
                heading: lib.HeadingLevel.HEADING_1,
                alignment: "center",
                pageBreakBefore: index > 0,
            }),
        );
        const div = document.createElement("div");
        div.innerHTML = s.html;
        for (const [index, rule] of [...div.querySelectorAll("hr")].entries()) {
            const scene = document.createElement("p");
            scene.className = "scene";
            scene.textContent = s.ornaments?.[index] || d.ornament;
            rule.replaceWith(scene);
        }
        for (const node of div.childNodes) {
            if (node.matches?.(".scene"))
                children.push(new lib.Paragraph({ text: node.textContent, alignment: "center" }));
            else
                children.push(
                    new lib.Paragraph({
                        children: await runs(node, {}, true),
                        indent: { firstLine: Math.round(d.indent * d.size * 20) },
                    }),
                );
        }
    }
    const inch = (v) => Math.round(v * 1440);
    const doc = new lib.Document({
        title: d.title,
        creator: d.author,
        styles: {
            default: {
                document: {
                    run: { font: d.font, size: Math.round(d.size * 2) },
                    paragraph: {
                        alignment: d.align === "justify" ? "both" : "left",
                        spacing: { line: Math.round(240 * d.leading), after: Math.round(d.spacing * 20) },
                    },
                },
            },
        },
        sections: [
            {
                properties: {
                    page: {
                        size: { width: inch(d.width), height: inch(d.height) },
                        margin: {
                            left: inch(d.inside),
                            right: inch(d.outside),
                            top: inch(d.top),
                            bottom: inch(d.bottom),
                        },
                    },
                },
                children,
            },
        ],
    });
    download(await lib.Packer.toBlob(doc), d.title + ".docx");
}
