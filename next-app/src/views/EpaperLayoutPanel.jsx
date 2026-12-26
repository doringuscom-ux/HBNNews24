'use client';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Wand2, Save, RotateCcw, ExternalLink, Loader2 } from 'lucide-react';
import { EPAPER_DEFAULTS, EPAPER_LIMITS, normalizeSettings } from '@/components/epaper/settings';

// Admin "E-Paper Layout": adjust size/spacing/content of the e-paper with a live preview.
// Changes show in the preview immediately; "Save" makes them live on /epaper.

const SLIDERS = [
    { key: 'bodySize', label: 'खबर के टेक्स्ट का साइज़', hint: 'छोटा = ज़्यादा टेक्स्ट एक पेज में', unit: 'px' },
    { key: 'lineHeight', label: 'लाइनों के बीच की दूरी (Line spacing)', hint: 'कम = घना अखबार, ज़्यादा = खुला-खुला' },
    { key: 'headlineScale', label: 'हेडलाइन का साइज़', hint: '1 = सामान्य', unit: '×' },
    { key: 'storiesCount', label: 'ई-पेपर में कुल खबरें', hint: 'कम खबरें = कम पेज, कम "शेष"' },
    { key: 'maxSheshPages', label: '"शेष" पेज का लक्ष्य (ज़्यादा से ज़्यादा)', hint: 'Auto-fit इतने या कम "शेष" पेज रखने की कोशिश करता है' },
];

const TOGGLES = [
    { key: 'autoFit', label: 'Auto-fit (टेक्स्ट और स्पेसिंग अपने आप सेट करें)', hint: '"शेष" पेज ज़्यादा बनें तो टेक्स्ट थोड़ा छोटा/घना करके फिर से जमाता है। कोई टेक्स्ट नहीं कटता।' },
    { key: 'softNewsOnFront', label: 'मुख पृष्ठ पर फिल्म/मनोरंजन खबरें भी आने दें', hint: 'बंद = मुख पृष्ठ पर राजनीति, देश, प्रदेश की बड़ी खबरें पहले' },
    { key: 'showSudoku', label: 'आखिरी पेज पर सुडोकू' },
    { key: 'showRashifal', label: 'आखिरी पेज पर राशिफल' },
    { key: 'showFillers', label: 'खाली जगह में "आज का विचार" / वेबसाइट बॉक्स', hint: 'बंद करने पर कहीं-कहीं थोड़ी खाली जगह रह सकती है' },
    { key: 'showAds', label: '"अपना विज्ञापन यहाँ दें" बॉक्स दिखाएं', hint: 'बंद रहने पर उस जगह खबरें आती हैं' },
];

export default function EpaperLayoutPanel() {
    const [settings, setSettings] = useState(EPAPER_DEFAULTS);
    const [saved, setSaved] = useState(null);
    const [loading, setLoading] = useState(true);
    const [saving, setSaving] = useState(false);
    const [message, setMessage] = useState(null); // { type: 'ok' | 'error', text }
    const [previewReady, setPreviewReady] = useState(false);
    const frameRef = useRef(null);

    useEffect(() => {
        let alive = true;
        fetch('/api/epaper/settings', { cache: 'no-store' })
            .then((r) => (r.ok ? r.json() : EPAPER_DEFAULTS))
            .then((data) => {
                if (!alive) return;
                const s = normalizeSettings(data);
                setSettings(s);
                setSaved(s);
            })
            .catch(() => alive && setSaved(EPAPER_DEFAULTS))
            .finally(() => alive && setLoading(false));
        return () => { alive = false; };
    }, []);

    // The preview page says when it is ready; after that every change is sent to it (debounced).
    useEffect(() => {
        const onMessage = (event) => {
            if (event.origin === window.location.origin && event.data?.type === 'epaper-preview-ready') setPreviewReady(true);
        };
        window.addEventListener('message', onMessage);
        return () => window.removeEventListener('message', onMessage);
    }, []);

    useEffect(() => {
        if (!previewReady || loading) return undefined;
        const id = setTimeout(() => {
            frameRef.current?.contentWindow?.postMessage({ type: 'epaper-settings', settings }, window.location.origin);
        }, 500);
        return () => clearTimeout(id);
    }, [settings, previewReady, loading]);

    const update = useCallback((key, value) => {
        setMessage(null);
        setSettings((prev) => normalizeSettings({ ...prev, [key]: value }));
    }, []);

    const save = async () => {
        setSaving(true);
        setMessage(null);
        try {
            const token = localStorage.getItem('adminToken');
            const res = await fetch('/api/epaper/settings', {
                method: 'PUT',
                headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
                body: JSON.stringify(settings),
            });
            if (!res.ok) throw new Error(res.status === 401 ? 'लॉगिन दोबारा करें (Unauthorized)' : 'सेव नहीं हो सका');
            const data = normalizeSettings(await res.json());
            setSettings(data);
            setSaved(data);
            setMessage({ type: 'ok', text: 'सेव हो गया! वेबसाइट के ई-पेपर पर अब यही लेआउट दिखेगा।' });
        } catch (error) {
            setMessage({ type: 'error', text: error.message });
        } finally {
            setSaving(false);
        }
    };

    const dirty = saved && JSON.stringify(saved) !== JSON.stringify(settings);

    if (loading) {
        return (
            <div className="flex items-center gap-2 text-gray-500 p-6"><Loader2 className="animate-spin" size={18} /> सेटिंग्स लोड हो रही हैं…</div>
        );
    }

    return (
        <div className="grid gap-6 xl:grid-cols-[420px_1fr]">
            {/* ===== Controls ===== */}
            <div className="bg-white rounded-xl shadow-sm border border-gray-200 p-5 space-y-6 self-start">
                <div className="flex flex-wrap gap-2">
                    <button
                        type="button"
                        onClick={() => { setMessage(null); setSettings({ ...EPAPER_DEFAULTS }); }}
                        className="flex items-center gap-2 px-4 py-2 rounded-lg bg-indigo-600 text-white font-bold hover:bg-indigo-700"
                        title="सब कुछ सबसे अच्छी (default) सेटिंग पर, Auto-fit चालू"
                    >
                        <Wand2 size={16} /> Auto (सब अपने आप)
                    </button>
                    <button
                        type="button"
                        onClick={() => saved && setSettings(saved)}
                        disabled={!dirty}
                        className="flex items-center gap-2 px-4 py-2 rounded-lg border border-gray-300 text-gray-700 font-semibold hover:bg-gray-50 disabled:opacity-40"
                    >
                        <RotateCcw size={16} /> बदलाव हटाएं
                    </button>
                </div>

                <section className="space-y-5">
                    <h3 className="font-bold text-gray-800 border-b pb-2">टेक्स्ट और स्पेसिंग</h3>
                    {SLIDERS.map(({ key, label, hint, unit }) => {
                        const lim = EPAPER_LIMITS[key];
                        return (
                            <label key={key} className="block">
                                <div className="flex justify-between text-sm font-semibold text-gray-800">
                                    <span>{label}</span>
                                    <span className="text-red-600 tabular-nums">{settings[key]}{unit ? ` ${unit}` : ''}</span>
                                </div>
                                <input
                                    type="range"
                                    min={lim.min}
                                    max={lim.max}
                                    step={lim.step}
                                    value={settings[key]}
                                    onChange={(e) => update(key, Number(e.target.value))}
                                    className="w-full accent-red-600 mt-1"
                                />
                                {hint && <div className="text-xs text-gray-500">{hint}</div>}
                            </label>
                        );
                    })}
                </section>

                <section className="space-y-4">
                    <h3 className="font-bold text-gray-800 border-b pb-2">पेज की सामग्री</h3>
                    {TOGGLES.map(({ key, label, hint }) => (
                        <label key={key} className="flex items-start gap-3 cursor-pointer">
                            <input
                                type="checkbox"
                                checked={settings[key]}
                                onChange={(e) => update(key, e.target.checked)}
                                className="mt-1 w-4 h-4 accent-red-600"
                            />
                            <span>
                                <span className="block text-sm font-semibold text-gray-800">{label}</span>
                                {hint && <span className="block text-xs text-gray-500">{hint}</span>}
                            </span>
                        </label>
                    ))}
                    <div>
                        <div className="text-sm font-semibold text-gray-800 mb-1">कागज़ का रंग</div>
                        <div className="flex gap-2">
                            {[['newsprint', 'अखबारी (हल्का पीला)', '#f8f4ea'], ['white', 'सफ़ेद', '#fdfdfb']].map(([value, text, color]) => (
                                <button
                                    key={value}
                                    type="button"
                                    onClick={() => update('paperTone', value)}
                                    className={`flex items-center gap-2 px-3 py-1.5 rounded-lg border text-sm font-semibold ${settings.paperTone === value ? 'border-red-600 ring-2 ring-red-200' : 'border-gray-300'}`}
                                >
                                    <span className="w-4 h-4 rounded border border-gray-300" style={{ background: color }} /> {text}
                                </button>
                            ))}
                        </div>
                    </div>
                </section>

                {settings.showAds && <section className="space-y-3">
                    <h3 className="font-bold text-gray-800 border-b pb-2">विज्ञापन बॉक्स का टेक्स्ट</h3>
                    <label className="block text-sm">
                        <span className="font-semibold text-gray-800">हेडिंग</span>
                        <input value={settings.adTitle} maxLength={60} onChange={(e) => setSettings((p) => ({ ...p, adTitle: e.target.value }))} onBlur={(e) => update('adTitle', e.target.value)} className="mt-1 w-full border border-gray-300 rounded-lg px-3 py-2" />
                    </label>
                    <label className="block text-sm">
                        <span className="font-semibold text-gray-800">संपर्क (वेबसाइट / फोन)</span>
                        <input value={settings.adContact} maxLength={60} onChange={(e) => setSettings((p) => ({ ...p, adContact: e.target.value }))} onBlur={(e) => update('adContact', e.target.value)} className="mt-1 w-full border border-gray-300 rounded-lg px-3 py-2" />
                    </label>
                </section>}

                <div className="sticky bottom-0 bg-white pt-3 border-t space-y-2">
                    {message && (
                        <div className={`text-sm font-semibold rounded-lg px-3 py-2 ${message.type === 'ok' ? 'bg-green-50 text-green-700' : 'bg-red-50 text-red-700'}`}>{message.text}</div>
                    )}
                    <button
                        type="button"
                        onClick={save}
                        disabled={saving || !dirty}
                        className="w-full flex items-center justify-center gap-2 px-4 py-3 rounded-lg bg-red-600 text-white font-bold hover:bg-red-700 disabled:opacity-50"
                    >
                        {saving ? <Loader2 className="animate-spin" size={18} /> : <Save size={18} />}
                        {dirty ? 'सेव करें (वेबसाइट पर लागू करें)' : 'सेव है'}
                    </button>
                </div>
            </div>

            {/* ===== Live preview ===== */}
            <div className="bg-white rounded-xl shadow-sm border border-gray-200 p-3 flex flex-col min-h-[80vh]">
                <div className="flex items-center justify-between px-2 pb-2">
                    <div className="text-sm font-bold text-gray-700">
                        लाइव प्रीव्यू {dirty && <span className="ml-2 text-xs font-semibold text-amber-600">(अभी सेव नहीं हुआ)</span>}
                    </div>
                    <a href="/epaper" target="_blank" rel="noopener noreferrer" className="flex items-center gap-1 text-sm text-red-600 font-semibold hover:underline">
                        असली ई-पेपर खोलें <ExternalLink size={14} />
                    </a>
                </div>
                <iframe
                    ref={frameRef}
                    src="/epaper/preview"
                    title="E-paper preview"
                    className="flex-1 w-full rounded-lg border border-gray-200 bg-gray-900"
                />
            </div>
        </div>
    );
}
