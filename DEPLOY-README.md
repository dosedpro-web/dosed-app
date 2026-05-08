# Germany Programmatic SEO — Deploy Instructions

This zip overlays into `~/Desktop/dosed-app/` and adds:

- 13 country/compound pages → `/legality/germany/{compound}.html`
- 13 OG share images → `/legality/og/germany__{compound}.png`
- 1 cluster index page → `/legality/index.html` (with status-color legend)
- 1 sitemap fragment → `/legality/sitemap-fragment.xml` (merge into your main sitemap.xml manually OR run the script below)

## Deploy command (paste in Terminal)

```
unzip -o ~/Downloads/dosed-progseo-germany.zip -d ~/Desktop/dosed-app && \
cd ~/Desktop/dosed-app && \
git add -A && \
git commit -m "Phase 1: Germany legality cluster (13 pages + index + OG images + sitemap)" && \
git push
```

## Sitemap merge (one-time, after first deploy)

Open `~/Desktop/dosed-app/sitemap.xml` and paste the contents of `legality/sitemap-fragment.xml` before the closing `</urlset>` tag. Future country batches will append more entries to the same fragment file.

## What ships live to dosed.pro

All 14 URLs at priority 0.85 / 0.9 in sitemap:

- https://dosed.pro/legality/
- https://dosed.pro/legality/germany/bpc-157.html
- https://dosed.pro/legality/germany/tb-500.html
- https://dosed.pro/legality/germany/modafinil.html
- https://dosed.pro/legality/germany/armodafinil.html
- https://dosed.pro/legality/germany/nmn.html
- https://dosed.pro/legality/germany/nr.html
- https://dosed.pro/legality/germany/tirzepatide.html
- https://dosed.pro/legality/germany/semaglutide.html
- https://dosed.pro/legality/germany/methylene-blue.html
- https://dosed.pro/legality/germany/tongkat-ali.html
- https://dosed.pro/legality/germany/cardarine.html
- https://dosed.pro/legality/germany/sr-9009.html
- https://dosed.pro/legality/germany/mk-677.html

## After deploy

1. Verify index renders at https://dosed.pro/legality/
2. Spot-check 3 cells in browser
3. Submit each URL to Google Search Console URL Inspection → Request Indexing
4. Re-submit sitemap.xml in GSC
5. Add navigation link to /legality/ in main site header (header already has the link in the legality page template; verify main site index.html exposes it)
