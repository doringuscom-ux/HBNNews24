'use client';
import { optimizeImage } from '@/utils/imageOptimizer';
import { PAGE_W, PAGE_H, PAPER, BRAND, sectionLabel, briefText, briefLong } from './edition';
import { normalizeSettings, paperColor } from './settings';
import NewspaperGame from './NewspaperGame';

const INK = '#111111';
const RED = '#b0151b';
const RULE = '#9e978a';
const HEAD = 'var(--font-noto-devanagari), "Noto Sans Devanagari", sans-serif';
const BODY = 'var(--font-epaper-body), "Mukta", var(--font-noto-devanagari), sans-serif';
const DISPLAY = 'var(--font-yatra-one), "Yatra One", cursive';
// Condensed headline face (Khand), falling back to the regular sans.
const TITLE = 'var(--font-epaper-head), var(--font-noto-devanagari), "Noto Sans Devanagari", sans-serif';
const DEFAULT_LOCATION = 'नई दिल्ली';

// Size and spacing come from the admin layout settings through CSS variables set on the page.
// orphans/widows 1: fill every column to the bottom (browsers otherwise push 1-2 lines to the next column).
const BODY_TEXT = { fontFamily: BODY, fontSize: 'var(--ep-body, 13.5px)', lineHeight: 'var(--ep-line, 1.5)', textAlign: 'justify', color: '#1c1c1c', orphans: 1, widows: 1 };
const SMALL_BODY = 'calc(var(--ep-body, 13.5px) - 0.5px)';
const JUMP_NOTE = { flexShrink: 0, fontFamily: HEAD, fontSize: 12.5, fontWeight: 800, color: RED, marginTop: 2, textAlign: 'right' };

// Share of Devanagari letters: English captions/names look out of place in a Hindi daily.
const isMostlyHindi = (text) => {
    const letters = String(text || '').replace(/[^\p{L}]/gu, '');
    if (!letters) return false;
    const dev = letters.replace(/[^\u0900-\u097F]/g, '').length;
    return dev / letters.length >= 0.5;
};

// City dateline, only when the story has one and its text does not already start with it.
function dateline(item) {
    const loc = (item.location || '').trim();
    if (!loc) return '';
    const first = (item.paragraphs?.[0] || '').trim();
    // The text already opens with its own dateline, e.g. "चंडीगढ़:" or "पंचकूला।".
    if (first.startsWith(loc) || /^[\u0900-\u097F]+(?: [\u0900-\u097F]+)?\s*[:।|,-]/.test(first)) return '';
    return loc;
}

export function authorName(author) {
    return !author || ['admin', 'एडमिन'].includes(String(author).toLowerCase()) ? 'विशेष संवाददाता' : author;
}

const clamp = (lines) => ({ display: '-webkit-box', WebkitLineClamp: lines, WebkitBoxOrient: 'vertical', overflow: 'hidden' });

// Front-page banner: put the headline on one line when a slightly smaller size allows it
// (never below MIN_BANNER_FIT of the normal size); otherwise it wraps into balanced lines.
const MIN_BANNER_FIT = 0.72;
function applyBannerFit(el) {
    if (!el?.isConnected) return;
    el.style.setProperty('--ep-fit', '1');
    el.style.whiteSpace = 'nowrap';
    const ratio = el.clientWidth / Math.max(1, el.scrollWidth);
    el.style.whiteSpace = '';
    if (ratio < 1 && ratio >= MIN_BANNER_FIT) el.style.setProperty('--ep-fit', (ratio * 0.985).toFixed(4));
}
function fitBannerHeadline(el) {
    if (!el) return;
    applyBannerFit(el);
    // Fit again once the headline font has loaded (its width changes).
    document.fonts?.ready?.then(() => applyBannerFit(el));
}

function headlineSize(slot, title) {
    let size;
    if (slot.lead) size = slot.w >= 6 ? 64 : slot.w >= 5 ? 54 : 48;
    else if (slot.w >= 3) size = 36;
    else if (slot.h >= 6) size = 32;
    else if (slot.h >= 4) size = 29;
    else size = 26;
    const len = title.length;
    if (len > 110) size *= 0.78;
    else if (len > 80) size *= 0.88;
    return Math.round(size);
}

function imageHeight(slot) {
    if (slot.lead) return '44%';
    if (slot.h >= 6) return '36%';
    if (slot.h === 5) return '40%';
    return '42%';
}

function PageImage({ src, alt, width, style }) {
    const isCloudinary = src.includes('res.cloudinary.com');
    return (
        // eslint-disable-next-line @next/next/no-img-element
        <img
            src={optimizeImage(src, width)}
            alt={alt || ''}
            crossOrigin={isCloudinary ? 'anonymous' : undefined}
            decoding="async"
            draggable={false}
            style={{ display: 'block', width: '100%', objectFit: 'cover', objectPosition: 'center 30%', background: '#e4ddcf', ...style }}
        />
    );
}

function Caption({ item }) {
    const alt = (item.imageAlt || '').trim();
    const text = alt && alt.length <= 110 && alt !== item.title && isMostlyHindi(alt) ? alt : '';
    return (
        <figcaption style={{ fontFamily: HEAD, fontSize: 11, lineHeight: 1.35, color: '#444', padding: '3px 0 0', flexShrink: 0 }}>
            {text && <span>{text} </span>}
            <span style={{ color: '#777' }}>फोटो: HBN News 24</span>
        </figcaption>
    );
}

// Story text in newspaper columns. When the layout engine has measured the slot,
// `cut` holds exactly the text that fits and the page where the rest continues.
// natural: the story fits completely, so the columns are balanced at their natural height
// and the space below is used for fillers.
function StoryBody({ item, columns, cut, measure, natural, feather = 0 }) {
    const paragraphs = cut?.paragraphs || (item.paragraphs?.length ? item.paragraphs : [item.summary || '']);
    return (
        <div data-body-end={natural ? '' : undefined} style={{ flex: natural ? '0 0 auto' : 1, minHeight: 0, display: 'flex', flexDirection: 'column' }}>
            <div
                data-story-body={measure && !natural ? item._id : undefined}
                style={natural
                    ? { ...BODY_TEXT, lineHeight: `calc(var(--ep-line, 1.5) * ${(1 + feather).toFixed(4)})`, columnCount: columns, columnGap: 14, columnRule: `1px solid ${RULE}`, columnFill: 'balance' }
                    : { ...BODY_TEXT, flex: 1, minHeight: 0, overflow: 'hidden', columnCount: columns, columnGap: 14, columnRule: `1px solid ${RULE}`, columnFill: 'auto' }}
            >
                {paragraphs.map((text, i) => (
                    <p key={i} style={{ margin: 0, textIndent: i === 0 ? 0 : '1.2em' }}>
                        {i === 0 && dateline(item) && <b style={{ fontFamily: HEAD, color: INK }}>{dateline(item)}। </b>}
                        <span data-pi={i}>{text}</span>
                    </p>
                ))}
            </div>
            {cut?.jump ? <div style={JUMP_NOTE}>▸ शेष पेज {cut.jump} पर</div>
                : cut?.trimmed ? <div style={JUMP_NOTE}>▸ पूरी खबर पढ़ें: hbnnews24.com</div>
                    : measure && !natural ? <div style={JUMP_NOTE}>▸ पूरी खबर पढ़ें: hbnnews24.com</div> : null}
        </div>
    );
}

function FillerItem({ item, columns, onOpen }) {
    return (
        <div
            data-filler=""
            className={onOpen ? 'epaper-story' : undefined}
            onClick={onOpen ? (e) => { e.stopPropagation(); onOpen(item); } : undefined}
            style={{ flexShrink: 0, borderTop: `1px solid ${RULE}`, paddingTop: 7, marginTop: 8 }}
        >
            <div style={{ fontFamily: HEAD, fontSize: 11.5, fontWeight: 800, color: RED }}>■ संक्षेप</div>
            <div style={{ fontFamily: TITLE, fontWeight: 600, fontSize: 19, lineHeight: 1.1, margin: '1px 0 3px', color: INK }}>{item.title}</div>
            <div style={{ ...BODY_TEXT, fontSize: SMALL_BODY, columnCount: columns, columnGap: 14, columnRule: `1px solid ${RULE}` }}>
                {dateline(item) && <b style={{ fontFamily: HEAD }}>{dateline(item)}। </b>}{briefText(item)}
            </div>
        </div>
    );
}

function PullQuote({ text }) {
    return (
        <div style={{ flex: 1, minHeight: 0, marginTop: 8, borderTop: `3px solid ${RED}`, borderBottom: `1px solid ${RED}`, background: '#efe6d3', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '8px 14px', overflow: 'hidden' }}>
            <p style={{ margin: 0, fontFamily: BODY, fontWeight: 700, fontSize: 17, lineHeight: 1.45, textAlign: 'center', color: '#2a2a2a' }}>
                <span style={{ color: RED, fontSize: 34, lineHeight: 0, verticalAlign: '-0.35em', marginRight: 2 }}>“</span>
                {text}
                <span style={{ color: RED, fontSize: 34, lineHeight: 0, verticalAlign: '-0.35em', marginLeft: 2 }}>”</span>
            </p>
        </div>
    );
}

function Story({ slot, item, onOpen, measure }) {
    const hasImg = Boolean(slot.img && item.image);
    const side = slot.w >= 5;
    const natural = (!slot.cut || slot.cut.trimmed) && Boolean(slot.fill || slot.fillCandidates);
    const fillers = slot.fill?.fillers || slot.fillCandidates || [];
    const quote = slot.fill?.quote;
    const growImage = Boolean(slot.fill) && hasImg && !side;
    const href = `/news/${item.slug || item._id}`;

    const onHeadlineClick = (e) => {
        if (!onOpen) return;
        if (e.metaKey || e.ctrlKey || e.shiftKey || e.button === 1) {
            e.stopPropagation(); // let the browser open the article in a new tab
            return;
        }
        e.preventDefault(); // the article-level click opens the reader
    };

    const banner = slot.lead && slot.w >= 6;
    const headline = (
        <h2
            ref={banner ? (el) => fitBannerHeadline(el) : undefined}
            style={{ fontFamily: TITLE, fontSize: `calc(${headlineSize(slot, item.title)}px * var(--ep-head, 1) * var(--ep-fit, 1))`, lineHeight: 1.16, fontWeight: 600, margin: slot.lead ? '0 0 6px' : '0 0 5px', paddingTop: 2, color: INK, flexShrink: 0, textAlign: banner ? 'center' : 'left', textWrap: banner ? 'balance' : 'wrap', ...(banner ? {} : { '--ep-fit': 1 }) }}
        >
            <a href={href} onClick={onHeadlineClick} style={{ color: 'inherit', textDecoration: 'none' }}>{item.title}</a>
        </h2>
    );
    const summary = (item.summary || '').trim();
    const deck = slot.lead && summary && summary.length <= 170 && isMostlyHindi(summary) ? (
        <p style={{ fontFamily: TITLE, fontSize: 22, fontWeight: 400, color: '#3a3a3a', margin: '0 0 8px', lineHeight: 1.25, flexShrink: 0, textAlign: slot.w >= 6 ? 'center' : 'left' }}>{summary}</p>
    ) : null;
    const author = authorName(item.author);
    // Printed-paper byline: Hindi name if there is one, otherwise the desk.
    const byline = (
        <div style={{ fontFamily: TITLE, fontSize: 13.5, fontWeight: 500, color: '#444', margin: '0 0 4px', flexShrink: 0, borderTop: slot.lead ? `1px solid ${RULE}` : 'none', paddingTop: slot.lead ? 3 : 0 }}>
            {isMostlyHindi(author) ? author : `${BRAND} ब्यूरो`}
            {dateline(item) && <> <span style={{ color: '#999' }}>|</span> {dateline(item)}</>}
        </div>
    );
    const body = (columns) => (
        <>
            <StoryBody item={item} columns={columns} cut={slot.cut} measure={measure} natural={natural} feather={slot.fill?.feather || 0} />
            {fillers.map((f) => <FillerItem key={f._id} item={f} columns={columns >= 6 ? 3 : columns >= 3 ? 2 : 1} onOpen={onOpen} />)}
            {quote && <PullQuote text={quote} />}
        </>
    );

    return (
        <article
            data-fill-box={measure && slot.fillCandidates ? item._id : undefined}
            className={onOpen ? 'epaper-story' : undefined}
            onClick={onOpen ? () => onOpen(item) : undefined}
            style={{ height: '100%', display: 'flex', flexDirection: 'column', cursor: onOpen ? 'pointer' : 'default' }}
        >
            {slot.lead && slot.w < 6 && (
                <div style={{ fontFamily: HEAD, fontSize: 13, fontWeight: 800, color: RED, marginBottom: 2, flexShrink: 0 }}>
                    ■ {sectionLabel(item.section)}
                </div>
            )}
            {headline}
            {deck}
            {side ? (
                <div style={{ flex: 1, minHeight: 0, display: 'flex', gap: 14 }}>
                    {hasImg && (
                        <figure data-side-fig={measure ? '' : undefined} style={{ width: slot.fill?.imgWidth ? `${slot.fill.imgWidth}%` : slot.w >= 6 ? '48%' : '55%', flexShrink: 0, margin: 0, display: 'flex', flexDirection: 'column' }}>
                            <PageImage src={item.image} alt={item.imageAlt || item.title} width={1100} style={{ flex: 1, minHeight: 0 }} />
                            <Caption item={item} />
                        </figure>
                    )}
                    <div style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column' }}>
                        {byline}
                        {body(hasImg ? (slot.w >= 6 ? 3 : 2) : slot.w)}
                    </div>
                </div>
            ) : (
                <>
                    {hasImg && (
                        <figure style={{ flex: `${growImage ? 1 : 0} 0 ${imageHeight(slot)}`, minHeight: 0, margin: '0 0 7px', display: 'flex', flexDirection: 'column' }}>
                            <PageImage src={item.image} alt={item.imageAlt || item.title} width={slot.lead ? 1100 : 640} style={{ flex: 1, minHeight: 0 }} />
                            <Caption item={item} />
                        </figure>
                    )}
                    {byline}
                    {body(slot.w)}
                </>
            )}
        </article>
    );
}

function BoxTitle({ children }) {
    return (
        <div style={{ borderBottom: `2px solid ${INK}`, marginBottom: 8, paddingBottom: 3, flexShrink: 0 }}>
            <span style={{ fontFamily: HEAD, background: RED, color: '#fff', fontSize: 15, fontWeight: 900, padding: '2px 10px' }}>{children}</span>
        </div>
    );
}

// Small flexible box that takes whatever height is left at the bottom of a column.
// A container query hides its content when the leftover space is too small for it.
const FILLER_CSS = '.ep-filler{container-type:size}@container (max-height:34px){.ep-filler-in{display:none!important}}@container (max-height:60px){.ep-filler-sub{display:none!important}}@container (max-height:120px){.ep-filler-big{display:none!important}}@container (max-height:110px){.ep-more-list,.ep-more-label{display:none!important}.ep-more-orn{display:flex!important}}';

// Leftover space shows more news: short items (headline + one sentence). The list wraps into
// hidden extra columns, so only items that fit completely are visible — nothing is cut.
function MoreNews({ meta, seed = 0, label = 'और खबरें', style }) {
    const pool = meta?.moreNews || [];
    if (!pool.length) return null;
    const start = (seed * 13) % pool.length;
    const items = [...pool.slice(start), ...pool.slice(0, start)].slice(0, 14);
    return (
        <div className="ep-filler" style={{ flex: 1, minHeight: 0, overflow: 'hidden', display: 'flex', flexDirection: 'column', ...style }}>
            <div className="ep-filler-in" style={{ flex: 1, minHeight: 0, display: 'flex', flexDirection: 'column', borderTop: `2px solid ${INK}`, paddingTop: 5 }}>
                <div className="ep-more-label" style={{ fontFamily: HEAD, fontSize: 11.5, fontWeight: 800, color: RED, marginBottom: 4, flexShrink: 0 }}>■ {label}</div>
                <div className="ep-more-orn" style={{ display: 'none', flex: 1, alignItems: 'center', justifyContent: 'center', color: '#8a8378', fontSize: 11, letterSpacing: '0.3em' }}>✦ ✦ ✦</div>
                <div className="ep-more-list" style={{ flex: 1, minHeight: 0, overflow: 'hidden', display: 'flex', flexDirection: 'column', flexWrap: 'wrap', alignContent: 'flex-start', columnGap: 40 }}>
                    {/* An empty first item lets even the first story wrap away (hidden) when it is too tall. */}
                    <div style={{ width: '100%', height: 0 }} />
                    {items.map((item) => (
                        <div key={item._id} style={{ width: '100%', flexShrink: 0, paddingBottom: 6, marginBottom: 6, borderBottom: `1px solid ${RULE}` }}>
                            <div style={{ fontFamily: TITLE, fontSize: 16.5, fontWeight: 600, lineHeight: 1.18, color: INK }}>{item.title}</div>
                            {briefText(item, 150) && <div style={{ ...BODY_TEXT, fontSize: SMALL_BODY, marginTop: 2 }}>{briefText(item, 150)}</div>}
                        </div>
                    ))}
                </div>
            </div>
        </div>
    );
}

function ColumnFiller({ variant, meta, seed = 0 }) {
    if (meta?.settings && !meta.settings.showFillers) return null;
    if (meta?.settings?.showAds && variant === 2) {
        return (
            <div className="ep-filler" style={{ flex: 1, minHeight: 0, overflow: 'hidden', display: 'flex' }}>
                <div className="ep-filler-in" style={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', textAlign: 'center', padding: '6px 10px', fontFamily: HEAD, border: `1px solid ${RED}`, background: '#fff7e6' }}>
                    <div className="ep-filler-sub" style={{ fontSize: 10.5, letterSpacing: 2, color: '#777' }}>विज्ञापन</div>
                    <div style={{ fontSize: 15, fontWeight: 900, color: RED }}>{meta?.settings?.adTitle || 'अपना विज्ञापन यहाँ दें'}</div>
                    <div className="ep-filler-sub" style={{ fontSize: 12, fontWeight: 700 }}>{meta?.settings?.adContact || 'hbnnews24.com/contact'}</div>
                </div>
            </div>
        );
    }
    return <MoreNews meta={meta} seed={seed * 3 + variant} />;
}

// Wide boxes use 2-3 broad columns (one per two grid columns) so items stack and fill the height.
export const briefColumns = (w) => (w >= 3 ? Math.max(2, Math.round(w / 2)) : 1);

function BriefsBox({ slot, slotKey, onOpen, measure, meta, seed = 0 }) {
    const columns = briefColumns(slot.w);
    const renderItem = (item) => (
        <div
            key={item._id}
            data-brief-item=""
            className={onOpen ? 'epaper-story' : undefined}
            onClick={onOpen ? () => onOpen(item) : undefined}
            style={{ flexShrink: 0, breakInside: 'avoid', paddingBottom: 8, marginBottom: 8, borderBottom: `1px solid ${RULE}`, cursor: onOpen ? 'pointer' : 'default' }}
        >
            <div style={{ fontFamily: TITLE, fontWeight: 600, fontSize: 19, lineHeight: 1.15, marginBottom: 3, color: INK }}>{item.title}</div>
            {briefText(item) && (
                <div data-brief-text="" style={{ ...BODY_TEXT, fontSize: SMALL_BODY }}>
                    {dateline(item) && <b style={{ fontFamily: HEAD }}>{dateline(item)}। </b>}{briefLong(item, item.briefLen)}
                </div>
            )}
        </div>
    );

    // Final and measuring layouts use the same grid, so what was measured is exactly what is shown.
    // Measuring: every candidate stacked in the first column (heights only).
    // Final: items packed column by column, and a filler takes whatever height is left.
    const groups = Array.from({ length: columns }, () => []);
    if (slot.fitted) slot.items.forEach((item) => groups[Math.min(columns - 1, item.briefCol ?? 0)].push(item));
    else groups[0] = slot.items;
    return (
        <div style={{ height: '100%', display: 'flex', flexDirection: 'column' }}>
            <BoxTitle>संक्षेप में</BoxTitle>
            <div
                data-briefs={measure && !slot.fitted ? slotKey : undefined}
                data-briefs-fit={measure && slot.fitted ? slotKey : undefined}
                style={{ flex: 1, minHeight: 0, paddingTop: 6, overflow: slot.fitted ? 'hidden' : 'visible', display: 'grid', gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))`, columnGap: 14, alignItems: slot.fitted ? 'stretch' : 'start' }}
            >
                {groups.map((group, g) => {
                    const spread = slot.fitted && group.length > 1 && group.some((item) => item.briefSpread);
                    return (
                        <div key={g} data-brief-col={g} style={{ position: 'relative', minHeight: 0, display: 'flex', flexDirection: 'column', justifyContent: spread ? 'space-between' : 'flex-start' }}>
                            {g > 0 && <span style={{ position: 'absolute', left: -7.5, top: 0, bottom: 0, width: 1, background: RULE }} />}
                            {group.map(renderItem)}
                            {slot.fitted && !spread && <ColumnFiller variant={(seed + g) % 3} seed={seed + g} meta={meta} />}
                        </div>
                    );
                })}
            </div>
        </div>
    );
}

function IndexBox({ pages, onJump, meta }) {
    return (
        <div style={{ height: '100%', display: 'flex', flexDirection: 'column' }}>
            <BoxTitle>आज के अंक में</BoxTitle>
            <div style={{ columnCount: 2, columnGap: 14, columnFill: 'balance', fontFamily: HEAD, fontSize: 13.5, lineHeight: 1.75, overflow: 'hidden', flex: '0 1 auto', minHeight: 0 }}>
                {pages.slice(1).map((p) => (
                    <div
                        key={p.number}
                        onClick={onJump ? () => onJump(p.number - 1) : undefined}
                        style={{ breakInside: 'avoid', cursor: onJump ? 'pointer' : 'default', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}
                    >
                        <b style={{ color: RED }}>{p.number}</b> <span style={{ fontWeight: 600 }}>{p.title}</span>
                    </div>
                ))}
            </div>
            <MoreNews meta={meta} seed={1} style={{ marginTop: 8 }} />
        </div>
    );
}

function HouseAd({ settings, meta, seed }) {
    if (!settings?.showAds) {
        // Rare fallback (nothing left to place): more news, not a promo.
        return <div style={{ height: '100%', display: 'flex', flexDirection: 'column' }}><MoreNews meta={meta} seed={seed} label="संक्षेप में" /></div>;
    }
    return (
        <div style={{ height: '100%', border: `3px double ${RED}`, background: '#fff5df', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', textAlign: 'center', padding: 12, boxSizing: 'border-box', fontFamily: HEAD }}>
            <div style={{ fontSize: 11, letterSpacing: '0.3em', color: '#777', fontWeight: 600 }}>विज्ञापन</div>
            <div style={{ fontSize: 26, fontWeight: 900, color: RED, lineHeight: 1.2, margin: '6px 0' }}>{settings?.adTitle || 'अपने व्यवसाय को दें नई पहचान'}</div>
            <div style={{ fontSize: 14, fontWeight: 600, color: '#333' }}>{BRAND} ई-पेपर एवं वेबसाइट पर विज्ञापन दें</div>
            <div style={{ fontSize: 13, marginTop: 10, fontWeight: 700, background: INK, color: '#fff', padding: '4px 12px' }}>{settings?.adContact || 'hbnnews24.com/contact'}</div>
        </div>
    );
}

// Paid ad placed by the admin: the advertiser's image, fitted into its box without cropping.
function PaidAd({ ad }) {
    const image = (
        // eslint-disable-next-line @next/next/no-img-element
        <img
            src={optimizeImage(ad.image, Math.min(1240, ad.w * 2 * 200))}
            alt={ad.title || 'विज्ञापन'}
            crossOrigin={ad.image.includes('res.cloudinary.com') ? 'anonymous' : undefined}
            decoding="async"
            draggable={false}
            style={{ display: 'block', width: '100%', height: '100%', objectFit: 'contain' }}
        />
    );
    return (
        <div style={{ height: '100%', display: 'flex', flexDirection: 'column' }}>
            <div style={{ fontFamily: HEAD, fontSize: 9.5, letterSpacing: '0.3em', color: '#8a8378', textAlign: 'center', flexShrink: 0, marginBottom: 2 }}>विज्ञापन</div>
            <div style={{ flex: 1, minHeight: 0, display: 'flex' }}>
                {ad.link ? (
                    <a href={ad.link} target="_blank" rel="sponsored noopener noreferrer" style={{ display: 'block', width: '100%', height: '100%' }}>{image}</a>
                ) : image}
            </div>
        </div>
    );
}

function RashifalBox({ signs }) {
    return (
        <div style={{ height: '100%', display: 'flex', flexDirection: 'column' }}>
            <BoxTitle>आज का राशिफल</BoxTitle>
            <div style={{ flex: 1, minHeight: 0, display: 'flex', flexDirection: 'column', justifyContent: 'space-between', overflow: 'hidden' }}>
                {signs.slice(0, 12).map((s, i) => (
                    <p key={i} style={{ ...BODY_TEXT, margin: 0, fontSize: 12.5, lineHeight: 1.4, ...clamp(2) }}>
                        <b style={{ fontFamily: HEAD, color: RED }}>{s.hindi}:</b> {s.desc}
                    </p>
                ))}
            </div>
        </div>
    );
}

// Continuation ("शेष") page: remaining text of stories cut on earlier pages, in one column flow.
// Fixed-height box that fills the space left at the end of the last "शेष" page.
function TailFiller({ height, variant, meta, breakBefore }) {
    if (height < 40) {
        // Too small for a box: a thin ornamental line, like the rules printers use to close a column.
        return (
            <div style={{ height, display: 'flex', alignItems: 'center', justifyContent: 'center', breakInside: 'avoid', breakBefore: breakBefore ? 'column' : 'auto', overflow: 'hidden', fontFamily: HEAD, fontSize: 11, fontWeight: 700, color: '#8a8378', letterSpacing: '0.08em' }}>
                ✦ ✦ ✦
            </div>
        );
    }
    return (
        <div style={{ height, display: 'flex', breakInside: 'avoid', breakBefore: breakBefore ? 'column' : 'auto', overflow: 'hidden' }}>
            <ColumnFiller variant={variant} meta={meta} />
        </div>
    );
}

function SheshFlow({ blocks, tail, gaps, meta, onOpen, measure }) {
    const colHeight = PAGE_H - 210;
    return (
        <div
            data-shesh-flow={measure ? '' : undefined}
            style={{ flex: 1, minHeight: 0, marginTop: 10, overflow: 'hidden', columnCount: 6, columnGap: 14, columnRule: `1px solid ${RULE}`, columnFill: 'auto' }}
        >
            {blocks.map((block, bi) => [
                gaps?.[bi] ? <TailFiller key={`gap-${bi}`} height={gaps[bi]} variant={bi % 3} meta={meta} /> : null,
                <div
                    key={`${block.id}-${bi}`}
                    data-block={measure ? bi : undefined}
                    className={onOpen ? 'epaper-story' : undefined}
                    onClick={onOpen ? () => onOpen(block.item) : undefined}
                    style={{ marginBottom: 12, paddingBottom: 10, borderBottom: `1px solid ${RULE}`, cursor: onOpen ? 'pointer' : 'default' }}
                >
                    <div data-block-head={bi} style={{ breakInside: 'avoid', breakAfter: 'avoid' }}>
                        <div style={{ fontFamily: HEAD, fontSize: 11.5, fontWeight: 800, color: RED }}>
                            {block.brief ? '■ संक्षेप' : `■ पेज ${block.from} का शेष${block.continued ? ' (जारी)' : ''}`}
                        </div>
                        <div style={{ fontFamily: TITLE, fontSize: 20, fontWeight: 600, lineHeight: 1.1, color: INK, margin: '2px 0 4px' }}>{block.title}</div>
                    </div>
                    {block.paragraphs.map((text, pi) => (
                        <p key={pi} style={{ ...BODY_TEXT, margin: 0, textIndent: pi === 0 ? 0 : '1.2em' }}>
                            <span data-ci={`${bi}:${pi}`}>{text}</span>
                        </p>
                    ))}
                </div>,
            ])}
            {tail && tail.space > 54 && <TailFiller height={tail.space - 14} variant={0} meta={meta} />}
            {tail && Array.from({ length: tail.emptyCols }, (_, k) => (
                <TailFiller key={k} height={tail.colHeight || colHeight} variant={(k + 1) % 3} meta={meta} breakBefore={tail.space <= 54 || k > 0} />
            ))}
        </div>
    );
}

function Masthead({ meta, totalPages }) {
    return (
        <div style={{ flexShrink: 0, fontFamily: HEAD }}>
            <div style={{ display: 'grid', gridTemplateColumns: '230px 1fr 230px', alignItems: 'center', gap: 16 }}>
                <div style={{ textAlign: 'center', borderRight: `2px solid ${RED}`, paddingRight: 14 }}>
                    <div style={{ fontFamily: DISPLAY, fontSize: 32, color: RED, lineHeight: 1.2 }}>सुविचार</div>
                    <div style={{ fontSize: 14, fontWeight: 700, color: '#333', lineHeight: 1.4, ...clamp(4) }}>{meta.suvichar}</div>
                </div>
                <div style={{ textAlign: 'center' }}>
                    <div style={{ fontSize: 11, fontWeight: 700, color: '#777', letterSpacing: '0.25em', textTransform: 'uppercase' }}>A Unit of Digital ORRA</div>
                    <h1 style={{ fontSize: 96, fontWeight: 900, lineHeight: 1.08, margin: 0, color: '#111827', letterSpacing: '-0.03em', whiteSpace: 'nowrap' }}>{BRAND}</h1>
                    <div style={{ fontSize: 17, fontWeight: 700, color: RED, marginTop: -4 }}>सच्ची खबर, बेबाक नजर</div>
                    <div style={{ fontSize: 12, color: '#555', marginTop: 2, fontWeight: 600 }}>राष्ट्रीय हिंदी दैनिक • स्थापना 2024</div>
                </div>
                <div style={{ textAlign: 'center', borderLeft: `2px solid ${RED}`, paddingLeft: 14 }}>
                    <div style={{ color: RED, fontWeight: 800, fontSize: 15, letterSpacing: '0.08em' }}>
                        <span style={{ fontFamily: DISPLAY, fontSize: 24, marginRight: 6 }}>ॐ</span>आज का पंचांग
                    </div>
                    <div style={{ fontSize: 19, fontWeight: 900, color: INK, lineHeight: 1.3, marginTop: 2 }}>{meta.panchang?.tithi || '—'}</div>
                    <div style={{ fontSize: 14, fontWeight: 700, color: '#555', marginTop: 2 }}>{meta.panchang?.samvat || ''}</div>
                </div>
            </div>
            <div style={{ marginTop: 12, background: `linear-gradient(90deg, #7d1014, ${RED}, #7d1014)`, color: '#fff', display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '7px 16px', fontSize: 14, fontWeight: 700 }}>
                <span style={{ letterSpacing: '0.12em' }}>www.hbnnews24.com</span>
                <span suppressHydrationWarning>{meta.dateText}</span>
                <span>पेज 1 / {totalPages} • ई-पेपर</span>
            </div>
        </div>
    );
}

function Folio({ page, meta }) {
    const even = page.number % 2 === 0; // page number sits on the outer edge, like a printed paper
    return (
        <div style={{ flexShrink: 0, fontFamily: HEAD }}>
            <div style={{ display: 'flex', flexDirection: even ? 'row' : 'row-reverse', justifyContent: 'space-between', fontSize: 12.5, fontWeight: 700, color: '#444', borderBottom: `1px solid ${INK}`, paddingBottom: 4 }}>
                <span>पेज {page.number}</span>
                <span suppressHydrationWarning>{BRAND} • {meta.dateText}</span>
            </div>
            <div style={{ display: 'flex', flexDirection: even ? 'row' : 'row-reverse', alignItems: 'stretch', marginTop: 6, borderBottom: `4px solid ${RED}` }}>
                <div style={{ background: RED, color: '#fff', fontFamily: TITLE, fontSize: 40, fontWeight: 600, padding: '4px 24px 0', lineHeight: 1.1 }}>{page.title}</div>
                <div style={{ flex: 1, display: 'flex', alignItems: 'flex-end', justifyContent: even ? 'flex-end' : 'flex-start', padding: '0 4px 4px', gap: 10 }}>
                    <span style={{ fontSize: 22, fontWeight: 900, color: INK, letterSpacing: '-0.02em' }}>{BRAND}</span>
                    <span style={{ fontSize: 12, fontWeight: 700, color: RED, paddingBottom: 3 }}>सच्ची खबर, बेबाक नजर</span>
                </div>
            </div>
        </div>
    );
}

function PageFooter({ page, meta, totalPages }) {
    const isFront = page.number === 1;
    return (
        <div style={{ flexShrink: 0, borderTop: `1px solid ${INK}`, marginTop: 8, paddingTop: 6, display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontFamily: HEAD, fontSize: 11.5, fontWeight: 600, color: '#444' }}>
            <span>{isFront ? 'प्रकाशक: HBN News 24 मीडिया | डिजिटल संस्करण • www.hbnnews24.com' : `${BRAND} • www.hbnnews24.com`}</span>
            {isFront ? (
                <span style={{ display: 'flex', gap: 5, alignItems: 'center' }}>
                    {['#00aeef', '#ec008c', '#fff200', '#000000'].map((c) => (
                        <span key={c} style={{ width: 11, height: 11, borderRadius: '50%', background: c, display: 'inline-block' }} />
                    ))}
                    <span style={{ width: 60, height: 11, background: '#b0b0b0', display: 'inline-block' }} />
                </span>
            ) : (
                <span>पेज {page.number} / {totalPages}</span>
            )}
            <span suppressHydrationWarning>{meta.dateText}</span>
        </div>
    );
}

export default function EpaperPage({ page, pages, meta, onOpen, onJump, interactive = true, measure = false }) {
    const settings = meta.settings || normalizeSettings(null);
    const paper = paperColor(settings);
    const isFront = page.kind === 'front';
    const totalPages = pages.length;

    const renderSlot = (slot, i) => {
        switch (slot.kind) {
            case 'story': return <Story slot={slot} item={slot.story} onOpen={onOpen} measure={measure} />;
            case 'briefs': return <BriefsBox slot={slot} slotKey={`${page.number}:${i}`} onOpen={onOpen} measure={measure} meta={meta} seed={page.number + i} />;
            case 'index': return <IndexBox pages={pages} onJump={onJump} meta={meta} />;
            case 'sudoku': return <NewspaperGame seed={meta.puzzleSeed} interactive={interactive} />;
            case 'rashifal': return <RashifalBox signs={meta.rashifal} />;
            case 'paid': return <PaidAd ad={slot.ad} />;
            default: return <HouseAd settings={settings} meta={meta} seed={page.number + i} />;
        }
    };

    return (
        <div
            data-epaper-page={page.number}
            translate="no"
            style={{
                width: PAGE_W, height: PAGE_H, background: paper, color: INK, fontFamily: HEAD, padding: '26px 30px 16px', boxSizing: 'border-box', display: 'flex', flexDirection: 'column', overflow: 'hidden', position: 'relative',
                '--ep-body': `${settings.bodySize}px`, '--ep-line': settings.lineHeight, '--ep-head': settings.headlineScale,
            }}
        >
            <style>{FILLER_CSS}</style>
            {isFront ? <Masthead meta={meta} totalPages={totalPages} /> : <Folio page={page} meta={meta} />}
            {page.kind === 'shesh' ? (
                <SheshFlow blocks={page.blocks} tail={page.tail} gaps={page.gaps} meta={meta} onOpen={onOpen} measure={measure} />
            ) : (
                <div
                    style={{
                        flex: 1,
                        minHeight: 0,
                        marginTop: 10,
                        display: 'grid',
                        gridTemplateColumns: 'repeat(6, minmax(0, 1fr))',
                        gridTemplateRows: 'repeat(12, minmax(0, 1fr))',
                        gap: 1,
                        background: RULE,
                    }}
                >
                    {page.slots.map((slot, i) => (
                        <div
                            key={i}
                            style={{
                                gridColumn: `${slot.c} / span ${slot.w}`,
                                gridRow: `${slot.r} / span ${slot.h}`,
                                background: paper,
                                minWidth: 0,
                                minHeight: 0,
                                overflow: 'hidden',
                                padding: `${slot.r === 1 ? 10 : 11}px ${slot.c + slot.w === 7 ? 3 : 13}px ${slot.r + slot.h === 13 ? 2 : 11}px ${slot.c === 1 ? 0 : 13}px`,
                                boxSizing: 'border-box',
                            }}
                        >
                            {renderSlot(slot, i)}
                        </div>
                    ))}
                </div>
            )}
            <PageFooter page={page} meta={meta} totalPages={totalPages} />
        </div>
    );
}

// "Front page" news cutting: compact masthead + the complete story, saved as JPG.
export function CuttingFront({ item, meta }) {
    const paragraphs = item.paragraphs?.length ? item.paragraphs : [item.summary || ''];
    return (
        <div translate="no" style={{ width: 1200, background: PAPER, color: INK, fontFamily: HEAD }}>
            <div style={{ textAlign: 'center', padding: '22px 40px 10px' }}>
                <div style={{ fontSize: 11, fontWeight: 700, color: '#777', letterSpacing: '0.25em' }}>A UNIT OF DIGITAL ORRA</div>
                <div style={{ fontSize: 76, fontWeight: 900, lineHeight: 1.1, letterSpacing: '-0.03em', color: '#111827' }}>{BRAND}</div>
                <div style={{ fontSize: 16, fontWeight: 700, color: RED }}>सच्ची खबर, बेबाक नजर</div>
            </div>
            <div style={{ background: `linear-gradient(90deg, #7d1014, ${RED}, #7d1014)`, color: '#fff', display: 'flex', justifyContent: 'space-between', padding: '7px 40px', fontSize: 14, fontWeight: 700 }}>
                <span>www.hbnnews24.com</span>
                <span>{meta.dateText}</span>
            </div>
            <div style={{ padding: '22px 40px 10px' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 10 }}>
                    <span style={{ background: INK, color: '#fef08a', fontSize: 13, fontWeight: 800, padding: '3px 10px' }}>{sectionLabel(item.section)}</span>
                    <span style={{ color: RED, fontWeight: 800, fontSize: 15, borderLeft: `2px solid ${RED}`, paddingLeft: 8 }}>{BRAND}</span>
                </div>
                <h1 style={{ fontSize: 40, lineHeight: 1.2, fontWeight: 900, margin: '0 0 8px' }}>{item.title}</h1>
                <div style={{ fontSize: 15, fontWeight: 700, marginBottom: 14 }}>
                    <span style={{ color: RED }}>{item.location || DEFAULT_LOCATION}</span>
                    <span style={{ color: '#9ca3af', margin: '0 8px' }}>|</span>
                    <span style={{ color: '#555' }}>{authorName(item.author)}</span>
                </div>
                <div style={{ ...BODY_TEXT, fontSize: 17, lineHeight: 1.65 }}>
                    {item.image && (
                        <div style={{ float: 'left', width: '45%', margin: '4px 22px 12px 0' }}>
                            <PageImage src={item.image} alt={item.imageAlt || item.title} width={1000} style={{ height: 'auto', objectFit: 'contain' }} />
                        </div>
                    )}
                    {paragraphs.map((text, i) => (
                        <p key={i} style={{ margin: '0 0 10px' }}>{text}</p>
                    ))}
                    <div style={{ clear: 'both' }} />
                </div>
            </div>
            <div style={{ margin: '0 40px', padding: '10px 0 18px', borderTop: `2px solid ${INK}`, display: 'flex', justifyContent: 'space-between', fontSize: 14, fontWeight: 700 }}>
                <span>{BRAND} • सच्ची खबर, बेबाक नजर</span>
                <span>www.hbnnews24.com</span>
            </div>
        </div>
    );
}
