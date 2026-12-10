# Layered reading-passport browser regression

Run the real `ReadingPassport`, its original four-colour SVG artwork, and the printmaking workbench in React StrictMode. A temporary esbuild bundle, loopback HTTP server, and Playwright browser all run within one Node process. The suite does not require a Next dev server or touch `.next`.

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

## Fourteen default cases

1–3. Workbench at 320, 390, and 1440 pixels: blank paper, two genuinely separate visible ink layers, no horizontal overflow, 44px controls, no write from intermediate passes, Escape and focus return, clean animation lifecycle. Mobile checks also verify that all four ink choices and the main action are unobstructed at 900px height and at 390×844; at 390×667 each control must become unobstructed by natural vertical scrolling.

4. Four passes before one authenticated save: no POST for the first three colours; a slow final response cannot show saved success, duplicate clicks cannot send another POST, and background refresh preserves the design and in-progress layers.

5. The same four-pass ritual using the in-memory preview, including the practice wording and full-colour collection thumbnail.

6. A failed save keeps all four printed layers. Read verification does not send a POST; an explicit retry saves without making the reader print again. The experience works even when WebGL is unavailable.

7. Reduced motion plus a committed save whose response times out: GET reconciliation recovers the persisted print without a second POST.

8. Another browser saved a different design first: the UI honours the persisted server design instead of overwriting it with the current attempt.

9. Native modal under StrictMode: Tab/Shift+Tab remain inside, Enter prints a colour, backdrop dismissal restores focus.

10. An initial loan opens the ritual once without a write; refresh does not reopen it after dismissal.

11. Closing while the final print animation is running, before persistence begins, neither saves later nor leaves an animation loop running.

12. A reader can choose the four colours in another order; the actual paper contains exactly the chosen layers and saves once when all four are present.

13. Choosing a new design after printing requires the explicit restart action, which clears the previous layers without a write.

14. An existing collected edition opens enlarged and read-only, works at 320px, and restores focus when closed.

The adapters in `harness.tsx` use synthetic records only. They support successful, delayed, failed, committed-but-timed-out, and concurrent-existing responses, with idempotent stamp storage in page memory. The suite blocks and records every non-loopback request. It never sends email, contacts LINE, or calls a real lending API. Unexpected page errors, external requests, or failed cases cause a nonzero exit.

The actual borrowing, staff receipt, catalogue refresh, and both four-pass stamp kinds are covered separately by `tests/browser-library-integration.mjs`, using the isolated Next review adapter.
