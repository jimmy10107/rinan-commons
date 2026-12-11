'use client';
import { useEffect, useRef, useState } from 'react';
import films from './films.json';
import notes from './lesson-notes.json';
import { sitePath } from '../site-path';

const groups = ['打開範本', '換上品牌', '發布網址', '驗收與改版'];
const media = (id: string, ext: string) => sitePath('/brand-guide-films/'+id+'.'+ext);
type Film = typeof films[number];

export function FilmLibrary() {
  const [group, setGroup] = useState(0);
  const [query, setQuery] = useState('');
  const [selected, select] = useState<Film | null>(null);
  const [state, setState] = useState('idle');
  const [attempt, retry] = useState(0);
  const player = useRef<HTMLVideoElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  function chooseGroup(index: number) {
    setGroup(index); setQuery(''); select(null); setState('idle');
  }
  useEffect(() => {
    function followHash() {
      const match = location.hash.match(/^#films-([0-3])$/);
      if (match) chooseGroup(Number(match[1]));
    }
    followHash();
    window.addEventListener('hashchange',followHash);
    function followClick(event: MouseEvent) {
      const a = (event.target as Element).closest('a[href^="#films-"]');
      if (a) chooseGroup(Number(a.getAttribute('href')?.slice(-1)));
    }
    document.addEventListener('click', followClick);
    return () => {window.removeEventListener('hashchange',followHash);document.removeEventListener('click', followClick);};
  }, []);
  const normalize=(value:string)=>value.normalize('NFKC').toLocaleLowerCase().trim();
  const term=normalize(query);
  const visible=films.filter((f,i)=>term ? term.split(/\s+/).every(word=>normalize([f.title,notes[i].aliases,...f.steps].join(' ')).includes(word)) : f.group===group);
  const first=films.find(f=>f.group===group)!;
  function play(film: Film) {
    select(film); setState('loading'); retry(n=>n+1);
    panel.current?.focus({preventScroll:true});
    panel.current?.scrollIntoView({block:'nearest'});
  }
  return <section className="guide-section guide-films" id="films" aria-labelledby="film-heading">
    <header><p className="guide-label">操作示範</p><h2 id="film-heading">建站放映室</h2><p className="guide-note">24 支無聲操作動畫，每支 10–15 秒。可暫停對照，也可直接讀文字版。</p></header>
    <div>
      <div className="film-markers" aria-hidden="true">{groups.map((g,i)=><span id={'films-'+i} key={g}/>)}</div>
      <div className="film-groups" role="group" aria-label="選擇影片章節">{groups.map((g,i)=><button key={g} type="button" aria-pressed={!term&&i===group} onClick={()=>chooseGroup(i)}>{g}</button>)}</div>
      <div className="film-screen" ref={panel} tabIndex={-1} aria-label="影片播放區">
        {selected ? <video key={selected.id+'-'+attempt} ref={player} playsInline controls autoPlay preload="none" width="800" height="450" aria-label={selected.title}
          onLoadStart={()=>setState('loading')} onCanPlay={()=>setState('ready')} onPlaying={()=>setState('ready')} onWaiting={()=>setState('loading')} onEnded={()=>setState('ended')} onError={()=>setState('error')}
          src={media(selected.id,'mp4')}><track kind="captions" srcLang="zh-Hant" label="繁體中文" src={media(selected.id,'vtt')}/></video>
          : <button type="button" className="film-poster" onClick={()=>play(first)} aria-label={'播放：'+first.title}>
              <img loading="lazy" width="800" height="450" src={media(first.id,'webp')} alt={'操作示意圖：'+first.title}/>
              <span>▶　播放〈{first.title}〉</span>
            </button>}
      </div>
      {selected && <div className="film-info"><strong>本片 · {selected.title}</strong>
        <span role="status">{state==='loading'?'影片載入中…':state==='ended'?'已播完，可重播或選下一支。':state==='error'?'影片未能載入。請確認連線後重試，或展開下方文字版。':''}</span>
        {state==='error' && <button type="button" onClick={()=>play(selected)}>重新載入影片</button>}
        <details key={selected.id}><summary>閱讀本片操作說明</summary><ol>{selected.steps.map(t=><li key={t}>{t}</li>)}</ol></details>
      </div>}
      <details className="film-script"><summary>直接讀本章的操作分鏡</summary>
        {films.filter(f=>f.group===group).map(f=><div key={f.id}><h3>{f.title}</h3><ol>{f.steps.map(t=><li key={t}>{t}</li>)}</ol></div>)}
      </details>
      <noscript><p>逐課文字教學與影片</p>{films.map(f=><a key={f.id} href={sitePath('/brand-guide/lesson/'+f.id+'/')}>{f.title}</a>)}</noscript>
      <div className="film-search"><label htmlFor="film-search">搜尋全部 24 支短片</label><input id="film-search" type="search" placeholder="輸入檔名、404 或手機" value={query} onChange={e=>setQuery(e.target.value)}/>{query&&<button type="button" onClick={()=>setQuery('')}>清除搜尋</button>}</div>
      <p aria-live="polite" className="guide-note">{term?'全部短片搜尋':'本章'} · {visible.length} 支{!visible.length?'。可縮短關鍵字，例如「檔名」。':''}</p>
      <ul className="film-list">{visible.map(f=><li key={f.id}><button type="button" aria-pressed={selected?.id===f.id} data-rinan-control={'guide_film_'+f.id} onClick={()=>play(f)} aria-label={'播放：'+f.title}><span>{selected?.id===f.id?'已選 · ':''}{f.title}</span><small>{f.seconds} 秒</small></button><a className="film-read" href={sitePath('/brand-guide/lesson/'+f.id+'/')} aria-label={'圖文步驟：'+f.title}>圖文步驟</a></li>)}</ul>
    </div>
  </section>;
}
