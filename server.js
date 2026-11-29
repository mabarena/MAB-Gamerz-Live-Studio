const http = require('http');
const fs = require('fs');
const path = require('path');
const url = require('url');
const os = require('os');

// Load local .env file if present (no external dependencies required)
try {
  const envPath = path.join(__dirname, '.env');
  if (fs.existsSync(envPath)) {
    for (const line of fs.readFileSync(envPath, 'utf8').split(/\r?\n/)) {
      const m = line.match(/^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)\s*$/);
      if (m && !process.env[m[1]]) {
        process.env[m[1]] = m[2].replace(/^['"]|['"]$/g, '');
      }
    }
  }
} catch (e) {}

const { getHybridLiveChat } = require('./api/live-chat');

const port = process.env.PORT || 3000;

// Shared Live State
let liveState = {
  scene: 'arena',
  palette: 'dynamic',
  mode: 'starting',
  layout: 'auto',
  timerMin: 5,
  customMsg: '',
  ytLive: '',
  ytApiKey: '',
  clean: false,
  arenaZoom: 1.0,
  dummyViewers: false
};

// Connected SSE Clients (OBS Overlays & Remote Controllers)
let sseClients = [];

function broadcastState(senderRes = null) {
  const payload = `data: ${JSON.stringify(liveState)}\n\n`;
  sseClients = sseClients.filter((client) => {
    try {
      client.write(payload);
      return true;
    } catch (e) {
      return false;
    }
  });
}

function getLocalIp() {
  const interfaces = os.networkInterfaces();
  for (const name of Object.keys(interfaces)) {
    for (const iface of interfaces[name]) {
      if (iface.family === 'IPv4' && !iface.internal) {
        return iface.address;
      }
    }
  }
  return 'localhost';
}

const server = http.createServer((req, res) => {
  const parsed = url.parse(req.url, true);

  // CORS headers
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');

  if (req.method === 'OPTIONS') {
    res.writeHead(204);
    res.end();
    return;
  }

  // SSE Real-time Events Stream
  if (parsed.pathname === '/api/events') {
    res.writeHead(200, {
      'Content-Type': 'text/event-stream',
      'Cache-Control': 'no-cache',
      'Connection': 'keep-alive'
    });
    res.write(`data: ${JSON.stringify(liveState)}\n\n`);
    sseClients.push(res);
    req.on('close', () => {
      sseClients = sseClients.filter(c => c !== res);
    });
    return;
  }

  // Get current state
  if (parsed.pathname === '/api/state' && req.method === 'GET') {
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify(liveState));
    return;
  }

  // Update state from Remote
  if (parsed.pathname === '/api/state' && req.method === 'POST') {
    let body = '';
    req.on('data', chunk => body += chunk);
    req.on('end', () => {
      try {
        const data = JSON.parse(body);
        Object.assign(liveState, data);
        broadcastState(res);
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ success: true, state: liveState }));
      } catch (e) {
        res.writeHead(400, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ error: 'Invalid JSON' }));
      }
    });
    return;
  }

  // YouTube live chat endpoint (Hybrid: Official API v3 + Continuation Scraper)
  if (parsed.pathname === '/api/live-chat') {
    const q = parsed.query || {};
    const input = q.v || q.videoId || q.url;
    if (!input) {
      res.writeHead(400, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ error: 'Missing ?v= parameter' }));
      return;
    }
    getHybridLiveChat({
      input,
      apiKey: q.apiKey || '',
      liveChatId: q.liveChatId || '',
      pageToken: q.pageToken || '',
      continuation: q.continuation || '',
      innertubeKey: q.innertubeKey || '',
      cachedVideoId: q.cachedVideoId || ''
    }).then((result) => {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ success: true, count: result.comments.length, ...result }));
    }).catch((err) => {
      res.writeHead(500, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ success: false, error: err.message, comments: [] }));
    });
    return;
  }

  // Routes (Strictly 2 screens: Remote & View)
  let reqPath = parsed.pathname;
  if (reqPath === '/' || reqPath === '/remote' || reqPath === '/remote/' || reqPath === '/control') reqPath = '/index.html';
  else if (reqPath === '/view' || reqPath === '/view/' || reqPath === '/obs' || reqPath === '/obs/' || reqPath === '/overlay') reqPath = '/view.html';

  let filePath = path.join(__dirname, reqPath);
  fs.readFile(filePath, (err, data) => {
    if (err) {
      res.writeHead(404, { 'Content-Type': 'text/plain' });
      res.end('Not found');
      return;
    }
    let ext = path.extname(filePath);
    let contentType = 'text/plain';
    if (ext === '.html') contentType = 'text/html';
    else if (ext === '.json') contentType = 'application/json';
    else if (ext === '.js') contentType = 'application/javascript';
    else if (ext === '.svg') contentType = 'image/svg+xml';
    else if (ext === '.png') contentType = 'image/png';
    else if (ext === '.css') contentType = 'text/css';

    res.writeHead(200, { 'Content-Type': contentType });
    res.end(data);
  });
});

server.listen(port, () => {
  const localIp = getLocalIp();
  console.log(`===================================================`);
  console.log(`  MAB Gamerz Live Studio Server Running!`);
  console.log(`  📺 OBS Browser Source URL: http://localhost:${port}/obs?clean=1`);
  console.log(`  📱 Mobile Remote Controller: http://${localIp}:${port}/`);
  console.log(`===================================================`);
});
