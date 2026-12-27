(() => {
  const owner = ['www.rinancommons.com'];
  const embeddedMap = window.parent !== window;
  if (!owner.includes(location.hostname) || window.RinanAnalytics) return;
  const publicPages = new Set([
    '/', '/brand-guide/', '/about/', '/visit/', '/explore/', '/maps/', '/stories/', '/plants/',
    '/books/', '/passport/', '/copyright/', '/motion2026/', '/motion2026/market/',
    '/walk/2026/', '/exhibition/to-and-from/', '/library/', '/rinan-game/', '/rinan-talk/',
  ]);
  // Public discovery pages are GA-only. Do not expand first-party or marketing access.
  const discovery = new Set([
    '/activities/', '/activities/christmas/', '/activities/career-sharing/', '/activities/ai-talk/',
    '/activities/human-library/', '/activities/career-cards/', '/activities/hotpot/', '/activities/human-library-2/',
    '/faq/', '/guide/', '/research/', '/rental/', '/booking/sop/',
  ]);
  const landingOnly = new Set(['/bike/', '/bike/taichung/', '/song/']);
  const story = /^\/stories\/[a-z0-9-]{1,80}\/$/;
  const key = 'rinan-analytics-consent-v1';
  const scriptUrl = document.currentScript?.src || location.origin + '/analytics/track.js';
  const campaignKeys = ['source', 'medium', 'campaign', 'id', 'content'];
  const campaignValue = /^[a-z0-9][a-z0-9_.-]{0,63}$/i;
  const gaId = 'G-N2GXJ430ME';
  // An empty website pixel ID keeps Meta disabled for every consent choice.
  const pixelId = '';
  const actions = new Set([
    'book_open', 'book_borrow_open', 'book_filter', 'book_search', 'book_share', 'map_view', 'map_place',
    'map_route', 'map_filter', 'map_search', 'map_toggle', 'plant_model', 'plant_stage',
    'plant_mode', 'plant_controls', 'plant_model_ready', 'plant_download', 'event_tab', 'quiz_open', 'quiz_answer', 'quiz_complete',
    'quiz_line_open', 'wall_mode', 'game_action', 'talk_navigation',
  ]);
  let choice = readChoice();
  let gaStarted = false;
  let metaStarted = false;
  let gaPage = '';
  let metaPage = '';
  let previousPage = '';
  let activeSince = null;
  let lastTime = null;
  let depths = new Set();
  let privacyNotice;
  let preferences;
  let scrollQueued = false;

  function pathFor(pathname) {
    const path = pathname.replace(/^\/rinan-commons(?=\/|$)/, '').replace(/\/index\.html$/, '/');
    return path.endsWith('/') ? path : path + '/';
  }
  function allowed(path) {
    return publicPages.has(path) || story.test(path) || /^\/brand-guide\/lesson\/(?:0[1-9]|1[0-9]|2[0-4])\/$/.test(path);
  }
  function gaAllowed(path) {
    return allowed(path) || discovery.has(path) || landingOnly.has(path);
  }
  function privacySignal() {
    return navigator.globalPrivacyControl === true || ['1', 'yes'].includes(navigator.doNotTrack);
  }
  function readChoice() {
    if (privacySignal()) return { analytics: false, marketing: false };
    try {
      const value = JSON.parse(localStorage.getItem(key));
      if (value && typeof value.analytics === 'boolean' && typeof value.marketing === 'boolean') return value;
    } catch {}
    return null;
  }
  function notifyVendorTelemetry() {
    // Do not break site operation in constrained browsers or test environments.
    if (typeof Event === 'function' && typeof window.dispatchEvent === 'function')
      window.dispatchEvent(new Event('rinan:privacy-change'));
  }
  function saveChoice(value) {
    if (privacySignal()) value = { analytics: false, marketing: false };
    const revoke = (choice?.analytics && !value.analytics) || (choice?.marketing && !value.marketing);
    choice = value;
    try { localStorage.setItem(key, JSON.stringify(value)); } catch {}
    notifyVendorTelemetry();
    if (revoke) {
      if (!value.analytics) window['ga-disable-' + gaId] = true;
      if (metaStarted && !value.marketing) window.fbq('consent', 'revoke');
      location.reload();
      return;
    }
    page();
  }
  function load(src) {
    const script = document.createElement('script');
    script.async = true;
    script.src = src;
    script.referrerPolicy = 'no-referrer';
    document.head.append(script);
  }
  function beginGA() {
    if (gaStarted) return;
    gaStarted = true;
    window.dataLayer = window.dataLayer || [];
    window.gtag = window.gtag || function () { window.dataLayer.push(arguments); };
    window.gtag('consent', 'default', {
      analytics_storage: 'denied', ad_storage: 'denied',
      ad_user_data: 'denied', ad_personalization: 'denied',
    });
    window.gtag('consent', 'update', { analytics_storage: 'granted' });
    // Suppress the tag's bootstrap view as well as the config view. page() sends the only view.
    window.gtag('set', {
      send_page_view: false, allow_google_signals: false, allow_ad_personalization_signals: false,
      page_location: location.origin + gaPage, page_referrer: referrer(), page_title: gaPage,
    });
    window.gtag('js', new Date());
    window.gtag('config', gaId, {
      send_page_view: false, allow_google_signals: false, allow_ad_personalization_signals: false,
      page_location: location.origin + gaPage, page_referrer: referrer(), page_title: gaPage,
    });
    load('https://www.googletagmanager.com/gtag/js?id=' + gaId);
  }
  function referrer() {
    try {
      const url = new URL(document.referrer);
      if (!['http:', 'https:'].includes(url.protocol)) return '';
      return owner.includes(url.hostname) && gaAllowed(pathFor(url.pathname))
        ? url.origin + pathFor(url.pathname) : url.origin + '/';
    } catch { return ''; }
  }
  function attribution() {
    const query = new URLSearchParams(location.search);
    const out = {};
    for (const name of campaignKeys) {
      const value = query.get('utm_' + name);
      if (value && campaignValue.test(value) && !/\d{8}/.test(value)) out['campaign_' + name] = value;
    }
    if (out.campaign_campaign) {
      out.campaign_name = out.campaign_campaign;
      delete out.campaign_campaign;
    }
    return out;
  }
  function metaAllowed(path) {
    if (!allowed(path) || !pixelId || !choice?.marketing || path === '/library/' || location.hash) return false;
    for (const [name, value] of new URLSearchParams(location.search)) {
      const valid = name === 'fbclid'
        ? /^[a-z0-9_-]{10,200}$/i.test(value)
        : campaignKeys.some(key => name === 'utm_' + key) && campaignValue.test(value) && !/\d{8}/.test(value);
      if (!valid) return false;
    }
    if (!document.referrer) return true;
    try {
      const ref = new URL(document.referrer);
      return !ref.search && !ref.hash && (owner.includes(ref.hostname) ? allowed(pathFor(ref.pathname)) : ref.pathname === '/');
    } catch { return false; }
  }
  function beginMeta() {
    if (metaStarted) return;
    metaStarted = true;
    if (!window.fbq) {
      const queue = function () {
        if (queue.callMethod) queue.callMethod.apply(queue, arguments);
        else queue.queue.push(arguments);
      };
      queue.push = queue;
      queue.loaded = true;
      queue.version = '2.0';
      queue.queue = [];
      window.fbq = window._fbq = queue;
    }
    window.fbq('set', 'autoConfig', false, pixelId);
    window.fbq('consent', 'grant');
    window.fbq('init', pixelId);
    load('https://connect.facebook.net/en_US/fbevents.js');
  }
  // First-party collection is configured independently from GA and marketing consent.
  // Only the public endpoint is delivered here; database and dashboard credentials stay server-side.
  let firstPartyEndpoint = '';
  const firstPartyConsentKey = 'rinan-first-party-consent-v1';
  const firstPartySessionKey = 'rinan-first-party-session-v1';
  const sessionIdleMs = 30 * 60 * 1000;
  const sessionMaxMs = 24 * 60 * 60 * 1000;
  let ownVisit = null;
  let ownPage = '';
  let ownSince = null;
  let ownLoadRecorded = false;
  let ownQueue = [];
  let ownDelivery = null;
  let ownRetry = null;
  let ownGeneration = 0;
  let ownConfigState = 'idle';
  let ownEarly = [];
  const uuid = /^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i;

  function ownPermitted(path = pathFor(location.pathname)) {
    if (privacySignal() || !allowed(path) || path === '/library/') return false;
    try {
      const preference = localStorage.getItem(firstPartyConsentKey);
      if (preference === 'denied') return false;
      if (preference === 'granted') return true;
      // Preserve an existing refusal until the visitor explicitly changes that preference.
      return choice?.analytics !== false;
    } catch { return false; }
  }
  function ownAllowed(path = pathFor(location.pathname)) {
    return Boolean(firstPartyEndpoint) && ownPermitted(path);
  }
  function clearOwn() {
    ownSince = null;
    ownPage = '';
    ownVisit = null;
    ownQueue = [];
    ownEarly = [];
    ownGeneration++;
    if (ownRetry) clearTimeout(ownRetry);
    ownRetry = null;
    ownDelivery?.abort();
    ownDelivery = null;
    try { sessionStorage.removeItem(firstPartySessionKey); } catch {}
  }
  function visitExpired(visit, now = Date.now()) {
    return !visit || now < visit.lastActivity || now - visit.lastActivity >= sessionIdleMs
      || now - visit.started >= sessionMaxMs;
  }
  function readVisit() {
    try {
      const visit = JSON.parse(sessionStorage.getItem(firstPartySessionKey));
      if (visit && uuid.test(visit.id) && Number.isSafeInteger(visit.sequence) && visit.sequence >= 0
        && visit.sequence < 99999 && Number.isFinite(visit.started) && Number.isFinite(visit.lastActivity)
        && visit.started <= visit.lastActivity && !visitExpired(visit)) return visit;
    } catch {}
    return null;
  }
  function saveVisit() {
    try { sessionStorage.setItem(firstPartySessionKey, JSON.stringify(ownVisit)); } catch {}
  }
  function startVisit() {
    const now = Date.now();
    ownVisit = readVisit() || { id: crypto.randomUUID(), sequence: 0, started: now, lastActivity: now };
    ownVisit.lastActivity = now;
    saveVisit();
  }
  function viewport() { return innerWidth < 640 ? 'small' : innerWidth < 1024 ? 'medium' : 'large'; }
  function sourceCategory() {
    if (!document.referrer) return 'direct';
    try {
      const host = new URL(document.referrer).hostname;
      if (owner.includes(host)) return 'internal';
      if (/(^|\.)(google\.[a-z.]+|bing\.com|search\.yahoo\.com|duckduckgo\.com)$/.test(host)) return 'search';
      if (/(^|\.)(facebook\.com|instagram\.com|threads\.(net|com)|line\.me|t\.co)$/.test(host)) return 'social';
      return 'referral';
    } catch { return 'direct'; }
  }
  function ownFlush() {
    if (ownSince === null) return;
    const elapsed = Math.round(performance.now() - ownSince);
    ownSince = null;
    // Heartbeats never extend a visit. Stop measuring after 30 minutes without user activity.
    if (elapsed > 0 && ownAllowed(ownPage) && !visitExpired(ownVisit)) {
      firstPartySend('rinan_page_engagement', { rinan_active_ms: Math.min(elapsed, 30000) }, ownPage);
    }
  }
  function ownForeground() {
    if (ownSince === null && ownAllowed() && ownPage && !document.hidden && document.hasFocus()
      && !visitExpired(ownVisit)) ownSince = performance.now();
  }
  function ownNavigate(path) {
    if (!ownAllowed(path)) {
      if (!ownPermitted(path)) clearOwn();
      return;
    }
    const expired = visitExpired(ownVisit);
    if (ownPage !== path || expired) {
      ownFlush();
      if (expired) startVisit();
      ownVisit.lastActivity = Date.now();
      saveVisit();
      ownPage = path;
      depths = new Set();
      firstPartySend('page_view', { source: ownVisit.sequence ? 'internal' : sourceCategory() }, path);
      firstPartySend('rinan_device', { viewport: viewport() }, path);
    }
    ownForeground();
  }
  function ownActivity() {
    if (!ownAllowed()) return;
    if (visitExpired(ownVisit)) ownNavigate(pathFor(location.pathname));
    if (ownVisit) { ownVisit.lastActivity = Date.now(); saveVisit(); }
    ownForeground();
  }
  function requestFor(entry, signal) {
    return fetch(firstPartyEndpoint, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      credentials: 'omit', referrerPolicy: 'no-referrer', keepalive: true,
      body: entry.body, ...(signal ? { signal } : {}),
    });
  }
  function deliverOwn() {
    if (ownDelivery || ownRetry || !ownQueue.length || !ownAllowed()) return;
    const entry = ownQueue[0];
    if (Date.now() - entry.created > 90000) { ownQueue.shift(); deliverOwn(); return; }
    const generation = ownGeneration;
    const controller = new AbortController();
    ownDelivery = controller;
    const deadline = setTimeout(() => controller.abort(), 10000);
    entry.attempts++;
    let retry = false;
    let retryMs = 2000 * entry.attempts;
    Promise.resolve().then(() => requestFor(entry, controller.signal)).then(response => {
      retry = response.status === 408 || response.status === 429 || response.status >= 500;
      if (response.status === 429) retryMs = Math.min(60000, Math.max(2000, Number(response.headers?.get('Retry-After')) * 1000 || 10000));
    }).catch(() => { retry = true; }).finally(() => {
      clearTimeout(deadline);
      if (generation !== ownGeneration) return;
      ownDelivery = null;
      if (ownQueue[0] !== entry) return;
      if (!ownAllowed()) { clearOwn(); return; }
      if (retry && entry.attempts < 3) {
        ownRetry = setTimeout(() => { ownRetry = null; deliverOwn(); }, retryMs);
      } else { ownQueue.shift(); deliverOwn(); }
    });
  }
  function flushOwnDelivery() {
    if (!ownAllowed()) return;
    // Each request stays under 4 KiB. Reusing IDs makes an in-flight resend idempotent.
    const pending = ownQueue.splice(0, 12);
    ownGeneration++;
    ownDelivery = null;
    if (ownRetry) clearTimeout(ownRetry);
    ownRetry = null;
    for (const entry of pending) requestFor(entry).catch(() => {});
  }
  function publicSurface(value) {
    if (typeof value !== 'string' || value.length > 180 || !/^\/[a-z0-9_/-]*$/i.test(value)) return '';
    const path = pathFor(value);
    return allowed(path) && path !== '/library/' ? path : '';
  }
  function ownObservable() {
    return ownAllowed() || (ownConfigState === 'loading' && ownPermitted());
  }
  function queueOwn(event, properties, surface) {
    if (!ownAllowed(surface) || !ownAllowed() || visitExpired(ownVisit) || ownQueue.length >= 50) return;
    if (ownVisit.sequence >= 99999) { ownVisit = null; ownNavigate(surface); return; }
    properties.sequence = ++ownVisit.sequence;
    saveVisit();
    const payload = { id: crypto.randomUUID(), session: ownVisit.id, event, page: surface, properties };
    ownQueue.push({ body: JSON.stringify(payload), created: Date.now(), attempts: 0 });
    deliverOwn();
  }
  function firstPartySend(name, params, surface = pathFor(location.pathname)) {
    try {
      if (!ownPermitted(surface) || !ownPermitted()) return;
      const fixed = {
        page_view: 'page_view', rinan_page_engagement: 'engagement',
        rinan_control_click: 'button_click', rinan_control_change: 'control_change', rinan_scroll: 'scroll_depth',
        rinan_video: 'video_progress', rinan_navigation: 'navigation_click',
        rinan_download: 'download_click', rinan_outbound: 'outbound_click',
        rinan_section: 'section_view', rinan_heat: 'click_heat',
        rinan_performance: 'performance', rinan_device: 'device_class',
      };
      const action = name.startsWith('rinan_') ? name.slice(6) : '';
      const event = fixed[name] || (actions.has(action) ? 'feature_interaction' : '');
      if (!event) return;
      // Only safe primitive properties enter either the early buffer or the network queue.
      const properties = {};
      if (actions.has(action)) properties.action = action;
      if (typeof params.rinan_item === 'string' && /^[a-z0-9_-]{1,64}$/i.test(params.rinan_item)) properties.target = params.rinan_item;
      if ([25, 50, 75, 90].includes(params.rinan_depth)) properties.depth = params.rinan_depth;
      if (Number.isInteger(params.rinan_active_ms)) properties.duration_ms = Math.min(30000, Math.max(0, params.rinan_active_ms));
      for (const k of ['grid_x', 'grid_y']) if (Number.isInteger(params[k]) && params[k] >= 0 && params[k] < 10) properties[k] = params[k];
      if (['small', 'medium', 'large'].includes(params.viewport)) properties.viewport = params.viewport;
      if (['fast', 'moderate', 'slow'].includes(params.load_band)) properties.load_band = params.load_band;
      if (['direct', 'search', 'social', 'referral', 'internal'].includes(params.source)) properties.source = params.source;
      const sourceSurface = publicSurface(params.rinan_surface || (event === 'button_click' ? params.rinan_target : ''));
      if (sourceSurface) properties.surface = sourceSurface;
      const destination = event === 'navigation_click' ? publicSurface(params.rinan_target) : '';
      if (destination) properties.destination = destination;
      if (event === 'control_change') {
        if (!properties.target || !['select', 'checkbox', 'radio', 'range'].includes(params.control_type)) return;
        properties.control_type = params.control_type;
        if (['checkbox', 'radio'].includes(params.control_type) && typeof params.checked === 'boolean') properties.checked = params.checked;
        if (params.control_type === 'range' && Number.isInteger(params.position) && params.position >= 0 && params.position <= 10) properties.position = params.position;
      }
      if (!firstPartyEndpoint) {
        if (ownConfigState === 'loading' && ownEarly.length < 32 && surface === pathFor(location.pathname)) {
          ownEarly.push({ event, properties, page: surface, created: Date.now() });
        }
        return;
      }
      queueOwn(event, properties, surface);
    } catch { /* Analytics must never interrupt the website. */ }
  }
  function replayEarly() {
    const pending = ownEarly;
    ownEarly = [];
    const current = pathFor(location.pathname);
    if (!ownAllowed(current)) return;
    // The current page_view is queued first. Never replay interactions from a private or departed SPA page.
    for (const entry of pending) {
      if (entry.page === current && Date.now() >= entry.created && Date.now() - entry.created <= 30000) {
        queueOwn(entry.event, entry.properties, entry.page);
      }
    }
  }
  async function configureOwn() {
    if (!ownPermitted() || ownConfigState === 'loading') return;
    ownConfigState = 'loading';
    try {
      const configUrl = new URL('config.json', scriptUrl);
      if (configUrl.origin !== location.origin) return;
      const response = await fetch(configUrl.href, { credentials: 'omit', referrerPolicy: 'no-referrer', cache: 'no-cache' });
      if (!response.ok) return;
      const config = await response.json();
      if (config.enabled !== true || typeof config.endpoint !== 'string'
        || !/^https:\/\/rinan-first-party-analytics\.[a-z0-9-]+\.workers\.dev\/events$/.test(config.endpoint)) return;
      firstPartyEndpoint = config.endpoint;
      ownConfigState = 'ready';
      page();
      replayEarly();
      if (document.readyState === 'complete') recordLoad();
    } catch { /* A missing config leaves collection off without affecting navigation. */ }
    finally { if (ownConfigState !== 'ready') { ownConfigState = 'disabled'; ownEarly = []; } }
  }
  function send(name, params = {}) {
    if (name !== 'page_view' && name !== 'rinan_page_engagement' && !params.rinan_intent
      && !(name === 'rinan_navigation' && !allowed(params.rinan_target))) firstPartySend(name, params);
    if (!gaStarted || !choice?.analytics || privacySignal() || !gaPage || !gaAllowed(pathFor(location.pathname))) return;
    if (landingOnly.has(gaPage) && name !== 'page_view') return;
    const now = Date.now();
    window.gtag('event', name, {
      send_to: gaId, page_location: location.origin + gaPage,
      page_title: gaPage, page_referrer: previousPage ? location.origin + previousPage : referrer(),
      rinan_event_ms: now,
      ...(lastTime !== null && now - lastTime >= 0 && now - lastTime < 1800000
        ? { rinan_gap_ms: now - lastTime } : {}),
      ...params,
    });
    lastTime = now;
  }
  function flush() {
    if (activeSince === null) return;
    const active = Math.round(performance.now() - activeSince);
    activeSince = null;
    if (active > 0) send('rinan_page_engagement', { rinan_active_ms: active });
  }
  function foreground() {
    if (choice?.analytics && gaPage && !document.hidden && document.hasFocus() && activeSince === null) {
      activeSince = performance.now();
    }
  }
  function page() {
    const path = pathFor(location.pathname);
    ownNavigate(path);
    if (!gaAllowed(path)) {
      flush();
      gaPage = metaPage = previousPage = '';
      if (metaStarted) window.fbq('consent', 'revoke');
      if (gaStarted) window['ga-disable-' + gaId] = true;
      if (preferences) preferences.open = false;
      if (privacyNotice) privacyNotice.hidden = true;
      return;
    }
    if (!landingOnly.has(path)) installPreferences(path);
    if (gaId && choice?.analytics && !privacySignal() && gaPage !== path) {
      flush();
      previousPage = gaPage;
      lastTime = null;
      gaPage = path;
      depths = new Set();
      window['ga-disable-' + gaId] = false;
      beginGA();
      window.gtag('set', { page_location: location.origin + path, page_title: path,
        page_referrer: previousPage ? location.origin + previousPage : referrer() });
      send('page_view', previousPage ? {} : attribution());
      foreground();
    }
    if (metaPage !== path && metaAllowed(path)) {
      beginMeta();
      window.fbq('consent', 'grant');
      window.fbq('trackSingle', pixelId, 'PageView');
      metaPage = path;
    }
  }
  function track(action, id, surface) {
    if (!actions.has(action)) return;
    ownActivity();
    // Plant-specific composite IDs come from fixed model/action names, not user input.
    const safeId = typeof id === 'string' && action.startsWith('plant_')
      && /^[a-z0-9_-]+(?::[a-z0-9_-]+){1,2}$/i.test(id) ? id.replaceAll(':', '-') : id;
    const value = typeof safeId === 'string' && /^[a-z0-9_-]{1,64}$/i.test(safeId) ? safeId : undefined;
    const sourceSurface = publicSurface(surface);
    send('rinan_' + action, { ...(value ? { rinan_item: value } : {}), ...(sourceSurface ? { rinan_surface: sourceSurface } : {}) });
  }

  const controlSelector = [
    'a[href]', 'button', 'summary', 'input[type="button"]', 'input[type="submit"]',
    'input[type="reset"]', 'input[type="image"]', '[role="button"]', '[role="tab"]',
    '[role="menuitem"]', '[data-rinan-action]', '[data-rinan-control]',
  ].join(',');

  const protectedSelector = '.rinan-analytics-notice,.rinan-analytics-preferences,[data-rinan-private],form,[contenteditable],input[type="password"]';
  const changeSelector = 'select,input[type="checkbox"],input[type="radio"],input[type="range"]';
  const recentChanges = new WeakMap();

  function elementParent(node) {
    return node.parentElement || node.getRootNode?.()?.host || null;
  }
  function eventElements(event) {
    let path;
    try { path = event.composedPath?.(); } catch {}
    const elements = (Array.isArray(path) && path.length ? path : [event.target]).filter(node => node instanceof Element);
    // Include host ancestry for fallback events and check every boundary for private/form contexts.
    const seen = new Set(elements);
    for (let node = elements[0]; node && seen.size < 100; node = elementParent(node)) {
      if (!seen.has(node)) { elements.push(node); seen.add(node); }
    }
    return elements;
  }
  function protectedEvent(elements) {
    return elements.some(node => node.closest(protectedSelector) || node.form);
  }
  function eventControl(elements, selector) {
    for (const node of elements) {
      const match = node.closest(selector);
      if (match) return match;
    }
    return null;
  }
  function controlId(control) {
    const explicit = control.dataset.rinanControl;
    if (/^[a-z0-9_-]{1,64}$/i.test(explicit || '')) return explicit;
    const parts = [];
    for (let node = control; node && node !== document.body; node = elementParent(node)) {
      let index = 1;
      for (let sibling = node.previousElementSibling; sibling; sibling = sibling.previousElementSibling) {
        if (sibling.localName === node.localName) index++;
      }
      parts.unshift(node.localName + ':' + index);
      if (!node.parentElement && node.getRootNode?.()?.host) parts.unshift('shadow');
    }
    // Use structural identifiers without collecting text, hrefs, form values or DOM IDs.
    let hash = 2166136261;
    for (const char of parts.join('/')) hash = Math.imul(hash ^ char.charCodeAt(0), 16777619);
    return 'control_' + (hash >>> 0).toString(36);
  }

  // Only known IDs can become named GA events. Never derive a name from text, a URL or a free-form value.
  const intentEvents = new Map([
    ['home-hero-about','rinan_home_about'], ['home-hero-exhibition','rinan_home_exhibit'],
    ['home-hero-visit','rinan_home_hero_visit'], ['home-explore-visit','rinan_home_card_visit'],
    ['home-plan-visit','rinan_home_plan_visit'], ['home-activities','rinan_home_activities'],
    ['home-faq','rinan_home_faq'], ['home-guide','rinan_home_guide'],
    ['home-research','rinan_home_research'], ['home-rental','rinan_home_rental'],
    ['winter-next','rinan_winter_next'], ['winter-month','rinan_winter_calendar'],
    ['winter-ics','rinan_winter_ics'], ['winter-list','rinan_winter_list'],
    ['home-winter-list','rinan_winter_list'], ['winter-recap','rinan_winter_recap'],
    ['winter-archive','rinan_winter_archive'], ['winter-visit','rinan_winter_visit'],
    ['winter-instagram','rinan_winter_instagram'], ['winter-facebook','rinan_winter_facebook'],
    ['visit-directions','rinan_visit_map'], ['visit-train','rinan_visit_train'],
    ['guide-directions','rinan_guide_map'], ['guide-bike','rinan_guide_bike'],
    ['guide-bike-city','rinan_guide_bike_city'], ['research-geolab','rinan_research_geolab'],
    ['faq-next','rinan_faq_next'], ['rental-shelf','rinan_rental_shelf'],
    ['rental-library','rinan_rental_library'], ['rental-booking','rinan_rental_booking'],
    ['rental-calendar','rinan_rental_calendar'], ['rental-sop','rinan_rental_sop'],
  ]);
  for (const path of discovery) {
    const slug = path.split('/')[2];
    if (!slug) continue;
    if (!path.startsWith('/activities/')) continue;
    intentEvents.set('winter-art-' + slug, 'rinan_winter_detail');
    intentEvents.set('winter-detail-' + slug, 'rinan_winter_detail');
    intentEvents.set('winter-date-' + slug, 'rinan_winter_date');
    intentEvents.set('winter-row-' + slug, 'rinan_winter_open');
  }
  function recordIntent(control, surface) {
    if (!choice?.analytics || !gaStarted || gaPage !== surface || (surface !== '/' && surface !== '/visit/' && !discovery.has(surface))) return;
    const id = control?.dataset.rinanControl;
    const name = intentEvents.get(id);
    // The listener runs in capture, before <details> toggles or a row button becomes pressed.
    if (!name || (name === 'rinan_winter_open' && !(control.localName === 'summary' && !control.parentElement?.open)
      && !(control.localName === 'button' && control.getAttribute?.('aria-pressed') === 'false'))) return;
    send(name, { rinan_item: id, rinan_surface: surface, rinan_intent: 1 });
  }

  function clickedControl(event) {
    const elements = eventElements(event);
    if (protectedEvent(elements)) return;
    const control = eventControl(elements, controlSelector);
    const surface = pathFor(location.pathname);
    if (!control || !gaAllowed(surface)) return;
    return [controlId(control), surface];
  }

  function recordControl(id, surface) {
    if (!/^[a-z0-9_-]{1,64}$/i.test(id || '') || !gaAllowed(surface)) return;
    ownActivity();
    send('rinan_control_click', { rinan_item: id, rinan_target: surface });
    if (metaStarted && metaAllowed(pathFor(location.pathname)) && metaAllowed(surface)) {
      window.fbq('trackSingleCustom', pixelId, 'RinanControlClick', { control_id: id, surface });
    }
  }
  function recordControlChange(id, type, details = {}, surface = pathFor(location.pathname)) {
    const sourceSurface = publicSurface(surface);
    if (!/^[a-z0-9_-]{1,64}$/i.test(id || '') || !['select', 'checkbox', 'radio', 'range'].includes(type) || !sourceSurface) return;
    ownActivity();
    const params = { rinan_item: id, control_type: type, rinan_surface: sourceSurface };
    if (['checkbox', 'radio'].includes(type) && typeof details.checked === 'boolean') params.checked = details.checked;
    if (type === 'range' && Number.isInteger(details.position) && details.position >= 0 && details.position <= 10) params.position = details.position;
    send('rinan_control_change', params);
  }
  function changedControl(event, source = 'change') {
    const elements = eventElements(event);
    if (protectedEvent(elements)) return;
    const control = eventControl(elements, changeSelector);
    const surface = publicSurface(pathFor(location.pathname));
    if (!control || !surface) return;
    // Native change may be non-composed inside Shadow DOM. Its composed input is the fallback.
    if (source === 'input' && !control.getRootNode?.()?.host) return;
    const type = control.localName === 'select' ? 'select' : control.type;
    if (!['select', 'checkbox', 'radio', 'range'].includes(type)) return;
    const details = {};
    if (['checkbox', 'radio'].includes(type)) details.checked = control.checked === true;
    if (type === 'range') {
      const min = control.min === '' ? 0 : Number(control.min);
      const max = control.max === '' ? 100 : Number(control.max);
      if (Number.isFinite(min) && Number.isFinite(max) && max > min && Number.isFinite(control.valueAsNumber)) {
        details.position = Math.min(10, Math.max(0, Math.floor((control.valueAsNumber - min) / (max - min) * 10)));
      }
    }
    const prior = recentChanges.get(control), now = Date.now();
    const signature = type + ':' + (details.checked ?? details.position ?? '');
    if (prior && now >= prior.at && now - prior.at < 250
      && ((source === 'change' && prior.source === 'input') || (source === 'input' && type === 'range' && signature === prior.signature))) return;
    recentChanges.set(control, { source, at: now, signature });
    return [controlId(control), type, details, surface];
  }
  function listenForChanges(record) {
    document.addEventListener('change', event => { const change = changedControl(event); if (change) record(...change); }, true);
    document.addEventListener('input', event => { const change = changedControl(event, 'input'); if (change) record(...change); }, true);
  }

  if (embeddedMap) {
    // The same-origin map reports user actions through its host page's consent.
    if (pathFor(location.pathname) === '/maps/') {
      window.RinanAnalytics = Object.freeze({
        track(action, id) {
          if (!action.startsWith('map_')) return;
          try { if (parent.location.origin === location.origin) parent.RinanAnalytics?.track(action, id, '/maps/'); } catch {}
        },
      });
      document.addEventListener('click', event => {
        const control = clickedControl(event);
        if (!control) return;
        try {
          if (parent.location.origin === location.origin) parent.RinanAnalytics?.recordControl(...control);
        } catch {}
      }, true);
      listenForChanges((...change) => {
        try { if (parent.location.origin === location.origin) parent.RinanAnalytics?.recordControlChange(...change); } catch {}
      });
    }
    return;
  }

  function installPreferences(path) {
    if (!document.body) return;
    if (!privacyNotice) {
      const css = document.createElement('link');
      css.rel = 'stylesheet';
      css.href = new URL('preferences.css', scriptUrl);
      document.head.append(css);

      privacyNotice = document.createElement('aside');
      privacyNotice.className = 'rinan-analytics-notice';
      privacyNotice.setAttribute('aria-label', '網站量測與隱私');
      const text = document.createElement('p');
      text.textContent = '網站量測與隱私｜經你同意，稻站可使用 Google Analytics 了解網站使用情況，或使用 Meta Pixel 衡量推廣成效。稻站自主網站分析於公開頁面記錄操作、載入速度與短期瀏覽路徑；原始紀錄保存 90 天，可於隱私設定停用。 除自有事件系統外，在允許量測的公開頁面亦可透過 Vercel Web Analytics（匿名瀏覽）與 Speed Insights（效能指標）分析；不記錄私人表單內容。既有拒絕及瀏覽器隱私訊號仍有效。';
      const link = document.createElement('a');
      link.href = new URL('../copyright/#website-privacy', scriptUrl);
      link.textContent = '隱私設定';
      text.append(' ', link);
      privacyNotice.append(text);
    }

    // The fullscreen experiences have a start card and a menu in place of a page footer.
    const panel = path === '/rinan-game/' ? document.querySelector('#start .box')
      : path === '/rinan-talk/' ? document.querySelector('#menu .in') : null;
    const container = panel || document.body;
    privacyNotice.classList.toggle('rinan-analytics-notice-compact', Boolean(panel));
    if (privacyNotice.parentElement !== container) container.append(privacyNotice);
    privacyNotice.hidden = false;

    // This mount is marked by React's effect after hydration. Inserting the
    // legacy preferences into the SSR section earlier could cause a mismatch.
    const section = path === '/copyright/' ? document.querySelector('#website-privacy-controls[data-rinan-hydrated=true]') : null;
    if (!section) return;
    if (!preferences) preferences = createPreferences();
    if (preferences.parentElement !== section) section.append(preferences);
  }

  function createPreferences() {
    const settings = document.createElement('details');
    settings.className = 'rinan-analytics-preferences';
    settings.innerHTML = '<summary>變更量測偏好</summary><form><label><input type="checkbox" name="analytics"> 網站分析（Google Analytics）</label><label><input type="checkbox" name="marketing"> 行銷衡量（Meta Pixel）</label><div><button type="button" data-action="reject">全部拒絕</button><button type="submit">儲存選擇</button><button type="button" data-action="accept">全部同意</button></div><p role="status"></p></form>';
    const form = settings.querySelector('form');
    function sync() {
      form.elements.analytics.checked = choice?.analytics === true;
      form.elements.marketing.checked = choice?.marketing === true;
    }
    const ownLabel = document.createElement('label');
    const ownInput = document.createElement('input');
    ownInput.type = 'checkbox';
    ownInput.name = 'firstParty';
    ownLabel.append(ownInput, document.createTextNode(' 稻站自主與 Vercel 匿名網站分析、效能量測（可停用）'));
    form.insertBefore(ownLabel, form.querySelector('div'));
    function syncOwn() {
      try { const pref=localStorage.getItem(firstPartyConsentKey); ownInput.checked = !privacySignal() && (pref==='granted' || (pref!=='denied' && choice?.analytics!==false)); } catch { ownInput.checked = false; }
    }
    function saveOwn(value) {
      try {
        localStorage.setItem(firstPartyConsentKey, value && !privacySignal() ? 'granted' : 'denied');
      } catch {}
      notifyVendorTelemetry();
      if (!value || privacySignal()) clearOwn();
      else if (!firstPartyEndpoint) configureOwn();
    }
    settings.addEventListener('toggle', () => { if (settings.open) { sync(); syncOwn(); } });
    const accept = form.querySelector('[data-action="accept"]');
    const status = form.querySelector('[role="status"]');
    function persist(value) {
      saveChoice(value);
      status.textContent = '已儲存你的量測偏好。';
    }
    form.addEventListener('submit', event => {
      event.preventDefault();
      saveOwn(ownInput.checked);
      persist({ analytics: form.elements.analytics.checked, marketing: form.elements.marketing.checked });
    });
    form.querySelector('[data-action="reject"]').addEventListener('click', () => { saveOwn(false); persist({ analytics: false, marketing: false }); });
    accept.addEventListener('click', () => { saveOwn(true); persist({ analytics: true, marketing: true }); });
    if (privacySignal()) {
      ownInput.disabled = true;
      form.elements.analytics.disabled = form.elements.marketing.disabled = true;
      accept.hidden = true;
      status.textContent = '已依瀏覽器的隱私訊號停用網站分析及行銷衡量。';
    }
    sync();
    syncOwn();
    return settings;
  }

  // Static public landing pages have no app-level consent controls. Use the existing
  // opt-in only, skip deep links and never register click, change or form listeners.
  if (landingOnly.has(pathFor(location.pathname))) {
    if (location.search || location.hash || !choice?.analytics || privacySignal()) return;
    page();
    const revokeIfNeeded = () => {
      if (!readChoice()?.analytics) window['ga-disable-' + gaId] = true;
    };
    addEventListener('storage', revokeIfNeeded);
    addEventListener('pageshow', revokeIfNeeded);
    return;
  }
  window.RinanAnalytics = Object.freeze({ track, page, recordControl, recordControlChange });
  listenForChanges(recordControlChange);
  function handleVisibility() { if (document.hidden) flush(); else foreground(); }
  addEventListener('rinan:page', page);
  addEventListener('pagehide', () => { flush(); ownFlush(); flushOwnDelivery(); });
  addEventListener('pageshow', event => { if (event.persisted) { choice = readChoice(); ownPage = ''; page(); foreground(); deliverOwn(); } });
  addEventListener('storage', event => {
    if (event.key === firstPartyConsentKey || event.key === null) { if (!ownPermitted()) clearOwn(); page(); return; }
    if (event.key !== key) return;
    const next = readChoice();
    const revoked = (choice?.analytics && !next?.analytics) || (choice?.marketing && !next?.marketing);
    choice = next;
    if (!ownPermitted()) clearOwn();
    if (revoked) {
      if (!next?.analytics) window['ga-disable-' + gaId] = true;
      if (metaStarted && !next?.marketing) window.fbq('consent', 'revoke');
      location.reload();
    } else { page(); }
  });
  addEventListener('focus', () => { foreground(); ownActivity(); ownForeground(); });
  addEventListener('blur', () => { flush(); ownFlush(); });
  document.addEventListener('visibilitychange', () => { handleVisibility(); if(document.hidden) ownFlush(); else ownForeground(); });
  setInterval(() => { flush(); foreground(); ownFlush(); ownForeground(); }, 30000);
  for (const type of ['pointerdown', 'keydown']) document.addEventListener(type, event => { if (event.isTrusted) ownActivity(); }, { passive: true });

  addEventListener('scroll', event => {
    if (event?.isTrusted) ownActivity();
    if (scrollQueued || (!choice?.analytics && !ownObservable()) || document.hidden) return;
    scrollQueued = true;
    requestAnimationFrame(() => {
      scrollQueued = false;
      const height = document.documentElement.scrollHeight;
      if (height <= innerHeight + 120 || scrollY <= 0) return;
      const depth = (scrollY + innerHeight) * 100 / height;
      for (const step of [25, 50, 75, 90]) {
        if (depth >= step && !depths.has(step)) {
          depths.add(step);
          send('rinan_scroll', { rinan_depth: step });
        }
      }
    });
  }, { passive: true });

  const videoProgress = new WeakMap();
  document.addEventListener('play', event => {
    if ((choice?.analytics || ownObservable()) && event.target instanceof HTMLVideoElement && !event.target.closest('[data-rinan-private]') && !videoProgress.has(event.target)) {
      videoProgress.set(event.target, new Set());
      send('rinan_video', { rinan_item: 'start' });
    }
  }, true);
  document.addEventListener('timeupdate', event => {
    const video = event.target;
    if ((!choice?.analytics && !ownObservable()) || !(video instanceof HTMLVideoElement) || video.closest('[data-rinan-private]') || !Number.isFinite(video.duration) || !video.duration) return;
    const seen = videoProgress.get(video);
    if (!seen) return;
    for (const step of [25, 50, 75]) {
      if (!seen.has(step) && video.currentTime / video.duration >= step / 100) {
        seen.add(step);
        send('rinan_video', { rinan_item: 'progress', rinan_depth: step });
      }
    }
  }, true);
  document.addEventListener('ended', event => {
    if ((choice?.analytics || ownObservable()) && event.target instanceof HTMLVideoElement && !event.target.closest('[data-rinan-private]')) {
      send('rinan_video', { rinan_item: 'complete' });
      videoProgress.delete(event.target);
    }
  }, true);
  document.addEventListener('click', event => {
    const elements = eventElements(event);
    if (protectedEvent(elements)) return;
    const control = clickedControl(event);
    if (control) {
      recordControl(...control);
      recordIntent(eventControl(elements, controlSelector), control[1]);
    }
    const mark = eventControl(elements, '[data-rinan-action]');
    if (mark) track(mark.dataset.rinanAction, mark.dataset.rinanItem);
    const anchor = eventControl(elements, 'a[href]');
    if (!anchor) return;
    let url;
    try { url = new URL(anchor.href); } catch { return; }
    const path = pathFor(url.pathname);
    // Measure intent before leaving a public page. The booking application itself stays excluded.
    if (url.origin === location.origin && path === '/booking/' && !url.search
      && (url.hash === '' || url.hash === '#calendar') && gaPage && gaPage !== '/library/') {
      send('rinan_booking_entry', { rinan_intent: 1 });
    }
    if (anchor.hasAttribute('download') || /\.(pdf|glb|gltf|zip)$/i.test(url.pathname)) {
      send('rinan_download', { rinan_item: url.pathname.split('.').at(-1)?.toLowerCase().match(/^[a-z0-9]{1,8}$/)?.[0] || 'file' });
    } else if (owner.includes(url.hostname)) {
      const destination = gaAllowed(path) && path !== '/library/' ? path : '';
      if (destination && destination !== pathFor(location.pathname)) send('rinan_navigation', { rinan_target: destination });
      else if (path === pathFor(location.pathname) && /^#(?:reward|rules|events|places|top|quiz)$/.test(url.hash)) {
        send('rinan_section', { rinan_item: url.hash.slice(1) });
      }
    } else {
      const h = url.hostname;
      const channel = h === 'liff.line.me' || h === 'line.me' || h === 'lin.ee'
        ? (url.pathname === '/2011673526-qXbEyZzn' ? 'plant_liff' : 'line')
        : ['my-app-eight-kappa-72.vercel.app','rinancommons.com'].includes(h) ? 'plant_wall'
          : ['maps.google.com', 'maps.app.goo.gl', 'www.google.com'].includes(h) ? 'map_navigation'
            : h === 'forms.gle' || h === 'docs.google.com' ? 'form'
              : ['www.facebook.com', 'www.instagram.com', 'www.threads.com'].includes(h) ? 'social'
                : ['https:', 'http:'].includes(url.protocol) ? 'other' : '';
      if (channel) send('rinan_outbound', { rinan_item: channel });
      const marketingEvent = { plant_liff: 'RinanPlantEntry', map_navigation: 'RinanVisitDirections' }[channel];
      if (marketingEvent && metaStarted && metaAllowed(pathFor(location.pathname))) {
        window.fbq('trackSingleCustom', pixelId, marketingEvent);
      }
    }
  }, true);
  // Coarse viewport grid, only on existing public controls; never capture text or form inputs.
  document.addEventListener('click', event => {
    if (!ownObservable() || !event.isTrusted || event.detail===0 || !clickedControl(event)) return;
    const elements = eventElements(event);
    if (protectedEvent(elements) || eventControl(elements, 'input,textarea,select')) return;
    if (innerWidth<=0 || innerHeight<=0) return;
    const x=Math.min(9,Math.max(0,Math.floor(event.clientX/innerWidth*10)));
    const y=Math.min(9,Math.max(0,Math.floor(event.clientY/innerHeight*10)));
    firstPartySend('rinan_heat',{grid_x:x,grid_y:y,viewport:innerWidth<640?'small':innerWidth<1024?'medium':'large'});
  },true);
  function recordLoad() {
    if (!ownAllowed() || ownLoadRecorded) return;
    const nav=performance.getEntriesByType('navigation')[0];
    if (!nav || !Number.isFinite(nav.duration) || nav.duration<=0) return;
    ownLoadRecorded = true;
    firstPartySend('rinan_performance',{load_band:nav.duration<1500?'fast':nav.duration<4000?'moderate':'slow'});
  }
  if(document.readyState==='complete') setTimeout(recordLoad,0);
  else addEventListener('load',()=>setTimeout(recordLoad,0),{once:true});
  page();
  configureOwn();
})();

