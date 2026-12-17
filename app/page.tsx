import type { Metadata } from 'next';
import { ResponsivePhoto } from './responsive-photo';
import { SiteFooter, SiteHeader } from './site-shell';
import { sitePath } from './site-path';
import { articles } from './content';
import { StoryPhoto } from './stories/story-photo';
import { compareStories } from './stories/story-order';
import { HomeExperience } from './home-v2';

export const metadata: Metadata = {
  alternates: { canonical: 'https://www.rinancommons.com/' },
};

export default function HomePage() {
  const ordered = [...articles].sort(compareStories);
  const stories = ordered.map((article, index) => {
    const person = article.category === '人物故事';
    return <a key={article.id} className={`story-card${person ? (index === 0 ? ' story-feature' : '') : ' compact'}`} data-story-category={person ? 'person' : 'local'} href={sitePath(`/stories/${article.slug}/`)}>
      <div className="story-img">{article.cover ? <StoryPhoto photo={article.cover} sizes="(max-width: 620px) calc(100vw - 38px), 640px" /> : article.image ? <ResponsivePhoto src={article.image} alt={article.imageAlt} width={640} height={420} /> : <div className="type-cover" aria-hidden="true"><strong>坐一下，<br />休息一下。</strong><small>日南稻站</small></div>}</div>
      <div className="story-copy"><p>{article.category}　約 {article.readingMinutes} 分鐘</p><h3>{article.title}</h3>{person && <span>{article.summary}</span>}<strong className="text-link">閱讀筆記</strong></div>
    </a>;
  });
  return <main className="home-v2" id="top">
    <SiteHeader active="home" />
    <HomeExperience stories={stories}/>
    <SiteFooter note="在往返之間，認識日南。" />
  </main>;
}
