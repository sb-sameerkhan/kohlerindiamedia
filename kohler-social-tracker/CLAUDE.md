# Kohler India Social Promotion Tracker: project context

Summary of the 29 Dec 2026 handover. Setup and deploy steps: `README.md`.
The LeadGen rules in the repo root `CLAUDE.md` (mapper, PR-and-merge, Planned vs Achieved) are for the LeadGen tracker, not this project.

## Hard rules
- Do not modify or disrupt the Kohler LeadGen tracker (`../leadgen/`, its site and its functions).
- Do not deploy or change behaviour unless asked.
- No tokens or keys in files or output. `NETLIFY_AUTH_TOKEN` and `SB_SOURCES_KEY` come from environment variables only.
- Client-facing builds sit behind a Netlify visitor password, and the UI shows no tool vendor names or raw IDs.
- Campaign level only, never ad set or ad rows.

## Accounts and campaign-name filters
| Tab (in this order) | Account | Campaign name contains |
|---|---|---|
| Meta | ad account `1542147597124356` | Engagement, ProfileVisit or PostBoosting (any case) |
| YouTube | Google Ads customer `9242907329` | `YT_VideoViews` |
| LinkedIn | ad account `519472255` | Engagement or PostBoosting (any case) |

All data comes through SB Sources. One date range is shared by the three tabs.

## Metric mapping
| Column | Meta | YouTube | LinkedIn |
|---|---|---|---|
| Spends | `spend` | `metrics.cost_micros` (returned as `metrics.cost`, in rupees) | `costInLocalCurrency` |
| Engagement | `post_engagement` in `actions` | `metrics.engagements` | `totalEngagements` |
| Video Views | `video_continuous_2_sec_watched_actions` / `video_view` (2-sec, not 3-sec) | `metrics.video_trueview_views` | `videoViews` |
| Reach | `reach` | `metrics.unique_users` | `approximateMemberReach` (often missing) |
| Frequency | `frequency` | `metrics.average_impression_frequency_per_user` | none |

Columns: Campaign Name, Start Date, End Date, Delivery, Budget, Spends, Reach, Frequency, Impressions, Engagement, Video Views.
KPI cards: Spends, Impressions, Engagement, Video Views, Campaigns (no Reach/Frequency card, by decision).

## Aggregation
- Never sum or average reach or frequency across rows; the Total row shows a dash.
- Spend, impressions, engagement and video views are additive.
- One row per campaign (Meta: per campaign id). Drop rows with zero spend and zero impressions.

## Delivery, dates, budget
- Meta: `delivery` field (running = Active, others title-cased). Dates from `start_time` / `stop_time`. Budget = campaign lifetime and/or daily (paise / 100), else the sum of ad set budgets excluding deleted and archived.
- YouTube: `campaign.primary_status` (ELIGIBLE = Active, ENDED, PAUSED, REMOVED, PENDING = Scheduled; ELIGIBLE + MOST_ADS_UNDER_REVIEW = In review). Dates from `campaign.start_date_time` / `end_date_time`. Budget: query `campaign_budget.total_amount_micros` in GAQL (`total_amount` fails), read it back as `campaign_budget.total_amount`.
- LinkedIn: status title-cased. No schedule or budget exposed: Start = first delivery date in the last 90 days, End = last delivery date ("Ongoing" if ACTIVE), Budget blank.
- "Active, not delivering": Active with no impressions or spend yesterday or today (IST).
- Default sort: Delivery (Active, Active not delivering, Scheduled, In review, Has issues, Paused, Draft, Ended/Completed, Archived/Removed), then spend descending.

## Page behaviour
- Kohler red `#CC0000` and navy `#1A1A2E`; accent follows the platform (Meta `#0866FF`, YouTube `#FF0000`, LinkedIn `#0A66C2`). Same look as the LeadGen tracker. Responsive (tested 1300 px and 390 px). Favicon is the Kohler wordmark.
- Date presets (Today to Last 90 days) plus From/To. Presets are fixed to the snapshot date.
- Spends shown in whole rupees, exact amount on hover. CSV export (UTF-8 BOM) keeps paise and adds Platform, From, To.
- Snapshot: `const DATA` holds campaign names once in `names`, rows as arrays, and daily rows for custom ranges (reach and frequency show a dash there).

## Refresh function contract
`POST /.netlify/functions/refresh-data` with `{"from":"YYYY-MM-DD","to":"YYYY-MM-DD"}`.
- Calls the SB Sources MCP server (Streamable HTTP, JSON-RPC) with the key as `Authorization: Bearer` and `x-api-key`.
- Env vars (Netlify UI or CLI, scope Functions, Production context; redeploy after a change): `SB_SOURCES_KEY` (secret), optional `SB_SOURCES_MCP_URL` (default `https://sources.sbprism.com/mcp`).
- Response: `{asof, from, to, errors:{meta?,yt?,li?}, meta, yt, li}`. Row: `{n,s,r,f,i,e,v,b,sd,ed,dl}`; `b` is `[amount,label]` or null. Platforms fail independently and the page keeps the snapshot for a failed one.
- Guards: POST only; a browser Origin must be `*.sbprism.com` or the netlify.app name (requests with no Origin are allowed); range max 400 days, `to` clamped to today IST; 3 s between calls per instance.
- Verified live 29 Dec 2026 (29 Nov to 29 Dec): Meta 34, YouTube 8, LinkedIn 3 campaigns (per the handover).

## Known limitations and open items
1. Presets are fixed to 29 Dec 2026. A dynamic-preset + auto-load change existed locally but was deliberately not deployed, and is not in this repo. A daily scheduled task was planned instead.
2. LinkedIn: no budget or frequency, reach usually missing, dates are first and last delivery.
3. Meta campaigns with the same name appear as separate rows.
4. Custom-range reach and frequency need a live refresh.
5. A Netlify personal access token was pasted into a chat during the build. It must be revoked; use a fresh one.
6. The site is public with no visitor password.
7. Meta Video Views are 2-second plays and will not match Ads Manager 3-second plays.

Seen at import (not in the handover):
- The page footer shows the three raw account IDs, against the client-build rule.
- The function has no authentication: a request without an Origin header gets live data, password or not on the page unless the password also covers functions (verify).
- No script that rebuilds `const DATA` is in the repo or the handover, so a daily snapshot rebuild needs one written first.
