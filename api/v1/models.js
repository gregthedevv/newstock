// GET /api/v1/models
// Price per token for AI models, read from OpenRouter's public model list.
// Default: the newest paid text model from each of 8 labs. ?all=1 for every paid text model, ?id=<model id> for one.
const { OR_MODELS, SOURCES, send, preflight, getJson, num } = require('../_lib');

const LABS = ['openai', 'anthropic', 'google', 'x-ai', 'deepseek', 'meta-llama', 'mistralai', 'qwen'];

function paidText(m) {
  const a = m.architecture || {};
  const out = a.output_modalities || [];
  return m && m.id && m.id.indexOf(':free') < 0 && !/guard|embed|moderation|rerank/i.test(m.id) && out.length === 1 && out[0] === 'text' &&
    num(m.pricing && m.pricing.completion) > 0;
}

function shape(m) {
  const p = m.pricing || {};
  return {
    id: m.id,
    name: String(m.name || m.id).replace(/^[^:]+:\s*/, ''),
    lab: m.id.split('/')[0],
    input_per_mtok: +(num(p.prompt) * 1e6).toFixed(4),
    output_per_mtok: +(num(p.completion) * 1e6).toFixed(4),
    context_length: num(m.context_length),
    created: m.created ? new Date(m.created * 1000).toISOString().slice(0, 10) : null,
    url: 'https://openrouter.ai/' + m.id
  };
}

module.exports = async (req, res) => {
  if (preflight(req, res)) return;
  try {
    const q = req.query || {};
    const d = await getJson(OR_MODELS);
    const all = (d.data || []).filter(paidText).sort((a, b) => (b.created || 0) - (a.created || 0));
    let models;
    if (q.id) {
      models = all.filter((m) => m.id === String(q.id)).map(shape);
    } else if (q.all) {
      models = all.map(shape);
    } else {
      models = LABS.map((lab) => all.find((m) => m.id.split('/')[0] === lab)).filter(Boolean).map(shape);
    }
    send(res, 200, {
      fetched_at: new Date().toISOString(),
      currency: 'USD',
      unit: 'per 1 million tokens',
      count: models.length,
      models,
      source: SOURCES.models
    }, 300);
  } catch (e) {
    send(res, 502, { error: 'Model prices are not reachable right now.', detail: String(e.message || e), source: SOURCES.models }, 0);
  }
};
