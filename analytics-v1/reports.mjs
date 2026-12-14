// Fixed, aggregate-only reports. SQL identifiers below are code constants, never request input.
export const SITE = 'www.rinancommons.com';
const DAY = 86400000;
const specs = {
  pages: { dimensions: ['page'], metrics: ['views', 'clicks', 'visible_ms'] },
  heat: { dimensions: ['page', 'viewport', 'grid_x', 'grid_y'], metrics: ['clicks'] },
  features: { dimensions: ['page', 'action', 'target'], metrics: ['interactions'] },
  performance: { dimensions: ['page', 'load_band'], metrics: ['observations'] },
  viewport: { dimensions: ['viewport'], metrics: ['observations'] },
  scroll: { dimensions: ['page', 'depth'], metrics: ['observations'] },
  transitions: { dimensions: ['previous_page', 'page'], metrics: ['transitions'] },
  trend: { dimensions: ['day'], metrics: ['views', 'clicks', 'visible_ms', 'sessions'] },
  funnels: { dimensions: ['funnel', 'step', 'step_order'], metrics: ['sessions'] },
  quality: { dimensions: ['metric', 'unit'], metrics: ['value'] },
};
export const sections = Object.keys(specs);
export function validRange(from, to) {
  const valid = x => typeof x === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(x) && Number.isFinite(Date.parse(x)) && new Date(x).toISOString().slice(0, 10) === x;
  return valid(from) && valid(to) && Date.parse(to) >= Date.parse(from) && Date.parse(to) - Date.parse(from) <= 30 * DAY;
}
export function timeBounds(from, to) {
  return [new Date(Date.parse(from) - 8 * 3600000).toISOString(), new Date(Date.parse(to) + DAY - 8 * 3600000).toISOString()];
}
const action = "json_extract(properties,'$.action')";
const p = key => "json_extract(properties,'$." + key + "')";
const sums = "sum(event='page_view') AS views, sum(event='button_click') AS clicks, sum(CASE WHEN event='engagement' THEN coalesce(json_extract(properties,'$.duration_ms'),0) ELSE 0 END) AS visible_ms";
const funnelDefinitions = [
  ['map', '/maps/', 'map_place', 'map_route', '開啟地圖', '查看地點', '查看路線'],
  ['books', '/books/', 'book_open', 'book_borrow_open', '開啟書架', '查看書籍', '點擊借閱入口'],
  ['plants', '/plants/', 'plant_stage', 'plant_download', '開啟植物室', '切換植物階段', '下載植物圖像'],
];

export function dailySql(section, { excludeRolled = true } = {}) {
  if (!sections.includes(section)) throw new Error('invalid_section');
  const scoped = `WITH scoped AS (
    SELECT e.*,date(received_at,'+8 hours') AS day,cast(json_extract(properties,'$.sequence') AS INTEGER) AS seq
    FROM events e WHERE site=? AND received_at>=? AND received_at<?
    ${excludeRolled ? "AND NOT EXISTS (SELECT 1 FROM rollup_days r WHERE r.site=e.site AND r.day=date(e.received_at,'+8 hours'))" : ''}
  )`;
  const ordinary = {
    pages: `SELECT day,page,${sums} FROM scoped GROUP BY day,page`,
    heat: `SELECT day,page,${p('viewport')} AS viewport,${p('grid_x')} AS grid_x,${p('grid_y')} AS grid_y,count(*) AS clicks FROM scoped WHERE event='click_heat' GROUP BY day,page,viewport,grid_x,grid_y`,
    features: `SELECT day,page,CASE WHEN event='control_change' THEN 'control_change_' || ${p('control_type')} WHEN event='button_click' THEN 'button_click' ELSE ${action} END AS action,coalesce(${p('target')},'unspecified') AS target,count(*) AS interactions FROM scoped WHERE (event IN ('feature_interaction','control_change') OR (event='button_click' AND site IN ('train.rinancommons.com','speaker.rinancommons.com'))) GROUP BY day,page,action,target`,
    performance: `SELECT day,page,${p('load_band')} AS load_band,count(*) AS observations FROM scoped WHERE event='performance' GROUP BY day,page,load_band`,
    viewport: `SELECT day,${p('viewport')} AS viewport,count(*) AS observations FROM scoped WHERE event='device_class' GROUP BY day,viewport`,
    scroll: `SELECT day,page,${p('depth')} AS depth,count(*) AS observations FROM scoped WHERE event='scroll_depth' GROUP BY day,page,depth`,
    trend: `SELECT day,${sums},count(DISTINCT session) AS sessions FROM scoped GROUP BY day`,
  };
  if (ordinary[section]) return scoped + ' ' + ordinary[section];
  if (section === 'transitions') return scoped + `, ordered AS (
    SELECT day,page,lag(page) OVER (PARTITION BY day,session ORDER BY seq,received_at,id) AS previous_page
    FROM scoped WHERE event='page_view'
  ) SELECT day,previous_page,page,count(*) AS transitions FROM ordered WHERE previous_page IS NOT NULL AND previous_page<>page GROUP BY day,previous_page,page`;
  if (section === 'quality') return scoped + `
    SELECT day,'received_events' AS metric,'events' AS unit,count(*) AS value FROM scoped GROUP BY day
    UNION ALL SELECT day,'page_views','events',sum(event='page_view') FROM scoped GROUP BY day
    UNION ALL SELECT day,'session_days','session-days',count(DISTINCT session) FROM scoped GROUP BY day
    UNION ALL SELECT day,'recorded_days','days',1 FROM scoped GROUP BY day
    UNION ALL SELECT day,'events_without_sequence','events',sum(seq IS NULL) FROM scoped GROUP BY day`;
  const ctes = [], selects = [];
  for (const [name, page, second, third, firstLabel, secondLabel, thirdLabel] of funnelDefinitions) {
    ctes.push(`${name}_start AS (SELECT day,session,min(seq) AS start_seq FROM scoped WHERE event='page_view' AND page='${page}' GROUP BY day,session)`);
    ctes.push(`${name}_middle AS (SELECT a.day,a.session,a.start_seq,min(b.seq) AS middle_seq FROM ${name}_start a LEFT JOIN scoped b ON a.day=b.day AND a.session=b.session AND b.seq>a.start_seq AND b.page='${page}' AND b.event='feature_interaction' AND json_extract(b.properties,'$.action')='${second}' GROUP BY a.day,a.session,a.start_seq)`);
    ctes.push(`${name}_finish AS (SELECT a.day,a.session,a.middle_seq,min(b.seq) AS finish_seq FROM ${name}_middle a LEFT JOIN scoped b ON a.day=b.day AND a.session=b.session AND b.seq>a.middle_seq AND b.page='${page}' AND b.event='feature_interaction' AND json_extract(b.properties,'$.action')='${third}' GROUP BY a.day,a.session,a.middle_seq)`);
    selects.push(`SELECT day,'${name}' AS funnel,'${firstLabel}' AS step,1 AS step_order,count(*) AS sessions FROM ${name}_start GROUP BY day`);
    selects.push(`SELECT day,'${name}','${secondLabel}',2,count(middle_seq) FROM ${name}_middle GROUP BY day`);
    selects.push(`SELECT day,'${name}','${thirdLabel}',3,count(finish_seq) FROM ${name}_finish GROUP BY day`);
  }
  return scoped + ',' + ctes.join(',') + ' ' + selects.join(' UNION ALL ');
}

function aggregate(section, values) {
  const { dimensions, metrics } = specs[section], grouped = new Map();
  for (const row of values) {
    const key = JSON.stringify(dimensions.map(d => row[d]));
    if (!grouped.has(key)) grouped.set(key, Object.fromEntries([...dimensions.map(d => [d, row[d]]), ...metrics.map(m => [m, 0])]));
    const result = grouped.get(key);
    for (const m of metrics) {
      if (!Number.isFinite(row[m]) || row[m] < 0) throw new Error('invalid_aggregate');
      result[m] += row[m];
    }
  }
  const rows = [...grouped.values()];
  if (section === 'trend') rows.sort((a, b) => a.day.localeCompare(b.day));
  else if (section === 'funnels') rows.sort((a, b) => a.funnel.localeCompare(b.funnel) || a.step_order - b.step_order);
  else if (section === 'scroll') rows.sort((a, b) => a.page.localeCompare(b.page) || a.depth - b.depth);
  else rows.sort((a, b) => b[metrics[0]] - a[metrics[0]] || JSON.stringify(a).localeCompare(JSON.stringify(b)));
  return rows;
}

export async function report(db, from, to, section, site = SITE) {
  if (![SITE, 'train.rinancommons.com', 'speaker.rinancommons.com'].includes(site)) throw Error('invalid_site');
  if (!validRange(from, to) || !sections.includes(section)) throw new Error('invalid_filter');
  const [start, end] = timeBounds(from, to);
  const responses = await db.batch([
    db.prepare(dailySql(section) + ' LIMIT 15001').bind(site, start, end),
    db.prepare('SELECT data FROM daily_rollups WHERE site=? AND section=? AND day BETWEEN ? AND ? ORDER BY day,dimensions LIMIT 15001').bind(site, section, from, to),
    db.prepare(`SELECT min(first_at) AS first_event_at,max(last_at) AS last_event_at FROM (
      SELECT min(received_at) AS first_at,max(received_at) AS last_at FROM events WHERE site=?
      UNION ALL SELECT min(first_at),max(last_at) FROM rollup_days WHERE site=?
    )`).bind(site, site),
    db.prepare("SELECT value FROM analytics_state WHERE key='last_rollup_at'"),
  ]);
  if (responses.some(r => r.success === false)) throw new Error('query_failed');
  const raw = responses[0].results, stored = responses[1].results;
  const values = [...raw.slice(0, 15000), ...stored.slice(0, 15000).map(r => JSON.parse(r.data))];
  const rows = aggregate(section, values);
  return {
    site, state: rows.length ? '已取得' : '期間無回傳事件', rows: rows.slice(0, 500),
    truncated: rows.length > 500 || raw.length > 15000 || stored.length > 15000,
    coverage: { ...responses[2].results[0], last_rollup_at: responses[3].results[0]?.value || null, retention_days: 90, aggregate_retention_days: 730, source: 'first_party' },
  };
}

export async function rollupDay(db, day, site = SITE, now = new Date()) {
  const [start, end] = timeBounds(day, day);
  const statements = [db.prepare('DELETE FROM daily_rollups WHERE site=? AND day=?').bind(site, day)];
  for (const section of sections) {
    const fields = [...new Set(['day', ...specs[section].dimensions, ...specs[section].metrics])];
    const jsonFields = fields.map(k => `'${k}',${k}`).join(',');
    const dimensionList = specs[section].dimensions.map(k => k).join(',');
    const sql = `INSERT INTO daily_rollups(day,site,section,dimensions,data) SELECT day,?,'${section}',json_array(${dimensionList}),json_object(${jsonFields}) FROM (${dailySql(section, { excludeRolled: false })})`;
    statements.push(db.prepare(sql).bind(site, site, start, end));
  }
  statements.push(db.prepare(`INSERT OR REPLACE INTO rollup_days(day,site,first_at,last_at,event_count,rolled_at)
    SELECT ?,?,min(received_at),max(received_at),count(*),? FROM events WHERE site=? AND received_at>=? AND received_at<? HAVING count(*)>0`).bind(day, site, now.toISOString(), site, start, end));
  const results = await db.batch(statements);
  if (results.some(r => r.success === false)) throw new Error('rollup_failed');
}

export async function rollupAndRetain(db, now = new Date()) {
  const today = new Date(now.getTime() + 8 * 3600000).toISOString().slice(0, 10);
  const [midnight] = timeBounds(today, today);
  // Catch up oldest missing days first. A failed aggregate never permits raw deletion.
  const pending = await db.prepare(`SELECT DISTINCT date(e.received_at,'+8 hours') AS day,e.site FROM events e
    WHERE e.received_at<? AND NOT EXISTS (SELECT 1 FROM rollup_days r WHERE r.site=e.site AND r.day=date(e.received_at,'+8 hours'))
    ORDER BY day LIMIT 7`).bind(midnight).all();
  for (const row of pending.results) await rollupDay(db, row.day, row.site, now);
  const oldestAggregate = new Date(now.getTime() + 8 * 3600000 - 730 * DAY).toISOString().slice(0, 10);
  await db.batch([
    db.prepare("DELETE FROM events WHERE received_at<? AND EXISTS (SELECT 1 FROM rollup_days r WHERE r.site=events.site AND r.day=date(events.received_at,'+8 hours'))").bind(new Date(now.getTime() - 90 * DAY).toISOString()),
    db.prepare('DELETE FROM daily_rollups WHERE day<?').bind(oldestAggregate),
    db.prepare('DELETE FROM rollup_days WHERE day<?').bind(oldestAggregate),
    db.prepare("INSERT INTO analytics_state(key,value) VALUES('last_rollup_at',?) ON CONFLICT(key) DO UPDATE SET value=excluded.value").bind(now.toISOString()),
  ]);
}
