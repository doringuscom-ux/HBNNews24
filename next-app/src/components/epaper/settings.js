// E-paper layout settings, editable from the admin panel ("E-Paper Layout").
// Shared by the server page, the viewer, the layout engine and the admin form.

export const EPAPER_DEFAULTS = {
    autoFit: true, // try tighter type when the paper runs over its "शेष" page limit
    storiesCount: 100, // stories loaded for the edition (pages + space fillers)
    maxSheshPages: 4, // most continuation pages allowed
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
};

// Allowed range for every number, used to clamp input and to draw the admin sliders.
export const EPAPER_LIMITS = {
    storiesCount: { min: 40, max: 150, step: 5 },
    maxSheshPages: { min: 1, max: 6, step: 1 },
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
    return out;
}

export const paperColor = (settings) => (settings?.paperTone === 'white' ? '#fdfdfb' : '#f8f4ea');
