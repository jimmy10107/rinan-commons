# Rinan First-party Analytics v1
Standalone opt-in SDK and Cloudflare Worker/D1 collector. Not enabled on any production page by this branch alone.

## Deploy
Create a separate D1 database, execute schema.sql, configure wrangler.toml database_id and exact ALLOWED_ORIGINS. Deploy Worker under a dedicated HTTPS endpoint; configure Cloudflare edge rate limiting before public exposure. Origin checks are not authentication and fabricated events remain possible. Do not reuse production library DB. Set CORS origins only for verified live sites.

## Integrate
<script src="/analytics-v1/rinan-tracker.js" data-endpoint="https://YOUR-WORKER/events" defer></script>
Call RinanAnalytics.setConsent(true) only after existing analytics consent is affirmative; call false immediately upon withdrawal. Do not enable on admin, authentication, or personal-record pages. Use data-track="button_click" data-track-target="visit_map" or data-track="layer_toggle" data-track-layer="irrigation". Use explicit track('borrow_success') only after verified service success; client reports are not authoritative transaction records. For SPA route changes call pageView(). Use static non-personal route paths only; dynamic routes require an explicit route mapping before production. Do not submit form values, search text, names, email, raw URLs, or LINE IDs. No persistent visitor identifiers; session is per document lifetime, not unique people or cross-domain journeys. Scroll events are approximate; engagement measures visible time, not attention. Network loss is possible. Raw retention 90 days; schedule daily cleanup. Export aggregate counts separately if needed.
## Dashboard
Query daily_events by Taipei date; label counts as events and page-scoped sessions, not GA4 users. Integrate via private server-side read access only; never expose D1 credentials in browser. BigQuery export and existing dashboard integration pending access.
## Acceptance
Before production verify opt-out sends zero requests, consent withdrawal stops events, allowed and denied origins, malformed payloads, duplicate IDs, rate limiting, route privacy, reload/back-forward behavior, mobile browsers, real D1 write/read, dashboard reconciliation and rollback. No live test has been run.