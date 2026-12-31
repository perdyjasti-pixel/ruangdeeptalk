/*! Copyright (c) 2026 Perdy. All Rights Reserved. */
/* Global Permanent Realtime Visitor Tracker API
 * Supports Vercel KV / Upstash Redis REST API (100% permanent & global across all visitors)
 * Automatically uses KV_REST_API_URL + KV_REST_API_TOKEN or UPSTASH_REDIS_REST_URL + UPSTASH_REDIS_REST_TOKEN.
 */

const { getClientIp, isAllowedOrigin, applyApiSecurityHeaders, createRateLimiter } = require('./_guard');

const ONLINE_TTL_MS = 60 * 1000;
const READ_CACHE_MS = 5 * 1000;
const MAX_RECENT = 20;

const checkPostLimit = createRateLimiter({
  name: 'track_post',
  burstLimit: 12,
  burstWindowMs: 10 * 1000,
  minuteLimit: 40,
  hourLimit: 300,
  banMs: 2 * 60 * 1000,
  maxIps: 3000
});
const checkGetLimit = createRateLimiter({
  name: 'track_get',
  burstLimit: 10,
  burstWindowMs: 10 * 1000,
  minuteLimit: 45,
  hourLimit: 900,
  banMs: 60 * 1000,
  maxIps: 3000
});

const ALLOWED_REFS = new Set([
  'Langsung',
  'Google Search',
  'WhatsApp',
  'Instagram',
  'TikTok',
  'Facebook',
  'X / Twitter',
  'Internal',
  'Lainnya'
]);

function getRedisConfig() {
  const url = (process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL || '').trim().replace(/\/+$/, '');
  const token = (process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN || '').trim();
  if (!url || !token) return null;
  return { url, token };
}

async function redisPipeline(cfg, commands) {
  const res = await fetch(`${cfg.url}/pipeline`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${cfg.token}`,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify(commands),
    signal: AbortSignal.timeout(6000)
  });
  if (!res.ok) throw new Error(`REDIS_${res.status}`);
  return res.json();
}

function arrToNumMap(arr) {
  const out = {};
  if (!Array.isArray(arr)) return out;
  for (let i = 0; i < arr.length - 1; i += 2) {
    out[String(arr[i])] = Number(arr[i + 1]) || 0;
  }
  return out;
}

function getDateParts(ts = Date.now()) {
  const wib = new Date(ts + 7 * 60 * 60 * 1000);
  const yyyy = wib.getUTCFullYear();
  const mm = String(wib.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(wib.getUTCDate()).padStart(2, '0');
  const hh = String(wib.getUTCHours()).padStart(2, '0');
  return {
    day: `${yyyy}-${mm}-${dd}`,
    month: `${yyyy}-${mm}`,
    year: `${yyyy}`,
    hour: hh
  };
}

function classifyReferrer(ref) {
  const r = String(ref || '').toLowerCase();
  if (!r) return 'Langsung';
  if (r.includes('google.')) return 'Google Search';
  if (r.includes('whatsapp') || r.includes('wa.me')) return 'WhatsApp';
  if (r.includes('instagram')) return 'Instagram';
  if (r.includes('tiktok')) return 'TikTok';
  if (r.includes('facebook') || r.includes('fb.')) return 'Facebook';
  if (r.includes('t.co') || r.includes('twitter') || r.includes('x.com')) return 'X / Twitter';
  if (r.includes('ruangdeeptalk.my.id') || r.includes('vercel.app')) return 'Internal';
  return 'Lainnya';
}

function normalizePage(raw) {
  let p = String(raw || '/').split('?')[0].split('#')[0].trim();
  p = p.replace(/[^a-zA-Z0-9._/-]/g, '');
  if (!p.startsWith('/')) p = '/' + p;
  if (p === '/index.html' || p === '') return '/';
  return p.slice(0, 80);
}

function inc(obj, key) {
  obj[key] = (obj[key] || 0) + 1;
}

// Fallback warm-memory store (used only when KV/Upstash Redis is not yet configured)
const memStore = globalThis.__RD_ANALYTICS_STORE__ || {
  total: 0,
  daily: {},
  monthly: {},
  yearly: {},
  hourly: {},
  pages: {},
  referrers: {},
  devices: { Mobile: 0, Desktop: 0 },
  countries: {},
  recentEvents: [],
  activeSessions: {}
};
globalThis.__RD_ANALYTICS_STORE__ = memStore;

const readCache = globalThis.__RD_ANALYTICS_CACHE__ || { ts: 0, stats: null, source: '' };
globalThis.__RD_ANALYTICS_CACHE__ = readCache;

function recordFallbackMemory(doc, sid) {
  const now = doc.ts;
  memStore.total += 1;
  inc(memStore.daily, doc.day);
  inc(memStore.monthly, doc.month);
  inc(memStore.yearly, doc.year);
  if (!memStore.hourly[doc.day]) memStore.hourly[doc.day] = {};
  inc(memStore.hourly[doc.day], doc.hour);
  inc(memStore.pages, doc.page);
  if (doc.refGroup !== 'Internal') inc(memStore.referrers, doc.refGroup);
  inc(memStore.devices, doc.device);
  if (doc.country) inc(memStore.countries, doc.country);
  memStore.recentEvents.unshift({
    id: `m_${now}_${Math.random().toString(36).slice(2, 6)}`,
    page: doc.page,
    refGroup: doc.refGroup,
    device: doc.device,
    country: doc.country,
    ts: now
  });
  if (memStore.recentEvents.length > MAX_RECENT) {
    memStore.recentEvents = memStore.recentEvents.slice(0, MAX_RECENT);
  }
  if (sid) {
    memStore.activeSessions[sid] = { ts: now, page: doc.page, device: doc.device, country: doc.country };
  }
}

function buildFallbackStats() {
  const now = Date.now();
  const { day: todayWib } = getDateParts(now);
  const cutoff = now - ONLINE_TTL_MS;
  for (const [k, v] of Object.entries(memStore.activeSessions)) {
    if (!v || v.ts < cutoff) delete memStore.activeSessions[k];
  }
  return {
    total: memStore.total,
    onlineNow: Object.keys(memStore.activeSessions).length,
    daily: memStore.daily,
    monthly: memStore.monthly,
    yearly: memStore.yearly,
    hourlyToday: memStore.hourly[todayWib] || {},
    pages: memStore.pages,
    referrers: memStore.referrers,
    devices: memStore.devices,
    countries: memStore.countries,
    recentEvents: memStore.recentEvents.slice(0, MAX_RECENT),
    serverTime: now,
    todayWib
  };
}

async function fetchRedisStats(cfg) {
  const now = Date.now();
  const { day: todayWib } = getDateParts(now);
  const cutoff = now - ONLINE_TTL_MS;

  const results = await redisPipeline(cfg, [
    ['GET', 'rd:total'],
    ['HGETALL', 'rd:daily'],
    ['HGETALL', 'rd:monthly'],
    ['HGETALL', 'rd:yearly'],
    ['HGETALL', `rd:hourly:${todayWib}`],
    ['HGETALL', 'rd:pages'],
    ['HGETALL', 'rd:referrers'],
    ['HGETALL', 'rd:devices'],
    ['HGETALL', 'rd:countries'],
    ['LRANGE', 'rd:recent', 0, MAX_RECENT - 1],
    ['ZREMRANGEBYSCORE', 'rd:presence', '-inf', cutoff],
    ['ZCARD', 'rd:presence']
  ]);

  const val = (i) => (results && results[i] ? results[i].result : null);
  const recentRaw = Array.isArray(val(9)) ? val(9) : [];
  const recentEvents = [];
  for (const item of recentRaw) {
    try {
      const parsed = typeof item === 'string' ? JSON.parse(item) : item;
      if (parsed && parsed.ts) recentEvents.push(parsed);
    } catch {}
  }
  const devices = { Mobile: 0, Desktop: 0, ...arrToNumMap(val(7)) };

  return {
    total: Number(val(0)) || 0,
    onlineNow: Number(val(11)) || 0,
    daily: arrToNumMap(val(1)),
    monthly: arrToNumMap(val(2)),
    yearly: arrToNumMap(val(3)),
    hourlyToday: arrToNumMap(val(4)),
    pages: arrToNumMap(val(5)),
    referrers: arrToNumMap(val(6)),
    devices,
    countries: arrToNumMap(val(8)),
    recentEvents,
    serverTime: now,
    todayWib
  };
}

module.exports = async function handler(req, res) {
  applyApiSecurityHeaders(res, 'no-store');
  const ip = getClientIp(req);
  const cfg = getRedisConfig();

  if (req.method === 'GET') {
    const limit = checkGetLimit(ip);
    if (!limit.allowed) {
      res.setHeader('Retry-After', String(limit.retryAfter));
      res.status(429).json({ error: limit.reason });
      return;
    }

    const now = Date.now();
    if (cfg && readCache.stats && readCache.source === 'redis-global-realtime' && (now - readCache.ts) < READ_CACHE_MS) {
      res.status(200).json({ source: 'redis-global-realtime', cached: true, stats: readCache.stats });
      return;
    }

    if (cfg) {
      try {
        const stats = await fetchRedisStats(cfg);
        readCache.ts = now;
        readCache.stats = stats;
        readCache.source = 'redis-global-realtime';
        res.status(200).json({ source: 'redis-global-realtime', stats });
        return;
      } catch (err) {
        res.status(200).json({
          source: 'server-memory-fallback',
          errorCode: err && err.message ? String(err.message).slice(0, 48) : 'redis_error',
          stats: buildFallbackStats()
        });
        return;
      }
    }

    res.status(200).json({ source: 'server-memory-realtime', needsDatabase: true, stats: buildFallbackStats() });
    return;
  }

  if (req.method === 'POST') {
    if (!isAllowedOrigin(req)) {
      res.status(403).json({ error: 'Origin tidak diizinkan' });
      return;
    }
    const limit = checkPostLimit(ip);
    if (!limit.allowed) {
      res.setHeader('Retry-After', String(limit.retryAfter));
      res.status(429).json({ error: limit.reason });
      return;
    }
    try {
      const body = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : (req.body || {});
      const now = Date.now();
      const type = body.type === 'heartbeat' ? 'heartbeat' : 'visit';
      const page = normalizePage(body.page);
      const device = body.device === 'Mobile' ? 'Mobile' : 'Desktop';
      const sid = String(body.sid || '').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 48);
      const countryHeader = req.headers && req.headers['x-vercel-ip-country'];
      const country = /^[A-Z]{2}$/i.test(String(countryHeader || ''))
        ? String(countryHeader).toUpperCase()
        : '';

      if (type === 'heartbeat') {
        if (sid) {
          memStore.activeSessions[sid] = { ts: now, page, device, country };
          if (cfg) {
            await redisPipeline(cfg, [
              ['ZADD', 'rd:presence', now, sid],
              ['ZREMRANGEBYSCORE', 'rd:presence', '-inf', now - ONLINE_TTL_MS]
            ]).catch(() => {});
          }
        }
        res.status(200).json({ ok: true });
        return;
      }

      const rawRef = classifyReferrer(body.referrer);
      const refGroup = ALLOWED_REFS.has(rawRef) ? rawRef : 'Lainnya';
      const { day, month, year, hour } = getDateParts(now);
      const doc = { page, refGroup, device, country, day, month, year, hour, ts: now };

      readCache.ts = 0;

      if (cfg) {
        const eventJson = JSON.stringify({
          id: `${now}_${Math.random().toString(36).slice(2, 7)}`,
          page,
          refGroup,
          device,
          country,
          ts: now
        });
        const cmds = [
          ['INCR', 'rd:total'],
          ['HINCRBY', 'rd:daily', day, 1],
          ['HINCRBY', 'rd:monthly', month, 1],
          ['HINCRBY', 'rd:yearly', year, 1],
          ['HINCRBY', `rd:hourly:${day}`, hour, 1],
          ['EXPIRE', `rd:hourly:${day}`, 3 * 86400],
          ['HINCRBY', 'rd:pages', page, 1],
          ['HINCRBY', 'rd:devices', device, 1],
          ['LPUSH', 'rd:recent', eventJson],
          ['LTRIM', 'rd:recent', 0, MAX_RECENT - 1]
        ];
        if (refGroup !== 'Internal') cmds.push(['HINCRBY', 'rd:referrers', refGroup, 1]);
        if (country) cmds.push(['HINCRBY', 'rd:countries', country, 1]);
        if (sid) {
          cmds.push(['ZADD', 'rd:presence', now, sid]);
          cmds.push(['ZREMRANGEBYSCORE', 'rd:presence', '-inf', now - ONLINE_TTL_MS]);
        }

        try {
          await redisPipeline(cfg, cmds);
          res.status(200).json({ ok: true, persisted: true });
          return;
        } catch {
          recordFallbackMemory(doc, sid);
          res.status(200).json({ ok: true, persisted: false });
          return;
        }
      }

      recordFallbackMemory(doc, sid);
      res.status(200).json({ ok: true, persisted: false, needsDatabase: true });
    } catch {
      res.status(400).json({ error: 'Payload tidak valid' });
    }
    return;
  }

  res.status(405).json({ error: 'Method not allowed' });
};
