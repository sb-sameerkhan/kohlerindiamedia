# Kohler India media dashboards: standing instructions

## Region / audience / category mapper (always use this)
`mapper/Mapper_Tarun.xlsx` is the source of truth (Tarun, 10 Dec 2026). Columns: Ad set name | Region | Audience | Category.

- The LeadGen dashboard's `MAPPER` constant (in `leadgen/index.html` and `live-snapshots/leadgen.html`) must equal this file. Load it with `python3 -I mapper/apply_mapper.py` (reads the xlsx, merges into both files, prints added/changed forms).
- Never classify a form by guesswork or by the page's token fallback when it is missing from the mapper. If a new form (new Meta ad set or a new form in the dialer report) is not in the xlsx, say so, list the form names, and ask for the mapper to be updated. Until then it shows under Others.
- Keys are the name lowercased with everything except a-z0-9 removed (the page's `norm()`).
- Duplicate rows with different mappings: first row wins, warn, ask for the xlsx to be fixed. Known: `190326_..._InterestAdv+_PanIndia_...` is listed twice (Adv+ in row 20, Interest in row 298); Adv+ is in use.
- `Instagram CTWA` maps to KOCO CTWA / KOCO CTWA / KOCO CTWA.
- When the mapper changes the class of a form that already has QL, the precomputed tables must be shifted too: `QL_BY_DAY` (per day: region, audience, category, ra) and the `QL_BY_MONTH` entry for Nov. Nov-Dec can be rebuilt from `QL_BY_FORM_DAY` (QL per form per day) and must reproduce the stored tables exactly. Earlier months cannot be re-split (no per-form data in the page).

## How the LeadGen dashboard gets its numbers
- **Which report tab feeds what (Tarun, 14 Dec 2026):** the Overview tab (`TOTAL_QL_BY_DAY`, `FRESH_ENQ_BY_DAY`, `QL_BY_DAY[day].total`) comes from the report's first tab, "Digital Campaign Report". Region, Audience, Category and Deep Dive (`QL_BY_FORM_DAY` and the region/audience/category/ra splits) come from the "Day Wise Campaign" tab. If the two tabs differ for a day, keep each tab's own number and mention the gap in the reply.
- **Standing rule (Tarun, 10 Dec 2026): whenever asked to update the dashboard with a new Digital Campaign Report, also refresh the Meta numbers in the same change** (December in both `META_ROWS` and `ADS_ROWS` from one fresh pull, plus `META_LAST`), then deploy both together. Do not wait to be asked for "Meta" separately. Say in the reply that the current day is a part day and that Refresh tops it up.
- Live site: kohler-leadgen-tracker.sbprism.com, a Netlify site that builds from `main` (base dir `leadgen/`). Merging to `main` deploys. Do not upload files by hand: the Refresh button needs the `sb-meta` function, and the live page had drifted from the repo once because of manual uploads.
- `leadgen/` is published as-is. Never put files with data you would not publish inside it (`mapper/` sits outside it for that reason).
- Meta and QL data are embedded snapshots rebuilt by hand; the Refresh button overlays live Meta data. After a rebuild always compare before/after in a headless browser.
- QL comes from the dialer "Digital Campaign Report" (see skill `kohler-dod-ql-mapping`): QL = "Lead Generate" in the Day Wise tab. Tables to extend per new day: `QL_BY_DAY`, `TOTAL_QL_BY_DAY`, `QL_BY_FORM_DAY`, `FRESH_ENQ_BY_DAY`. Check 1-9 Dec style totals against the report before shipping.
- Meta rebuild: pull LeadGen campaigns, exclude KOCO and Dealership campaigns (the page's own filter), leads = Meta `lead` action, clicks = inline link clicks. Rebuild December in both `META_ROWS` (ad set) and `ADS_ROWS` (ad level) from one snapshot. Meta restates recent days slightly; the current day is a part day.
- Tabs list only rows with Meta spend, so QL on forms with no spend row (Website, NIL, Instagram CTWA, some region x audience cells) is not in Audience/Region/Deep Dive totals. Overview and the dialer report are the totals to quote.
