// Pure helpers for the e-paper, shared by the server page and the client viewer.

// One e-paper page is drawn at this fixed size (A4 proportions) and scaled to fit the screen,
// so the layout is identical on every device and in the downloaded PDF.
export const PAGE_W = 1240;
export const PAGE_H = 1754;
export const PAPER = '#f8f4ea';
export const BRAND = 'हिंद भारत न्यूज़';
export const MAX_PAGES = 16;

const SECTIONS = [
    ['haryana', 'हरियाणा'],
    ['punjab', 'पंजाब'],
    ['delhi', 'दिल्ली'],
    ['national', 'देश'],
    ['politics', 'राजनीति'],
    ['international', 'विदेश'],
    ['business', 'कारोबार'],
    ['jobs', 'करियर'],
    ['education', 'शिक्षा'],
    ['technology', 'टेक्नोलॉजी'],
    ['tech', 'टेक्नोलॉजी'],
    ['sports', 'खेल'],
    ['entertainment', 'मनोरंजन'],
    ['religion', 'धर्म-अध्यात्म'],
    ['lifestyle', 'जीवनशैली'],
];
const SECTION_LABEL = Object.fromEntries(SECTIONS);
const SECTION_RANK = Object.fromEntries(SECTIONS.map(([key], i) => [key, i]));
const IGNORED_CATEGORIES = new Set(['superfast', 'featured', 'breaking', 'trending', 'top', 'latest']);

// Many stories carry only tags like "breaking"; their section is then guessed from the headline.
const TITLE_SECTIONS = [
    ['sports', /क्रिकेट|हॉकी|फुटबॉल|कबड्डी|ओलंपिक|टूर्नामेंट|चैंपियनशिप|विश्व कप|वर्ल्ड कप|मैच|शतक|विकेट|खिलाड़ी|\bipl\b|\bodi\b|\bt20\b| vs |hockey|cricket/i],
    ['entertainment', /फिल्म|मूवी|बॉलीवुड|बिग बॉस|बॉक्स ऑफिस|रिव्यू|अभिनेत्री|अभिनेता|वेब सीरीज|bigg boss|movie|review|box office|trailer|doomsday|avengers/i],
    ['technology', /whatsapp|instagram|facebook|meta |google|nvidia|microsoft|apple|iphone|android|\bai\b|ऐप|स्मार्टफोन|टेक|साइबर|outage/i],
    ['business', /₹|शेयर|बाजार|सेंसेक्स|निफ्टी|सोना|चांदी|lpg|सिलेंडर|बैंक|जीएसटी|gst|कीमत|दाम|trade deal|व्यापार|बजट|पेट्रोल|डीजल/i],
    ['haryana', /हरियाणा|पंचकूला|चंडीगढ़|अंबाला|गुरुग्राम|फरीदाबाद|रोहतक|हिसार|करनाल|पानीपत|सोनीपत|कुरुक्षेत्र|यमुनानगर|सिरसा|भिवानी|जींद|बरवाला|मोरनी|haryana|panchkula/i],
    ['punjab', /पंजाब|लुधियाना|अमृतसर|जालंधर|पटियाला|मोहाली|punjab/i],
    ['delhi', /दिल्ली|delhi/i],
    ['international', /चीन|अमेरिका|पाकिस्तान|रूस|यूक्रेन|इजराइल|ईरान|बांग्लादेश|नेपाल|ब्रिटेन|ट्रंप|g20|china|pakistan|\bus\b|usa/i],
    ['politics', /कांग्रेस|भाजपा|बीजेपी|चुनाव|मोदी|राहुल|सोनिया|योगी|मुख्यमंत्री|सांसद|विधायक|संसद|congress|bjp/i],
];

export function primaryCategory(item) {
    const raw = Array.isArray(item?.category) ? item.category : [item?.category];
    const cats = raw.filter(Boolean).map((c) => String(c).toLowerCase().trim());
    const tagged = cats.find((c) => SECTION_LABEL[c]) || cats.find((c) => !IGNORED_CATEGORIES.has(c));
    if (tagged) return tagged;
    const title = String(item?.title || '');
    const hit = TITLE_SECTIONS.find(([, re]) => re.test(title));
    return hit ? hit[0] : 'misc';
}

// Many articles open with a paragraph that just repeats the headline (an SEO heading).
const norm = (t) => String(t || '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '');
function dropTitleEcho(item) {
    const paras = item.paragraphs || [];
    if (paras.length < 2) return item;
    const p0 = norm(paras[0]);
    const t = norm(item.title);
    const head = t.slice(0, 14);
    const echo = p0.length <= t.length * 1.6 && head.length >= 10 && (p0.startsWith(head) || t.startsWith(p0.slice(0, 14)));
    return echo ? { ...item, paragraphs: paras.slice(1) } : item;
}

// How "front-page worthy" a story is: hard news first, soft news (film, lifestyle) last.
const NEWS_WEIGHT = {
    national: 10, politics: 10, haryana: 9, punjab: 8, delhi: 8, international: 7, business: 6, misc: 6,
    education: 5, jobs: 5, sports: 4, technology: 3, tech: 3, religion: 2, lifestyle: 1, entertainment: 1,
};
const SOFT_WORDS = /review|box office|bigg boss|dating|बॉक्स ऑफिस|रिव्यू|डेटिंग|गॉसिप|फिल्म|वेब सीरीज|ott|trailer|ट्रेलर|राशिफल|horoscope/i;

export function newsValue(item) {
    const raw = (Array.isArray(item.category) ? item.category : [item.category]).filter(Boolean).map((c) => String(c).toLowerCase());
    let score = NEWS_WEIGHT[item.section] ?? 5;
    if (raw.includes('breaking')) score += 3;
    if (raw.includes('top') || raw.includes('featured')) score += 1;
    if (SOFT_WORDS.test(item.title || '')) score -= 4;
    if (item.image) score += 1;
    return score;
}

export function sectionLabel(key) {
    if (!key || key === 'misc') return 'देश-प्रदेश';
    return SECTION_LABEL[key] || key;
}

const ENTITIES = {
    nbsp: ' ', amp: '&', quot: '"', apos: "'", lt: '<', gt: '>',
    rsquo: '’', lsquo: '‘', rdquo: '”', ldquo: '“', ndash: '–', mdash: '—', hellip: '…',
};

function decodeEntities(text) {
    return text.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (match, entity) => {
        if (entity[0] === '#') {
            const code = entity[1].toLowerCase() === 'x' ? parseInt(entity.slice(2), 16) : parseInt(entity.slice(1), 10);
            return Number.isFinite(code) && code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : match;
        }
        return ENTITIES[entity.toLowerCase()] ?? match;
    });
}

// Deterministic (same on server and browser) HTML -> plain paragraphs.
export function htmlToParagraphs(html) {
    if (!html) return [];
    const text = String(html)
        .replace(/<(script|style)[\s\S]*?<\/\1>/gi, ' ')
        .replace(/<br\s*\/?>/gi, '\n')
        .replace(/<\/(p|div|h[1-6]|li|blockquote|tr)>/gi, '\n')
        .replace(/<[^>]*>/g, ' ');
    return decodeEntities(text)
        .replace(/&nbsp;/gi, ' ')
        .split(/\n+/)
        .map((p) => p.replace(/[\s\u00A0]+/g, ' ').trim())
        .filter(Boolean);
}

// ---------- Page templates: a 6-column x 12-row newspaper grid ----------
const slot = (c, r, w, h, extra = {}) => ({ c, r, w, h, kind: 'story', ...extra });
const briefs = (c, r, w, h, count) => ({ c, r, w, h, kind: 'briefs', count });

// Front page: a full-width banner lead, then a photo story, a second story column,
// briefs and the index, like the front of a printed daily.
const FRONT = [
    slot(1, 1, 6, 5, { img: true, lead: true }),
    slot(1, 6, 2, 7, { img: true }),
    slot(3, 6, 2, 4, { img: true }),
    slot(3, 10, 2, 3),
    briefs(5, 6, 2, 4, 4),
    slot(5, 10, 2, 3, { kind: 'index' }),
];

const INNER = [
    [
        slot(1, 1, 5, 5, { img: true, lead: true }),
        briefs(6, 1, 1, 12, 6),
        slot(1, 6, 3, 4, { img: true }),
        slot(4, 6, 2, 4),
        slot(1, 10, 2, 3),
        slot(3, 10, 3, 3),
    ],
    [
        slot(1, 1, 4, 5, { img: true, lead: true }),
        slot(5, 1, 2, 5, { img: true }),
        slot(1, 6, 2, 4, { img: true }),
        slot(3, 6, 2, 4),
        slot(5, 6, 2, 4, { img: true }),
        briefs(1, 10, 4, 3, 4),
        slot(5, 10, 2, 3, { kind: 'ad' }),
    ],
    [
        slot(1, 1, 6, 4, { img: true, lead: true }),
        slot(1, 5, 2, 5, { img: true }),
        slot(3, 5, 2, 5),
        slot(5, 5, 2, 5, { img: true }),
        slot(1, 10, 3, 3),
        briefs(4, 10, 3, 3, 3),
    ],
];

const LAST = [
    slot(1, 1, 4, 5, { img: true, lead: true }),
    slot(5, 1, 2, 6, { kind: 'sudoku' }),
    slot(1, 6, 2, 7, { img: true }),
    slot(3, 6, 2, 7),
    slot(5, 7, 2, 6, { kind: 'rashifal' }),
];

const storySlots = (template) => template.filter((s) => s.kind === 'story').length;
const briefSlots = (template) => template.reduce((n, s) => n + (s.kind === 'briefs' ? s.count : 0), 0);
const capacity = (template) => storySlots(template) + briefSlots(template);

export const textLength = (item) => (item.paragraphs || []).reduce((n, p) => n + p.length, 0);

// A short, complete text for the "संक्षेप में" column (never cut mid-sentence).
export function briefText(item, max = 240) {
    const summary = (item.summary || '').trim();
    if (summary.length >= 40 && summary.length <= max) return summary;
    const first = (item.paragraphs?.[0] || summary).trim();
    if (first.length <= max) return first;
    const sentence = first.match(new RegExp(`^[\\s\\S]{30,${max}}?[।!?.](?=\\s|$)`));
    if (sentence) return sentence[0];
    return max >= 240 ? first.split(/(?<=[।!?.])\s/)[0] : '';
}

// One quotable sentence from inside the story, for a pull-quote box.
export function quoteText(item) {
    const sentences = (item.paragraphs || []).slice(1).flatMap((p) => p.split(/(?<=[।!?])\s+/));
    const pick = sentences.find((t) => t.length >= 40 && t.length <= 110);
    if (pick) return pick.trim();
    const summary = (item.summary || '').trim();
    return summary.length >= 30 && summary.length <= 110 ? summary : null;
}

function pageTitle(stories) {
    const counts = new Map();
    stories.forEach((s) => counts.set(s.section, (counts.get(s.section) || 0) + 1));
    const ranked = [...counts.entries()].sort((a, b) => b[1] - a[1]);
    if (ranked.length === 0) return 'देश-प्रदेश';
    const labels = [sectionLabel(ranked[0][0])];
    if (ranked[1] && ranked[1][1] >= 2 && sectionLabel(ranked[1][0]) !== labels[0]) labels.push(sectionLabel(ranked[1][0]));
    return labels.join(' / ');
}

function makePage(kind, template, stories, fixedTitle) {
    const nStory = storySlots(template);
    let pool = stories.slice();
    let briefPool = [];
    if (pool.length > nStory) {
        // Short stories without photos become briefs; the top story always stays a full story.
        const need = Math.min(briefSlots(template), pool.length - nStory);
        const candidates = pool.slice(1).sort((a, b) => (a.image ? 1 : 0) - (b.image ? 1 : 0) || textLength(a) - textLength(b));
        briefPool = candidates.slice(0, need);
        const picked = new Set(briefPool);
        pool = pool.filter((s) => !picked.has(s));
    }
    const withImg = pool.filter((s) => s.image);
    const noImg = pool.filter((s) => !s.image);
    const slots = template.map((s) => {
        if (s.kind === 'briefs') {
            const items = briefPool.splice(0, s.count);
            return items.length ? { ...s, items } : { ...s, kind: 'ad' };
        }
        if (s.kind !== 'story') return s;
        const story = s.img ? (withImg.shift() || noImg.shift()) : (noImg.shift() || withImg.shift());
        return story ? { ...s, story } : { ...s, kind: 'ad' };
    });
    return {
        kind,
        title: fixedTitle || pageTitle(stories),
        slots,
        thumb: stories.find((s) => s.image)?.image || '',
    };
}

const MAX_RESERVE = 30;

// Returns the story pages plus a reserve of extra stories used to fill leftover space.
export function buildEdition(news, { hasRashifal = false, showSudoku = true, softNewsOnFront = false, showAds = false } = {}) {
    const all = (news || []).filter((n) => n && n.title).map((n) => dropTitleEcho({ ...n, section: primaryCategory(n) }));
    const reserveCount = Math.min(MAX_RESERVE, Math.max(0, Math.floor((all.length - 20) / 3)));
    const items = all.slice(0, all.length - reserveCount);
    const reserve = all.slice(all.length - reserveCount);
    const lastTemplate = LAST.map((s) => {
        if (s.kind === 'rashifal' && !hasRashifal) return briefs(s.c, s.r, s.w, s.h, 5);
        if (s.kind === 'sudoku' && !showSudoku) return briefs(s.c, s.r, s.w, s.h, 5);
        return s;
    });
    const frontCap = capacity(FRONT);
    const lastCap = capacity(lastTemplate);

    // The front page carries the most important news; the lead is the strongest story with a photo.
    const ranked = softNewsOnFront
        ? items.map((item, i) => ({ item, i, v: 0 })) // latest first, whatever the topic
        : items.map((item, i) => ({ item, i, v: newsValue(item) })).sort((a, b) => b.v - a.v || a.i - b.i);
    const frontPicked = ranked.slice(0, frontCap).map((x) => x.item);
    const leadIdx = frontPicked.findIndex((x) => x.image);
    if (leadIdx > 0) frontPicked.unshift(frontPicked.splice(leadIdx, 1)[0]);
    const front = frontPicked;
    const onFront = new Set(front);
    // Inner pages are grouped section-wise like a printed paper (stable within a section).
    const rest = items
        .filter((item) => !onFront.has(item))
        .map((item, i) => ({ item, i, rank: SECTION_RANK[item.section] ?? 99 }))
        .sort((a, b) => a.rank - b.rank || a.i - b.i)
        .map((x) => x.item);

    const pages = [makePage('front', FRONT, front, 'मुख पृष्ठ')];
    let cursor = 0;
    let t = 0;
    while (rest.length - cursor > lastCap && pages.length < MAX_PAGES - 3) {
        const base = INNER[t++ % INNER.length];
        // Without advertisers, the ad space carries news instead.
        const template = showAds ? base : base.map((s) => (s.kind === 'ad' ? { ...s, kind: 'story' } : s));
        const chunk = rest.slice(cursor, cursor + capacity(template));
        cursor += chunk.length;
        pages.push(makePage('inner', template, chunk));
    }
    if (rest.length > 0 || hasRashifal || showSudoku) {
        pages.push(makePage('last', lastTemplate, rest.slice(cursor, cursor + lastCap), 'विविध'));
    }
    return { pages: pages.map((p, i) => ({ ...p, number: i + 1 })), reserve };
}

// Merge the measured layout (story cuts, fillers, "शेष" pages, briefs) into the edition.
export function assembleEdition(basePages, layout) {
    if (!layout) return basePages;
    const pages = basePages.map((p) => ({
        ...p,
        slots: p.slots.map((s, i) => {
            if (s.kind === 'story') {
                const id = s.story._id;
                const cut = layout.cuts[id];
                const fill = layout.fills[id];
                if (cut) return { ...s, cut: { paragraphs: cut.paragraphs, jump: layout.jumps[id], trimmed: cut.trimmed }, ...(fill ? { fill } : {}) };
                return fill ? { ...s, fill } : s;
            }
            if (s.kind === 'briefs') {
                const items = layout.briefs[`${p.number}:${i}`];
                if (!items) return s;
                return items.length ? { ...s, items, fitted: true } : { ...s, kind: 'ad' };
            }
            return s;
        }),
    }));
    const insertAt = pages.at(-1)?.kind === 'last' ? pages.length - 1 : pages.length;
    const shesh = layout.sheshPages.map((sp) => ({ kind: 'shesh', title: 'शेष', slots: [], blocks: sp.blocks, tail: sp.tail, gaps: sp.gaps, thumb: '' }));
    return [...pages.slice(0, insertAt), ...shesh, ...pages.slice(insertAt)].map((p, i) => ({ ...p, number: i + 1 }));
}

// ---------- Dates (always Indian time so server and browser agree) ----------
export function formatEditionDate(iso) {
    return new Date(iso).toLocaleDateString('hi-IN', {
        timeZone: 'Asia/Kolkata', weekday: 'long', day: 'numeric', month: 'long', year: 'numeric',
    });
}

export function fileDate(iso) {
    return new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Kolkata', day: '2-digit', month: '2-digit', year: 'numeric' })
        .format(new Date(iso))
        .replace(/\//g, '-');
}

export function dayNumber(iso) {
    return Math.floor((Date.parse(iso) + 5.5 * 3600 * 1000) / 86400000);
}
