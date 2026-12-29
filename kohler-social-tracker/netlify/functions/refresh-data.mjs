// Live refresh for the Kohler Social Promotion Tracker.
// Browser -> this function -> SB Sources (server-side key). The key never reaches the page.
const KEY = process.env.SB_SOURCES_KEY;
const URL_ = process.env.SB_SOURCES_MCP_URL || 'https://sources.sbprism.com/mcp';
const META = '1542147597124356', GADS = '9242907329', LI = '519472255';
const MF = /engagement|profilevisit|postboosting/i, LF = /engagement|postboosting/i, YF = /YT_VideoViews/;
const J = (o, s = 200) => new Response(JSON.stringify(o), { status: s, headers: { 'content-type': 'application/json', 'cache-control': 'no-store' } });

// ---------- minimal MCP (streamable HTTP) client ----------
function parseBody(t) {
  t = t.trim();
  if (t.startsWith('{')) return JSON.parse(t);
  const lines = t.split('\n').filter(l => l.startsWith('data:')).map(l => l.slice(5).trim()).filter(Boolean);
  return JSON.parse(lines[lines.length - 1]);
}
async function client() {
  const h = { 'content-type': 'application/json', accept: 'application/json, text/event-stream', authorization: 'Bearer ' + KEY, 'x-api-key': KEY };
  let id = 0, sid = null;
  const post = async (body) => {
    const r = await fetch(URL_, { method: 'POST', headers: sid ? { ...h, 'mcp-session-id': sid } : h, body: JSON.stringify(body) });
    const t = await r.text();
    if (!r.ok) throw new Error('SB Sources HTTP ' + r.status + (r.status === 401 || r.status === 403 ? ' (key rejected)' : ''));
    if (r.headers.get('mcp-session-id')) sid = r.headers.get('mcp-session-id');
    return t ? parseBody(t) : {};
  };
  await post({ jsonrpc: '2.0', id: ++id, method: 'initialize', params: { protocolVersion: '2025-03-26', capabilities: {}, clientInfo: { name: 'kohler-social-tracker', version: '1.0' } } });
  await post({ jsonrpc: '2.0', method: 'notifications/initialized' }).catch(() => {});
  return async (name, args) => {
    const out = [];
    let after;
    for (let p = 0; p < 20; p++) {
      const res = await post({ jsonrpc: '2.0', id: ++id, method: 'tools/call', params: { name, arguments: after ? { ...args, after } : args } });
      if (res.error) throw new Error(res.error.message || 'tool error');
      const txt = (res.result?.content || []).map(c => c.text || '').join('');
      if (res.result?.isError) throw new Error(txt.slice(0, 200) || 'tool error');
      const d = JSON.parse(txt);
      out.push(...(d.rows || d.items || []));
      if (!d.next_cursor) break;
      after = d.next_cursor;
    }
    return out;
  };
}

// ---------- helpers ----------
const act = (r, t) => { for (const a of r.actions || []) if (a.action_type === t) return +a.value; return 0; };
const v2 = r => { for (const a of r.video_continuous_2_sec_watched_actions || []) if (a.action_type === 'video_view') return +a.value; return 0; };
const title = x => { x = String(x).replace(/_/g, ' ').trim(); return x.charAt(0).toUpperCase() + x.slice(1).toLowerCase(); };
const lab = (L, D) => { const p = []; if (L) p.push('₹' + Math.round(L).toLocaleString('en-IN') + ' lifetime'); if (D) p.push('₹' + Math.round(D).toLocaleString('en-IN') + '/day'); return p.length ? [Math.round((L || D) * 100) / 100, p.join(' + ')] : null; };
const ist = (off = 0) => new Date(Date.now() + 19800000 + off * 86400000).toISOString().slice(0, 10);
const addDays = (d, n) => new Date(Date.parse(d + 'T00:00:00Z') + n * 86400000).toISOString().slice(0, 10);
const days = (a, b) => Math.round((Date.parse(b) - Date.parse(a)) / 86400000) + 1;
const row = (n, s, r, f, i, e, v) => ({ n, s: Math.round(s * 100) / 100, r, f: f == null ? null : Math.round(f * 1000) / 1000, i: Math.round(i), e: Math.round(e), v: Math.round(v) });

// ---------- Meta ----------
async function meta(call, from, to) {
  const [ins, v2rows, ents, recent] = await Promise.all([
    call('meta_insights', { account_id: META, start_date: from, end_date: to, level: 'campaign', fields: ['campaign_id', 'campaign_name', 'spend', 'impressions', 'reach', 'frequency', 'actions'], limit: 2000 }),
    call('meta_insights', { account_id: META, start_date: from, end_date: to, level: 'campaign', fields: ['campaign_id', 'video_continuous_2_sec_watched_actions'], limit: 2000 }),
    call('meta_entities', { account_id: META, level: 'campaigns', status: 'all', limit: 2000 }),
    call('meta_insights', { account_id: META, start_date: addDays(ist(), -1), end_date: ist(), level: 'campaign', fields: ['campaign_id', 'impressions', 'spend'], limit: 2000 }),
  ]);
  const vmap = {}; v2rows.forEach(x => { vmap[x.campaign_id] = v2(x); });
  const live = new Set(recent.filter(x => +x.impressions > 0 || +x.spend > 0).map(x => x.campaign_id));
  const byId = {}; ents.forEach(e => { byId[e.id] = e; });
  const want = ins.filter(x => MF.test(x.campaign_name) && !(+x.spend === 0 && +x.impressions === 0));
  const needAdset = want.map(x => x.campaign_id).filter(id => { const e = byId[id] || {}; return !(+e.lifetime_budget || +e.daily_budget); });
  const tmp = {};
  for (let i = 0; i < needAdset.length; i += 100) {
    const sets = await call('meta_entities', { account_id: META, level: 'adsets', status: 'all', campaign_ids: needAdset.slice(i, i + 100), limit: 2000 });
    sets.forEach(a => { if (['DELETED', 'ARCHIVED'].includes(a.effective_status)) return; const t = tmp[a.campaign_id] || (tmp[a.campaign_id] = [0, 0]); t[0] += (+a.lifetime_budget || 0) / 100; t[1] += (+a.daily_budget || 0) / 100; });
  }
  const MAPM = { running: 'Active', ended: 'Ended', paused: 'Paused', scheduled: 'Scheduled', 'in review': 'In review', rejected: 'Rejected', 'has issues': 'Has issues', archived: 'Archived' };
  return want.map(x => {
    const e = byId[x.campaign_id] || {};
    let dl = MAPM[e.delivery] || title(e.delivery || e.effective_status || 'Unknown');
    if (dl === 'Active' && !live.has(x.campaign_id)) dl = 'Active, not delivering';
    const L = (+e.lifetime_budget || 0) / 100, D = (+e.daily_budget || 0) / 100;
    const b = (L || D) ? lab(L, D) : (tmp[x.campaign_id] && (tmp[x.campaign_id][0] || tmp[x.campaign_id][1]) ? lab(tmp[x.campaign_id][0], tmp[x.campaign_id][1]) : null);
    return { ...row(x.campaign_name, +x.spend, +x.reach, +x.frequency, +x.impressions, act(x, 'post_engagement'), vmap[x.campaign_id] || 0), b, sd: (e.start_time || '').slice(0, 10), ed: (e.stop_time || '').slice(0, 10), dl };
  });
}

// ---------- YouTube (Google Ads) ----------
async function yt(call, from, to) {
  const base = 'metrics.cost_micros, metrics.impressions, metrics.engagements, metrics.video_trueview_views';
  const where = `segments.date BETWEEN '${from}' AND '${to}' AND campaign.name LIKE '%YT_VideoViews%'`;
  const [m, info, bud, recent] = await Promise.all([
    call('gads_query', { customer_id: GADS, gaql: `SELECT campaign.name, ${base}, metrics.unique_users, metrics.average_impression_frequency_per_user FROM campaign WHERE ${where}`, limit: 5000 })
      .catch(() => call('gads_query', { customer_id: GADS, gaql: `SELECT campaign.name, ${base} FROM campaign WHERE ${where}`, limit: 5000 })),
    call('gads_query', { customer_id: GADS, gaql: `SELECT campaign.name, campaign.primary_status, campaign.primary_status_reasons, campaign.start_date_time, campaign.end_date_time FROM campaign WHERE campaign.name LIKE '%YT_VideoViews%'`, limit: 5000 }),
    call('gads_query', { customer_id: GADS, gaql: `SELECT campaign.name, campaign_budget.period, campaign_budget.total_amount_micros FROM campaign WHERE campaign.name LIKE '%YT_VideoViews%'`, limit: 5000 }).catch(() => []),
    call('gads_query', { customer_id: GADS, gaql: `SELECT campaign.name, metrics.impressions FROM campaign WHERE segments.date BETWEEN '${addDays(ist(), -1)}' AND '${ist()}' AND campaign.name LIKE '%YT_VideoViews%'`, limit: 5000 }),
  ]);
  const live = new Set(recent.filter(x => x['metrics.impressions'] > 0).map(x => x['campaign.name'].trim()));
  const MAPG = { ELIGIBLE: 'Active', ENDED: 'Ended', PAUSED: 'Paused', REMOVED: 'Removed', PENDING: 'Scheduled' };
  const I = {}; info.forEach(x => { I[x['campaign.name'].trim()] = x; });
  const B = {}; bud.forEach(x => { if (x['campaign_budget.total_amount']) B[x['campaign.name'].trim()] = x['campaign_budget.total_amount']; });
  return m.filter(x => YF.test(x['campaign.name']) && (x['metrics.impressions'] > 0 || x['metrics.cost'] > 0)).map(x => {
    const n = x['campaign.name'].trim(), c = I[n] || {};
    const ps = c['campaign.primary_status'] || '';
    let dl = MAPG[ps] || (ps ? title(ps) : 'Unknown');
    if (dl === 'Active' && (c['campaign.primary_status_reasons'] || []).includes('MOST_ADS_UNDER_REVIEW')) dl = 'In review';
    if (dl === 'Active' && !live.has(n)) dl = 'Active, not delivering';
    const t = B[n];
    return { ...row(n, x['metrics.cost'], x['metrics.unique_users'] != null ? Math.round(x['metrics.unique_users']) : null, x['metrics.average_impression_frequency_per_user'], x['metrics.impressions'], x['metrics.engagements'], x['metrics.video_trueview_views']), b: t ? lab(t, 0) : null, sd: (c['campaign.start_date_time'] || '').slice(0, 10), ed: (c['campaign.end_date_time'] || '').slice(0, 10), dl };
  });
}

// ---------- LinkedIn ----------
async function li(call, from, to) {
  const M = ['costInLocalCurrency', 'impressions', 'totalEngagements', 'videoViews'];
  const [tot, reach, daily, ents] = await Promise.all([
    call('linkedin_ads_report', { account_id: LI, start_date: from, end_date: to, by: 'campaign', daily: false, metrics: M }),
    call('linkedin_ads_report', { account_id: LI, start_date: from, end_date: to, by: 'campaign', daily: false, metrics: ['approximateMemberReach'] }).catch(() => []),
    call('linkedin_ads_report', { account_id: LI, start_date: addDays(to, -90), end_date: to, by: 'campaign', daily: true, metrics: ['costInLocalCurrency', 'impressions'] }),
    call('linkedin_ads_entities', { account_id: LI, level: 'campaigns' }),
  ]);
  const R = {}; reach.forEach(x => { if (x.approximateMemberReach != null) R[x.campaign] = x.approximateMemberReach; });
  const first = {}, last = {};
  daily.forEach(x => { if (x.impressions > 0 || x.costInLocalCurrency > 0) { if (!first[x.campaign] || x.date < first[x.campaign]) first[x.campaign] = x.date; if (!last[x.campaign] || x.date > last[x.campaign]) last[x.campaign] = x.date; } });
  const S = {}; ents.forEach(e => { S[e.name || e.campaign] = e.status; });
  tot.forEach(x => { if (!S[x.campaign] && x.status) S[x.campaign] = x.status; });
  const MAPL = { ACTIVE: 'Active', COMPLETED: 'Completed', PAUSED: 'Paused', DRAFT: 'Draft', ARCHIVED: 'Archived', CANCELED: 'Cancelled' };
  return tot.filter(x => LF.test(x.campaign) && (x.impressions > 0 || x.costInLocalCurrency > 0)).map(x => {
    const st = S[x.campaign] || '';
    let dl = MAPL[st] || (st ? title(st) : 'Unknown');
    if (dl === 'Active' && (last[x.campaign] || '') < addDays(ist(), -1)) dl = 'Active, not delivering';
    return { ...row(x.campaign, x.costInLocalCurrency, R[x.campaign] ?? null, null, x.impressions, x.totalEngagements, x.videoViews), b: null, sd: first[x.campaign] || '', ed: st === 'ACTIVE' ? '' : (last[x.campaign] || ''), dl };
  });
}

let lastRun = 0;
export default async (req) => {
  if (req.method !== 'POST') return J({ error: 'POST only' }, 405);
  const origin = req.headers.get('origin') || '';
  if (origin && !/(^https:\/\/([a-z0-9-]+\.)*sbprism\.com$)|(^https:\/\/kohler-social-promotion-tracker\.netlify\.app$)/.test(origin)) return J({ error: 'origin not allowed' }, 403);
  if (!KEY) return J({ error: 'SB Sources key is not set on this site (SB_SOURCES_KEY)' }, 503);
  let b; try { b = await req.json(); } catch { return J({ error: 'bad request' }, 400); }
  const ok = d => /^\d{4}-\d{2}-\d{2}$/.test(d || '');
  if (!ok(b.from) || !ok(b.to) || b.from > b.to) return J({ error: 'invalid date range' }, 400);
  const to = b.to > ist() ? ist() : b.to;
  if (days(b.from, to) > 400) return J({ error: 'range too long (max 400 days)' }, 400);
  if (Date.now() - lastRun < 3000) return J({ error: 'Please wait a few seconds between refreshes.' }, 429);
  lastRun = Date.now();
  let call;
  try { call = await client(); } catch (e) { return J({ error: 'Could not connect to the data source: ' + e.message }, 502); }
  const out = { asof: new Date().toISOString(), from: b.from, to, errors: {} };
  await Promise.all([['meta', meta], ['yt', yt], ['li', li]].map(async ([k, f]) => {
    try { out[k] = await f(call, b.from, to); } catch (e) { out.errors[k] = String(e.message || e).slice(0, 160); }
  }));
  if (!out.meta && !out.yt && !out.li) return J({ error: 'No platform returned data. ' + Object.values(out.errors)[0] }, 502);
  return J(out);
};
