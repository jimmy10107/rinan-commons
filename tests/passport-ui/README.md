# Reading passport browser regression

Run the real `ReadingPassport` component, its CSS, and the lazy Three.js scene in React StrictMode. A temporary esbuild bundle, loopback HTTP server, and Playwright browser all run within one Node process. It does not require a Next dev server or touch `.next`.

```sh
node tests/browser-reading-passport.mjs
```

The runtime needs `esbuild` and Playwright with a Chromium browser. These optional QA dependencies do not change the application's package or lock file. When using a shared runtime, configure module names or absolute module paths:

```sh
PLAYWRIGHT_MODULE=/path/to/playwright/index.mjs \
SPARTICUZ_MODULE=/path/to/@sparticuz/chromium/build/index.js \
PASSPORT_QA_OUTPUT=/path/to/qa-results \
node tests/browser-reading-passport.mjs
```

`CHROMIUM_PATH` can supply a browser executable instead of Sparticuz. `ESBUILD_MODULE` can supply an external esbuild module. If no output directory is set, the runner creates one in the OS temporary directory and prints its location. Screenshots and `results.json` remain there; the temporary bundle and server are always cleaned up.

For a targeted check or fixture-only build:

```sh
node tests/browser-reading-passport.mjs --filter=modal-keyboard-and-backdrop
node tests/browser-reading-passport.mjs --build-only
```

## Nine default cases

1. Real WebGL at 320px: layout, 44px controls, Escape/focus return, idle RAF and GPU cleanup.
2. The same real WebGL checks at 390px.
3. The same real WebGL checks at 1440px.
4. Saved success: no optimistic collected stamp, disabled pending action, background refresh preserves the chosen design and focus, only the stamp adapter is invoked.
5. The complete in-memory preview ritual, including practice wording and collection.
6. WebGL-unavailable fallback, failed write, GET verification, then explicit retry.
7. Reduced motion and a simulated committed write whose response times out; GET reconciliation succeeds without a second POST.
8. Native modal in StrictMode: Tab/Shift+Tab stay inside, backdrop closes, and focus returns.
9. An initial loan opens the ritual once without sending a write; later refresh does not reopen it.

The adapters in `harness.tsx` use only synthetic records. They support successful, delayed, failed, and committed-but-timed-out responses, with idempotent stamp storage in page memory. The suite blocks and records every non-loopback request. It never sends email, contacts LINE, or calls a real lending API. Any unexpected page error, external request, or failed case makes the process exit unsuccessfully.

This is a component/WebGL regression suite. Full Next rendering and transport integration are covered separately by `tests/browser-library-integration.mjs`.
