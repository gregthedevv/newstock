// GET /api/v1/market          the 10 tracked GPU types
// GET /api/v1/market?all=1    every GPU type in the dataset
// Lowest, median and highest on-demand price per GPU for the newest week.
const { GD_WEEKLY, SOURCES, TRACKED, send, preflight, getText, parseWeekly, gpuName } = require('../_lib');

module.exports = async (req, res) => {
  if (preflight(req, res)) return;
  const all = String((req.query || {}).all || '') === '1';
  let data = null;
  let fromBackup = false;
  try {
    data = parseWeekly(await getText(GD_WEEKLY));
    if (!data.gpus.length) throw new Error('empty');
  } catch (e) {
    // Backup: the saved copy of the latest week kept in this repo (tracked GPUs only).
    try {
      const host = req.headers['x-forwarded-host'] || req.headers.host;
      const proto = req.headers['x-forwarded-proto'] || 'https';
      data = parseWeekly(await getText(proto + '://' + host + '/data/gpu-weekly.csv', 8000));
      fromBackup = true;
    } catch (e2) {
      send(res, 502, { error: 'Weekly market prices are not reachable right now.', source: SOURCES.market }, 0);
      return;
    }
  }
  const gpus = data.gpus
    .filter((g) => all || TRACKED.indexOf(g.slug) >= 0)
    .map((g) => {
      const n = gpuName(g.slug);
      return {
        slug: g.slug, name: n.name, vendor: n.vendor,
        lowest: g.lowest, median: g.median, highest: g.highest,
        spread: g.lowest > 0 ? Math.round((g.highest / g.lowest) * 10) / 10 : null,
        providers: g.providers, offers: g.offers
      };
    })
    .sort((a, b) => a.lowest - b.lowest);
  send(res, 200, {
    week: data.week,
    provisional_note: 'The newest week can still change as more listings arrive.',
    from_backup: fromBackup,
    currency: 'USD',
    unit: 'per GPU per hour, on-demand',
    count: gpus.length,
    gpus,
    source: SOURCES.market
  }, 3600);
};
