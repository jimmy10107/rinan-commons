import { notFound } from 'next/navigation';
import { sitePath } from '../../../site-path';
import films from '../../films.json';
import { starter } from '../../starter';
import notes from '../../lesson-notes.json';
import '../../guide.css';

const chapters = ['打開範本', '換上品牌', '發布網址', '驗收與改版'];
const classroom = sitePath('/brand-guide/');
const lesson = (id: string) => sitePath('/brand-guide/lesson/'+id+'/');
const asset = (id: string, ext: string) => sitePath('/brand-guide-films/'+id+'.'+ext);
type Props = { params: Promise<{id: string}> };
export function generateStaticParams() { return films.map(({id}) => ({id})); }
export const dynamicParams = false;
function getLesson(id: string) {
  const index = films.findIndex(f => f.id===id);
  if (index<0) notFound();
  return { index, film: films[index], note: notes[index] };
}
export async function generateMetadata({params}: Props) {
  const {film,note} = getLesson((await params).id);
  const title = film.title+'｜日南稻站・網站小教室';
  return {title:{absolute:title},description:note.goal,openGraph:{title,description:note.goal},twitter:{title,description:note.goal},alternates:{canonical:'https://www.rinancommons.com/brand-guide/lesson/'+film.id+'/'}};
}
export default async function Lesson({params}: Props) {
  const {film,index,note}=getLesson((await params).id);
  const chapter=chapters[film.group];
  const back=classroom+'#films-'+film.group;
  const previous=films[index-1], next=films[index+1];
  return <div className="fieldguide lesson-sheet">
    <a href="#instructions" className="guide-skip">跳到操作步驟</a>
    <header className="guide-header"><nav aria-label="課程位置"><a href={classroom}>網站小教室</a><span aria-hidden="true"> ／ </span><a href={back}>{chapter}</a></nav></header>
    <main id="content" className="lesson-body">
      <p className="guide-label">{chapter} · 第 {index+1} / {films.length} 課</p>
      <h1>{film.title}</h1><p className="lesson-goal">{note.goal}</p>
      <p><strong>先準備　</strong>{note.before}</p>
      <section id="instructions"><h2>跟著做</h2><ol>{film.steps.map(t=><li key={t}>{t}</li>)}</ol>
        <aside className="lesson-example"><strong>照著試</strong><p>{note.example}</p></aside>
      </section>
      {index===0 && <a className="guide-action" download="index.html" href={'data:text/html;charset=utf-8,'+encodeURIComponent(starter)}>下載首頁範本 HTML</a>}
      {film.group===1 && <a className="lesson-index" href={classroom+'#edit-home'}>回到教室練習改首頁</a>}
      {film.id==='14' && <a className="lesson-index" href="https://github.com/new">在 GitHub 建立專案</a>}
      <p className="guide-check"><strong>做到這樣就完成</strong>{note.success}</p>
      <details><summary>卡住時可以怎麼做？</summary><p>{note.recovery}</p></details>
      <details className="lesson-media"><summary>看操作動畫 · {film.seconds} 秒</summary><video controls playsInline preload="none" width="800" height="450" aria-label={film.title} src={asset(film.id,'mp4')}>
        <track kind="captions" label="繁體中文" srcLang="zh-Hant" src={asset(film.id,'vtt')}/>
      </video><p>無聲示範。影片若無法播放，可讀上方的操作步驟。</p>
      <a download href={asset(film.id,'mp4')}>下載本課影片 MP4</a> <a download href={asset(film.id,'vtt')}>下載本課字幕 VTT</a></details>
      <nav className="lesson-turn" aria-label="接著學">
        <a href={previous?lesson(previous.id):classroom+'#practice'}>{previous?'上一課 · '+previous.title:'回到建站步驟'}</a>
        <a className="guide-primary" href={next?lesson(next.id):classroom+'#history'}>{next?'下一課 · '+next.title:'看稻站怎麼改版'}</a>
      </nav>
      <a className="lesson-index" href={back}>回「{chapter}」選其他操作</a>
    </main><footer className="guide-footer"><a href={sitePath('/')}>日南稻站 Rinan Commons</a><a href={sitePath('/copyright/')}>版權聲明</a><small>© 2026 日南稻站・保留所有權利</small></footer></div>;
}
