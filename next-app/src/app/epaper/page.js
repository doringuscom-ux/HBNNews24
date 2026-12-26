import connectToDatabase from '@/lib/mongodb';
import PageSeo from '@/models/PageSeo';
import EpaperView from './EpaperView';
import { loadEditionData } from './loadEdition';

export async function generateMetadata() {
  try {
    await connectToDatabase();
    const seo = await PageSeo.findOne({ pageUrl: '/epaper' });
    if (seo && seo.metaTitle) {
      return {
        title: seo.metaTitle,
        description: seo.metaDescription || '',
        keywords: seo.metaKeywords || '',
        robots: seo.robots || 'index, follow',
        alternates: { canonical: '/epaper' },
      };
    }
  } catch (e) {}
  return {
    title: 'ई-पेपर – HBN News 24 E-Paper',
    description: 'HBN News 24 का आज का ई-पेपर ऑनलाइन पढ़ें और PDF डाउनलोड करें।',
    alternates: { canonical: '/epaper' },
  };
}

export const revalidate = 900;

export default async function Page() {
  const data = await loadEditionData();
  return <EpaperView {...data} />;
}
