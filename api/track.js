/*! Copyright (c) 2026 Perdy. All Rights Reserved. */
/* Realtime visitor tracker API for Vercel Serverless (POST visit/heartbeat, GET live stats) */

const { getClientIp, isAllowedOrigin, applyApiSecurityHeaders, createRateLimiter } = require('./_guard');

const ONLINE_TTL_MS = 60 * 1000;
const MAX_RECENT = 20;
const MAX_SESSIONS = 500;
const MAX_MAP_KEYS = 80;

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

const store = globalThis.__RD_ANALYTICS_STORE__ || {
  total: 0,
  daily: {},        // { "2026-12-30": 12 }
  monthly: {},      // { "2026-12": 45 }
  yearly: {},       // { "2026": 120 }
  hourly: {},       // { "2026-12-30": { "00": 0, ..., "08": 3 } }
  pages: {},        // { "/": 30, "/artikel.html": 15 }
  referrers: {},    // { "Google Search": 10, "Langsung": 20 }
  devices: { Mobile: 0, Desktop: 0 },
  countries: {},    // { "ID": 12 }
  recentEvents: [], // [{ id, page, refGroup, device, country, ts }]
  activeSessions: {} // { sid: { ts, page, device, country } }
};
// Ensure new fields exist on warm instances upgraded in place
if (!store.hourly) store.hourly = {};
if (!store.countries) store.countries = {};
if (!Array.isArray(store.recentEvents)) store.recentEvents = [];
if (!store.activeSessions) store.activeSessions = {};
globalThis.__RD_ANALYTICS_STORE__ = store;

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

function inc(obj, key, maxKeys = MAX_MAP_KEYS) {
  if (!(key in obj) && Object.keys(obj).length >= maxKeys) return;
  obj[key] = (obj[key] || 0) + 1;
}

function pruneSessions(now = Date.now()) {
  const cutoff = now - ONLINE_TTL_MS;
  for (const [sid, info] of Object.entries(store.activeSessions)) {
    if (!info || info.ts < cutoff) delete store.activeSessions[sid];
  }
  const keys = Object.keys(store.activeSessions);
  if (keys.length > MAX_SESSIONS) {
    keys.sort((a, b) => (store.activeSessions[a]?.ts || 0) - (store.activeSessions[b]?.ts || 0));
    while (keys.length > MAX_SESSIONS) {
      delete store.activeSessions[keys.shift()];
    }
  }
}

function buildPublicStats() {
  const now = Date.now();
  pruneSessions(now);
  const { day } = getDateParts(now);
  const onlineList = Object.values(store.activeSessions);
  const hourlyToday = store.hourly[day] || {};

  return {
    total: store.total,
    onlineNow: onlineList.length,
    daily: store.daily,
    monthly: store.monthly,
    yearly: store.yearly,
    hourlyToday,
    pages: store.pages,
    referrers: store.referrers,
    devices: store.devices,
    countries: store.countries,
    recentEvents: store.recentEvents.slice(0, MAX_RECENT),
    serverTime: now,
    todayWib: day
  };
}

module.exports = function handler(req, res) {
  applyApiSecurityHeaders(res, 'no-store');
  const ip = getClientIp(req);

  if (req.method === 'GET') {
    const limit = checkGetLimit(ip);
    if (!limit.allowed) {
      res.setHeader('Retry-After', String(limit.retryAfter));
      res.status(429).json({ error: limit.reason });
      return;
    }
    res.status(200).json({
      source: 'server-memory-realtime',
      stats: buildPublicStats()
    });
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
      const page = String(body.page || '/').slice(0, 80);
      const device = body.device === 'Mobile' ? 'Mobile' : 'Desktop';
      const sid = String(body.sid || '').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 48);
      const countryHeader = req.headers && req.headers['x-vercel-ip-country'];
      const country = /^[A-Z]{2}$/i.test(String(countryHeader || ''))
        ? String(countryHeader).toUpperCase()
        : '';

      if (sid) {
        store.activeSessions[sid] = { ts: now, page, device, country };
      }
      pruneSessions(now);

      if (type === 'heartbeat') {
        res.status(200).json({ ok: true, onlineNow: Object.keys(store.activeSessions).length });
        return;
      }

      const refGroup = classifyReferrer(body.referrer);
      const { day, month, year, hour } = getDateParts(now);

      if (refGroup !== 'Internal') {
        inc(store.referrers, refGroup, 20);
      } else if (!Object.keys(store.referrers).length) {
        inc(store.referrers, 'Langsung', 20);
      }

      store.total += 1;
      inc(store.daily, day, 365);
      inc(store.monthly, month, 60);
      inc(store.yearly, year, 20);
      if (!store.hourly[day]) store.hourly[day] = {};
      inc(store.hourly[day], hour, 24);
      // Keep only the last 3 days of hourly buckets in memory
      const dayKeys = Object.keys(store.hourly).sort();
      while (dayKeys.length > 3) {
        delete store.hourly[dayKeys.shift()];
      }
      inc(store.pages, page, 50);
      inc(store.devices, device, 4);
      if (country) inc(store.countries, country, 100);

      store.recentEvents.unshift({
        id: `${now}_${Math.random().toString(36).slice(2, 7)}`,
        page,
        refGroup,
        device,
        country,
        ts: now
      });
      if (store.recentEvents.length > MAX_RECENT) {
        store.recentEvents = store.recentEvents.slice(0, MAX_RECENT);
      }

      res.status(200).json({ ok: true, total: store.total, onlineNow: Object.keys(store.activeSessions).length });
    } catch {
      res.status(400).json({ error: 'Payload tidak valid' });
    }
    return;
  }

  res.status(405).json({ error: 'Method not allowed' });
};
