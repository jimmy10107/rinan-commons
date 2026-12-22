// 日南稻站 數據牆後台的資料接口（給 www.rinancommons.com/admin 使用）
// 放在「日南稻站 數據牆｜12 面牆工作表」的 Apps Script 專案裡，新增一個檔案貼上即可，不影響其他程式。
// 只回傳數字與狀態：徽章只給登記時間、號碼牌、是否領取；周邊只給日期、品項、數量、收入、成本；贊助只給金額。
// 姓名、電話、Email、人物編號、衣服分頁、贊助人與流向一律不送出。
// 部署：部署 → 新增部署作業 → 類型「網頁應用程式」→ 執行身分「我」→ 誰可以存取「任何人」→ 部署，複製結尾是 /exec 的網址。

const ADMIN_DATA_KEY = '請貼上 Claude 提供的金鑰（存在 Supabase rinan_admin.settings 的 sheets_key）';
const WALL_BOOK_ID = '14S7SqDIMRuq5y0KtUirOC-mEFOJj5wq7asmxH7nKHTA';   // 日南稻站 數據牆｜12 面牆工作表
const BADGE_BOOK_ID = '10PUU-UOMwuHtTFM70pJGRnNcpoeEkT0PPyEF-3OqPPY';  // 日南特別居民識別徽章｜領取登記 (回覆)
const SALES_BOOK_ID = '1Ba0SpwHCfaRvkkNIrGkljWbdkU0QqDH9hvrSpsLbhgA';  // 周邊購買追蹤表
const SPONSOR_BOOK_ID = '1D7U5zcOmgM_BAwk-JoOg5telicA9qIedSbTGgvxmYqM'; // 走傱日南2026＿贊助名錄

function doGet(e) {
  const p = (e && e.parameter) || {};
  if (p.key !== ADMIN_DATA_KEY) return adminJson_({ ok: false, error: '金鑰不對' });
  const out = { ok: true, generated_at: new Date().toISOString(), errors: {} };
  const tasks = {
    wall_sheet: adminWall_,
    field_sheet: adminField_,
    badge_live: adminBadge_,
    sales_live: adminSales_,
    sponsor_live: adminSponsor_,
  };
  Object.keys(tasks).forEach(function (k) {
    try { out[k] = tasks[k](); }
    catch (err) { out[k] = null; out.errors[k] = String((err && err.message) || err); }
  });
  return adminJson_(out);
}

function adminJson_(o) {
  return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON);
}

function adminCell_(v) { return v == null ? '' : String(v).trim(); }

function adminMoney_(raw, shown) {
  if (typeof raw === 'number' && isFinite(raw)) return raw;
  const s = String(shown == null ? '' : shown).replace(/\s|NT|元/g, '');
  const m = /^\$?([\d,]+(?:\.\d+)?)$/.exec(s);
  return m ? Number(m[1].replace(/,/g, '')) : null;
}

function adminHeader_(rows, mustHave) {
  for (let i = 0; i < Math.min(rows.length, 30); i++) {
    const r = rows[i].map(adminCell_);
    if (mustHave.every(function (h) { return r.indexOf(h) >= 0 || r.some(function (c) { return c.indexOf(h) === 0; }); })) return i;
  }
  throw new Error('找不到標題列（' + mustHave.join('、') + '）');
}

function adminCol_(head, name, prefix) {
  const r = head.map(adminCell_);
  const i = prefix ? r.findIndex(function (c) { return c.indexOf(name) === 0; }) : r.indexOf(name);
  return i;
}

// 工作表「數據牆輸出」：12 面牆的整理結果（第 3 列資料集代碼、第 4 列欄位代碼），沒有姓名與聯絡方式
function adminWall_() {
  const sh = SpreadsheetApp.openById(WALL_BOOK_ID).getSheetByName('數據牆輸出');
  if (!sh) throw new Error('找不到「數據牆輸出」分頁');
  const v = sh.getRange('A3:BR120').getDisplayValues();
  const NUM = ['wall', 'value', 'actual', 'no', 'tier_no', 'count', 'amount', 'visits', 'slots', 'partners'];
  const out = {};
  for (let c = 0; c < v[0].length; c++) {
    const id = adminCell_(v[0][c]);
    if (!id) continue;
    const cols = [];
    for (let k = c; k < v[1].length && adminCell_(v[1][k]) && (k === c || !adminCell_(v[0][k])); k++) cols.push([k, adminCell_(v[1][k])]);
    out[id] = v.slice(2).filter(function (r) { return cols.some(function (x) { return adminCell_(r[x[0]]); }); }).map(function (r) {
      if (adminCell_(r[c]).charAt(0) === '#') throw new Error('「數據牆輸出」的 ' + id + ' 公式出錯');
      const o = {};
      cols.forEach(function (x) {
        const t = adminCell_(r[x[0]]), n = t.replace(/,/g, '');
        if (NUM.indexOf(x[1]) >= 0) o[x[1]] = n === '' || isNaN(Number(n)) ? null : Number(n);
        else o[x[1]] = t || (x[1] === 'date' ? null : '');
      });
      return o;
    });
  }
  return out;
}

// 牆 7：W07_田與溪 A12:F46（只有公開氣象、水位與稻作季節）
function adminField_() {
  const sh = SpreadsheetApp.openById(WALL_BOOK_ID).getSheetByName('W07_田與溪');
  if (!sh) throw new Error('找不到 W07_田與溪 分頁');
  return sh.getRange('A12:F46').getDisplayValues().map(function (r, i) {
    return { row: 12 + i, a: adminCell_(r[0]), b: adminCell_(r[1]), c: adminCell_(r[2]), d: adminCell_(r[3]), e: adminCell_(r[4]), f: adminCell_(r[5]) };
  });
}

// 牆 3：徽章領取，只取登記時間、號碼牌、是否領取
function adminBadge_() {
  const sh = SpreadsheetApp.openById(BADGE_BOOK_ID).getSheets()[0];
  const shown = sh.getDataRange().getDisplayValues();
  const hi = adminHeader_(shown, ['時間戳記', '號碼牌', '是否領取']);
  const head = shown[hi];
  const iT = adminCol_(head, '時間戳記', true), iN = adminCol_(head, '號碼牌', true), iK = adminCol_(head, '是否領取', true);
  const out = [];
  for (let i = hi + 1; i < shown.length; i++) {
    const r = shown[i];
    if (!adminCell_(r[iT])) continue;
    const m = /\d+/.exec(adminCell_(r[iN]));
    out.push({ '登記時間': adminCell_(r[iT]), '號碼牌': m ? m[0].padStart(3, '0') : '', '是否領取': adminCell_(r[iK]) === '領取' ? '領取' : '未領取' });
  }
  return out;
}

// 牆 11：周邊購買追蹤表「逐筆購買表」，只取日期、類型、品項、數量、收入、成本
function adminSales_() {
  const sh = SpreadsheetApp.openById(SALES_BOOK_ID).getSheetByName('逐筆購買表');
  if (!sh) throw new Error('找不到「逐筆購買表」分頁');
  const range = sh.getDataRange();
  const raw = range.getValues(), shown = range.getDisplayValues();
  const hi = adminHeader_(shown, ['售出品項', '收入']);
  const head = shown[hi];
  const iD = adminCol_(head, '日期'), iI = adminCol_(head, '售出品項'), iQ = adminCol_(head, '數量'),
    iP = adminCol_(head, '單價'), iR = adminCol_(head, '收入'), iC = adminCol_(head, '成本');
  const out = [];
  for (let i = hi + 1; i < shown.length; i++) {
    const s = shown[i], v = raw[i];
    const item = iI >= 0 ? adminCell_(s[iI]) : '', price = iP >= 0 ? adminCell_(s[iP]) : '', income = iR >= 0 ? adminCell_(s[iR]) : '';
    if (!item && !price && !income) continue;
    const q = iQ >= 0 ? Number(v[iQ]) : NaN;
    out.push({
      '日期': iD >= 0 ? adminCell_(s[iD]) : '',
      '類型': price.indexOf('贊助') >= 0 ? '贊助' : (item ? '銷售' : '其他'),
      '品項': item,
      '數量': iQ >= 0 && adminCell_(s[iQ]) !== '' && isFinite(q) ? q : null,
      '收入': iR >= 0 ? adminMoney_(v[iR], s[iR]) : null,
      '成本': iC >= 0 ? adminMoney_(v[iC], s[iC]) : null,
    });
  }
  return out;
}

// 牆 11：贊助名錄，只取金額（數字記為現金，其他記為實物）；不送出贊助人與流向，小計列不算
function adminSponsor_() {
  const sh = SpreadsheetApp.openById(SPONSOR_BOOK_ID).getSheets()[0];
  const range = sh.getDataRange();
  const raw = range.getValues(), shown = range.getDisplayValues();
  const hi = adminHeader_(shown, ['贊助人', '金額']);
  const head = shown[hi];
  const iN = adminCol_(head, '贊助人'), iA = adminCol_(head, '金額');
  const out = [];
  for (let i = hi + 1; i < shown.length; i++) {
    const name = adminCell_(shown[i][iN]), amount = adminCell_(shown[i][iA]);
    if (name === '小計') continue;
    if (!name && !amount) continue;
    const m = adminMoney_(raw[i][iA], shown[i][iA]);
    out.push({ '類型': m == null ? '實物' : '現金', '金額': m });
  }
  return out;
}

// 在編輯器裡選這個函式按「執行」，可以先檢查讀得到資料（只在記錄裡顯示筆數）
function testAdminData() {
  const r = JSON.parse(doGet({ parameter: { key: ADMIN_DATA_KEY } }).getContent());
  Logger.log(JSON.stringify({
    wall: r.wall_sheet && Object.keys(r.wall_sheet).length, field: r.field_sheet && r.field_sheet.length, badge: r.badge_live && r.badge_live.length,
    sales: r.sales_live && r.sales_live.length, sponsor: r.sponsor_live && r.sponsor_live.length, errors: r.errors,
  }));
}
