# Reading artwork browser regression

The current suite runs the real `ReadingPassport`, `PaperTitleRitual`, botanical artwork and printmaking workbench under React StrictMode. A temporary esbuild bundle, loopback server and Chromium browser run within one Node process. It does not need a Next dev server or write `.next`.

```sh
node tests/browser-botanical-studio.mjs
```

The former `node tests/browser-reading-passport.mjs` command is a compatibility entrypoint to the same suite. It maps `PASSPORT_QA_OUTPUT` to `BOTANICAL_QA_OUTPUT` when the latter is not set. The former harness in this directory is retained as a historical fixture; the active fixture is `tests/botanical-ui/harness.tsx`.

The runtime needs esbuild and Playwright with Chromium. Optional QA dependencies do not change the application's package or lock file:

```sh
PLAYWRIGHT_MODULE=/path/to/playwright/index.mjs \
SPARTICUZ_MODULE=/path/to/@sparticuz/chromium/build/index.js \
BOTANICAL_QA_OUTPUT=/path/to/qa-results \
node tests/browser-botanical-studio.mjs
```

`CHROMIUM_PATH` can supply Chromium instead of Sparticuz. `ESBUILD_MODULE` can supply an external esbuild module. Otherwise, screenshots and `results.json` are saved to a newly created OS temporary directory. The temporary bundle and server are cleaned up.

For a targeted check or fixture-only build:

```sh
node tests/browser-botanical-studio.mjs --filter=borrow-return-same-paper-one-artwork
node tests/browser-reading-passport.mjs --build-only
```

## Current coverage

The 28 cases cover:

- 1,296 visibly distinct botanical recipes and 7,776 visibly distinct paper-and-art combinations, including deterministic restoration.
- Borrowing: six paper choices, the actual book title and date, one press and one authenticated save.
- Return eligibility only after staff receipt; the exact same paper and title imprint survive all four botanical colour passes.
- Three local colour passes followed by one final save, server-confirmed success and one completed artwork card per loan.
- Read-only original title impressions, legacy artwork, late title-first completion and direct handoff to return colouring.
- Concurrent existing choices, duplicate taps, failed saves, lost responses, reconciliation, retries without reprinting, cancellation before writes and same-page draft restoration.
- 320/390/1440px layouts, 200% text at 320/390px, short screens, 44px touch targets, keyboard focus and reduced motion.

All records are synthetic. The suite blocks and records non-loopback requests; page errors, external requests and failed cases produce a nonzero exit. It never sends email, contacts LINE or writes to production.

The full borrowing, staff receipt, shared inventory refresh and continuous artwork flow are covered separately by `tests/browser-library-integration.mjs`, using the isolated Next review adapter. See `docs/library-continuous-reading-art-2026-12-10.md` for the current product and persistence contract.
