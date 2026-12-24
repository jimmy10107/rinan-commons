# Public site search / answer visibility (2026-12-24)

Production scope: www.rinancommons.com only. The apex is the independent plant experience; no DNS, host aliases, backend, authentication, LINE LIFF, QR, analytics, bookings or member data modifications.

Baseline production: 76a02d01f4b72a9a5e1ccfe1ecf84714fb0c73ed; Vercel rollback deployment dpl_BwwXj3fifED59NPdSj9z7VwHPAYj.

Public facts source: public /about, /visit, /rental, /booking/sop; content/seed.sql current published site setting; library reader public terms. Fixed hours Mon/Wed 14–22, otherwise by appointment. The Railway station has a separate address. Prices not published as a fixed tariff: individual booking replies. Do not invent phone numbers, prices, availability, metrics or completion of past events. Website public catalog remains indexable; private borrowing routes retain noindex. /walk/2026 duplicates /motion2026; /maps is the content embedded by /explore. Their previous URLs remain accessible. Canonicals use the production URL after redirect.

Verification: npm run build:pages; npm run test:pages (includes SEO test). Preview/production verify HTTP, canonical, metadata, schema, visible answers, links, mobile/desktop; inspect separately apex. Roll back through Vercel's verified previous deployment or revert the SEO commit on main. Avoid forcing the branch backwards.

Scores are internal evidence assessments; the original five weighted category mappings/full scoring rubric weren't supplied. No promise of Google indexing, rich results, LLM citation or recommendation probabilities. Search Console and search visibility are separate, delayed observations.
