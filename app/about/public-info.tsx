import { site } from '../content';
import { publicFacts as f } from '../public-facts';
import { sitePath } from '../site-path';

export function PublicInfo() {
  return <section className="editorial-section public-info" id="practical" aria-labelledby="public-facts-title">
    <h2 id="public-facts-title">來稻站，可以做什麼？</h2>
    <p>{f.audience}</p><p>{f.area}</p>
    <dl className="public-info-grid">
      <div><dt>參觀、休息與交通</dt><dd>{site.address}。固定開放：{site.opening}。臨時異動依公告。</dd><dd><a href={sitePath('/visit/')}>到訪交通、服務狀態與導航</a></dd></div>
      <div><dt>地方文化、走讀與策展</dt><dd>閱讀人物、鐵道文史與地方日常；也可循展覽、九里地圖與單車路線探索日南。團體導覽及活動合作請先聯繫。</dd><dd><a href={sitePath('/exhibition/to-and-from/')}>往・返策展</a> ・ <a href={sitePath('/stories/')}>地方筆記</a> ・ <a href={sitePath('/explore/')}>九里地圖</a></dd></div>
      <div><dt>借書與公共閱讀</dt><dd>{f.books}</dd><dd><a href={sitePath('/books/index.html')}>瀏覽稻站書架</a> ・ <a href={sitePath('/rental/')}>租借服務</a></dd></div>
      <div><dt>借場地、交流及合作</dt><dd>室內與戶外空間可申請辦理講座、課程、讀書會與聚會。{f.costs}</dd><dd><a href={sitePath('/booking/')}>線上場地預約</a> ・ <a href={sitePath('/booking/sop/')}>申請與費用說明</a></dd></div>
      <div><dt>聯絡與最新活動</dt><dd><a href={'mailto:' + f.email}>{f.email}</a></dd><dd><a href={f.facebook}>Facebook</a> ・ <a href={f.instagram}>Instagram</a></dd><dd>活動及服務如有變更，以稻站官方公告或確認信為準。</dd></div>
      <div><dt>公開識別與資料來源</dt><dd>{f.company}｜統一編號 {f.taxId}</dd><dd><a href={sitePath('/copyright/')}>版權與引用說明</a> ・ <a href={sitePath('/motion2026/')}>走傱日南 2026 活動紀錄</a></dd></div>
    </dl>
  </section>;
}
