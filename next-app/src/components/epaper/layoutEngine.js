'use client';
import { createElement } from 'react';
import { createRoot } from 'react-dom/client';
import { flushSync } from 'react-dom';
import EpaperPage, { briefColumns } from './EpaperPage';
import { briefText, briefOptions, quoteText } from './edition';

// The paper has its 7 section pages plus one "शेष" (continuation) page. Stories whose rest does not
// fit there are reported as `overflow`, so the viewer can swap them for other news and lay out again.
const MAX_SHESH_PAGES = 1;

// End a cut story at its last complete sentence (newspaper editing, no "शेष" jump).
function trimToSentence(paragraphs) {
    const out = paragraphs.slice();
    while (out.length) {
        const last = out[out.length - 1];
        const re = /[।!?]|\.(?=\s|$)/g;
        let end = -1;
        let m;
        while ((m = re.exec(last))) end = m.index + 1;
        if (end > 0) {
            out[out.length - 1] = last.slice(0, end);
            return out;
        }
        if (out.length === 1) return out; // no sentence end at all: keep the visible words
        out.pop();
    }
    return out;
}

// Text in a fixed-height multi-column box that does not fit flows into extra columns
// to the right (hidden). The first character whose box lies right of (or below) the
// visible area is where the text was cut. Column order is monotonic, so binary search works.
function firstHiddenChar(spans, box) {
    const nodes = spans.map((s) => s.firstChild).filter((n) => n && n.nodeType === Node.TEXT_NODE);
    const owners = nodes.map((n) => spans.indexOf(n.parentNode));
    const prefix = [0];
    nodes.forEach((n) => prefix.push(prefix[prefix.length - 1] + n.data.length));
    const total = prefix[prefix.length - 1];
    if (!total) return null;

    const locate = (g) => {
        let i = 0;
        while (i < nodes.length - 1 && prefix[i + 1] <= g) i++;
        return { i, off: g - prefix[i] };
    };
    const range = document.createRange();
    const rectAt = (g) => {
        for (let k = g; k < Math.min(total, g + 12); k++) {
            const { i, off } = locate(k);
            // A space where a line wraps can report a box in the next (hidden) column even though
            // the text around it is visible, which made stories end early. Use real characters only.
            if (/\s/.test(nodes[i].data[off])) continue;
            range.setStart(nodes[i], off);
            range.setEnd(nodes[i], off + 1);
            const r = range.getClientRects()[0];
            if (r && (r.width || r.height)) return r;
        }
        return null;
    };
    const hidden = (g) => {
        const r = rectAt(g);
        return r ? r.left >= box.right - 1 || r.top >= box.bottom - 1 : false;
    };

    // Check the last visible-looking character (trailing spaces have no box).
    let last = total - 1;
    while (last > 0 && /\s/.test(nodes[locate(last).i].data[locate(last).off])) last--;
    if (!hidden(last)) return null;

    let lo = 0;
    let hi = last;
    while (lo < hi) {
        const mid = (lo + hi) >> 1;
        if (hidden(mid)) hi = mid;
        else lo = mid + 1;
    }
    const { i, off } = locate(lo);
    return { span: owners[i], off };
}

function boxOf(el) {
    const r = el.getBoundingClientRect();
    return { right: r.left + el.clientWidth, bottom: r.top + el.clientHeight };
}

// Split paragraphs at (paragraph, offset), moving back to the previous word boundary.
function splitParagraphs(paragraphs, pi, off) {
    const text = paragraphs[pi];
    const cut = text.lastIndexOf(' ', off);
    if (cut <= 0) return { visible: paragraphs.slice(0, pi), rest: paragraphs.slice(pi) };
    return {
        visible: [...paragraphs.slice(0, pi), text.slice(0, cut)],
        rest: [text.slice(cut + 1), ...paragraphs.slice(pi + 1)].filter((p) => p.trim()),
    };
}

const textLen = (paras) => paras.reduce((n, p) => n + p.length, 0);
// Smallest space that can show at least one complete "और खबरें" item.
const MIN_MORE_SPACE = 120;

function render(root, page, meta, pages) {
    flushSync(() => {
        root.render(createElement(EpaperPage, { page, pages: pages || [page], meta, interactive: false, measure: true }));
    });
}


const MIN_QUOTE_SPACE = 140;

function fittingCount(container, selector, limitBottom, limitRight = Infinity) {
    let fit = 0;
    let lastBottom = null;
    for (const el of container.querySelectorAll(selector)) {
        const r = el.getBoundingClientRect();
        if (r.bottom <= limitBottom && r.right <= limitRight) {
            fit++;
            lastBottom = r.bottom;
        } else break;
    }
    return { fit, lastBottom };
}

/**
 * Measures every slot of the edition so that no text is cut and no space is left empty:
 *  cuts:       storyId -> paragraphs that fit on its page (rest goes to a "शेष" page)
 *  jumps:      storyId -> page number where the rest continues
 *  fills:      storyId -> { fillers, quote } for stories shorter than their box
 *  briefs:     "page:slot" -> brief items that fit (topped up from the reserve)
 *  sheshPages: [{ blocks }] continuation pages
 */
// Fonts load per weight and only when first used, so load every face the page uses
// before measuring; otherwise a late font swap shifts the text after it was measured.
async function loadAllFonts(host) {
    if (!document.fonts?.load) return;
    const cs = getComputedStyle(host);
    const families = ['--font-epaper-head', '--font-epaper-body', '--font-noto-devanagari']
        .map((v) => cs.getPropertyValue(v).split(',')[0].trim())
        .filter(Boolean);
    const loads = [];
    families.forEach((family) => ['400', '500', '600', '700', '800', '900'].forEach((w) => {
        loads.push(document.fonts.load(`${w} 20px ${family}`, 'अकखगहिंदी भारत न्यूज़ Ab12').catch(() => null));
    }));
    await Promise.all(loads);
    await document.fonts.ready;
}

export async function computeLayout(basePages, reserveItems, meta, host) {
    await loadAllFonts(host);
    const container = document.createElement('div');
    host.appendChild(container);
    const root = createRoot(container);
    const reserve = reserveItems.slice();
    const take = (n) => reserve.splice(0, n);
    const giveBack = (items) => { if (items.length) reserve.unshift(...items); };
    const cuts = {};
    const slotChars = {}; // cut story -> characters that fit in its box (to pick a replacement that fits)
    const fills = {};
    const briefs = {};
    const blocks = [];
    let fontsChecked = false;

    const renderPage = async (page, pages) => {
        render(root, page, meta, pages);
        if (!fontsChecked) {
            fontsChecked = true;
            if (document.fonts && document.fonts.status !== 'loaded') {
                await document.fonts.ready;
                render(root, page, meta, pages);
            }
        }
    };

    try {
        for (const page of basePages) {
            // ---- Pass 1: where does each story get cut, and how many briefs fit? ----
            const extras = {};
            const pass1 = {
                ...page,
                slots: page.slots.map((s, i) => {
                    if (s.kind !== 'briefs') return s;
                    // Shortest briefs first, so they stack well and fill each column.
                    extras[i] = take(10).sort((x, y) => (x.title.length + briefText(x).length) - (y.title.length + briefText(y).length));
                    return { ...s, items: [...s.items, ...extras[i]] };
                }),
            };
            await renderPage(pass1, basePages);

            pass1.slots.forEach((slot, i) => {
                if (slot.kind === 'story') {
                    const el = container.querySelector(`[data-story-body="${slot.story._id}"]`);
                    if (!el) return;
                    const spans = Array.from(el.querySelectorAll('[data-pi]'));
                    const hit = firstHiddenChar(spans, boxOf(el));
                    if (!hit) return;
                    const pi = Number(spans[hit.span].dataset.pi);
                    const { visible, rest } = splitParagraphs(slot.story.paragraphs, pi, hit.off);
                    if (!rest.length) return;
                    slotChars[slot.story._id] = textLen(visible);
                    if (MAX_SHESH_PAGES === 0) {
                        // No continuation page: end at the last full sentence now, so pass 2 can
                        // close the small gap below with fillers like any story that fits.
                        cuts[slot.story._id] = { paragraphs: trimToSentence(visible.length ? visible : ['']), trimmed: true };
                        return;
                    }
                    cuts[slot.story._id] = { paragraphs: visible.length ? visible : [''] };
                    blocks.push({ id: slot.story._id, item: slot.story, from: page.number, title: slot.story.title, paragraphs: rest, continued: false });
                } else if (slot.kind === 'briefs') {
                    const el = container.querySelector(`[data-briefs="${page.number}:${i}"]`);
                    if (!el) return;
                    // Pack the stacked items into the columns, in order, by their measured heights.
                    const nCols = briefColumns(slot.w);
                    const colHeight = el.clientHeight - (parseFloat(getComputedStyle(el).paddingTop) || 0);
                    const heights = Array.from(el.querySelectorAll('[data-brief-item]')).map((it) => it.getBoundingClientRect().height + 8);
                    const packed = [];
                    let col = 0;
                    let used = 0;
                    for (let k = 0; k < heights.length; k++) {
                        if (used + heights[k] > colHeight + 0.5) {
                            col += 1;
                            used = 0;
                        }
                        if (col >= nCols || heights[k] > colHeight + 0.5) break;
                        used += heights[k];
                        packed.push({ ...slot.items[k], briefCol: col });
                    }
                    // Space left under each column: too small for an "और खबरें" list, so the items of that
                    // column are spread over the full height instead (no empty band at the bottom).
                    const colUsed = Array(nCols).fill(0);
                    packed.forEach((it) => { colUsed[it.briefCol] += heights[packed.indexOf(it)]; });
                    packed.forEach((it) => { it.briefSpread = colHeight - colUsed[it.briefCol] < MIN_MORE_SPACE; });
                    const fit = packed.length;
                    briefs[`${page.number}:${i}`] = packed;
                    const ownCount = page.slots[i].items.length;
                    giveBack(extras[i].slice(Math.max(0, fit - ownCount)));
                }
            });

            // ---- Pass 2: stories that fit completely get fillers for the space below. ----
            const pass2 = {
                ...page,
                slots: page.slots.map((s, i) => {
                    if (s.kind === 'briefs') {
                        const items = briefs[`${page.number}:${i}`] || [];
                        return items.length ? { ...s, items, fitted: true } : { ...s, kind: 'ad' };
                    }
                    if (s.kind !== 'story') return s;
                    const cut = cuts[s.story._id];
                    if (cut && !cut.trimmed) return { ...s, cut: { paragraphs: cut.paragraphs, jump: 0 } };
                    // Short stories, and stories ended at a full sentence, get fillers for the space below.
                    const pool = take(8).sort((x, y) => (x.title.length + briefText(x).length) - (y.title.length + briefText(y).length));
                    return { ...s, cut: cut || undefined, fillCandidates: pool };
                }),
            };
            await renderPage(pass2, basePages);
            // "संक्षेप में" columns with a small space left: lengthen their items sentence by sentence,
            // measured right here, as long as the column still fits; what remains is spread between them.
            pass2.slots.forEach((s, i) => {
                if (s.kind !== 'briefs' || !s.fitted) return;
                const grid = container.querySelector(`[data-briefs-fit="${page.number}:${i}"]`);
                if (!grid) return;
                const bottom = grid.getBoundingClientRect().bottom - 2;
                grid.querySelectorAll('[data-brief-col]').forEach((colEl) => {
                    const c = Number(colEl.dataset.briefCol);
                    const items = s.items.filter((it) => it.briefCol === c);
                    const els = Array.from(colEl.querySelectorAll('[data-brief-item]'));
                    if (!items.length || !items[0].briefSpread || els.length !== items.length) return;
                    const saved = colEl.style.justifyContent;
                    colEl.style.justifyContent = 'flex-start';
                    const fits = () => els[els.length - 1].getBoundingClientRect().bottom <= bottom;
                    const nodes = els.map((el) => el.querySelector('[data-brief-text]')?.lastChild);
                    const options = items.map((it) => briefOptions(it));
                    const at = items.map(() => 0);
                    for (let round = 0, grew = true; grew && round < 40; round++) {
                        grew = false;
                        items.forEach((it, n) => {
                            const node = nodes[n];
                            if (!node || node.nodeType !== 3 || at[n] + 1 >= options[n].length) return;
                            const before = node.data;
                            node.data = options[n][at[n] + 1];
                            if (fits()) {
                                at[n] += 1;
                                it.briefLen = options[n][at[n]].length;
                                grew = true;
                            } else {
                                node.data = before;
                            }
                        });
                    }
                    colEl.style.justifyContent = saved;
                });
            });

            pass2.slots.forEach((slot) => {
                if (!slot.fillCandidates) return;
                const article = container.querySelector(`[data-fill-box="${slot.story._id}"]`);
                if (!article) {
                    giveBack(slot.fillCandidates);
                    return;
                }
                const ar = article.getBoundingClientRect();
                // Side photo (wide slots): widen or narrow the photo until the text columns end at the bottom.
                let imgWidth = null;
                const fig = article.querySelector('[data-side-fig]');
                const bodyProbe = article.querySelector('[data-body-end]');
                if (fig && bodyProbe) {
                    const original = fig.style.width;
                    let best = null;
                    for (let w = 40; w <= 72; w += 2) {
                        fig.style.width = `${w}%`;
                        const free = ar.bottom - bodyProbe.getBoundingClientRect().bottom;
                        if (free >= 0) best = { w, free };
                        else break;
                    }
                    fig.style.width = original;
                    if (best) imgWidth = best.w;
                }
                if (imgWidth != null && fig) fig.style.width = `${imgWidth}%`;
                const bodyEl = article.querySelector('[data-body-end]');
                const bodyRect = bodyEl?.getBoundingClientRect();
                const bodyEnd = bodyRect?.bottom ?? ar.bottom;
                // Fillers may only be used in order; keep the ones that fit completely.
                const fillerEls = Array.from(article.querySelectorAll('[data-filler]'));
                const keep = [];
                let lastBottom = null;
                let shift = 0; // height of skipped fillers above, which will not be rendered
                fillerEls.forEach((el, k) => {
                    const r = el.getBoundingClientRect();
                    if (r.bottom - shift <= ar.bottom + 1) {
                        keep.push(slot.fillCandidates[k]);
                        lastBottom = r.bottom - shift;
                    } else {
                        shift += r.height + 8;
                    }
                });
                giveBack(slot.fillCandidates.filter((x) => !keep.includes(x)));
                let leftover = ar.bottom - (lastBottom ?? bodyEnd);
                const imageCanGrow = !slot.cut && slot.img && slot.story.image && slot.w < 5;
                const quote = !imageCanGrow && leftover >= MIN_QUOTE_SPACE ? quoteText(slot.story) : null;
                // Vertical justification ("feathering"): open up the line spacing a little to close the gap.
                let feather = 0;
                if (!quote && !imageCanGrow && bodyRect && bodyRect.height > 80 && leftover > 4) {
                    feather = Math.min(0.12, (leftover - 4) / bodyRect.height);
                }
                fills[slot.story._id] = { fillers: keep, quote, feather, imgWidth };
            });
        }

        // ---- Flow the remaining text into "शेष" pages. ----
        const renderShesh = (queue) => {
            render(root, { kind: 'shesh', title: 'शेष', number: 99, slots: [], blocks: queue }, meta);
            const flow = container.querySelector('[data-shesh-flow]');
            return { flow, box: boxOf(flow), spans: Array.from(flow.querySelectorAll('[data-ci]')) };
        };

        const sheshPages = [];
        let queue = blocks;
        // Given the first hidden character of the queue, decide what fits on this page.
        // Positions stay valid for a truncated block, because its text is a prefix of the original.
        const decide = (hit, flow, box) => {
            const [bi, pi] = hit.ci;
            const block = queue[bi];
            const headEl = flow.querySelector(`[data-block-head="${bi}"]`);
            const head = headEl ? headEl.getBoundingClientRect() : { left: box.right };
            const split = splitParagraphs(block.paragraphs, pi, hit.off);
            const moveWhole = head.left >= box.right - 1 || textLen(split.visible) < 60;
            if (moveWhole && bi > 0) return { fitted: queue.slice(0, bi), next: queue.slice(bi) };
            const visible = split.visible.length ? split.visible : block.paragraphs.slice(0, 1);
            const rest = split.visible.length ? split.rest : block.paragraphs.slice(1);
            return {
                fitted: [...queue.slice(0, bi), { ...block, paragraphs: visible }],
                next: [...(rest.length ? [{ ...block, paragraphs: rest, continued: true }] : []), ...queue.slice(bi + 1)],
            };
        };
        const hitOf = (r) => {
            const h = firstHiddenChar(r.spans, r.box);
            return h ? { ci: r.spans[h.span].dataset.ci.split(':').map(Number), off: h.off } : null;
        };
        while (queue.length && sheshPages.length < MAX_SHESH_PAGES) {
            const first = renderShesh(queue);
            let hit = hitOf(first);
            if (!hit) {
                sheshPages.push({ blocks: queue });
                queue = [];
                break;
            }
            let { fitted, next } = decide(hit, first.flow, first.box);
            // Re-check the page exactly as it will be shown; if anything still overflows, cut earlier.
            for (let guard = 0; guard < 5; guard++) {
                const check = renderShesh(fitted);
                const over = hitOf(check);
                if (!over) break;
                ({ fitted, next } = decide(over, check.flow, check.box));
            }
            sheshPages.push({ blocks: fitted });
            queue = next;
        }

        const overflow = queue.filter((b) => !b.brief).map((b) => b.id);
        // Text that found no room: the story ends at a full sentence on its own page instead,
        // and a block already started on a "शेष" page ends at a full sentence there.
        queue.forEach((b) => {
            if (b.brief) return;
            if (!b.continued) {
                if (cuts[b.id] && !cuts[b.id].trimmed) cuts[b.id] = { paragraphs: trimToSentence(cuts[b.id].paragraphs), trimmed: true };
                return;
            }
            for (let k = sheshPages.length - 1; k >= 0; k--) {
                const part = sheshPages[k].blocks.findLast((x) => x.id === b.id);
                if (part) {
                    part.paragraphs = trimToSentence(part.paragraphs);
                    break;
                }
            }
        });

        // Top up the last "शेष" page with briefs so it ends full.
        const lastShesh = sheshPages[sheshPages.length - 1];
        if (lastShesh && reserve.length) {
            const candidates = take(14).map((item) => ({
                id: `brief-${item._id}`, item, brief: true, from: 0, title: item.title, paragraphs: [briefText(item)], continued: false,
            }));
            const all = [...lastShesh.blocks, ...candidates];
            const { spans, flow, box } = renderShesh(all);
            const hit = firstHiddenChar(spans, box);
            let keep = all.length;
            if (hit) keep = Number(spans[hit.span].dataset.ci.split(':')[0]);
            // A brief whose heading is past the visible area does not fit either.
            while (keep > lastShesh.blocks.length) {
                const head = flow.querySelector(`[data-block-head="${keep - 1}"]`)?.getBoundingClientRect();
                if (head && head.left < box.right - 1) break;
                keep--;
            }
            keep = Math.max(keep, lastShesh.blocks.length);
            giveBack(all.slice(keep).map((b) => b.item));
            lastShesh.blocks = all.slice(0, keep);
        }

        // Whatever height is still free at the end of the last "शेष" page gets a filler box.
        if (lastShesh) {
            const { flow, box } = renderShesh(lastShesh.blocks);
            const blockEls = flow.querySelectorAll('[data-block]');
            const rects = blockEls.length ? Array.from(blockEls[blockEls.length - 1].getClientRects()) : [];
            const last = rects.filter((q) => q.right <= box.right + 1 && q.height > 0).pop();
            const fr = flow.getBoundingClientRect();
            if (last) {
                const colWidth = (box.right - fr.left + 14) / 6;
                const col = Math.min(5, Math.floor((last.left - fr.left + 2) / colWidth));
                // The block's bottom margin (12px) is part of its box, so measure from its border edge.
                const space = Math.floor(box.bottom - last.bottom);
                lastShesh.tail = { space, emptyCols: 5 - col, colHeight: Math.floor(box.bottom - fr.top) - 2 };
            }
        }

        // A block heading is never left alone at a column bottom, so it moves to the next column and
        // leaves a gap. Fill each such gap with a small box of exactly that height.
        sheshPages.forEach((sp) => {
            const { flow, box } = renderShesh(sp.blocks);
            const fr = flow.getBoundingClientRect();
            const colWidth = (box.right - fr.left + 14) / 6;
            const colOf = (x) => Math.min(5, Math.floor((x - fr.left + 2) / colWidth));
            const blockEls = Array.from(flow.querySelectorAll('[data-block]'));
            const gaps = {};
            blockEls.forEach((el, bi) => {
                if (bi === 0) return;
                const first = Array.from(el.getClientRects()).find((q) => q.height > 0);
                if (!first || first.top > fr.top + 2) return; // only blocks that start at a column top
                const col = colOf(first.left);
                if (col === 0) return;
                const prevRects = Array.from(blockEls[bi - 1].getClientRects()).filter((q) => q.height > 0 && colOf(q.left) === col - 1);
                if (!prevRects.length) return;
                const free = Math.floor(box.bottom - prevRects[prevRects.length - 1].bottom) - 14;
                if (free >= 16) gaps[bi] = free;
            });
            if (Object.keys(gaps).length) sp.gaps = gaps;
        });

        // Page numbers of the "शेष" pages: they sit just before the last (विविध) page.
        const firstShesh = (basePages.at(-1)?.kind === 'last' ? basePages.length - 1 : basePages.length) + 1;
        const jumps = {};
        sheshPages.forEach((sp, k) => sp.blocks.forEach((b) => {
            if (!b.brief && !b.continued && jumps[b.id] == null) jumps[b.id] = firstShesh + k;
        }));
        // A cut story without a jump never shows half a sentence.
        Object.keys(cuts).forEach((id) => {
            if (jumps[id] == null && !cuts[id].trimmed) cuts[id] = { paragraphs: trimToSentence(cuts[id].paragraphs), trimmed: true };
        });

        return { cuts, jumps, fills, briefs, sheshPages, overflow, slotChars };
    } finally {
        root.unmount();
        container.remove();
    }
}
