import type { Metadata } from 'next';
import { ResponsivePhoto } from './responsive-photo';
import { SiteFooter, SiteHeader } from './site-shell';
import { sitePath } from './site-path';
import { articles } from './content';
import { StoryPhoto } from './stories/story-photo';
import { compareStories } from './stories/story-order';
import { PublicGraph, publicMetadata } from './seo';
import { publicFacts } from './public-facts';
import { HomeExperience } from './home-v2';

export const metadata: Metadata = publicMetadata('/', '日南稻站 Rinan Commons｜臺中大甲地方文化據點', publicFacts.description);

export default function HomePage() {
  // The homepage is an invitation; the journal owns the full archive and filters.
  const featured = [...articles].sort(compareStories).slice(0, 3);
  const stories = featured.map(article => (
    <a key={article.id} className="home-journal-card" href={sitePath(`/stories/${article.slug}/`)}>
      <div className="home-journal-photo">{article.cover ? <StoryPhoto photo={article.cover} sizes="(max-width: 620px) calc(100vw - 38px), (max-width: 900px) 45vw, 390px" /> : article.image ? <ResponsivePhoto src={article.image} alt={article.imageAlt} width={640} height={420} /> : <div className="home-journal-type-cover" aria-hidden="true"><strong>日南稻站</strong></div>}</div>
      <div className="home-journal-copy"><p>{article.category}・約 {article.readingMinutes} 分鐘</p><h3>{article.title}</h3><span className="home-journal-read">閱讀筆記 <span aria-hidden="true">→</span></span></div>
    </a>
  ));
  return <main className="home-v2" id="top">
    <PublicGraph path="/" name="日南稻站 Rinan Commons" description={publicFacts.description} />
    <SiteHeader active="home" />
    <HomeExperience stories={stories}/>
    <SiteFooter note="在往返之間，認識日南。" />
  </main>;
}
