'use client';
import { useState } from 'react';
import { Plus, Trash2, Upload, Loader2 } from 'lucide-react';
import { AD_PRESETS, AD_CELL_PX, normalizeAd, isHttpUrl } from '@/components/epaper/settings';
import { EDITION_PAGE_TITLES } from '@/components/epaper/edition';

// Admin: paid ads in the e-paper. Each ad has an image, a page, a size (columns x rows of the
// 6 x 12 page grid) and a corner; the news on that page flows around it automatically.

const btn = (active) => `px-2.5 py-1 rounded-md border text-xs font-semibold ${active ? 'border-red-600 bg-red-50 text-red-700' : 'border-gray-300 text-gray-700 hover:bg-gray-50'}`;

function MiniPage({ ad }) {
    const c = ad.hpos === 'left' ? 1 : 7 - ad.w;
    const r = ad.vpos === 'top' ? 1 : 13 - ad.h;
    return (
        <div className="grid shrink-0 border border-gray-300 bg-[#f8f4ea]" style={{ width: 60, height: 84, gridTemplateColumns: 'repeat(6, 1fr)', gridTemplateRows: 'repeat(12, 1fr)' }} title="पेज पर विज्ञापन की जगह">
            <div className="bg-red-500/80" style={{ gridColumn: `${c} / span ${ad.w}`, gridRow: `${r} / span ${ad.h}` }} />
        </div>
    );
}

function AdCard({ ad, index, onChange, onRemove }) {
    const [uploading, setUploading] = useState(false);
    const [error, setError] = useState('');
    const set = (patch) => onChange({ ...ad, ...patch });

    const upload = async (file) => {
        if (!file) return;
        setUploading(true);
        setError('');
        try {
            const fd = new FormData();
            fd.append('image', file);
            const res = await fetch('/api/upload', { method: 'POST', headers: { Authorization: `Bearer ${localStorage.getItem('adminToken')}` }, body: fd });
            const data = await res.json().catch(() => ({}));
            if (!res.ok || !data.imageUrl) throw new Error(res.status === 401 ? 'लॉगिन दोबारा करें' : data.message || 'फोटो अपलोड नहीं हुई');
            set({ image: data.imageUrl });
        } catch (e) {
            setError(e.message);
        } finally {
            setUploading(false);
        }
    };

    const px = { w: ad.w * AD_CELL_PX.w, h: ad.h * AD_CELL_PX.h };
    return (
        <div className={`rounded-lg border p-3 space-y-3 ${ad.enabled ? 'border-gray-300' : 'border-dashed border-gray-300 opacity-70'}`}>
            <div className="flex items-center justify-between gap-2">
                <span className="font-bold text-sm text-gray-800">विज्ञापन {index + 1}</span>
                <div className="flex items-center gap-3">
                    <label className="flex items-center gap-1.5 text-xs font-semibold text-gray-700 cursor-pointer">
                        <input type="checkbox" checked={ad.enabled} onChange={(e) => set({ enabled: e.target.checked })} className="accent-red-600" /> दिखाएं
                    </label>
                    <button type="button" onClick={onRemove} className="text-gray-400 hover:text-red-600" title="विज्ञापन हटाएं"><Trash2 size={16} /></button>
                </div>
            </div>

            {/* Image */}
            <div className="flex gap-3 items-start">
                <div className="w-28 h-20 shrink-0 rounded border border-gray-200 bg-gray-50 flex items-center justify-center overflow-hidden">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    {isHttpUrl(ad.image) ? <img src={ad.image} alt="" className="w-full h-full object-contain" /> : <span className="text-[11px] text-gray-400 text-center px-1">फोटो नहीं</span>}
                </div>
                <div className="flex-1 min-w-0 space-y-1.5">
                    <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-gray-800 text-white text-xs font-semibold cursor-pointer hover:bg-black">
                        {uploading ? <Loader2 size={14} className="animate-spin" /> : <Upload size={14} />} {ad.image ? 'फोटो बदलें' : 'फोटो अपलोड करें'}
                        <input type="file" accept="image/*" className="hidden" disabled={uploading} onChange={(e) => upload(e.target.files?.[0])} />
                    </label>
                    <input value={ad.image} onChange={(e) => set({ image: e.target.value })} placeholder="या फोटो का लिंक (https://…)" className="w-full border border-gray-300 rounded-md px-2 py-1 text-xs" />
                    {error && <div className="text-xs text-red-600">{error}</div>}
                </div>
            </div>

            {/* Page */}
            <label className="block text-xs">
                <span className="font-semibold text-gray-800">किस पेज पर</span>
                <select value={ad.page} onChange={(e) => set({ page: Number(e.target.value) })} className="mt-1 w-full border border-gray-300 rounded-md px-2 py-1.5 text-sm">
                    {EDITION_PAGE_TITLES.map((title, i) => <option key={i} value={i + 1}>पेज {i + 1} – {title}</option>)}
                </select>
            </label>

            {/* Size */}
            <div className="space-y-2">
                <div className="text-xs font-semibold text-gray-800">साइज़</div>
                <div className="flex flex-wrap gap-1.5">
                    {AD_PRESETS.map((p) => (
                        <button key={p.label} type="button" className={btn(ad.w === p.w && ad.h === p.h)} onClick={() => set({ w: p.w, h: p.h })}>{p.label}</button>
                    ))}
                </div>
                <div className="flex gap-3 items-center">
                    <MiniPage ad={ad} />
                    <div className="flex-1 grid grid-cols-2 gap-2 text-xs">
                        <label>
                            <span className="text-gray-600">चौड़ाई (कॉलम, पूरा = 6)</span>
                            <select value={ad.w} onChange={(e) => set({ w: Number(e.target.value) })} className="mt-0.5 w-full border border-gray-300 rounded-md px-1.5 py-1">
                                {[1, 2, 3, 4, 5, 6].map((n) => <option key={n} value={n}>{n}</option>)}
                            </select>
                        </label>
                        <label>
                            <span className="text-gray-600">ऊँचाई (हिस्से, पूरा = 12)</span>
                            <select value={ad.h} onChange={(e) => set({ h: Number(e.target.value) })} className="mt-0.5 w-full border border-gray-300 rounded-md px-1.5 py-1">
                                {Array.from({ length: 12 }, (_, i) => i + 1).map((n) => <option key={n} value={n}>{n}</option>)}
                            </select>
                        </label>
                        <div className="col-span-2 flex flex-wrap gap-1.5">
                            <button type="button" className={btn(ad.vpos === 'top')} onClick={() => set({ vpos: 'top' })}>ऊपर</button>
                            <button type="button" className={btn(ad.vpos === 'bottom')} onClick={() => set({ vpos: 'bottom' })}>नीचे</button>
                            <span className="w-2" />
                            <button type="button" disabled={ad.w === 6} className={`${btn(ad.hpos === 'left' && ad.w < 6)} disabled:opacity-40`} onClick={() => set({ hpos: 'left' })}>बायें</button>
                            <button type="button" disabled={ad.w === 6} className={`${btn(ad.hpos === 'right' && ad.w < 6)} disabled:opacity-40`} onClick={() => set({ hpos: 'right' })}>दायें</button>
                        </div>
                    </div>
                </div>
                <div className="text-[11px] text-gray-500">
                    फोटो लगभग <b>{px.w} × {px.h} px</b> (या इसका दोगुना {px.w * 2} × {px.h * 2}) की बनवाएं, तो पूरी जगह भरेगी। अलग नाप की फोटो भी चलेगी, बस किनारों पर खाली जगह रहेगी।
                </div>
            </div>

            {/* Link, name, end date */}
            <div className="grid grid-cols-2 gap-2 text-xs">
                <label className="col-span-2">
                    <span className="font-semibold text-gray-800">क्लिक करने पर खुले (लिंक, ज़रूरी नहीं)</span>
                    <input value={ad.link} onChange={(e) => set({ link: e.target.value })} placeholder="https://…" className="mt-0.5 w-full border border-gray-300 rounded-md px-2 py-1" />
                </label>
                <label>
                    <span className="font-semibold text-gray-800">विज्ञापनदाता का नाम</span>
                    <input value={ad.title} maxLength={80} onChange={(e) => set({ title: e.target.value })} className="mt-0.5 w-full border border-gray-300 rounded-md px-2 py-1" />
                </label>
                <label>
                    <span className="font-semibold text-gray-800">कब तक दिखाना है</span>
                    <input type="date" value={ad.until} onChange={(e) => set({ until: e.target.value })} className="mt-0.5 w-full border border-gray-300 rounded-md px-2 py-1" />
                </label>
            </div>
            {!isHttpUrl(ad.image) && <div className="text-xs text-amber-600 font-semibold">फोटो डालने के बाद ही यह विज्ञापन ई-पेपर में दिखेगा।</div>}
        </div>
    );
}

export default function EpaperAdsEditor({ ads, onChange }) {
    const add = () => onChange([...ads, normalizeAd({ id: `ad-${Date.now()}`, page: 2, w: 3, h: 3 })]);
    return (
        <section className="space-y-3">
            <h3 className="font-bold text-gray-800 border-b pb-2">विज्ञापन (Ads)</h3>
            <p className="text-xs text-gray-500">पेज, साइज़ और जगह चुनें। उस पेज की खबरें विज्ञापन के आसपास अपने आप जम जाएंगी। एक ही पेज पर दो विज्ञापन एक-दूसरे पर न रखें।</p>
            {ads.map((ad, i) => (
                <AdCard
                    key={ad.id}
                    ad={ad}
                    index={i}
                    onChange={(next) => onChange(ads.map((a) => (a.id === ad.id ? next : a)))}
                    onRemove={() => onChange(ads.filter((a) => a.id !== ad.id))}
                />
            ))}
            {ads.length < 12 && (
                <button type="button" onClick={add} className="w-full flex items-center justify-center gap-2 px-3 py-2 rounded-lg border-2 border-dashed border-gray-300 text-gray-700 font-semibold hover:border-red-400 hover:text-red-600">
                    <Plus size={16} /> नया विज्ञापन जोड़ें
                </button>
            )}
        </section>
    );
}
