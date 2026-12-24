/** @type {import('next').NextConfig} */
const nextConfig = {
    // Duplicate URLs -> one canonical URL (301) so Google does not split ranking
    async redirects() {
        return [
            // www -> non-www so Google sees only one version of every page
            {
                source: '/:path*',
                has: [{ type: 'host', value: 'www.hbnnews24.com' }],
                destination: 'https://hbnnews24.com/:path*',
                permanent: true,
            },
            { source: '/aboutus', destination: '/about', permanent: true },
            { source: '/contactus', destination: '/contact', permanent: true },
            { source: '/privacypolicy', destination: '/privacy-policy', permanent: true },
            { source: '/termsconditions', destination: '/terms', permanent: true },
            { source: '/editorialpolicy', destination: '/editorial-policy', permanent: true },
            { source: '/factcheckpolicy', destination: '/fact-check-policy', permanent: true },
            { source: '/correctionspolicy', destination: '/corrections-policy', permanent: true },
            { source: '/breakingnewspage', destination: '/breaking-news', permanent: true },
            // Two articles were saved with a pasted "url-slug-" prefix in the slug
            { source: '/news/url-slug-:slug', destination: '/news/:slug', permanent: true },
            // Old WordPress URLs (site moved to Next.js in July 2026). These were in
            // Google's index and still get links; send them to the matching new page.
            { source: '/news/breaking-news', destination: '/breaking-news', permanent: true },
            { source: '/news/buisness-news', destination: '/business', permanent: true },
            { source: '/news/business-news', destination: '/business', permanent: true },
            { source: '/news/education', destination: '/education', permanent: true },
            { source: '/news/entertainment-news', destination: '/entertainment', permanent: true },
            { source: '/news/international-news', destination: '/international', permanent: true },
            { source: '/news/national-news', destination: '/national', permanent: true },
            { source: '/news/sports-news', destination: '/sports', permanent: true },
            { source: '/news/general', destination: '/', permanent: true },
            { source: '/category/:path*', destination: '/', permanent: true },
            { source: '/contact-us', destination: '/contact', permanent: true },
            { source: '/about-us', destination: '/about', permanent: true },
            { source: '/author/:name*', destination: '/authors', permanent: true },
            { source: '/feed', destination: '/rss.xml', permanent: true },
            { source: '/comments/feed', destination: '/rss.xml', permanent: true },
            { source: '/sitemap_index.xml', destination: '/sitemap.xml', permanent: true },
            { source: '/post-sitemap.xml', destination: '/sitemap.xml', permanent: true },
            { source: '/page-sitemap.xml', destination: '/sitemap.xml', permanent: true },
        ];
    },
    typescript: {
        ignoreBuildErrors: true,
    },
    images: {
        remotePatterns: [
            { protocol: 'https', hostname: 'res.cloudinary.com' },
            { protocol: 'https', hostname: 'hbnnews24.com' },
            { protocol: 'https', hostname: 'i.ytimg.com' },
        ],
    },
};

export default nextConfig;
