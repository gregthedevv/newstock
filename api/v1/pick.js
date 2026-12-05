// GET /api/v1/pick?gpu=h100&max_price=2.5&min_count=1
// Picks the cheapest in-stock on-demand offer that fits your limits and says why.
const { UC, SOURCES, send, preflight, getJson, num } = require('../_lib');

module.exports = async (req, res) => {
  if (preflight(req, res)) return;
  const q = req.query || {};
  const gpu = String(q.gpu || '').trim().slice(0, 60);
  const maxPrice = num(q.max_price);
  const minCount = Math.min(Math.max(parseInt(q.min_count, 10) || 1, 1), 64);
  if (!gpu) { send(res, 400, { error: 'gpu is required, for example gpu=h100.' }, 0); return; }
  if (q.max_price !== undefined && !(maxPrice > 0)) { send(res, 400, { error: 'max_price must be a positive number.' }, 0); return; }
  try {
    const d = await getJson(UC + '/offers?' + new URLSearchParams({ gpu, limit: '100' }).toString());
    const all = (d.offers || [])
      .filter((o) => o && num(o.price_per_hour) > 0)
      .map((o) => ({
        gpu_name: o.gpu_name,
        gpu_count: num(o.gpu_count) || 1,
        cloud: o.provider_name || o.provider_id,
        regions: (o.regions || []).map((r) => (r && typeof r === 'object' ? r.location || r.id : r)).filter(Boolean),
        price_per_hour: num(o.price_per_hour)
      }))
      .sort((a, b) => a.price_per_hour - b.price_per_hour);
    const sized = all.filter((o) => o.gpu_count >= minCount);
    const fits = sized.filter((o) => !maxPrice || o.price_per_hour <= maxPrice);
    const picked = fits[0] || null;
    let reason;
    if (picked) reason = 'Lowest price among ' + fits.length + ' in-stock offer' + (fits.length === 1 ? '' : 's') + ' with ' + minCount + '+ GPUs' + (maxPrice ? ' at or under $' + maxPrice + ' per GPU-hour' : '') + '.';
    else if (sized.length) reason = 'No offer is under your cap. The cheapest with ' + minCount + '+ GPUs is $' + sized[0].price_per_hour + ' per GPU-hour.';
    else reason = 'No in-stock offer has ' + minCount + ' or more of this GPU right now.';
    const others = sized.filter((o) => o !== picked).slice(0, 4).map((o) => Object.assign({}, o, {
      note: maxPrice && o.price_per_hour > maxPrice ? 'Over your $' + maxPrice + ' cap' : 'Fits, but costs more'
    }));
    send(res, 200, {
      fetched_at: new Date().toISOString(),
      currency: 'USD',
      unit: 'per GPU per hour, excluding VAT',
      query: { gpu, max_price: maxPrice || null, min_count: minCount },
      picked,
      reason,
      others,
      source: SOURCES.live
    }, 60);
  } catch (e) {
    send(res, 502, { error: 'Live offers are not reachable right now.', detail: String(e.message || e), source: SOURCES.live }, 0);
  }
};
