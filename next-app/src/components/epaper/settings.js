// E-paper layout settings, editable from the admin panel ("E-Paper Layout").
// Shared by the server page, the viewer, the layout engine and the admin form.

export const EPAPER_DEFAULTS = {
    autoFit: true, // try slightly tighter type when stories have to be shortened to fit their page
    storiesCount: 150, // stories loaded for the edition (pages + space fillers)
    bodySize: 13.5, // body text size, px on the 1240px page
    lineHeight: 1.5, // body line spacing
    headlineScale: 1, // multiplies every headline size
    softNewsOnFront: false, // allow film/gossip/lifestyle stories on the front page
    showSudoku: true,
    showAds: false,
    showRashifal: true,
    showFillers: true, // "आज का विचार" / house-ad boxes in leftover space
    paperTone: 'newsprint', // 'newsprint' | 'white'
    adTitle: 'अपना विज्ञापन यहाँ दें',
    adContact: 'hbnnews24.com/contact',
    ads: [], // paid ads placed by the admin: see normalizeAd
};

// ---------- Paid ads ----------
// The page grid is 6 columns x 12 rows; an ad takes w x h cells at a corner of its page.
export const AD_PRESETS = [
    { label: 'छोटा', w: 2, h: 2 },
    { label: 'मध्यम', w: 3, h: 3 },
    { label: 'चौकोर बड़ा', w: 4, h: 4 },
    { label: 'नीचे पट्टी', w: 6, h: 2 },
    { label: 'आधा पेज', w: 6, h: 6 },
    { label: 'खड़ा (साइड)', w: 2, h: 6 },
    { label: 'पूरा पेज', w: 6, h: 12 },
];
// Size of one grid cell on the 1240px page, to tell the admin what image to make.
export const AD_CELL_PX = { w: 197, h: 130 };

export const isHttpUrl = (value) => typeof value === 'string' && /^https?:\/\/[^\s]+$/i.test(value.trim());

const intIn = (value, min, max, fallback) => {
    const n = Math.round(Number(value));
    return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : fallback;
};
const text = (value, max) => (typeof value === 'string' ? value.slice(0, max) : '');

// Keeps whatever the admin is typing (an unfinished link is not thrown away); checked again when shown.
export function normalizeAd(input, index = 0) {
    const a = input && typeof input === 'object' ? input : {};
    return {
        id: text(a.id, 40) || `ad-${index + 1}`,
        enabled: typeof a.enabled === 'boolean' ? a.enabled : true,
        image: text(a.image, 600),
        link: text(a.link, 400),
        title: text(a.title, 80),
        page: intIn(a.page, 1, 7, 1),
        w: intIn(a.w, 1, 6, 3),
        h: intIn(a.h, 1, 12, 3),
        vpos: a.vpos === 'top' ? 'top' : 'bottom',
        hpos: a.hpos === 'left' ? 'left' : 'right',
        until: /^\d{4}-\d{2}-\d{2}$/.test(a.until || '') ? a.until : '',
    };
}

// Ads that appear in the edition of the given day (YYYY-MM-DD, Indian time).
export function activeAds(ads, day) {
    return (Array.isArray(ads) ? ads : [])
        .filter((ad) => ad.enabled && isHttpUrl(ad.image) && (!ad.until || !day || ad.until >= day))
        .map((ad) => ({
            ...ad,
            image: ad.image.trim(),
            link: isHttpUrl(ad.link) ? ad.link.trim() : '',
            c: ad.hpos === 'left' ? 1 : 7 - ad.w,
            r: ad.vpos === 'top' ? 1 : 13 - ad.h,
        }));
}

// Allowed range for every number, used to clamp input and to draw the admin sliders.
export const EPAPER_LIMITS = {
    storiesCount: { min: 60, max: 250, step: 10 },
    bodySize: { min: 12, max: 16, step: 0.5 },
    lineHeight: { min: 1.3, max: 1.8, step: 0.05 },
    headlineScale: { min: 0.8, max: 1.3, step: 0.05 },
};

// Steps "auto-fit" may take when the text runs over: each is a smaller size / tighter spacing.
export const AUTO_FIT_STEPS = [
    { size: 0, line: 0 },
    { size: -0.5, line: -0.05 },
    { size: -1, line: -0.1 },
];

const clampNum = (value, { min, max }, fallback) => {
    const n = Number(value);
    return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : fallback;
};

const str = (value, fallback, max = 80) => (typeof value === 'string' && value.trim() ? value.trim().slice(0, max) : fallback);

// Accepts anything (stored doc, request body, preview message) and returns complete, valid settings.
export function normalizeSettings(input) {
    const src = input && typeof input === 'object' ? input : {};
    const d = EPAPER_DEFAULTS;
    const out = {};
    Object.keys(EPAPER_LIMITS).forEach((key) => {
        out[key] = clampNum(src[key], EPAPER_LIMITS[key], d[key]);
    });
    ['autoFit', 'softNewsOnFront', 'showSudoku', 'showRashifal', 'showFillers', 'showAds'].forEach((key) => {
        out[key] = typeof src[key] === 'boolean' ? src[key] : d[key];
    });
    out.paperTone = src.paperTone === 'white' ? 'white' : 'newsprint';
    out.adTitle = str(src.adTitle, d.adTitle, 60);
    out.adContact = str(src.adContact, d.adContact, 60);
    out.ads = Array.isArray(src.ads) ? src.ads.slice(0, 12).map(normalizeAd) : [];
    return out;
}

export const paperColor = (settings) => (settings?.paperTone === 'white' ? '#fdfdfb' : '#f8f4ea');
