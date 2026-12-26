import { Noto_Sans_Devanagari, Yatra_One } from "next/font/google";
import "./globals.css";
import ClientLayout from "@/components/ClientLayout";
import { getGlobalSeo } from "@/lib/getGlobalSeo";
import Script from "next/script";

const notoDevanagari = Noto_Sans_Devanagari({
  weight: ['400', '500', '600', '700', '900'],
  subsets: ['devanagari', 'latin'],
  variable: '--font-noto-devanagari',
  display: 'swap',
});

const yatraOne = Yatra_One({
  weight: ['400'],
  subsets: ['devanagari', 'latin'],
  variable: '--font-yatra-one',
  display: 'swap',
});

// Search Console / Bing / Yandex verification meta tags. The built-in codes always stay (removing one
// would unverify that owner); codes saved in Admin > Global SEO are added next to them.
const DEFAULT_GOOGLE_VERIFICATION = 'yPrFjY4E7_hvgLsvm4yCdBs1-1DoA_NSd853YW-f4ig';
const DEFAULT_YANDEX_VERIFICATION = '0eb83d10134bd980';
function siteVerification(seo) {
  const uniq = (list) => [...new Set(list.filter(Boolean))];
  return {
    google: uniq([DEFAULT_GOOGLE_VERIFICATION, seo?.googleVerification]),
    yandex: uniq([DEFAULT_YANDEX_VERIFICATION, seo?.yandexVerification]),
    ...(seo?.bingVerification ? { other: { 'msvalidate.01': seo.bingVerification } } : {}),
  };
}

export async function generateMetadata() {
  const siteUrl = process.env.NEXT_PUBLIC_SITE_URL || 'https://hbnnews24.com';
  try {
    const seo = await getGlobalSeo();
    if (seo) {
      return {
        metadataBase: new URL(siteUrl),
        title: {
          template: `%s | ${seo.siteTitle || 'HBN News 24'}`,
          default: seo.siteTitle || 'HBN News 24',
        },
        description: seo.metaDescription || '',
        keywords: seo.metaKeywords || '',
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
        verification: siteVerification(seo),

        openGraph: {
          title: seo.siteTitle || 'HBN News 24',
          description: seo.metaDescription || '',
          url: siteUrl,
          siteName: seo.siteTitle || 'HBN News 24',
          locale: 'hi_IN',
          type: 'website',
          images: [`${siteUrl}/logo.webp`],
        },
        twitter: {
          card: 'summary_large_image',
          title: seo.siteTitle || 'HBN News 24',
          description: seo.metaDescription || '',
          images: [`${siteUrl}/logo.webp`],
        },
      };
    }
  } catch (error) {
    console.error('Error fetching global SEO for metadata:', error);
  }
  
  return {
    metadataBase: new URL(siteUrl),
    title: {
      template: `%s | HBN News 24`,
      default: 'HBN News 24',
    },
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
    verification: siteVerification(null),
    openGraph: {
      title: 'HBN News 24',
      url: siteUrl,
      siteName: 'HBN News 24',
      locale: 'hi_IN',
      type: 'website',
      images: [`${siteUrl}/logo.webp`],
    },
    twitter: {
      card: 'summary_large_image',
      title: 'HBN News 24',
      images: [`${siteUrl}/logo.webp`],
    },
  };
}

export default async function RootLayout({ children }) {
  let googleAnalyticsId = null;
  let siteTitle = 'HBN News 24';
  let metaDescription = 'Latest Hindi News, Breaking News, National, Punjab, Haryana, Sports, and Entertainment updates.';
  
  try {
    const seo = await getGlobalSeo();
    if (seo) {
      if (seo.googleAnalyticsId) googleAnalyticsId = seo.googleAnalyticsId;
      if (seo.siteTitle) siteTitle = seo.siteTitle;
      if (seo.metaDescription) metaDescription = seo.metaDescription;
    }
  } catch (e) {}

  const siteUrl = process.env.NEXT_PUBLIC_SITE_URL || 'https://hbnnews24.com';

  const organizationSchema = {
    '@context': 'https://schema.org',
    '@type': 'NewsMediaOrganization',
    name: 'HBN News 24',
    url: siteUrl,
    logo: {
      '@type': 'ImageObject',
      url: `${siteUrl}/icon.png`,
      width: 300,
      height: 300
    },
    sameAs: [
      'https://x.com/HbnNews24',
      'https://www.youtube.com/@hbnnews24x7'
    ]
  };

  const websiteSchema = {
    '@context': 'https://schema.org',
    '@type': 'WebSite',
    name: siteTitle,
    url: siteUrl,
    description: metaDescription,
    publisher: {
      '@type': 'NewsMediaOrganization',
      name: 'HBN News 24',
      url: siteUrl,
      logo: {
        '@type': 'ImageObject',
        url: `${siteUrl}/icon.png`
      }
    },
    potentialAction: {
      '@type': 'SearchAction',
      target: {
        '@type': 'EntryPoint',
        urlTemplate: `${siteUrl}/search?q={search_term_string}`
      },
      'query-input': 'required name=search_term_string'
    }
  };

  return (
    <html lang="hi" suppressHydrationWarning className={`${notoDevanagari.variable} ${yatraOne.variable}`}>
      <head>
        <link rel="alternate" type="application/rss+xml" title="HBN News 24 RSS Feed" href={`${siteUrl}/rss.xml`} />
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(organizationSchema) }}
        />
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(websiteSchema) }}
        />
        <Script async src="https://news.google.com/swg/js/v1/swg-basic.js" strategy="afterInteractive" />
        <Script id="swg-basic-init" strategy="afterInteractive">
          {`
            (self.SWG_BASIC = self.SWG_BASIC || []).push( basicSubscriptions => {
              basicSubscriptions.init({
                type: "NewsArticle",
                isPartOfType: ["Product"],
                isPartOfProductId: "CAowj_fGDA:openaccess",
                clientOptions: { theme: "light", lang: "en-GB" },
              });
            });
          `}
        </Script>
      </head>
      <body suppressHydrationWarning className="min-h-screen flex flex-col bg-white">
        <ClientLayout googleAnalyticsId={googleAnalyticsId}>
          {children}
        </ClientLayout>
      </body>
    </html>
  );
}
