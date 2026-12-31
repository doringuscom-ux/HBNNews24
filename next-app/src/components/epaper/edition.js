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
        briefs(1, 10, 5, 3, 4),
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
        briefs(1, 10, 6, 3, 5),
    ],
];

const LAST = [
    slot(1, 1, 4, 5, { img: true, lead: true }),
    slot(5, 1, 2, 6, { kind: 'sudoku' }),
    slot(1, 6, 2, 7, { img: true }),
    slot(3, 6, 2, 7),
    slot(5, 7, 2, 6, { kind: 'rashifal' }),
];

// ---------- Paid ads: cut the ad's rectangle out of a page template ----------
// Every box the ad overlaps is split into the parts left above, below, left and right of it.
// The biggest part keeps the box's role; the other parts carry stories or briefs, so the page
// stays full and the news simply flows around the ad.
function reshape(orig, p, keepsRole) {
    const area = p.w * p.h;
    if (orig.kind === 'paid') return null; // two ads overlap: the later one wins
    if (keepsRole && orig.kind === 'briefs') return briefs(p.c, p.r, p.w, p.h, Math.max(1, Math.round((orig.count * area) / (orig.w * orig.h))));
    if (keepsRole && ['index', 'sudoku', 'rashifal'].includes(orig.kind) && p.w === orig.w && p.h >= Math.ceil(orig.h * 0.75)) return { ...orig, r: p.r, h: p.h };
    if (keepsRole && orig.kind === 'story' && p.h >= 2 && (p.w >= 2 || p.h >= 4)) {
        return slot(p.c, p.r, p.w, p.h, { img: !!orig.img && p.h >= 4, lead: !!orig.lead && p.w >= 4 && p.h >= 3 });
    }
    if (p.w >= 2 && p.h >= 3) return slot(p.c, p.r, p.w, p.h, { img: p.h >= 4 });
    return briefs(p.c, p.r, p.w, p.h, Math.max(1, Math.round(area / 2)));
}

// The parts of box S left around the ad A: try cutting rows first and columns first, keep the
// way that leaves fewer one-row strips and the biggest main part.
function piecesAround(S, A, s) {
    const rowsFirst = [];
    if (S.r < A.r) rowsFirst.push({ c: S.c, r: S.r, w: s.w, h: A.r - S.r });
    if (S.r2 > A.r2) rowsFirst.push({ c: S.c, r: A.r2 + 1, w: s.w, h: S.r2 - A.r2 });
    const top = Math.max(S.r, A.r);
    const height = Math.min(S.r2, A.r2) - top + 1;
    if (S.c < A.c) rowsFirst.push({ c: S.c, r: top, w: A.c - S.c, h: height });
    if (S.c2 > A.c2) rowsFirst.push({ c: A.c2 + 1, r: top, w: S.c2 - A.c2, h: height });

    const colsFirst = [];
    if (S.c < A.c) colsFirst.push({ c: S.c, r: S.r, w: A.c - S.c, h: s.h });
    if (S.c2 > A.c2) colsFirst.push({ c: A.c2 + 1, r: S.r, w: S.c2 - A.c2, h: s.h });
    const left = Math.max(S.c, A.c);
    const width = Math.min(S.c2, A.c2) - left + 1;
    if (S.r < A.r) colsFirst.push({ c: left, r: S.r, w: width, h: A.r - S.r });
    if (S.r2 > A.r2) colsFirst.push({ c: left, r: A.r2 + 1, w: width, h: S.r2 - A.r2 });

    const score = (list) => [list.filter((q) => q.h === 1).length, -Math.max(0, ...list.map((q) => q.w * q.h))];
    const [a1, a2] = score(rowsFirst);
    const [b1, b2] = score(colsFirst);
    const best = b1 < a1 || (b1 === a1 && b2 < a2) ? colsFirst : rowsFirst;
    return best.sort((x, y) => y.w * y.h - x.w * x.h);
}

// A one-row strip is too thin for news: the boxes right above it (or below it) that exactly span
// its columns grow by that row instead, and the strip disappears.
function mergeStrips(slots) {
    let list = slots.slice();
    const tiles = (group, strip) => {
        if (!group.length || group.some((o) => o.kind === 'paid' || o.c < strip.c || o.c + o.w > strip.c + strip.w)) return false;
        return group.reduce((n, o) => n + o.w, 0) === strip.w;
    };
    for (let guard = 0; guard < 20; guard++) {
        const strip = list.find((o) => o.piece && o.kind !== 'paid' && o.h === 1);
        if (!strip) break;
        const inCols = (o) => o !== strip && o.c + o.w > strip.c && o.c < strip.c + strip.w;
        const above = list.filter((o) => inCols(o) && o.r + o.h === strip.r);
        const below = list.filter((o) => inCols(o) && o.r === strip.r + 1);
        let grow = null;
        if (tiles(above, strip)) grow = (o) => ({ ...o, h: o.h + 1 });
        else if (tiles(below, strip)) grow = (o) => ({ ...o, r: o.r - 1, h: o.h + 1 });
        if (!grow) {
            strip.piece = false; // nothing to join: it stays a small "संक्षेप में" box
            continue;
        }
        const group = tiles(above, strip) ? above : below;
        list = list.filter((o) => o !== strip).map((o) => {
            if (!group.includes(o)) return o;
            const g = grow(o);
            if (g.kind === 'briefs') g.count = o.count + Math.max(1, Math.round(o.w / 2));
            if (g.kind === 'story' && !g.img && g.h >= 4) g.img = true;
            return g;
        });
    }
    return list;
}

function carveAd(template, ad) {
    const A = { c: ad.c, r: ad.r, c2: ad.c + ad.w - 1, r2: ad.r + ad.h - 1 };
    const out = [];
    template.forEach((s) => {
        const S = { c: s.c, r: s.r, c2: s.c + s.w - 1, r2: s.r + s.h - 1 };
        if (S.c2 < A.c || S.c > A.c2 || S.r2 < A.r || S.r > A.r2) {
            out.push(s);
            return;
        }
        piecesAround(S, A, s).forEach((piece, k) => {
            const next = reshape(s, piece, k === 0);
            if (next) out.push({ ...next, piece: true });
        });
    });
    out.push({ c: A.c, r: A.r, w: ad.w, h: ad.h, kind: 'paid', ad });
    // Boxes in reading order (top to bottom, left to right), like the original templates.
    return mergeStrips(out).map(({ piece, ...rest }) => rest).sort((x, y) => x.r - y.r || x.c - y.c);
}

const withAds = (template, ads) => ads.reduce(carveAd, template);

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

// Longer versions of a brief, each ending at a full sentence or paragraph: used to fill a column exactly.
export function briefOptions(item, limit = 1000) {
    const base = briefText(item);
    const options = [base];
    // The story text without a first paragraph that only repeats the headline.
    const head = (item.title || '').slice(0, 18);
    const paras = (item.paragraphs || []).map((p) => p.replace(/\s+/g, ' ').trim()).filter(Boolean);
    if (paras.length && head && paras[0].startsWith(head)) paras.shift();
    let text = '';
    for (const para of paras) {
        const sentences = para.match(/[^।!?]+[।!?]+|[^।!?]+$/g) || [para];
        for (const sentence of sentences) {
            text = text ? `${text} ${sentence.trim()}` : sentence.trim();
            if (text.length > limit) return options;
            if (text.length > options[options.length - 1].length + 15) options.push(text);
        }
    }
    return options;
}

// The longest brief version not over max characters (max set by the layout engine).
export function briefLong(item, max) {
    if (!max) return briefText(item);
    const options = briefOptions(item);
    let best = options[0];
    for (const option of options) if (option.length <= max) best = option;
    return best;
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

// The paper always has exactly these 7 pages, in this order. Each page takes the stories of its
// own sections first; a page that runs short is completed with the best remaining news.
const PLAN = [
    { kind: 'front', title: 'मुख पृष्ठ' },
    { title: 'दिल्ली / हरियाणा / पंजाब', sections: ['delhi', 'haryana', 'punjab'], template: 0 },
    { title: 'देश-प्रदेश', sections: ['national', 'politics', 'misc', 'education', 'jobs', 'religion', 'lifestyle'], template: 1 },
    { title: 'विविध / संपादकीय', last: true },
    { title: 'कारोबार / विदेश', sections: ['business', 'international'], template: 2 },
    { title: 'टेक्नोलॉजी', sections: ['technology', 'tech'], template: 0 },
    { title: 'खेल / मनोरंजन', sections: ['sports', 'entertainment'], template: 1 },
];
export const EDITION_PAGES = PLAN.length;
export const EDITION_PAGE_TITLES = PLAN.map((plan) => plan.title);

// Returns the 7 pages plus a reserve of unused stories that fills leftover space.
// A raw story prepared for the paper: its section, and no opening paragraph that repeats the headline.
export const toEditionItem = (n) => dropTitleEcho({ ...n, section: primaryCategory(n) });

// ads: the paid ads of the day (activeAds), each placed on its page; the news flows around them.
export function buildEdition(news, { hasRashifal = false, showSudoku = true, softNewsOnFront = false, showAds = false, ads = [] } = {}) {
    const all = (news || []).filter((n) => n && n.title).map(toEditionItem);
    const lastTemplate = LAST.map((s) => {
        if (s.kind === 'rashifal' && !hasRashifal) return briefs(s.c, s.r, s.w, s.h, 5);
        if (s.kind === 'sudoku' && !showSudoku) return briefs(s.c, s.r, s.w, s.h, 5);
        return s;
    });
    // Without advertisers, the ad space carries news instead.
    // (the "संक्षेप में" box next to it widens into that space).
    const adsOn = (pageNumber) => ads.filter((ad) => ad.page === pageNumber);
    const houseTemplate = (i) => {
        if (showAds) return INNER[i];
        const ad = INNER[i].find((s) => s.kind === 'ad');
        if (!ad) return INNER[i];
        return INNER[i]
            .filter((s) => s !== ad)
            .map((s) => (s.kind === 'briefs' && s.r === ad.r && s.c + s.w === ad.c ? { ...s, w: s.w + ad.w, count: s.count + 1 } : s));
    };
    const pageTemplate = PLAN.map((plan, i) => {
        if (plan.kind === 'front') return withAds(FRONT, adsOn(i + 1));
        if (plan.last) return withAds(lastTemplate, adsOn(i + 1));
        return withAds(houseTemplate(plan.template), adsOn(i + 1));
    });

    const used = new Set();
    const take = (list, n) => {
        const picked = list.filter((item) => !used.has(item)).slice(0, n);
        picked.forEach((item) => used.add(item));
        return picked;
    };
    // Best news first (soft news last unless the admin allows it on the front).
    const byValue = softNewsOnFront
        ? all.slice()
        : all.map((item, i) => ({ item, i, v: newsValue(item) })).sort((a, b) => b.v - a.v || a.i - b.i).map((x) => x.item);

    // Front page: the most important news; the lead is the strongest story with a photo.
    const front = take(byValue, capacity(pageTemplate[0]));
    const leadIdx = front.findIndex((x) => x.image);
    if (leadIdx > 0) front.unshift(front.splice(leadIdx, 1)[0]);

    // Section pages take their own stories (latest first) before anything else.
    const pageStories = PLAN.map((plan, i) => {
        if (plan.kind === 'front' || plan.last) return [];
        const own = all.filter((item) => plan.sections.includes(item.section));
        return take(own, capacity(pageTemplate[i]));
    });
    // Short pages are completed with the best remaining news, in page order.
    PLAN.forEach((plan, i) => {
        if (plan.kind === 'front' || plan.last) return;
        const missing = capacity(pageTemplate[i]) - pageStories[i].length;
        if (missing > 0) pageStories[i].push(...take(byValue, missing));
    });

    const pages = PLAN.map((plan, i) => {
        if (plan.kind === 'front') return makePage('front', pageTemplate[i], front, plan.title);
        if (plan.last) return makePage('last', pageTemplate[i], take(byValue, capacity(pageTemplate[i])), plan.title);
        return makePage('inner', pageTemplate[i], pageStories[i], plan.title);
    });
    const reserve = all.filter((item) => !used.has(item)).slice(0, MAX_RESERVE);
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
