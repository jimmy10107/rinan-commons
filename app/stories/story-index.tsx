'use client';
import { useEffect, useState } from 'react';
import { ResponsivePhoto } from '../responsive-photo';
import { sitePath } from '../site-path';
import { StoryPhoto } from './story-photo';
import { compareStories } from './story-order';
import type { StoryArticle } from './story-types';

const categoryIds: Record<string, string> = { '全部': '', '鐵道文史': 'railway', '空間日常': 'everyday', '人物故事': 'people' };
export function StoryIndex({ articles }: { articles: StoryArticle[] }) {
  const [category, setCategory] = useState('全部');
  const [query, setQuery] = useState('');
  const categories = ['全部', '人物故事', '鐵道文史', '空間日常'].filter(c => c === '全部' || articles.some(a => a.category === c));
  useEffect(() => {
    const readCategory = () => {
      setQuery(new URLSearchParams(window.location.search).get('q') || '');
      const id = new URLSearchParams(window.location.search).get('category');
      setCategory(Object.keys(categoryIds).find(key => categoryIds[key] === id) || '全部');
    };
    readCategory();
    window.addEventListener('popstate', readCategory);
    return () => window.removeEventListener('popstate', readCategory);
  }, []);
  function updateQuery(next: string) {
    setQuery(next);
    const url = new URL(window.location.href);
    if (next.trim()) url.searchParams.set('q', next); else url.searchParams.delete('q');
    window.history.replaceState(null, '', url);
  }
  function selectCategory(next: string) {
    setCategory(next);
    const url = new URL(window.location.href);
    if (categoryIds[next]) url.searchParams.set('category', categoryIds[next]);
    else url.searchParams.delete('category');
    window.history.pushState(null, '', url);
  }
  const visible = [...articles]
    .sort(compareStories)
    .filter(a => (category === '全部' || a.category === category) && `${a.title} ${a.summary} ${a.category} ${a.sections.map(s => s.text).join(' ')}`.toLocaleLowerCase().includes(query.trim().toLocaleLowerCase()));
  return <section className="editorial-section journal-index">
    <div className="journal-controls">
      <div className="filter-buttons" aria-label="筆記分類">{categories.map(c => <button key={c} type="button" onClick={() => selectCategory(c)} aria-pressed={c === category} aria-controls="journal-results">{c}<span className="category-count">{c === '全部' ? articles.length : articles.filter(a => a.category === c).length}</span></button>)}</div>
      <label className="journal-search"><span>搜尋筆記</span><input type="search" value={query} onChange={e => updateQuery(e.target.value)} placeholder="標題、人物、關鍵字" /></label>
    </div>
    <div className="journal-result-bar"><p className="result-count" role="status">{category}・{visible.length} 篇筆記{query.trim() && `，搜尋「${query.trim()}」`}</p>{(query || category !== '全部') && <button type="button" className="journal-reset" onClick={() => { selectCategory('全部'); updateQuery(''); }}>清除篩選</button>}</div>
    <div className="journal-results" id="journal-results">{visible.map((a, i) => <a key={a.id} className="journal-result" href={sitePath(`/stories/${a.slug}/`)}>
      {a.cover ? <StoryPhoto photo={a.cover} priority={i === 0} sizes="(max-width: 760px) calc(100vw - 44px), (max-width: 1200px) 44vw, 560px" /> : a.image ? <ResponsivePhoto src={a.image} alt={a.imageAlt} width={640} height={420} /> : <div className="type-cover" aria-hidden="true"><span>COMMONS / NOTES</span><strong>坐一下，<br />休息一下。</strong></div>}
      <div><p className="kicker">{a.category} / 約 {a.readingMinutes} 分鐘</p><h2>{a.title}</h2><p>{a.summary}</p><span className="underlined-link">閱讀{a.category === '人物故事' ? '故事' : '筆記'} ↗</span></div>
    </a>)}</div>
    {!visible.length && <div className="empty-results"><h2>還沒有符合的筆記。</h2><p>換個關鍵字，或看看所有內容。</p><button className="solid-link" onClick={() => { selectCategory('全部'); updateQuery(''); }}>顯示全部筆記</button></div>}
  </section>;
}
