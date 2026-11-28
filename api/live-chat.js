// Serverless API for Vercel & Node: Robust YouTube Live Chat Scraper / Relay
const https = require('https');

function fetchHttp(url) {
  return new Promise((resolve, reject) => {
    const parsed = new URL(url);
    const options = {
      hostname: parsed.hostname,
      path: parsed.pathname + parsed.search,
      method: 'GET',
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Safari/537.36',
        'Accept-Language': 'en-US,en;q=0.9',
        'Cache-Control': 'no-cache'
      }
    };

    const req = https.request(options, (res) => {
      // Handle redirects (e.g. @channel/live -> watch?v=...)
      if (res.statusCode >= 300 && res.statusCode < 400 && res.headers.location) {
        let loc = res.headers.location;
        if (loc.startsWith('/')) loc = 'https://www.youtube.com' + loc;
        return fetchHttp(loc).then(resolve).catch(reject);
      }

      let body = '';
      res.on('data', chunk => body += chunk);
      res.on('end', () => resolve({ statusCode: res.statusCode, body }));
    });

    req.on('error', reject);
    req.setTimeout(6000, () => {
      req.destroy();
      reject(new Error('Request timeout'));
    });
    req.end();
  });
}

// Resolve channel handle (@Channel) or URL to canonical 11-char Video ID
async function resolveToVideoId(input) {
  if (!input) return '';
  input = input.trim();
  
  // Standard 11-char ID
  const idMatch = input.match(/(?:v=|\/live\/|\/watch\?v=|youtu\.be\/|^)([a-zA-Z0-9_-]{11})/);
  if (idMatch && !input.includes('@') && !input.includes('/channel/')) {
    return idMatch[1];
  }

  // Handle URL or channel URL: e.g. https://youtube.com/@Channel/live
  let targetUrl = input;
  if (!targetUrl.startsWith('http')) {
    if (targetUrl.startsWith('@')) targetUrl = `https://www.youtube.com/${targetUrl}/live`;
    else targetUrl = `https://www.youtube.com/watch?v=${targetUrl}`;
  }

  try {
    const res = await fetchHttp(targetUrl);
    const m = res.body.match(/\"videoId\":\"([a-zA-Z0-9_-]{11})\"/);
    if (m) return m[1];
  } catch (e) {}

  return idMatch ? idMatch[1] : input;
}

// Extract live chat comments from YouTube live_chat HTML
async function getLiveChatComments(videoId) {
  const url = `https://www.youtube.com/live_chat?v=${encodeURIComponent(videoId)}`;
  const res = await fetchHttp(url);
  const b = res.body;

  const key = 'ytInitialData';
  const idx = b.indexOf(key);
  if (idx === -1) return [];

  const scriptEnd = b.indexOf('</script>', idx);
  if (scriptEnd === -1) return [];

  let str = b.slice(idx, scriptEnd).trim();
  const eqIdx = str.indexOf('=');
  str = str.slice(eqIdx + 1).trim();
  if (str.endsWith(';')) str = str.slice(0, -1).trim();

  let json = null;
  try {
    json = JSON.parse(str);
  } catch (e) {
    return [];
  }

  const actions = json?.contents?.liveChatRenderer?.actions ||
                  json?.continuationContents?.liveChatContinuation?.actions ||
                  [];

  const comments = [];
  for (const action of actions) {
    const item = action?.addChatItemAction?.item?.liveChatTextMessageRenderer;
    const paidItem = action?.addChatItemAction?.item?.liveChatPaidMessageRenderer;
    
    if (item) {
      const author = item?.authorName?.simpleText || 'Viewer';
      const text = item?.message?.runs?.map(r => r.text).join('') || '';
      const id = item?.id || (author + '_' + Date.now() + Math.random().toString(36).substr(2, 4));
      comments.push({ id, author, text, isSuperChat: false });
    } else if (paidItem) {
      const author = paidItem?.authorName?.simpleText || 'SuperChatter';
      const text = (paidItem?.purchaseAmountText?.simpleText ? `[${paidItem.purchaseAmountText.simpleText}] ` : '') +
                   (paidItem?.message?.runs?.map(r => r.text).join('') || '');
      const id = paidItem?.id || (author + '_' + Date.now());
      comments.push({ id, author, text, isSuperChat: true });
    }
  }

  return comments;
}

module.exports = async (req, res) => {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');

  if (req.method === 'OPTIONS') {
    res.status(204).end();
    return;
  }

  const input = req.query.v || req.query.videoId || req.query.url;
  if (!input) {
    res.status(400).json({ error: 'Missing ?v= parameter' });
    return;
  }

  try {
    const videoId = await resolveToVideoId(input);
    const comments = await getLiveChatComments(videoId);
    res.status(200).json({
      success: true,
      videoId,
      count: comments.length,
      comments
    });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message, comments: [] });
  }
};
