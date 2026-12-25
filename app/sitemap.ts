import type { MetadataRoute } from 'next';
import films from './brand-guide/films.json';
import { articles } from './content';
import { winterEvents,eventPath } from './activities/events';
export const dynamic = 'force-static';
export default function sitemap(): MetadataRoute.Sitemap {
  const base = 'https://www.rinancommons.com';
  const paths = ['/', '/song/', '/brand-guide/', ...films.map(f => `/brand-guide/lesson/${f.id}/`), '/activities/', ...winterEvents.map(e=>eventPath(e)), '/faq/', '/guide/', '/research/', '/passport/', '/about/', '/stories/', '/visit/', '/explore/', '/bike/', '/bike/taichung/', '/plants/', '/books/index.html', '/rental/', '/booking/', '/booking/sop/', '/copyright/', '/motion2026/', '/motion2026/market/', '/exhibition/to-and-from/', ...articles.map(a => `/stories/${a.slug}/`)];
  return paths.map(path => {
    const article = articles.find(a => path === `/stories/${a.slug}/`);
    return { url: `${base}${path === "/" ? "/" : path.replace(/\/$/, "")}`, ...(article ? { lastModified: article.updatedAt } : {}) };
  });
}
