import connectToDatabase from '@/lib/mongodb';
import News from '@/models/News';
import Suvichar from '@/models/Suvichar';
import Rashifal from '@/models/Rashifal';
import EpaperSettings from '@/models/EpaperSettings';
import { getTodayPanchang } from '@/utils/panchang';
import { htmlToParagraphs } from '@/components/epaper/edition';
import { normalizeSettings, EPAPER_LIMITS } from '@/components/epaper/settings';

const NEWS_FIELDS = 'title slug image imageAlt category content location author metaDescription createdAt';

function toEpaperItem(item) {
  return {
    _id: item._id.toString(),
    title: item.title || '',
    slug: item.slug || '',
    image: item.image || '',
    imageAlt: item.imageAlt || '',
    category: item.category || [],
    location: item.location || '',
    author: item.author || '',
    summary: item.metaDescription || '',
    createdAt: item.createdAt ? new Date(item.createdAt).toISOString() : null,
    paragraphs: htmlToParagraphs(item.content).slice(0, 40),
  };
}

// Everything the e-paper needs: stories, suvichar, rashifal, panchang and the admin layout settings.
// preview: load the largest story pool so the admin can try any "stories" value live.
export async function loadEditionData({ preview = false } = {}) {
  const editionDate = new Date().toISOString();
  let initialNews = [];
  let initialSuvichar = null;
  let initialRashifal = [];
  let settings = normalizeSettings(null);
  const initialPanchang = getTodayPanchang();

  try {
    await connectToDatabase();

    const [suvicharData, rashifalData, settingsDoc] = await Promise.all([
      Suvichar.findOne().sort({ createdAt: -1 }).lean(),
      Rashifal.findOne().sort({ date: -1 }).lean(),
      EpaperSettings.findOne({ key: 'main' }).lean(),
    ]);
    settings = normalizeSettings(settingsDoc?.settings);
    const target = preview ? EPAPER_LIMITS.storiesCount.max : settings.storiesCount;

    if (suvicharData?.text) initialSuvichar = suvicharData.text;

    // Show the horoscope only while it is fresh (last 3 days).
    const threeDaysAgo = Date.now() - 3 * 24 * 60 * 60 * 1000;
    if (rashifalData?.signs?.length && new Date(rashifalData.date).getTime() >= threeDaysAgo) {
      initialRashifal = rashifalData.signs
        .slice()
        .sort((a, b) => a.id - b.id)
        .map((s) => ({ hindi: s.hindi, desc: s.desc }));
    }

    // E-paper stories of the last 4 days first, then older e-paper stories, then regular news.
    const epaperNews = await News.find({ isEpaper: true, status: { $ne: 'draft' } })
      .sort({ createdAt: -1 })
      .limit(Math.max(300, target))
      .select(NEWS_FIELDS)
      .lean();
    const fourDaysAgo = new Date(Date.now() - 4 * 24 * 60 * 60 * 1000);
    const displayNews = epaperNews.filter((item) => new Date(item.createdAt) >= fourDaysAgo).slice(0, target);
    const usedIds = new Set(displayNews.map((item) => item._id.toString()));
    const add = (item) => {
      if (displayNews.length >= target || usedIds.has(item._id.toString())) return;
      displayNews.push(item);
      usedIds.add(item._id.toString());
    };

    epaperNews.forEach(add);

    if (displayNews.length < target) {
      const otherNews = await News.find({ isEpaper: { $ne: true }, status: { $ne: 'draft' } })
        .sort({ createdAt: -1 })
        .limit(target)
        .select(NEWS_FIELDS)
        .lean();
      otherNews.forEach(add);
    }

    initialNews = displayNews.map(toEpaperItem);
  } catch (error) {
    console.error('Error fetching E-paper SSR data:', error);
  }

  return { initialNews, initialSuvichar, initialPanchang, initialRashifal, editionDate, initialSettings: settings, preview };
}
