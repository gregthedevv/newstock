// GET /api/v1
// Lists the Quantum API routes.
const { SOURCES, send, preflight } = require('../_lib');

module.exports = (req, res) => {
  if (preflight(req, res)) return;
  send(res, 200, {
    name: 'Quantum API',
    version: '1',
    auth: 'None. Free to call.',
    routes: {
      '/api/v1/gpus': 'Every GPU type with a live price, cheapest first.',
      '/api/v1/offers?gpu=h100&max_price=3&limit=20': 'In-stock on-demand offers per cloud, cheapest first. All parameters are optional; limit is 1 to 200.',
      '/api/v1/pick?gpu=h100&max_price=2.5&min_count=1': 'The cheapest in-stock offer that fits your limits, with the reason and the next options.',
      '/api/v1/history?gpu=nvidia-h100&weeks=52': 'Weekly price history for one GPU: on-demand lowest, median and highest, and the spot median.',
      '/api/v1/models': 'Price per token for the newest text model from 8 AI labs. Add ?all=1 for every paid text model, or ?id=<model id> for one.',
      '/api/v1/market': 'Lowest, median and highest on-demand price for the 10 tracked GPU types in the newest week. Add ?all=1 for every GPU type.'
    },
    sources: [SOURCES.live, SOURCES.market, SOURCES.models]
  }, 3600);
};
