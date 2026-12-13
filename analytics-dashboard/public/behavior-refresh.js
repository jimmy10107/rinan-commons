// Authenticated aggregate refresh; no visitor identifiers or raw event data enter this module.
export function createRefreshController({ load, onData, onState, liveEnabled = false, visible = () => true,
  setTimer = setTimeout, clearTimer = clearTimeout, interval = 5000 } = {}) {
  let live = liveEnabled, paused = false, loggedOut = false, disposed = false;
  let timer = null, active = null, failures = 0, generation = 0;
  const automatic = () => live && !paused && !loggedOut && !disposed && visible();
  const clearScheduled = () => { if (timer !== null) clearTimer(timer); timer = null; };
  const status = (phase, extra = {}) => onState({ phase, live, paused, automatic: automatic(), ...extra });
  function schedule(delay = interval) {
    clearScheduled();
    if (automatic()) timer = setTimer(() => { timer = null; refresh(); }, delay);
  }
  function cancel() {
    clearScheduled();
    generation++;
    if (active) active.controller.abort();
    active = null;
  }
  async function refresh() {
    if (disposed || loggedOut || !visible()) return;
    if (active) return active.promise;
    clearScheduled();
    const id = ++generation, controller = new AbortController();
    const operation = { id, controller, promise: null };
    active = operation;
    status('loading');
    operation.promise = (async () => {
      try {
        const result = await load(controller.signal);
        if (id !== generation || controller.signal.aborted) return;
        if (result.status === 401) {
          loggedOut = true;
          status('login');
          return;
        }
        if (!result.ok || !result.data?.ok) throw Error('refresh_failed');
        onData(result.data);
        failures = 0;
        if (result.data.live_enabled === false) live = false;
        status('success');
      } catch {
        if (id !== generation || controller.signal.aborted) return;
        failures = Math.min(failures + 1, 4);
        status('error', { retryMs: Math.min(60000, interval * 2 ** failures) });
      } finally {
        if (active?.id === id) {
          active = null;
          schedule(failures ? Math.min(60000, interval * 2 ** failures) : interval);
        }
      }
    })();
    return operation.promise;
  }
  return {
    start() { status('ready'); schedule(); },
    refresh,
    toggle() {
      paused = !paused;
      cancel();
      status(paused ? 'paused' : 'ready');
      if (automatic()) refresh();
    },
    visibilityChanged() {
      if (!visible()) { cancel(); status('hidden'); }
      else if (automatic()) refresh();
      else status(paused ? 'paused' : 'ready');
    },
    suspend() { cancel(); status('hidden'); },
    dispose() { disposed = true; cancel(); },
  };
}

export function attachBehaviorRefresh(doc = document, win = window) {
  const controls = doc.getElementById('fp-refresh'), report = doc.getElementById('fp-live-report');
  if (!controls || !report) return null;
  const nowButton = doc.getElementById('fp-refresh-now'), toggleButton = doc.getElementById('fp-refresh-toggle');
  const login = doc.getElementById('fp-refresh-login'), status = doc.getElementById('fp-refresh-status');
  const readAt = doc.getElementById('fp-read-at'), eventAt = doc.getElementById('fp-event-at');
  const url = new URL(controls.dataset.refreshUrl, win.location.origin);
  if (url.origin !== win.location.origin || !['/behavior/refresh','/behavior/overview/refresh'].includes(url.pathname)) return null;
  const formatTime = value => new Intl.DateTimeFormat('zh-TW', { timeZone: 'Asia/Taipei', dateStyle: 'short', timeStyle: 'medium' }).format(new Date(value));
  const validTime = value => typeof value === 'string' && value.length < 41 && Number.isFinite(Date.parse(value));
  const interval = controls.dataset.refreshInterval === '15000' ? 15000 : 5000;
  const frequencyText = interval === 15000 ? '15秒' : '5秒';
  nowButton.hidden = false;
  const controller = createRefreshController({
    liveEnabled: controls.dataset.liveEnabled === 'true',
    interval,
    visible: () => !doc.hidden,
    load: async signal => {
      const timeout = AbortSignal.timeout(12000);
      const response = await win.fetch(url.pathname + url.search, {
        credentials: 'same-origin', cache: 'no-store', redirect: 'error',
        signal: AbortSignal.any([signal, timeout]), headers: { Accept: 'application/json' },
      });
      if (response.status === 401) return { status: 401, ok: false };
      if (!response.ok) return { status: response.status, ok: false };
      const data = await response.json();
      if (data?.ok !== true || typeof data.html !== 'string' || data.html.length > 2000000
          || !validTime(data.read_at) || (data.last_event_at !== null && !validTime(data.last_event_at))
          || typeof data.live_enabled !== 'boolean') throw Error('invalid_refresh');
      return { status: response.status, ok: true, data };
    },
    onData: data => {
      const details = new Map([...report.querySelectorAll('details[data-refresh-key]')].map(node => [node.dataset.refreshKey, node.open]));
      const tables = [...report.querySelectorAll('.table')].map(node => ({ left: node.scrollLeft, top: node.scrollTop }));
      const active = doc.activeElement;
      const focusKey = active?.tagName === 'SUMMARY' && report.contains(active) ? active.parentElement.dataset.refreshKey : null;
      const scroll = { left: win.scrollX, top: win.scrollY };
      const template = doc.createElement('template');
      template.innerHTML = data.html;
      // Only the same-origin server's fixed report markup is accepted; scripts are never needed.
      if (template.content.querySelector('script,iframe,object,embed')) throw Error('invalid_report_markup');
      report.replaceChildren(template.content);
      for (const node of report.querySelectorAll('details[data-refresh-key]')) {
        if (details.has(node.dataset.refreshKey)) node.open = details.get(node.dataset.refreshKey);
        if (focusKey && node.dataset.refreshKey === focusKey) node.querySelector('summary')?.focus({ preventScroll: true });
      }
      [...report.querySelectorAll('.table')].forEach((node, index) => {
        if (tables[index]) { node.scrollLeft = tables[index].left; node.scrollTop = tables[index].top; }
      });
      win.scrollTo({ ...scroll, behavior: 'instant' });
      readAt.dateTime = data.read_at; readAt.textContent = formatTime(data.read_at);
      eventAt.dateTime = data.last_event_at || ''; eventAt.textContent = data.last_event_at ? formatTime(data.last_event_at) : '尚未取得';
    },
    onState: state => {
      controls.dataset.state = state.phase;
      nowButton.disabled = state.phase === 'loading' || state.phase === 'login';
      toggleButton.hidden = !state.live || state.phase === 'login';
      toggleButton.textContent = state.paused ? '恢復自動更新' : '暫停自動更新';
      toggleButton.setAttribute('aria-pressed', String(state.paused));
      login.hidden = state.phase !== 'login';
      const messages = {
        loading: '正在查詢，保留目前畫面。',
        login: '登入已失效，已停止更新。請重新登入。',
        error: '更新暫時失敗，目前畫面尚未更新。' + (state.automatic ? Math.ceil(state.retryMs / 1000) + '秒後重試。' : '可按立即更新重試。'),
        hidden: '頁面在背景，已暫停自動更新。',
        paused: '自動更新已暫停，仍可手動查詢。',
        success: state.paused ? '查詢完成；自動更新維持暫停。' : state.live ? '查詢成功，每' + frequencyText + '重新查詢。' : '查詢完成；歷史日期採手動更新。',
        ready: state.paused ? '自動更新已暫停。' : state.live ? '每' + frequencyText + '重新查詢已收到的資料。' : '歷史日期採手動更新。',
      };
      status.textContent = messages[state.phase] || '可重新查詢資料。';
    },
  });
  nowButton.addEventListener('click', () => controller.refresh());
  toggleButton.addEventListener('click', () => controller.toggle());
  doc.addEventListener('visibilitychange', () => controller.visibilityChanged());
  win.addEventListener('pagehide', () => controller.suspend());
  win.addEventListener('pageshow', event => { if (event.persisted) controller.visibilityChanged(); });
  controller.start();
  return controller;
}
if (typeof document !== 'undefined' && typeof window !== 'undefined') attachBehaviorRefresh();
