// Serverless API for Vercel: State Endpoint
// Supports GET and POST for remote controller sync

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

module.exports = (req, res) => {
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
      Object.assign(memoryState, data, { updatedAt: Date.now() });
      res.status(200).json({ success: true, state: memoryState });
    } catch (e) {
      res.status(400).json({ error: 'Invalid JSON payload' });
    }
    return;
  }

  // GET
  res.status(200).json(memoryState);
};
