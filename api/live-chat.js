// Serverless API for Vercel: YouTube Live Chat Scraper / Relay
const https = require('https');

function fetchYouTubeLiveChat(videoId, callback) {
  const options = {
    hostname: 'www.youtube.com',
    path: `/live_chat?v=${encodeURIComponent(videoId)}`,
    method: 'GET',
    headers: {
      'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
      'Accept-Language': 'en-US,en;q=0.9',
    }
  };

  const req = https.request(options, (res) => {
    let body = '';
    res.on('data', chunk => body += chunk);
    res.on('end', () => {
      try {
        const match = body.match(/window\["ytInitialData"\]\s*=\s*({.+?});<\/script>/s) ||
                      body.match(/var ytInitialData\s*=\s*({.+?});<\/script>/s);
        if (!match) {
          callback(null, []);
          return;
        }
        const data = JSON.parse(match[1]);
        const actions = data?.contents?.liveChatRenderer?.actions || [];
        const comments = [];
        for (const action of actions) {
          const item = action?.addChatItemAction?.item?.liveChatTextMessageRenderer;
          if (item) {
            const author = item?.authorName?.simpleText || 'Viewer';
            const text = item?.message?.runs?.map(r => r.text).join('') || '';
            const id = item?.id || (author + '_' + Date.now());
            comments.push({ id, author, text });
          }
        }
        callback(null, comments);
      } catch (err) {
        callback(err, []);
      }
    });
  });

  req.on('error', (err) => callback(err, []));
  req.end();
}

module.exports = (req, res) => {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');

  if (req.method === 'OPTIONS') {
    res.status(204).end();
    return;
  }

  const videoId = req.query.v || req.query.videoId;
  if (!videoId) {
    res.status(400).json({ error: 'Missing ?v=videoId query parameter' });
    return;
  }

  fetchYouTubeLiveChat(videoId, (err, comments) => {
    if (err) {
      res.status(500).json({ error: 'Failed to fetch live chat', details: err.message });
      return;
    }
    res.status(200).json({ success: true, count: comments.length, comments });
  });
};
