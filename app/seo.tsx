import type { Metadata } from 'next';
import { site } from './content';
import { publicFacts as f } from './public-facts';

export const origin = 'https://www.rinancommons.com';
export const canonical = (path: string) => origin + (path === '/' ? '/' : path.replace(/\/$/, ''));
const org = origin + '/#organization';
const place = origin + '/#place';
const website = origin + '/#website';
const logo = origin + '/images/rinan-commons-circle-logo.png';
const image = origin + '/images/commons-exterior-1200.webp';

export function publicMetadata(path: string, title: string, description: string): Metadata {
  const url = canonical(path);
  const full = path === '/' ? title : title + '｜日南稻站';
  return {
    title: path === '/' ? { absolute: title } : title,
    description,
    alternates: { canonical: url },
    openGraph: { type: 'website', locale: 'zh_TW', siteName: '日南稻站 Rinan Commons', title: full, description, url, images: [{ url: image, alt: '日南稻站舊守橋營房外觀' }] },
    twitter: { card: 'summary_large_image', title: full, description, images: [image] },
  };
}

// Only use on public editorial/service pages. Never serialize data from a
// reservation, member account, private calendar or location-sharing room.
export function PublicGraph({ path, name, description, type = 'WebPage', service }: {
  path: string; name: string; description: string; type?: string; service?: boolean;
}) {
  const url = canonical(path);
  const graph: Record<string, unknown>[] = [
    { '@type': 'Organization', '@id': org, name: f.name, alternateName: f.english,
      url: origin + '/', email: f.email, logo, sameAs: [f.facebook, f.instagram],
      location: { '@id': place } },
    { '@type': 'Place', '@id': place, name: f.name, alternateName: f.english, url: origin + '/visit',
      address: { '@type': 'PostalAddress', streetAddress: site.address.replace(/^437\s*臺中市大甲區\s*/, ''), addressLocality: '大甲區', addressRegion: '臺中市', postalCode: '437', addressCountry: 'TW' },
      hasMap: site.mapUrl, image, ...(site.opening === '週一、週三 14:00–22:00，其他時段採預約制' ? { openingHoursSpecification: { '@type': 'OpeningHoursSpecification', dayOfWeek: ['https://schema.org/Monday','https://schema.org/Wednesday'], opens: '14:00', closes: '22:00' } } : {}) },
    { '@type': 'WebSite', '@id': website, url: origin + '/', name: f.name, alternateName: f.english, publisher: { '@id': org }, inLanguage: 'zh-Hant-TW' },
    { '@type': type, '@id': url + '#webpage', url, name, description, isPartOf: { '@id': website }, about: { '@id': place }, inLanguage: 'zh-Hant-TW', publisher: { '@id': org },
      ...(path !== '/' ? { breadcrumb: { '@id': url + '#breadcrumb' } } : {}) },
  ];
  if (path !== '/') graph.push({ '@type': 'BreadcrumbList', '@id': url + '#breadcrumb', itemListElement: [
    { '@type': 'ListItem', position: 1, name: f.name, item: origin + '/' },
    { '@type': 'ListItem', position: 2, name, item: url },
  ] });
  if (service) graph.push({ '@type': 'Service', '@id': url + '#service', name, description, url,
    provider: { '@id': org }, areaServed: { '@type': 'Place', name: '臺中市大甲區日南' } });
  return <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify({ '@context': 'https://schema.org', '@graph': graph }).replace(/</g, '\\u003c') }} />;
}
