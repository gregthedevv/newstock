// GET /api/v1/history?gpu=nvidia-h100&weeks=52
// Weekly price history for one GPU type: on-demand lowest/median/highest and the spot median, oldest first.
const { GD_GPU, SOURCES, TRACKED, send, preflight, getText, num, gpuName } = require('../_lib');

function parse(text) {
  const lines = String(text || '').trim().split(/\r?\n/);
  const head = (lines.shift() || '').split(',');
  const ix = (k) => head.indexOf(k);
  const weeks = {};
  lines.forEach((l) => {
    const c = l.split(',');
    const type = c[ix('billing_type')], date = c[ix('date')];
    if (!date || c[ix('reservation_months')]) return;
    const w = weeks[date] || (weeks[date] = { week: date });
    if (type === 'ON_DEMAND') {
      w.lowest = num(c[ix('min_price')]);
      w.median = num(c[ix('median_price')]);
      w.highest = num(c[ix('max_price')]);
      w.providers = num(c[ix('provider_count')]);
    } else if (type === 'SPOT') {
      w.spot_median = num(c[ix('median_price')]);
    }
  });
  return Object.keys(weeks).sort().map((k) => weeks[k]).filter((w) => w.median > 0);
}

module.exports = async (req, res) => {
  if (preflight(req, res)) return;
  const q = req.query || {};
  const slug = String(q.gpu || 'nvidia-h100').toLowerCase().trim();
  const weeks = Math.min(Math.max(parseInt(q.weeks, 10) || 52, 4), 260);
  if (!/^[a-z0-9-]{2,60}$/.test(slug)) { send(res, 400, { error: 'gpu must be a slug such as nvidia-h100.' }, 0); return; }
  let rows = null, fromBackup = false;
  try {
    rows = parse(await getText(GD_GPU + slug + '.csv'));
    if (!rows.length) throw new Error('empty');
  } catch (e) {
    // Backup: the copy kept in this repo for the tracked GPU types.
    if (TRACKED.indexOf(slug) >= 0) {
      try {
        const host = req.headers['x-forwarded-host'] || req.headers.host;
        const proto = req.headers['x-forwarded-proto'] || 'https';
        rows = parse(await getText(proto + '://' + host + '/data/history/' + slug + '.csv', 8000));
        fromBackup = rows.length > 0;
      } catch (e2) { rows = null; }
    }
  }
  if (!rows || !rows.length) {
    send(res, 404, { error: 'No weekly history for this GPU right now.', gpu: slug, source: SOURCES.market }, 0);
    return;
  }
  const n = gpuName(slug);
  send(res, 200, {
    fetched_at: new Date().toISOString(),
    currency: 'USD',
    unit: 'per GPU per hour',
    gpu: { slug, vendor: n.vendor, name: n.name },
    from_backup: fromBackup,
    count: Math.min(rows.length, weeks),
    weeks: rows.slice(-weeks),
    source: SOURCES.market
  }, 3600);
};
