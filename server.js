const http = require('http');
const https = require('https');
const fs = require('fs');
const path = require('path');
const url = require('url');
const os = require('os');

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

function fetchYouTubeLiveChat(videoId, callback) {
  const options = {
    hostname: 'www.youtube.com',
    path: `/live_chat?v=${encodeURIComponent(videoId)}`,
    method: 'GET',
    headers: {
      'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Safari/537.36',
      'Accept-Language': 'en-US,en;q=0.9',
      'Cache-Control': 'no-cache'
    }
  };

  const req = https.request(options, (res) => {
    let body = '';
    res.on('data', chunk => body += chunk);
    res.on('end', () => {
      try {
        const key = 'ytInitialData';
        const idx = body.indexOf(key);
        if (idx === -1) return callback(null, []);

        const scriptEnd = body.indexOf('</script>', idx);
        if (scriptEnd === -1) return callback(null, []);

        let str = body.slice(idx, scriptEnd).trim();
        const eqIdx = str.indexOf('=');
        str = str.slice(eqIdx + 1).trim();
        if (str.endsWith(';')) str = str.slice(0, -1).trim();

        const json = JSON.parse(str);
        const actions = json?.contents?.liveChatRenderer?.actions ||
                        json?.continuationContents?.liveChatContinuation?.actions ||
                        [];
        const comments = [];
        for (const action of actions) {
          const item = action?.addChatItemAction?.item?.liveChatTextMessageRenderer ||
                       action?.addChatItemAction?.item?.liveChatPaidMessageRenderer;
          if (item) {
            const author = item?.authorName?.simpleText || 'Viewer';
            const text = item?.message?.runs?.map(r => r.text).join('') || '';
            const id = item?.id || (author + '_' + Date.now());
            comments.push({ id, author, text });
          }
        }
        callback(null, comments);
      } catch (err) {
        callback(null, []);
      }
    });
  });

  req.on('error', (err) => callback(err, []));
  req.setTimeout(6000, () => { req.destroy(); callback(new Error('Timeout'), []); });
  req.end();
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

  // YouTube live chat endpoint
  if (parsed.pathname === '/api/live-chat') {
    const videoId = parsed.query.v;
    if (!videoId) {
      res.writeHead(400, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ error: 'Missing v parameter' }));
      return;
    }
    fetchYouTubeLiveChat(videoId, (err, comments) => {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ success: !err, comments: comments || [] }));
    });
    return;
  }

  // Routes
  let reqPath = parsed.pathname;
  if (reqPath === '/' || reqPath === '/remote' || reqPath === '/remote/' || reqPath === '/control') reqPath = '/index.html';
  else if (reqPath === '/obs' || reqPath === '/obs/' || reqPath === '/overlay') reqPath = '/obs/index.html';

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
