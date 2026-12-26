// Minimal PDF writer: one JPEG per A4 page. No dependency needed, because the
// browser already renders the Hindi text into the page images correctly.

const encoder = new TextEncoder();

function pdfString(text) {
    return String(text).replace(/[^\x20-\x7e]/g, '').replace(/([\\()])/g, '\\$1');
}

function pdfDate(date = new Date()) {
    const p = (n) => String(n).padStart(2, '0');
    return `${date.getUTCFullYear()}${p(date.getUTCMonth() + 1)}${p(date.getUTCDate())}${p(date.getUTCHours())}${p(date.getUTCMinutes())}${p(date.getUTCSeconds())}Z`;
}

/**
 * @param {{ blob: Blob, width: number, height: number }[]} images  JPEG page images
 * @returns {Promise<Blob>} application/pdf
 */
export async function imagesToPdf(images, { title = 'E-Paper', pageWidth = 595.28, pageHeight = 841.89 } = {}) {
    const parts = [];
    const offsets = [];
    let length = 0;
    const push = (chunk) => {
        const bytes = typeof chunk === 'string' ? encoder.encode(chunk) : chunk;
        parts.push(bytes);
        length += bytes.length;
    };
    const object = (id, writeBody) => {
        offsets[id] = length;
        push(`${id} 0 obj\n`);
        writeBody();
        push('\nendobj\n');
    };

    const W = pageWidth.toFixed(2);
    const H = pageHeight.toFixed(2);
    const count = images.length;

    push('%PDF-1.4\n');
    push(new Uint8Array([0x25, 0xe2, 0xe3, 0xcf, 0xd3, 0x0a]));

    object(1, () => push('<< /Type /Catalog /Pages 2 0 R >>'));
    object(2, () => push(`<< /Type /Pages /Count ${count} /Kids [${images.map((_, i) => `${4 + i * 3} 0 R`).join(' ')}] >>`));
    object(3, () => push(`<< /Title (${pdfString(title)}) /Producer (HBN News 24) /CreationDate (D:${pdfDate()}) >>`));

    for (let i = 0; i < count; i++) {
        const image = images[i];
        const bytes = new Uint8Array(await image.blob.arrayBuffer());
        const pageId = 4 + i * 3;
        const content = `q ${W} 0 0 ${H} 0 0 cm /Im${i} Do Q`;

        object(pageId, () => push(
            `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${W} ${H}] ` +
            `/Resources << /XObject << /Im${i} ${pageId + 2} 0 R >> /ProcSet [/PDF /ImageC] >> /Contents ${pageId + 1} 0 R >>`
        ));
        object(pageId + 1, () => {
            push(`<< /Length ${content.length} >>\nstream\n`);
            push(content);
            push('\nendstream');
        });
        object(pageId + 2, () => {
            push(
                `<< /Type /XObject /Subtype /Image /Width ${image.width} /Height ${image.height} ` +
                `/ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${bytes.length} >>\nstream\n`
            );
            push(bytes);
            push('\nendstream');
        });
    }

    const xrefOffset = length;
    const size = 4 + count * 3;
    push(`xref\n0 ${size}\n0000000000 65535 f \n`);
    for (let id = 1; id < size; id++) push(`${String(offsets[id]).padStart(10, '0')} 00000 n \n`);
    push(`trailer\n<< /Size ${size} /Root 1 0 R /Info 3 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`);

    return new Blob(parts, { type: 'application/pdf' });
}
