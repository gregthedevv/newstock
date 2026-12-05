// GET /api/v1/offers?gpu=h100&max_price=3&limit=20
// In-stock on-demand offers per cloud, cheapest first.
const { UC, SOURCES, send, preflight, getJson, num } = require('../_lib');

module.exports = async (req, res) => {
  if (preflight(req, res)) return;
  const q = req.query || {};
  const gpu = String(q.gpu || '').trim().slice(0, 60);
  const limit = Math.min(Math.max(parseInt(q.limit, 10) || 20, 1), 200);
  const maxPrice = num(q.max_price);
  if (q.max_price !== undefined && !(maxPrice > 0)) {
    send(res, 400, { error: 'max_price must be a positive number.' }, 0);
    return;
  }
  try {
    const params = new URLSearchParams({ limit: String(gpu ? 100 : 200) });
    if (gpu) params.set('gpu', gpu);
    const d = await getJson(UC + '/offers?' + params.toString());
    const offers = (d.offers || [])
      .filter((o) => o && num(o.price_per_hour) > 0 && (!maxPrice || o.price_per_hour <= maxPrice))
      .sort((a, b) => a.price_per_hour - b.price_per_hour)
      .slice(0, limit)
      .map((o) => ({
        gpu_id: o.gpu_id,
        gpu_name: o.gpu_name,
        gpu_count: num(o.gpu_count) || 1,
        vram_gb: num(o.vram_gb),
        cloud: o.provider_name || o.provider_id,
        cloud_type: o.cloud_type,
        regions: (o.regions || []).map((r) => r.location || r.id).filter(Boolean),
        stock: o.stock_level || null,
        price_per_hour: num(o.price_per_hour)
      }));
    send(res, 200, {
      fetched_at: new Date().toISOString(),
      currency: 'USD',
      unit: 'per GPU per hour, excluding VAT',
      query: { gpu: gpu || null, max_price: maxPrice, limit },
      count: offers.length,
      offers,
      source: SOURCES.live
    }, 60);
  } catch (e) {
    send(res, 502, { error: 'Live offers are not reachable right now.', detail: String(e.message || e), source: SOURCES.live }, 0);
  }
};
