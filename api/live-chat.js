// Serverless API for Vercel & Node: Hybrid YouTube Live Chat (Official Data API v3 + Unlimited Continuation Scraper)
const https = require('https');

const DEFAULT_HEADERS = {
  'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Safari/537.36',
  'Accept-Language': 'en-US,en;q=0.9',
  'Cache-Control': 'no-cache'
};

/**
 * Perform an HTTPS GET or POST request with redirect handling and a 6s timeout.
 */
function httpsRequest(url, { method = 'GET', headers = {}, body = null, redirects = 0 } = {}) {
  return new Promise((resolve, reject) => {
    const parsed = new URL(url);
    const reqHeaders = { ...DEFAULT_HEADERS, ...headers };
    if (body !== null) {
      reqHeaders['Content-Length'] = Buffer.byteLength(body);
    }

    const req = https.request({
      hostname: parsed.hostname,
      path: parsed.pathname + parsed.search,
      method,
      headers: reqHeaders
    }, (res) => {
      if (res.statusCode >= 300 && res.statusCode < 400 && res.headers.location && redirects < 5) {
        let loc = res.headers.location;
        if (loc.startsWith('/')) loc = `https://${parsed.hostname}${loc}`;
        return httpsRequest(loc, { method, headers, body, redirects: redirects + 1 }).then(resolve).catch(reject);
      }

      let data = '';
      res.on('data', chunk => data += chunk);
      res.on('end', () => resolve({ statusCode: res.statusCode, body: data }));
    });

    req.on('error', reject);
    req.setTimeout(6000, () => {
      req.destroy();
      reject(new Error('Request timeout'));
    });
    if (body !== null) req.write(body);
    req.end();
  });
}

/**
 * Resolve channel handle (@Channel), channel URL, or video URL to a canonical 11-char Video ID.
 * For channel handles/URLs, returns '' if the channel is not currently live.
 */
async function resolveToVideoId(input) {
  if (!input) return '';
  input = input.trim();

  const isChannelTarget = input.includes('@') || input.includes('/channel/');
  const idMatch = input.match(/(?:v=|\/live\/|\/watch\?v=|youtu\.be\/|^)([a-zA-Z0-9_-]{11})/);
  if (idMatch && !isChannelTarget) {
    return idMatch[1];
  }

  let targetUrl = input;
  if (!targetUrl.startsWith('http')) {
    if (targetUrl.startsWith('@')) targetUrl = `https://www.youtube.com/${targetUrl}/live`;
    else targetUrl = `https://www.youtube.com/watch?v=${targetUrl}`;
  } else if (isChannelTarget && !targetUrl.includes('/live') && !targetUrl.includes('watch?v=')) {
    targetUrl = targetUrl.replace(/\/+$/, '') + '/live';
  }

  try {
    const res = await httpsRequest(targetUrl);
    const body = res.body || '';
    if (isChannelTarget) {
      const isLiveNow = /"isLiveNow"\s*:\s*true/.test(body) || /"isLive"\s*:\s*true/.test(body);
      if (!isLiveNow) return '';
    }
    const m = body.match(/"videoId":"([a-zA-Z0-9_-]{11})"/);
    if (m) return m[1];
  } catch (e) {}

  return (!isChannelTarget && idMatch) ? idMatch[1] : '';
}

/**
 * Extract normalized comment objects from YouTube liveChat actions array.
 */
function extractCommentsFromActions(actions = []) {
  const comments = [];
  for (const action of actions) {
    const item = action?.addChatItemAction?.item?.liveChatTextMessageRenderer;
    const paidItem = action?.addChatItemAction?.item?.liveChatPaidMessageRenderer;

    if (item) {
      const author = item?.authorName?.simpleText || 'Viewer';
      const text = item?.message?.runs?.map(r => r.text || r.emoji?.shortcuts?.[0] || '').join('') || '';
      const id = item?.id || `${author}_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
      comments.push({ id, author, text, isSuperChat: false });
    } else if (paidItem) {
      const author = paidItem?.authorName?.simpleText || 'SuperChatter';
      const amount = paidItem?.purchaseAmountText?.simpleText;
      const msg = paidItem?.message?.runs?.map(r => r.text || r.emoji?.shortcuts?.[0] || '').join('') || '';
      const text = (amount ? `[${amount}] ` : '') + msg;
      const id = paidItem?.id || `${author}_${Date.now()}`;
      comments.push({ id, author, text, isSuperChat: true });
    }
  }
  return comments;
}

function extractNextContinuation(continuations = []) {
  for (const c of continuations) {
    const data = c?.invalidationContinuationData ||
                 c?.timedContinuationData ||
                 c?.reloadContinuationData ||
                 c?.liveChatReplayContinuationData;
    if (data?.continuation) return data.continuation;
  }
  return '';
}

/**
 * Primary mode: Official YouTube Data API v3.
 */
async function fetchWithOfficialApi({ videoId, apiKey, liveChatId, pageToken }) {
  let activeChatId = liveChatId;
  if (!activeChatId) {
    const videoUrl = `https://www.googleapis.com/youtube/v3/videos?part=liveStreamingDetails&id=${encodeURIComponent(videoId)}&key=${encodeURIComponent(apiKey)}`;
    const videoRes = await httpsRequest(videoUrl);
    const videoJson = JSON.parse(videoRes.body || '{}');
    if (videoRes.statusCode !== 200) {
      const reason = videoJson?.error?.errors?.[0]?.reason || videoJson?.error?.message || `HTTP ${videoRes.statusCode}`;
      throw new Error(`API videos.list failed: ${reason}`);
    }
    activeChatId = videoJson?.items?.[0]?.liveStreamingDetails?.activeLiveChatId;
    if (!activeChatId) {
      throw new Error('No activeLiveChatId found for this video');
    }
  }

  let chatUrl = `https://www.googleapis.com/youtube/v3/liveChat/messages?liveChatId=${encodeURIComponent(activeChatId)}&part=snippet,authorDetails&maxResults=200&key=${encodeURIComponent(apiKey)}`;
  if (pageToken) {
    chatUrl += `&pageToken=${encodeURIComponent(pageToken)}`;
  }

  const chatRes = await httpsRequest(chatUrl);
  const chatJson = JSON.parse(chatRes.body || '{}');
  if (chatRes.statusCode !== 200) {
    const reason = chatJson?.error?.errors?.[0]?.reason || chatJson?.error?.message || `HTTP ${chatRes.statusCode}`;
    throw new Error(`API liveChatMessages.list failed: ${reason}`);
  }

  const comments = (chatJson.items || []).map(item => {
    const snippet = item.snippet || {};
    const author = item.authorDetails?.displayName || 'Viewer';
    const isSuperChat = snippet.type === 'superChatEvent' || snippet.type === 'superStickerEvent';
    let text = snippet.displayMessage || '';
    if (snippet.type === 'superChatEvent' && snippet.superChatDetails) {
      const amt = snippet.superChatDetails.amountDisplayString;
      const msg = snippet.superChatDetails.userComment || text;
      text = amt ? `[${amt}] ${msg}` : msg;
    }
    return {
      id: item.id,
      author,
      text,
      isSuperChat
    };
  });

  return {
    source: 'api',
    videoId,
    liveChatId: activeChatId,
    nextPageToken: chatJson.nextPageToken || pageToken || '',
    pollingIntervalMs: Math.max(3000, Number(chatJson.pollingIntervalMillis) || 5000),
    comments
  };
}

/**
 * Backup mode: Unlimited YouTube InnerTube Continuation Scraper.
 */
async function fetchWithScraper({ videoId, continuation, innertubeKey }) {
  if (continuation && innertubeKey) {
    try {
      const postUrl = `https://www.youtube.com/youtubei/v1/live_chat/get_live_chat?key=${encodeURIComponent(innertubeKey)}`;
      const payload = JSON.stringify({
        context: {
          client: {
            clientName: 'WEB',
            clientVersion: '2.20240229.01.00'
          }
        },
        continuation
      });
      const res = await httpsRequest(postUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: payload
      });
      if (res.statusCode === 200) {
        const json = JSON.parse(res.body || '{}');
        const lc = json?.continuationContents?.liveChatContinuation;
        if (lc) {
          const comments = extractCommentsFromActions(lc.actions || []);
          const nextCont = extractNextContinuation(lc.continuations || []);
          return {
            source: 'scraper',
            videoId,
            continuation: nextCont || continuation,
            innertubeKey,
            pollingIntervalMs: 3500,
            comments
          };
        }
      }
    } catch (e) {
      // Fall through to fresh HTML fetch if continuation expired
    }
  }

  const url = `https://www.youtube.com/live_chat?v=${encodeURIComponent(videoId)}`;
  const res = await httpsRequest(url);
  const b = res.body || '';

  const keyMatch = b.match(/"INNERTUBE_API_KEY":"([^"]+)"/);
  const extractedKey = keyMatch ? keyMatch[1] : '';

  const idx = b.indexOf('ytInitialData');
  if (idx === -1) {
    return { source: 'scraper', videoId, continuation: '', innertubeKey: extractedKey, pollingIntervalMs: 4000, comments: [] };
  }

  const scriptEnd = b.indexOf('</script>', idx);
  if (scriptEnd === -1) {
    return { source: 'scraper', videoId, continuation: '', innertubeKey: extractedKey, pollingIntervalMs: 4000, comments: [] };
  }

  let str = b.slice(idx, scriptEnd).trim();
  const eqIdx = str.indexOf('=');
  str = str.slice(eqIdx + 1).trim();
  if (str.endsWith(';')) str = str.slice(0, -1).trim();

  let json = null;
  try {
    json = JSON.parse(str);
  } catch (e) {
    return { source: 'scraper', videoId, continuation: '', innertubeKey: extractedKey, pollingIntervalMs: 4000, comments: [] };
  }

  const renderer = json?.contents?.liveChatRenderer || json?.continuationContents?.liveChatContinuation || {};
  const comments = extractCommentsFromActions(renderer.actions || []);
  const nextCont = extractNextContinuation(renderer.continuations || []);

  return {
    source: 'scraper',
    videoId,
    continuation: nextCont,
    innertubeKey: extractedKey,
    pollingIntervalMs: 3500,
    comments
  };
}

/**
 * Hybrid orchestrator: tries Official YouTube API when apiKey is supplied,
 * and transparently falls back to the unlimited Continuation Scraper on missing key, quota exhaustion, or error.
 */
async function getHybridLiveChat({ input, apiKey = '', liveChatId = '', pageToken = '', continuation = '', innertubeKey = '', cachedVideoId = '' }) {
  const videoId = (cachedVideoId && /^[a-zA-Z0-9_-]{11}$/.test(cachedVideoId))
    ? cachedVideoId
    : await resolveToVideoId(input);

  if (!videoId) {
    return {
      source: 'offline',
      isLive: false,
      videoId: '',
      pollingIntervalMs: 15000,
      comments: []
    };
  }

  const resolvedApiKey = (apiKey && apiKey.trim()) || (process.env.YOUTUBE_API_KEY || '').trim();
  let fallbackReason = '';

  if (resolvedApiKey) {
    try {
      const apiRes = await fetchWithOfficialApi({
        videoId,
        apiKey: resolvedApiKey,
        liveChatId,
        pageToken
      });
      return { isLive: true, ...apiRes };
    } catch (err) {
      fallbackReason = err.message;
    }
  }

  const result = await fetchWithScraper({ videoId, continuation, innertubeKey });
  result.isLive = true;
  if (fallbackReason) {
    result.fallbackReason = fallbackReason;
  }
  return result;
}

const handler = async (req, res) => {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');

  if (req.method === 'OPTIONS') {
    res.status(204).end();
    return;
  }

  const q = req.query || {};
  const input = q.v || q.videoId || q.url;
  if (!input) {
    res.status(400).json({ error: 'Missing ?v= parameter' });
    return;
  }

  try {
    const result = await getHybridLiveChat({
      input,
      apiKey: q.apiKey || '',
      liveChatId: q.liveChatId || '',
      pageToken: q.pageToken || '',
      continuation: q.continuation || '',
      innertubeKey: q.innertubeKey || '',
      cachedVideoId: q.cachedVideoId || ''
    });
    res.status(200).json({
      success: true,
      count: result.comments.length,
      ...result
    });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message, comments: [] });
  }
};

module.exports = handler;
module.exports.getHybridLiveChat = getHybridLiveChat;
module.exports.resolveToVideoId = resolveToVideoId;
