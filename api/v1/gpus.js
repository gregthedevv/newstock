// GET /api/v1/gpus
// Every GPU type with a live price, cheapest first.
const { UC, SOURCES, send, preflight, getJson, num } = require('../_lib');

module.exports = async (req, res) => {
  if (preflight(req, res)) return;
  try {
    const d = await getJson(UC + '/gpus');
    const gpus = (d.gpus || [])
      .filter((g) => g && num(g.cheapest_price_per_hour) > 0)
      .map((g) => ({
        id: g.id,
        name: g.name,
        vendor: g.vendor,
        class: g.class,
        vram_gb: num(g.vram_gb),
        cheapest_per_hour: num(g.cheapest_price_per_hour),
        cheapest_datacenter_per_hour: num(g.cheapest_datacenter_price_per_hour),
        cheapest_spot_per_hour: num(g.cheapest_spot_price_per_hour),
        clouds_in_stock: num(g.providers_in_stock)
      }))
      .sort((a, b) => a.cheapest_per_hour - b.cheapest_per_hour);
    send(res, 200, {
      fetched_at: new Date().toISOString(),
      currency: 'USD',
      unit: 'per GPU per hour, excluding VAT',
      count: gpus.length,
      gpus,
      source: SOURCES.live
    }, 60);
  } catch (e) {
    send(res, 502, { error: 'Live GPU prices are not reachable right now.', detail: String(e.message || e), source: SOURCES.live }, 0);
  }
};
