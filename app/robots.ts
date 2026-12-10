import type { MetadataRoute } from 'next';

export default function robots(): MetadataRoute.Robots {
  return {
    rules: {
      userAgent: '*',
      allow: ['/', '/login', '/sign-up', '/privacy-policy', '/terms'],
      disallow: ['/api/', '/settings/', '/subscriptions/'],
    },
    sitemap: 'https://www.1clickboostads.com/sitemap.xml',
  };
}
