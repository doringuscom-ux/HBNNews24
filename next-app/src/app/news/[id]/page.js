import SingleArticle from '@/views/SingleArticle';
import connectToDatabase from '@/lib/mongodb';
import News from '@/models/News';
import mongoose from 'mongoose';
import { notFound } from 'next/navigation';

// Cache each article for 5 min (ISR) so Googlebot and readers get a fast cached page.
// Admin edit/delete clears it instantly via revalidatePath in /api/news.
export const revalidate = 300;

// Empty list = no articles built at deploy time; each one is cached on its first visit.
export async function generateStaticParams() {
  return [];
}

export async function generateMetadata({ params }) {
  const { id } = await params;
  try {
    await connectToDatabase();
    
    let data;
    if (mongoose.Types.ObjectId.isValid(id)) {
        data = await News.findById(id).lean();
    }
    if (!data) {
        data = await News.findOne({ slug: id }).lean();
    }
    if (!data) {
        // Articles saved as "url-slug-<slug>" (see next.config.mjs redirect)
        data = await News.findOne({ slug: `url-slug-${id}` }).lean();
    }
    
    if (data && data._id) {
      const siteUrl = process.env.NEXT_PUBLIC_SITE_URL || 'https://hbnnews24.com';
      const articleUrl = `${siteUrl}/news/${data.slug || data._id || id}`;
      return {
        title: data.metaTitle || data.title || 'HBN News 24',
        description: data.metaDescription || (data.description ? data.description.substring(0, 160) : ''),
        robots: {
          index: true,
          follow: true,
          'max-image-preview': 'large',
          'max-snippet': -1,
          'max-video-preview': -1,
          googleBot: {
            index: true,
            follow: true,
            'max-image-preview': 'large',
            'max-snippet': -1,
            'max-video-preview': -1,
          },
        },
        alternates: {
          canonical: articleUrl,
        },
        openGraph: {
          title: data.metaTitle || data.title,
          description: data.metaDescription || data.description,
          url: articleUrl,
          type: 'article',
          publishedTime: data.createdAt ? new Date(data.createdAt).toISOString() : undefined,
          modifiedTime: data.updatedAt ? new Date(data.updatedAt).toISOString() : undefined,
          images: data.image ? [data.image.startsWith('http') ? data.image : `${siteUrl}${data.image.startsWith('/') ? '' : '/'}${data.image}`] : [`${siteUrl}/icon-192.png`],
        },
        twitter: {
          card: 'summary_large_image',
          title: data.metaTitle || data.title,
          description: data.metaDescription || data.description,
          images: data.image ? [data.image.startsWith('http') ? data.image : `${siteUrl}${data.image.startsWith('/') ? '' : '/'}${data.image}`] : [`${siteUrl}/icon-192.png`],
        }
      };
    }
  } catch (error) {
    console.error('Error fetching metadata for article:', error);
  }
  return {
    title: 'HBN News 24',
  };
}

export default async function Page({ params }) {
  const { id } = await params;
  let initialArticle = null;
  let initialLatestNews = [];
  let initialRelatedNews = [];
  
  try {
    await connectToDatabase();
    
    // Fetch article and latest sidebar news in parallel directly from DB (fast, 0 client delay)
    const [articleDoc, latestDocs] = await Promise.all([
      (async () => {
        if (mongoose.Types.ObjectId.isValid(id)) {
          const found = await News.findById(id).lean();
          if (found) return found;
        }
        return (
          (await News.findOne({ slug: id }).lean()) ||
          // Articles saved as "url-slug-<slug>" (see next.config.mjs redirect)
          (await News.findOne({ slug: `url-slug-${id}` }).lean())
        );
      })(),
      News.find(
        { 
          status: { $ne: 'draft' },
          ...(mongoose.Types.ObjectId.isValid(id) ? { _id: { $ne: id } } : { slug: { $ne: id } })
        },
        { title: 1, slug: 1, image: 1, createdAt: 1, category: 1 }
      )
      .sort({ createdAt: -1 })
      .limit(8)
      .lean()
    ]);

    if (articleDoc) {
      initialArticle = {
        ...articleDoc,
        _id: articleDoc._id.toString(),
        createdAt: articleDoc.createdAt ? articleDoc.createdAt.toString() : '',
        updatedAt: articleDoc.updatedAt ? articleDoc.updatedAt.toString() : ''
      };

      // Collect IDs to exclude from Related News so Sidebar and Bottom NEVER have the same news
      const excludeIds = [articleDoc._id, ...(latestDocs || []).map(d => d._id)];

      // Determine real category (excluding generic 'breaking' / 'superfast' if another category exists)
      const catList = Array.isArray(articleDoc.category) ? articleDoc.category : (articleDoc.category ? [articleDoc.category] : []);
      const specificCategory = catList.find(c => c && !['breaking', 'superfast'].includes(c.toLowerCase())) || catList[0];

      const relatedFilter = {
        status: { $ne: 'draft' },
        _id: { $nin: excludeIds }
      };
      if (specificCategory && !['breaking', 'superfast'].includes(specificCategory.toLowerCase())) {
        relatedFilter.category = { $regex: new RegExp(`^${specificCategory}$`, 'i') };
      }

      let relatedDocs = await News.find(
        relatedFilter,
        { title: 1, slug: 1, image: 1, createdAt: 1, category: 1 }
      )
      .sort({ createdAt: -1 })
      .limit(8)
      .lean();

      // If not enough in same category, fill with other recent articles (strictly excluding sidebar news)
      if (!relatedDocs || relatedDocs.length < 4) {
        const alreadyUsedIds = [...excludeIds, ...(relatedDocs || []).map(r => r._id)];
        const fallbackDocs = await News.find(
          { status: { $ne: 'draft' }, _id: { $nin: alreadyUsedIds } },
          { title: 1, slug: 1, image: 1, createdAt: 1, category: 1 }
        )
        .sort({ createdAt: -1 })
        .limit(8 - (relatedDocs ? relatedDocs.length : 0))
        .lean();

        relatedDocs = [...(relatedDocs || []), ...(fallbackDocs || [])];
      }

      if (Array.isArray(relatedDocs)) {
        initialRelatedNews = relatedDocs.map(item => ({
          ...item,
          _id: item._id.toString(),
          createdAt: item.createdAt ? item.createdAt.toString() : '',
          updatedAt: item.updatedAt ? item.updatedAt.toString() : ''
        }));
      }
    }

    if (Array.isArray(latestDocs)) {
      initialLatestNews = latestDocs.map(item => ({
        ...item,
        _id: item._id.toString(),
        createdAt: item.createdAt ? item.createdAt.toString() : '',
        updatedAt: item.updatedAt ? item.updatedAt.toString() : ''
      }));
    }
  } catch (error) {
    console.error('Error fetching initial article and latest news:', error);
  }

  if (!initialArticle) {
      notFound();
  }

  const siteUrl = process.env.NEXT_PUBLIC_SITE_URL || 'https://hbnnews24.com';
  let newsArticleSchema = null;
  let breadcrumbSchema = null;

  if (initialArticle) {
    const articleUrl = `${siteUrl}/news/${initialArticle.slug || initialArticle._id || id}`;
    const catList = (Array.isArray(initialArticle.category) ? initialArticle.category : [initialArticle.category])
      .filter(Boolean)
      .map(c => String(c).toLowerCase().trim());
    // Prefer a real section over generic tags like 'breaking' / 'superfast'
    const primaryCat = catList.find(c => !['breaking', 'superfast'].includes(c)) || catList[0] || '';
    const categoryName = primaryCat || 'News';
    // Only link breadcrumb to section pages that actually exist (a 404 URL in schema hurts)
    const CATEGORY_ROUTES = {
      breaking: '/breaking-news', superfast: '/breaking-news',
      punjab: '/punjab', haryana: '/haryana', delhi: '/delhi', national: '/national',
      international: '/international', sports: '/sports', entertainment: '/entertainment',
      technology: '/technology', business: '/business', lifestyle: '/lifestyle',
      religion: '/religion', education: '/education', jobs: '/jobs',
    };
    const categoryPath = CATEGORY_ROUTES[primaryCat];

    newsArticleSchema = {
      '@context': 'https://schema.org',
      '@type': 'NewsArticle',
      mainEntityOfPage: {
        '@type': 'WebPage',
        '@id': articleUrl
      },
      headline: initialArticle.title,
      description: initialArticle.metaDescription || initialArticle.description || (initialArticle.content ? initialArticle.content.replace(/<[^>]*>/g, '').substring(0, 160) : ''),
      image: initialArticle.image ? [initialArticle.image.startsWith('http') ? initialArticle.image : `${siteUrl}${initialArticle.image.startsWith('/') ? '' : '/'}${initialArticle.image}`] : [`${siteUrl}/icon.png`],
      datePublished: initialArticle.createdAt ? new Date(initialArticle.createdAt).toISOString() : new Date().toISOString(),
      dateModified: initialArticle.updatedAt ? new Date(initialArticle.updatedAt).toISOString() : (initialArticle.createdAt ? new Date(initialArticle.createdAt).toISOString() : new Date().toISOString()),
      author: {
        '@type': 'Person',
        name: initialArticle.author || 'HBN News 24 Team',
        // Point to the reporter's own profile (same link the byline uses) so Google
        // can connect each article to a real person page.
        url: `${siteUrl}/reporter/${encodeURIComponent((initialArticle.author || 'Admin').toLowerCase().replace(/\s+/g, '-'))}`
      },
      publisher: {
        '@type': 'NewsMediaOrganization',
        name: 'HBN News 24',
        url: siteUrl,
        logo: {
          '@type': 'ImageObject',
          url: `${siteUrl}/icon.png`,
          width: 300,
          height: 300
        }
      },
      articleSection: categoryName,
      inLanguage: 'hi'
    };

    breadcrumbSchema = {
      '@context': 'https://schema.org',
      '@type': 'BreadcrumbList',
      itemListElement: [
        {
          '@type': 'ListItem',
          position: 1,
          name: 'Home',
          item: siteUrl
        },
        ...(categoryPath ? [{
          '@type': 'ListItem',
          position: 2,
          name: categoryName.charAt(0).toUpperCase() + categoryName.slice(1),
          item: `${siteUrl}${categoryPath}`
        }] : []),
        {
          '@type': 'ListItem',
          position: categoryPath ? 3 : 2,
          name: initialArticle.title,
          item: articleUrl
        }
      ]
    };
  }

  return (
    <>
      {newsArticleSchema && (
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(newsArticleSchema) }}
        />
      )}
      {breadcrumbSchema && (
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumbSchema) }}
        />
      )}
      <SingleArticle 
        initialArticle={initialArticle} 
        initialLatestNews={initialLatestNews} 
        initialRelatedNews={initialRelatedNews} 
      />
    </>
  );
}
