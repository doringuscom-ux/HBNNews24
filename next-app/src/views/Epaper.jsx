'use client';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { ChevronLeft, ChevronRight, ZoomIn, ZoomOut, Download, X, Scissors, ExternalLink, FileText } from 'lucide-react';
import EpaperPage, { CuttingFront, authorName } from '@/components/epaper/EpaperPage';
import { computeLayout } from '@/components/epaper/layoutEngine';
import { buildEdition, assembleEdition, toEditionItem, textLength, PAGE_W, PAGE_H, BRAND, formatEditionDate, fileDate, dayNumber, sectionLabel } from '@/components/epaper/edition';
import { renderNodes, waitForImages, downloadBlob, safeFileName } from '@/components/epaper/capture';
import { imagesToPdf } from '@/components/epaper/pdf';
import { generateClassicCutting } from '@/components/epaper/cutting';
import { optimizeImage } from '@/utils/imageOptimizer';
import { normalizeSettings, AUTO_FIT_STEPS, EPAPER_LIMITS, paperColor, activeAds } from '@/components/epaper/settings';

// The edition's day as YYYY-MM-DD in Indian time (ads run "until" a day).
const isoDay = (iso) => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(iso));

const ZOOMS = [1, 1.25, 1.5, 2, 2.5, 3];
const DEFAULT_SUVICHAR = 'मंजिलें क्या हैं, रास्ता क्या है? हौसला हो तो फासला क्या है?';

const CUTTING_THEMES = [
    { id: 'default', icon: '📰', title: 'फ्रंट पेज न्यूज़ (News On Front Page)', desc: 'अखबार के पहले पन्ने जैसी पूरी न्यूज़ कटिंग' },
    { id: 'classic', icon: '🖋️', title: 'संपादकीय पेज (News On Editorial Page)', desc: '3-कॉलम विचार एवं संपादकीय स्टाइल लेआउट' },
    { id: 'classic-full', icon: '🖼️', title: 'इनर पेज - बड़ी तस्वीर (News in Inner Page With Big Image)', desc: 'बड़ी तस्वीर और विस्तृत कॉलम लेआउट के साथ' },
];

export default function Epaper({ initialNews = [], initialSuvichar, initialPanchang, initialRashifal = [], editionDate, initialSettings, preview = false }) {
    // Layout settings from the admin panel. In the admin preview they arrive live via postMessage.
    const [settings, setSettings] = useState(() => normalizeSettings(initialSettings));
    useEffect(() => {
        if (!preview) return undefined;
        const onMessage = (event) => {
            if (event.origin !== window.location.origin || event.data?.type !== 'epaper-settings') return;
            const next = normalizeSettings(event.data.settings);
            setSettings((prev) => (JSON.stringify(prev) === JSON.stringify(next) ? prev : next));
        };
        window.addEventListener('message', onMessage);
        window.parent?.postMessage({ type: 'epaper-preview-ready' }, window.location.origin);
        return () => window.removeEventListener('message', onMessage);
    }, [preview]);

    const news = useMemo(() => initialNews.slice(0, settings.storiesCount), [initialNews, settings.storiesCount]);
    const hasRashifal = settings.showRashifal && initialRashifal.length > 0;
    const edition = useMemo(
        () => buildEdition(news, {
            hasRashifal, showSudoku: settings.showSudoku, softNewsOnFront: settings.softNewsOnFront, showAds: settings.showAds,
            ads: activeAds(settings.ads, isoDay(editionDate)),
        }),
        [news, hasRashifal, settings.showSudoku, settings.softNewsOnFront, settings.showAds, settings.ads, editionDate],
    );
    const basePages = edition.pages;
    const [layout, setLayout] = useState(null);
    const [layoutFailed, setLayoutFailed] = useState(false);
    // The layout may have swapped stories (to keep every story complete), so it carries its own pages.
    const pages = useMemo(() => assembleEdition(layout?.basePages || basePages, layout), [basePages, layout]);
    const baseMeta = useMemo(() => ({
        dateText: formatEditionDate(editionDate),
        suvichar: initialSuvichar || DEFAULT_SUVICHAR,
        panchang: initialPanchang,
        rashifal: hasRashifal ? initialRashifal : [],
        puzzleSeed: dayNumber(editionDate),
    }), [editionDate, initialSuvichar, initialPanchang, initialRashifal, hasRashifal]);
    // Auto-fit may have tightened the type a little; pages are always drawn with the settings they were measured with.
    const meta = useMemo(() => ({ ...baseMeta, settings: layout?.settings || settings, moreNews: layout?.moreNews || [] }), [baseMeta, layout, settings]);
    const PAPER = paperColor(settings);

    const [pageIdx, setPageIdx] = useState(0);
    const [zoomIdx, setZoomIdx] = useState(0);
    const [fit, setFit] = useState(null);
    const [article, setArticle] = useState(null);
    const [cuttingFor, setCuttingFor] = useState(null);
    const [cuttingStage, setCuttingStage] = useState(null);
    const [exportPages, setExportPages] = useState(null);
    const [busy, setBusy] = useState(null); // { text, done?, total? }
    const [menuOpen, setMenuOpen] = useState(false);
    const [notice, setNotice] = useState('');

    const viewportRef = useRef(null);
    const topRef = useRef(null);
    const stageRef = useRef(null);
    const cuttingRef = useRef(null);
    const touchRef = useRef(null);
    const thumbsRef = useRef(null);
    const measureHostRef = useRef(null);

    const total = pages.length;
    const scale = (fit ?? 1) * ZOOMS[zoomIdx];
    const page = pages[Math.min(pageIdx, total - 1)];

    // Measure what fits in every story box and build the "शेष" (continuation) pages.
    // Auto-fit: when the paper needs more "शेष" pages than the admin's target, retry with slightly
    // smaller text / tighter spacing and keep the first try that meets the target (or the best one).
    useEffect(() => {
        let cancelled = false;
        setLayout(null);
        setLayoutFailed(false);
        (async () => {
            try {
                if (document.fonts?.ready) await document.fonts.ready;
                await new Promise((r) => requestAnimationFrame(r));
                if (cancelled || !measureHostRef.current) return;
                const withStep = (step) => ({
                    ...settings,
                    bodySize: Math.max(EPAPER_LIMITS.bodySize.min, settings.bodySize + step.size),
                    lineHeight: Math.max(EPAPER_LIMITS.lineHeight.min, +(settings.lineHeight + step.line).toFixed(2)),
                });
                const run = async (ed, trial) => {
                    const result = await computeLayout(ed.pages, ed.reserve, { ...baseMeta, settings: trial }, measureHostRef.current);
                    return { ...result, settings: trial, basePages: ed.pages };
                };
                // Every story must be complete: what does not fit on its page continues on the one
                // "शेष" page. First try slightly tighter type (auto-fit), then leave out the stories
                // whose rest found no room and lay the paper out again with other news in their place.
                let trial = withStep(AUTO_FIT_STEPS[0]);
                let best = await run(edition, trial);
                if (cancelled) return;
                if (best.overflow.length && settings.autoFit) {
                    const tighter = await run(edition, withStep(AUTO_FIT_STEPS[1]));
                    if (cancelled) return;
                    if (tighter.overflow.length < best.overflow.length) {
                        best = tighter;
                        trial = tighter.settings;
                    }
                }
                // Stories whose rest found no room on the "शेष" page are swapped for the longest
                // unused story that fits completely in the same box (same section first), and the
                // paper is laid out again. Usually one or two rounds are enough.
                let pagesNow = best.basePages;
                const dropped = new Set();
                for (let attempt = 0; attempt < 4 && best.overflow.length; attempt++) {
                    const onPage = new Set();
                    pagesNow.forEach((pg) => pg.slots.forEach((sl) => {
                        if (sl.story) onPage.add(sl.story._id);
                        (sl.items || []).forEach((it) => onPage.add(it._id));
                    }));
                    best.overflow.forEach((id) => dropped.add(id));
                    const pool = news.filter((n) => !onPage.has(n._id) && !dropped.has(n._id)).map(toEditionItem);
                    const overflowIds = new Set(best.overflow);
                    const pick = (slot) => {
                        const room = (best.slotChars[slot.story._id] || 600) * 0.88;
                        const fits = pool.filter((n) => textLength(n) <= room && (!slot.img || n.image || !pool.some((m) => m.image)));
                        const ranked = fits.sort((a, b) => (b.section === slot.story.section) - (a.section === slot.story.section) || textLength(b) - textLength(a));
                        const chosen = ranked[0];
                        if (chosen) pool.splice(pool.indexOf(chosen), 1);
                        return chosen;
                    };
                    pagesNow = pagesNow.map((pg) => ({
                        ...pg,
                        slots: pg.slots.map((sl) => {
                            if (!sl.story || !overflowIds.has(sl.story._id)) return sl;
                            const story = pick(sl);
                            // No unused story fits this box: it becomes a "संक्षेप में" box (complete short items).
                            return story ? { ...sl, story } : { ...sl, kind: 'briefs', count: 0, items: [], story: undefined };
                        }),
                    }));
                    best = await run({ pages: pagesNow, reserve: pool }, trial);
                    if (cancelled) return;
                }
                // "और खबरें" lists: every story that is not printed anywhere in the paper.
                const printed = new Set();
                best.basePages.forEach((pg) => pg.slots.forEach((sl) => {
                    if (sl.story) printed.add(sl.story._id);
                    (sl.items || []).forEach((it) => printed.add(it._id));
                }));
                Object.values(best.briefs).forEach((items) => items.forEach((it) => printed.add(it._id)));
                Object.values(best.fills).forEach((f) => (f.fillers || []).forEach((it) => printed.add(it._id)));
                best.sheshPages.forEach((sp) => sp.blocks.forEach((bl) => bl.item && printed.add(bl.item._id)));
                best.moreNews = news.filter((n) => !printed.has(n._id)).map(toEditionItem).slice(0, 80);
                if (!cancelled) setLayout(best);
            } catch (error) {
                console.error('E-paper layout failed:', error);
                if (!cancelled) setLayoutFailed(true);
            }
        })();
        return () => { cancelled = true; };
    }, [edition, news, hasRashifal, baseMeta, settings]);

    // Fit the fixed-size page to the available width.
    useEffect(() => {
        const el = viewportRef.current;
        if (!el) return undefined;
        const measure = () => setFit(Math.min(1, (el.clientWidth - 16) / PAGE_W));
        measure();
        const observer = new ResizeObserver(measure);
        observer.observe(el);
        return () => observer.disconnect();
    }, []);

    const goTo = useCallback((i) => {
        const next = Math.max(0, Math.min(total - 1, i));
        setPageIdx(next);
        setMenuOpen(false);
        // A new page always opens at its top (and left edge when zoomed), wherever the reader was.
        const top = topRef.current;
        if (top && top.getBoundingClientRect().top < 76) top.scrollIntoView({ behavior: 'auto', block: 'start' });
        if (viewportRef.current) viewportRef.current.scrollLeft = 0;
    }, [total]);

    // Keep the active thumbnail in view: scroll the thumbnail strip sideways only, never the page,
    // or the window would jump down to the strip.
    useEffect(() => {
        const strip = thumbsRef.current;
        const thumb = strip?.querySelector(`[data-thumb="${pageIdx}"]`);
        if (!strip || !thumb) return;
        const sr = strip.getBoundingClientRect();
        const tr = thumb.getBoundingClientRect();
        strip.scrollTo({ left: strip.scrollLeft + (tr.left - sr.left) - (strip.clientWidth - tr.width) / 2, behavior: 'smooth' });
    }, [pageIdx]);

    useEffect(() => {
        const onKey = (e) => {
            if (e.key === 'Escape') {
                setArticle(null);
                setCuttingFor(null);
                setMenuOpen(false);
                return;
            }
            if (article || cuttingFor || busy) return;
            if (['INPUT', 'SELECT', 'TEXTAREA'].includes(document.activeElement?.tagName)) return;
            if (e.key === 'ArrowLeft') goTo(pageIdx - 1);
            if (e.key === 'ArrowRight') goTo(pageIdx + 1);
        };
        window.addEventListener('keydown', onKey);
        return () => window.removeEventListener('keydown', onKey);
    }, [article, cuttingFor, busy, pageIdx, goTo]);

    useEffect(() => {
        if (!notice) return undefined;
        const t = setTimeout(() => setNotice(''), 5000);
        return () => clearTimeout(t);
    }, [notice]);

    const onTouchStart = (e) => {
        touchRef.current = e.touches.length === 1 ? { x: e.touches[0].clientX, y: e.touches[0].clientY } : null;
    };
    const onTouchEnd = (e) => {
        const start = touchRef.current;
        touchRef.current = null;
        if (!start || zoomIdx !== 0) return;
        const dx = e.changedTouches[0].clientX - start.x;
        const dy = e.changedTouches[0].clientY - start.y;
        if (Math.abs(dx) > 60 && Math.abs(dx) > Math.abs(dy) * 1.5) goTo(pageIdx + (dx < 0 ? 1 : -1));
    };

    const downloadPdf = async (scope) => {
        setMenuOpen(false);
        if (busy) return;
        const indices = scope === 'all' ? pages.map((_, i) => i) : [pageIdx];
        try {
            flushSync(() => {
                setExportPages(indices);
                setBusy({ text: 'PDF तैयार हो रहा है…', done: 0, total: indices.length });
            });
            const stage = stageRef.current;
            await waitForImages(stage);
            const nodes = Array.from(stage.querySelectorAll('[data-epaper-page]'));
            const shots = await renderNodes(nodes, {
                width: PAGE_W,
                height: PAGE_H,
                pixelRatio: window.innerWidth < 768 ? 1.3 : 1.5, // ~160-180 dpi on A4: readable text, smaller file
                background: PAPER,
                quality: 0.78,
                onProgress: (done) => setBusy((b) => (b ? { ...b, done } : b)),
            });
            const blob = await imagesToPdf(shots, { title: `HBN News 24 E-Paper ${fileDate(editionDate)}` });
            const suffix = indices.length === 1 && total > 1 ? `-page-${indices[0] + 1}` : '';
            downloadBlob(blob, `HBN-News-24-ePaper-${fileDate(editionDate)}${suffix}.pdf`);
        } catch (error) {
            console.error('E-paper PDF export failed:', error);
            setNotice('PDF नहीं बन सका। कृपया दोबारा कोशिश करें।');
        } finally {
            setExportPages(null);
            setBusy(null);
        }
    };

    const downloadCutting = async (theme) => {
        const item = cuttingFor;
        setCuttingFor(null);
        if (!item || busy) return;
        try {
            if (theme === 'classic' || theme === 'classic-full') {
                setBusy({ text: 'कटिंग तैयार हो रही है…' });
                await generateClassicCutting(item, sectionLabel(item.section), theme === 'classic-full');
            } else {
                flushSync(() => {
                    setCuttingStage(item);
                    setBusy({ text: 'कटिंग तैयार हो रही है…' });
                });
                const node = cuttingRef.current;
                await waitForImages(node);
                const [shot] = await renderNodes([node], { pixelRatio: 2, background: PAPER, quality: 0.92 });
                downloadBlob(shot.blob, `HBN24_News_Cutting_${safeFileName(item.title, 30)}.jpg`);
            }
        } catch (error) {
            console.error('Cutting export failed:', error);
            setNotice('कटिंग डाउनलोड नहीं हो सकी। कृपया दोबारा कोशिश करें।');
        } finally {
            setCuttingStage(null);
            setBusy(null);
        }
    };

    if (initialNews.length === 0) {
        return (
            <div className="min-h-[70vh] flex flex-col items-center justify-center bg-[#ece4d7] px-4 text-center">
                <h2 className="text-3xl font-bold text-red-800">ई-पेपर उपलब्ध नहीं है</h2>
                <p className="text-gray-800 mt-2">जल्द ही ताज़ा खबरें अपडेट की जाएंगी।</p>
            </div>
        );
    }

    const iconBtn = 'h-9 w-9 flex items-center justify-center rounded border border-white/20 hover:bg-white/10 disabled:opacity-30 disabled:hover:bg-transparent transition-colors';

    return (
        <div ref={topRef} className="bg-[#2f2f2f] min-h-screen pb-10 scroll-mt-[76px]">
            <style>{`
                .epaper-story { transition: outline-color .15s; outline: 2px solid transparent; outline-offset: 4px; }
                .epaper-story:hover { outline-color: rgba(166, 28, 28, .45); }
                @keyframes epaper-in { from { opacity: 0 } to { opacity: 1 } }
            `}</style>

            {/* ===== Reader toolbar ===== */}
            <div className="sticky top-[76px] z-30 bg-[#1b1b1b] text-white border-b border-black shadow-lg">
                <div className="max-w-[1400px] mx-auto px-2 sm:px-4 py-2 flex flex-wrap items-center gap-2 justify-between">
                    <div className="flex items-center gap-2 min-w-0 flex-1 sm:flex-none order-1 sm:order-none">
                        <FileText size={20} className="text-red-500 shrink-0" />
                        <div className="min-w-0 leading-tight">
                            <div className="font-bold text-sm sm:text-base whitespace-nowrap">{BRAND} ई-पेपर</div>
                            <div className="text-[11px] text-white/60 truncate" suppressHydrationWarning>{meta.dateText}</div>
                        </div>
                    </div>

                    {/* Mobile: page navigation and zoom share one full-width row; desktop: these sit inline. */}
                    <div className="order-3 sm:order-none w-full sm:contents flex items-center gap-2">
                    <div className="flex items-center gap-1.5 flex-1 min-w-0 sm:flex-none">
                        <button type="button" className={`${iconBtn} shrink-0`} onClick={() => goTo(pageIdx - 1)} disabled={pageIdx === 0} aria-label="पिछला पृष्ठ">
                            <ChevronLeft size={18} />
                        </button>
                        <select
                            value={pageIdx}
                            onChange={(e) => goTo(Number(e.target.value))}
                            className="h-9 bg-[#2a2a2a] border border-white/20 rounded px-2 text-sm flex-1 min-w-0 sm:flex-none sm:max-w-[220px]"
                            aria-label="पृष्ठ चुनें"
                        >
                            {pages.map((p, i) => (
                                <option key={p.number} value={i}>पृष्ठ {p.number} – {p.title}</option>
                            ))}
                        </select>
                        <button type="button" className={`${iconBtn} shrink-0`} onClick={() => goTo(pageIdx + 1)} disabled={pageIdx === total - 1} aria-label="अगला पृष्ठ">
                            <ChevronRight size={18} />
                        </button>
                    </div>

                    <div className="flex items-center gap-1 shrink-0">
                        <button type="button" className={iconBtn} onClick={() => setZoomIdx((z) => Math.max(0, z - 1))} disabled={zoomIdx === 0} aria-label="छोटा करें">
                            <ZoomOut size={17} />
                        </button>
                        <span className="text-xs w-10 text-center tabular-nums">{Math.round(ZOOMS[zoomIdx] * 100)}%</span>
                        <button type="button" className={iconBtn} onClick={() => setZoomIdx((z) => Math.min(ZOOMS.length - 1, z + 1))} disabled={zoomIdx === ZOOMS.length - 1} aria-label="बड़ा करें">
                            <ZoomIn size={17} />
                        </button>
                    </div>
                    </div>
                    <div className="relative order-2 sm:order-none shrink-0">
                            <button
                                type="button"
                                onClick={() => setMenuOpen((o) => !o)}
                                disabled={Boolean(busy) || !layout}
                                title={layout ? 'PDF डाउनलोड करें' : 'ई-पेपर तैयार हो रहा है…'}
                                className="h-9 px-3 flex items-center gap-1.5 rounded bg-red-700 hover:bg-red-600 font-bold text-sm disabled:opacity-60"
                            >
                                <Download size={16} /> PDF
                            </button>
                            {menuOpen && (
                                <>
                                    <div className="fixed inset-0 z-40" onClick={() => setMenuOpen(false)} />
                                    <div className="absolute right-0 mt-2 w-60 bg-white text-gray-900 rounded-lg shadow-2xl overflow-hidden z-50">
                                        <button type="button" onClick={() => downloadPdf('page')} className="w-full text-left px-4 py-3 hover:bg-red-50 border-b">
                                            <div className="font-bold text-sm">यह पृष्ठ डाउनलोड करें</div>
                                            <div className="text-xs text-gray-500">पृष्ठ {page.number} – {page.title}</div>
                                        </button>
                                        <button type="button" onClick={() => downloadPdf('all')} className="w-full text-left px-4 py-3 hover:bg-red-50">
                                            <div className="font-bold text-sm">पूरा अखबार डाउनलोड करें</div>
                                            <div className="text-xs text-gray-500">सभी {total} पृष्ठ, एक PDF में</div>
                                        </button>
                                    </div>
                                </>
                            )}
                    </div>
                </div>
            </div>

            {/* ===== Page ===== */}
            <div className="relative">
                <div ref={viewportRef} className="overflow-x-auto px-2 pt-4" onTouchStart={onTouchStart} onTouchEnd={onTouchEnd}>
                    <div
                        style={{ width: PAGE_W * scale, height: PAGE_H * scale, margin: '0 auto', visibility: fit === null ? 'hidden' : 'visible' }}
                        className="shadow-[0_10px_40px_rgba(0,0,0,0.6)]"
                    >
                        <div style={{ width: PAGE_W, height: PAGE_H, transform: `scale(${scale})`, transformOrigin: 'top left', position: 'relative' }}>
                            <div key={pageIdx} style={{ animation: 'epaper-in .25s ease-out', filter: layout || layoutFailed ? 'none' : 'blur(3px)', transition: 'filter .3s' }}>
                                <EpaperPage page={page} pages={pages} meta={meta} onOpen={setArticle} onJump={goTo} />
                            </div>
                            {/* Until the text has been measured and fitted, the page is not shown sharp. */}
                            {!layout && !layoutFailed && (
                                <div style={{ position: 'absolute', inset: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', background: 'rgba(248,244,234,0.55)' }}>
                                    <div style={{ background: '#111', color: '#fff', fontSize: 34, fontWeight: 700, padding: '18px 34px', borderRadius: 12 }}>
                                        ई-पेपर तैयार हो रहा है…
                                    </div>
                                </div>
                            )}
                        </div>
                    </div>
                </div>
                <button
                    type="button"
                    onClick={() => goTo(pageIdx - 1)}
                    disabled={pageIdx === 0}
                    aria-label="पिछला पृष्ठ"
                    className="hidden md:flex fixed left-3 top-1/2 z-20 h-12 w-12 rounded-full bg-black/60 text-white items-center justify-center hover:bg-black/80 disabled:hidden"
                >
                    <ChevronLeft size={26} />
                </button>
                <button
                    type="button"
                    onClick={() => goTo(pageIdx + 1)}
                    disabled={pageIdx === total - 1}
                    aria-label="अगला पृष्ठ"
                    className="hidden md:flex fixed right-3 top-1/2 z-20 h-12 w-12 rounded-full bg-black/60 text-white items-center justify-center hover:bg-black/80 disabled:hidden"
                >
                    <ChevronRight size={26} />
                </button>
            </div>

            <p className="text-center text-white/50 text-xs mt-3 px-4">
                किसी भी खबर पर क्लिक करें और पूरी खबर पढ़ें • मोबाइल पर बाएं/दाएं स्वाइप करके पृष्ठ बदलें
            </p>

            {/* ===== Page thumbnails ===== */}
            <div ref={thumbsRef} className="max-w-[1400px] mx-auto mt-4 px-3 flex gap-3 overflow-x-auto pb-3">
                {pages.map((p, i) => (
                    <button
                        key={p.number}
                        type="button"
                        data-thumb={i}
                        onClick={() => goTo(i)}
                        className={`shrink-0 w-24 text-left rounded overflow-hidden transition ${i === pageIdx ? 'ring-2 ring-red-500' : 'opacity-70 hover:opacity-100'}`}
                    >
                        <div className="bg-[#fbf8f1] aspect-[1240/1754] p-1.5 flex flex-col">
                            <div className="text-[7px] font-black text-center text-gray-900 border-b border-gray-800 pb-0.5 truncate">
                                {i === 0 ? BRAND : p.title}
                            </div>
                            {p.thumb ? (
                                // eslint-disable-next-line @next/next/no-img-element
                                <img src={optimizeImage(p.thumb, 200)} alt="" loading="lazy" className="w-full h-12 object-cover mt-1" />
                            ) : (
                                <div className="h-12 mt-1 bg-gray-200" />
                            )}
                            <div className="mt-1 space-y-1">
                                {[0, 1, 2, 3, 4].map((n) => <div key={n} className="h-[3px] bg-gray-300" />)}
                            </div>
                        </div>
                        <div className="bg-[#1b1b1b] text-white text-[11px] px-1.5 py-1 truncate">
                            {p.number}. {p.title}
                        </div>
                    </button>
                ))}
            </div>

            {/* ===== Article reader ===== */}
            {article && (
                <div className="fixed inset-0 z-[100] bg-black/70 flex items-stretch sm:items-center justify-center sm:p-6" onClick={() => setArticle(null)}>
                    <div
                        role="dialog"
                        aria-modal="true"
                        className="bg-[#fbf8f1] w-full max-w-3xl sm:max-h-[90vh] overflow-y-auto sm:rounded-lg shadow-2xl"
                        onClick={(e) => e.stopPropagation()}
                    >
                        <div className="sticky top-0 z-10 bg-[#fbf8f1]/95 backdrop-blur border-b border-black/10 px-4 sm:px-6 py-3 flex items-center justify-between">
                            <span className="bg-black text-yellow-200 text-xs font-black px-2 py-0.5">{sectionLabel(article.section)}</span>
                            <button type="button" onClick={() => setArticle(null)} className="p-1.5 rounded hover:bg-black/10" aria-label="बंद करें">
                                <X size={20} />
                            </button>
                        </div>
                        <div className="px-4 sm:px-8 py-5">
                            <h2 className="text-2xl sm:text-3xl font-black leading-snug text-gray-900">{article.title}</h2>
                            <div className="mt-2 text-sm font-semibold">
                                <span className="text-red-700">{article.location || 'नई दिल्ली'}</span>
                                <span className="text-gray-400 mx-2">|</span>
                                <span className="text-gray-600">{authorName(article.author)}</span>
                            </div>
                            {article.image && (
                                // eslint-disable-next-line @next/next/no-img-element
                                <img src={optimizeImage(article.image, 900)} alt={article.imageAlt || article.title} className="w-full mt-4 border border-black/10" />
                            )}
                            <div className="mt-4 space-y-3 text-[17px] leading-relaxed text-gray-800 text-justify">
                                {(article.paragraphs?.length ? article.paragraphs : [article.summary]).map((p, i) => <p key={i}>{p}</p>)}
                            </div>
                            <div className="mt-6 flex flex-col sm:flex-row gap-3">
                                <button
                                    type="button"
                                    onClick={() => { setCuttingFor(article); setArticle(null); }}
                                    className="flex-1 flex items-center justify-center gap-2 border border-gray-400 rounded-lg py-2.5 font-bold hover:bg-white"
                                >
                                    <Scissors size={17} /> कटिंग डाउनलोड करें
                                </button>
                                <a
                                    href={`/news/${article.slug || article._id}`}
                                    className="flex-1 flex items-center justify-center gap-2 bg-red-700 text-white rounded-lg py-2.5 font-bold hover:bg-red-600"
                                >
                                    <ExternalLink size={17} /> वेबसाइट पर पढ़ें
                                </a>
                            </div>
                        </div>
                    </div>
                </div>
            )}

            {/* ===== Cutting theme picker ===== */}
            {cuttingFor && (
                <div className="fixed inset-0 bg-black/60 z-[100] flex items-center justify-center p-4" onClick={() => setCuttingFor(null)}>
                    <div className="bg-white rounded-xl shadow-2xl p-6 w-full max-w-md" onClick={(e) => e.stopPropagation()}>
                        <h3 className="text-xl font-bold mb-2 text-center">कटिंग की थीम चुनें</h3>
                        <p className="text-sm text-gray-600 mb-5 text-center">आप किस स्टाइल में न्यूज़ कटिंग डाउनलोड करना चाहते हैं?</p>
                        <div className="flex flex-col gap-3">
                            {CUTTING_THEMES.map((t) => (
                                <button
                                    key={t.id}
                                    type="button"
                                    onClick={() => downloadCutting(t.id)}
                                    className="flex items-center gap-3 p-4 border border-gray-200 rounded-lg hover:bg-red-50 hover:border-red-200 transition-colors text-left"
                                >
                                    <div className="text-2xl">{t.icon}</div>
                                    <div>
                                        <div className="font-bold text-gray-800">{t.title}</div>
                                        <div className="text-xs text-gray-500">{t.desc}</div>
                                    </div>
                                </button>
                            ))}
                        </div>
                        <button type="button" onClick={() => setCuttingFor(null)} className="w-full mt-5 py-2 border border-gray-300 rounded-lg text-gray-700 font-semibold hover:bg-gray-100">
                            रद्द करें (Cancel)
                        </button>
                    </div>
                </div>
            )}

            {/* ===== Progress overlay ===== */}
            {busy && (
                <div className="fixed inset-0 z-[110] bg-black/60 flex items-center justify-center p-4">
                    <div className="bg-white rounded-xl px-8 py-6 text-center shadow-2xl w-full max-w-xs">
                        <div className="mx-auto h-10 w-10 rounded-full border-4 border-red-200 border-t-red-700 animate-spin" />
                        <div className="mt-4 font-bold text-gray-900">{busy.text}</div>
                        {busy.total > 1 && (
                            <>
                                <div className="mt-3 h-2 bg-gray-200 rounded overflow-hidden">
                                    <div className="h-full bg-red-700 transition-all" style={{ width: `${(busy.done / busy.total) * 100}%` }} />
                                </div>
                                <div className="mt-2 text-sm text-gray-600">पृष्ठ {busy.done} / {busy.total}</div>
                            </>
                        )}
                    </div>
                </div>
            )}

            {notice && (
                <div className="fixed bottom-5 left-1/2 -translate-x-1/2 z-[120] bg-red-700 text-white px-5 py-3 rounded-lg shadow-xl text-sm font-semibold">
                    {notice}
                </div>
            )}

            {/* ===== Off-screen render stages for layout / PDF / cutting (not visible) ===== */}
            <div ref={measureHostRef} aria-hidden="true" style={{ position: 'fixed', left: -(PAGE_W + 400), top: 0, width: PAGE_W, visibility: 'hidden', pointerEvents: 'none' }} />
            {exportPages && (
                <div ref={stageRef} aria-hidden="true" style={{ position: 'fixed', left: -(PAGE_W + 400), top: 0, width: PAGE_W, pointerEvents: 'none' }}>
                    {exportPages.map((i) => (
                        <EpaperPage key={i} page={pages[i]} pages={pages} meta={meta} interactive={false} />
                    ))}
                </div>
            )}
            {cuttingStage && (
                <div aria-hidden="true" style={{ position: 'fixed', left: -1600, top: 0, pointerEvents: 'none' }}>
                    <div ref={cuttingRef} style={{ width: 1200 }}>
                        <CuttingFront item={cuttingStage} meta={meta} />
                    </div>
                </div>
            )}
        </div>
    );
}
