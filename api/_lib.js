// Shared helpers for the Quantum API (Vercel functions).
// Files in /api that start with "_" are not deployed as routes.

const UC = 'https://unitedcompute.ai/api/v1';
const OR_MODELS = 'https://openrouter.ai/api/v1/models';
const GD_GPU = 'https://getdeploying.com/dataset/gpu-prices/';
const GD_WEEKLY = 'https://getdeploying.com/dataset/gpu-prices/weekly.csv';

const SOURCES = {
  live: {
    name: 'United Compute',
    url: 'https://unitedcompute.ai',
    license: 'CC BY 4.0',
    note: 'Live cloud GPU offers. Credit United Compute and link to unitedcompute.ai when you reuse this data.'
  },
  models: {
    name: 'OpenRouter',
    url: 'https://openrouter.ai/models',
    license: 'Public model list',
    note: 'AI model prices per token as listed by OpenRouter. Check openrouter.ai for the final price.'
  },
  market: {
    name: 'GetDeploying, GPU rental price history',
    url: 'https://getdeploying.com/gpus',
    license: 'CC BY 4.0',
    note: 'Weekly on-demand price ranges. Credit: "GetDeploying, GPU rental price history, https://getdeploying.com/gpus, CC BY 4.0".'
  }
};

// The 10 GPU types shown in Market prices.
const TRACKED = ['nvidia-rtx-4090', 'nvidia-rtx-5090', 'nvidia-l4', 'nvidia-l40s', 'nvidia-a100',
  'nvidia-rtx-pro-6000', 'nvidia-h100', 'nvidia-h200', 'nvidia-b200', 'nvidia-b300'];

function send(res, status, body, cacheSeconds) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, OPTIONS');
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  // Vercel's edge cache keeps the answer for cacheSeconds, then serves it stale while it refreshes.
  if (status === 200 && cacheSeconds) {
    res.setHeader('Cache-Control', 'public, max-age=0, s-maxage=' + cacheSeconds + ', stale-while-revalidate=' + cacheSeconds * 10);
  } else {
    res.setHeader('Cache-Control', 'no-store');
  }
  res.statusCode = status;
  res.end(JSON.stringify(body));
}

// Request limit: LIMIT requests per WINDOW_MS for each IP address.
// Counts live in this function instance's memory, so the limit is per instance and resets on a cold start.
// Answers served from Vercel's edge cache never reach the function and do not count.
const LIMIT = 120;
const WINDOW_MS = 60 * 1000;
const hits = new Map();

function clientIp(req) {
  const h = req.headers || {};
  return String(h['x-real-ip'] || String(h['x-forwarded-for'] || '').split(',')[0] || 'unknown').trim();
}

function overLimit(req, res) {
  const now = Date.now();
  if (hits.size > 5000) { for (const [k, v] of hits) if (v.reset <= now) hits.delete(k); }
  const ip = clientIp(req);
  let h = hits.get(ip);
  if (!h || h.reset <= now) { h = { count: 0, reset: now + WINDOW_MS }; hits.set(ip, h); }
  h.count += 1;
  res.setHeader('X-RateLimit-Limit', String(LIMIT));
  res.setHeader('X-RateLimit-Remaining', String(Math.max(0, LIMIT - h.count)));
  if (h.count > LIMIT) {
    res.setHeader('Retry-After', String(Math.ceil((h.reset - now) / 1000)));
    send(res, 429, { error: 'Too many requests. The limit is ' + LIMIT + ' a minute per IP address.' }, 0);
    return true;
  }
  return false;
}

// Answers CORS preflight, rejects anything but GET and enforces the request limit.
// Returns true when the request was already answered.
function preflight(req, res) {
  if (req.method === 'OPTIONS') { send(res, 204, {}, 0); return true; }
  if (req.method !== 'GET') { send(res, 405, { error: 'Only GET is supported.' }, 0); return true; }
  return overLimit(req, res);
}

async function getJson(url, timeoutMs) {
  const r = await fetch(url, { headers: { accept: 'application/json', 'user-agent': 'quantum-api/1.0' }, signal: AbortSignal.timeout(timeoutMs || 10000) });
  if (!r.ok) throw new Error('Upstream answered ' + r.status);
  return r.json();
}

async function getText(url, timeoutMs) {
  const r = await fetch(url, { headers: { 'user-agent': 'quantum-api/1.0' }, signal: AbortSignal.timeout(timeoutMs || 15000) });
  if (!r.ok) throw new Error('Upstream answered ' + r.status);
  return r.text();
}

function num(v) {
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
}

// Parses the GetDeploying weekly CSV and keeps the newest week of on-demand rows.
function parseWeekly(text) {
  const lines = String(text || '').trim().split(/\r?\n/);
  const head = (lines.shift() || '').split(',');
  const ix = (k) => head.indexOf(k);
  const rows = lines.map((l) => l.split(','))
    .filter((c) => c[ix('billing_type')] === 'ON_DEMAND' && !c[ix('reservation_months')]);
  const week = rows.reduce((m, c) => (c[ix('date')] > m ? c[ix('date')] : m), '');
  const gpus = rows.filter((c) => c[ix('date')] === week).map((c) => ({
    slug: c[ix('gpu_slug')],
    lowest: num(c[ix('min_price')]),
    median: num(c[ix('median_price')]),
    highest: num(c[ix('max_price')]),
    providers: num(c[ix('provider_count')]),
    offers: num(c[ix('offering_count')])
  })).filter((g) => g.median > 0);
  return { week, gpus };
}

function gpuName(slug) {
  const parts = String(slug || '').split('-');
  const v = parts.shift();
  return {
    vendor: v === 'amd' ? 'AMD' : v === 'intel' ? 'Intel' : 'NVIDIA',
    name: parts.map((w) => (/\d/.test(w) || w.length <= 3 ? w.toUpperCase() : w.charAt(0).toUpperCase() + w.slice(1))).join(' ')
  };
}

module.exports = { GD_GPU, OR_MODELS, UC, GD_WEEKLY, SOURCES, TRACKED, send, preflight, getJson, getText, num, parseWeekly, gpuName };
