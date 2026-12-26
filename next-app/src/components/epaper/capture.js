import { toCanvas, getFontEmbedCSS } from 'html-to-image';

const BLANK_IMAGE = 'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7';

export async function waitForImages(root) {
    const images = Array.from(root.querySelectorAll('img'));
    await Promise.all(images.map((img) => (img.complete
        ? Promise.resolve()
        : new Promise((resolve) => {
            img.addEventListener('load', resolve, { once: true });
            img.addEventListener('error', resolve, { once: true });
        }))));
    if (document.fonts?.ready) await document.fonts.ready;
}

// Text pasted from Google Docs / Gemini can carry broken attributes such as `text',=""`.
// Browsers accept them, but html-to-image serialises the node as XML, where an invalid
// attribute name makes the whole capture fail with "[object Event]". Strip them first.
const VALID_XML_ATTR = /^[A-Za-z_][A-Za-z0-9_.-]*$/;
export function stripBrokenAttributes(root) {
    if (!root?.querySelectorAll) return;
    [root, ...root.querySelectorAll('*')].forEach((el) => {
        Array.from(el.attributes || []).forEach((attr) => {
            if (!VALID_XML_ATTR.test(attr.name)) el.removeAttribute(attr.name);
        });
    });
}

// Cross-origin stylesheets (e.g. Google Translate) make html-to-image throw a SecurityError.
function disableUnreadableStylesheets() {
    const blocked = Array.from(document.querySelectorAll('link[rel="stylesheet"]')).filter((link) => {
        try {
            void link.sheet?.cssRules;
            return false;
        } catch {
            return true;
        }
    });
    blocked.forEach((link) => { link.disabled = true; });
    return () => blocked.forEach((link) => { link.disabled = false; });
}

/** Renders each DOM node to a JPEG blob, one after another to keep memory low on phones. */
export async function renderNodes(nodes, { width, height, pixelRatio = 2, background = '#ffffff', quality = 0.88, onProgress } = {}) {
    const restore = disableUnreadableStylesheets();
    try {
        nodes.forEach(stripBrokenAttributes);
        const fontEmbedCSS = await getFontEmbedCSS(nodes[0]).catch(() => undefined);
        const shots = [];
        for (let i = 0; i < nodes.length; i++) {
            const canvas = await toCanvas(nodes[i], {
                width,
                height,
                pixelRatio,
                backgroundColor: background,
                fontEmbedCSS,
                imagePlaceholder: BLANK_IMAGE,
                cacheBust: false,
            });
            const blob = await new Promise((resolve, reject) => canvas.toBlob(
                (b) => (b ? resolve(b) : reject(new Error('Canvas export failed'))),
                'image/jpeg',
                quality,
            ));
            shots.push({ blob, width: canvas.width, height: canvas.height });
            canvas.width = 0;
            canvas.height = 0;
            onProgress?.(i + 1, nodes.length);
        }
        return shots;
    } finally {
        restore();
    }
}

export function downloadBlob(blob, filename) {
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 60000);
}

export function safeFileName(text, max = 40) {
    return String(text || '').replace(/[^a-zA-Z0-9\u0900-\u097F]+/g, '_').replace(/^_+|_+$/g, '').substring(0, max) || 'news';
}
