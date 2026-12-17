# pdiguru.in

Static site for PDIGURU. Hostinger serves the repo root; the source lives in `src/`.

## Build

```
node scripts/build.mjs
```

No npm packages needed (Node 18+). The build writes every page into the repo root, plus `sitemap.xml`, `robots.txt`, `.htaccess` (redirects from the old WordPress URLs), `sw.js` (offline checklist) and `404.html`. It stops with an error on a dead internal link, a missing anchor, an unknown page key or a page without exactly one H1. It warns when a title or meta description is too long or short. Commit the source **and** the built files, then push to `main`; Hostinger auto-deploys.

## Where things are

| What | File |
|---|---|
| Site name, nav, analytics token, verification, ads switch | `src/site.json` |
| Guides | `src/content/guides/*.md` |
| Brand pages | `src/content/brands/*.md` |
| Tool pages (text around the tools) | `src/content/tools/*.md` |
| Home, About, Contact, Privacy, Disclaimer, Guides index, Brands hub | `src/content/pages/*.md` |
| Checklist items | `src/data/checklist.json` |
| VIN date rules per brand | `src/data/vin.json` |
| Old-URL redirects | `src/data/redirects.json` |
| Styles and scripts | `src/assets/css/site.css`, `src/assets/js/site.js` |

## Writing a guide

Front matter: `key`, `path` (with trailing slash), `title`, `seoTitle` (60 characters or fewer), `description` (110–160), `date`, `updated`, `read`, `order`, `related:` (list of keys), `sources:` (list of `Title | URL`), optional `hold: true` to keep it unpublished.

Body: `##` and `###` headings, lists, tables, `> ` callouts (`> **Safety:**` turns red). Link to a page by key: `[text](page:checklist)`. A `## Frequently asked questions` section with `###` questions becomes FAQ structured data automatically.

Shortcodes on their own line: `[[cta checklist]]`, `[[cta date-check]]`, `[[cta ev]]`, `[[cta complaints]]`, `[[list guide]]`, `[[list brand]]`, `[[list tool]]`, `[[year-table]]`, `[[month-table]]`, `[[month-table tata]]`, `[[vin-brands]]`, `[[brand-vin maruti]]`, `[[ad name]]`.

## Before go-live

1. `src/site.json`: add `cloudflareToken` (Cloudflare Web Analytics) and `googleVerification` if Search Console was verified with a meta tag.
2. Make sure the contact@pdiguru.in mailbox exists.
3. Ads: set `adsenseClient` and `adsEnabled: true` only after updating the privacy policy.

## Images and logo

`python3 scripts/make-images.py` (needs `pip install cairosvg pillow`) redraws the logo set in `src/brand/`, the favicons, the social image and the 1200×630 hero image for each page listed in `HEROES`. Add a new guide's key, title, label and icon to `HEROES`, run it, then run the build: a guide or brand page shows `src/assets/hero/<key>.webp` under its title and uses it as the share image automatically.

## Printable PDFs and diagrams

`python3 scripts/make-pdfs.py` (needs `pip install reportlab`) rebuilds the blank printable checklists in `src/downloads/` from `src/data/checklist.json` and `checklist-bike.json`. Run it whenever checklist items change; the build copies them to `/downloads/`.

Diagrams live in `scripts/diagrams.mjs` (`vin-car`, `damage-car`, `vin-bike`). Use `[[diagram vin-car]]` in Markdown, or `[[diagram vin-car 2,3]]` to highlight some numbers. A checklist section can show one with `"diagram": "damage-car"` in its JSON.

The PDI report page (`/pdi-report/`) reads the ticks saved by the car, EV or bike checklist on the same phone and makes the PDF in the browser with jsPDF (`src/assets/js/vendor/`, loaded only when the button is pressed).
