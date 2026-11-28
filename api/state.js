// Serverless API for Vercel: State Endpoint
// Supports Vercel KV (Redis) if enabled, with in-memory fallback

let memoryState = {
  scene: 'arena',
  palette: 'dynamic',
  mode: 'starting',
  timerMin: 5,
  customMsg: '',
  ytLive: '',
  dummyViewers: false,
  arenaZoom: 1.0,
  updatedAt: Date.now()
};

async function getKvState() {
  const kvUrl = process.env.KV_REST_API_URL;
  const kvToken = process.env.KV_REST_API_TOKEN;
  if (!kvUrl || !kvToken) return memoryState;

  try {
    const res = await fetch(`${kvUrl}/get/mab_studio_state`, {
      headers: { Authorization: `Bearer ${kvToken}` }
    });
    if (res.ok) {
      const data = await res.json();
      if (data && data.result) {
        return typeof data.result === 'string' ? JSON.parse(data.result) : data.result;
      }
    }
  } catch (e) {}
  return memoryState;
}

async function setKvState(state) {
  const kvUrl = process.env.KV_REST_API_URL;
  const kvToken = process.env.KV_REST_API_TOKEN;
  if (!kvUrl || !kvToken) {
    Object.assign(memoryState, state, { updatedAt: Date.now() });
    return memoryState;
  }

  try {
    const payload = JSON.stringify(state);
    await fetch(`${kvUrl}/set/mab_studio_state`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${kvToken}`, 'Content-Type': 'application/json' },
      body: payload
    });
    Object.assign(memoryState, state);
  } catch (e) {
    Object.assign(memoryState, state);
  }
  return memoryState;
}

module.exports = async (req, res) => {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');

  if (req.method === 'OPTIONS') {
    res.status(204).end();
    return;
  }

  if (req.method === 'POST') {
    try {
      const data = typeof req.body === 'string' ? JSON.parse(req.body) : (req.body || {});
      const current = await getKvState();
      const updated = Object.assign({}, current, data, { updatedAt: Date.now() });
      await setKvState(updated);
      res.status(200).json({ success: true, state: updated });
    } catch (e) {
      res.status(400).json({ error: 'Invalid JSON payload' });
    }
    return;
  }

  // GET
  const state = await getKvState();
  res.status(200).json(state);
};
