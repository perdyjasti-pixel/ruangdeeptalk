/*! Copyright (c) 2026 Perdy. All Rights Reserved. */
/* Shared Anti-DDoS / Anti-Abuse Guard for Ruang DeepTalk API routes */

const STORE = globalThis.__RD_GUARD_STORE__ || {};
globalThis.__RD_GUARD_STORE__ = STORE;

const ALLOWED_HOST_SUFFIXES = [
  'ruangdeeptalk.my.id',
  '.ruangdeeptalk.my.id',
  '.vercel.app'
];

function getClientIp(req) {
  const headers = (req && req.headers) || {};
  const cfIp = headers['cf-connecting-ip'];
  if (typeof cfIp === 'string' && cfIp.trim()) return cfIp.trim();

  const vercelFwd = headers['x-vercel-forwarded-for'];
  if (typeof vercelFwd === 'string' && vercelFwd.trim()) return vercelFwd.split(',')[0].trim();

  const fwd = headers['x-forwarded-for'];
  if (typeof fwd === 'string' && fwd.trim()) return fwd.split(',')[0].trim();

  const realIp = headers['x-real-ip'];
  if (typeof realIp === 'string' && realIp.trim()) return realIp.trim();

  return (req && req.socket && req.socket.remoteAddress) || 'unknown';
}

function isAllowedOrigin(req) {
  const origin = req && req.headers && req.headers.origin;
  if (!origin) return true; // Direct/same-origin beacon or non-browser client
  try {
    const parsed = new URL(String(origin));
    const host = parsed.hostname.toLowerCase();
    if (host === 'localhost' || host === '127.0.0.1') return true;
    return ALLOWED_HOST_SUFFIXES.some((suffix) =>
      suffix.startsWith('.') ? host.endsWith(suffix) : host === suffix
    );
  } catch {
    return false;
  }
}

function applyApiSecurityHeaders(res, cacheControl = 'no-store') {
  if (!res || typeof res.setHeader !== 'function') return;
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('Cache-Control', cacheControl);
}

function createRateLimiter(opts = {}) {
  const {
    name = 'default',
    burstLimit = 6,
    burstWindowMs = 10 * 1000,
    minuteLimit = 20,
    hourLimit = 100,
    banMs = 5 * 60 * 1000,
    maxIps = 3000
  } = opts;

  if (!STORE[name]) {
    STORE[name] = { buckets: new Map(), bans: new Map() };
  }
  const state = STORE[name];

  function prune(now) {
    const hourAgo = now - 60 * 60 * 1000;
    for (const [ip, until] of state.bans.entries()) {
      if (until <= now) state.bans.delete(ip);
    }
    if (state.buckets.size > maxIps) {
      for (const [ip, list] of state.buckets.entries()) {
        const kept = list.filter((t) => t > hourAgo);
        if (kept.length === 0) state.buckets.delete(ip);
        else state.buckets.set(ip, kept);
      }
      // Hard cap if still oversized during a flood attack
      while (state.buckets.size > maxIps) {
        const oldestKey = state.buckets.keys().next().value;
        if (oldestKey === undefined) break;
        state.buckets.delete(oldestKey);
      }
    }
  }

  return function check(ip) {
    const now = Date.now();
    const safeIp = String(ip || 'unknown').slice(0, 64);

    // Check active cooldown ban
    const bannedUntil = state.bans.get(safeIp);
    if (bannedUntil && bannedUntil > now) {
      const retryAfter = Math.max(1, Math.ceil((bannedUntil - now) / 1000));
      return {
        allowed: false,
        banned: true,
        retryAfter,
        reason: 'Terlalu banyak permintaan terdeteksi (proteksi anti-spam aktif).'
      };
    } else if (bannedUntil) {
      state.bans.delete(safeIp);
    }

    const hourAgo = now - 60 * 60 * 1000;
    const minAgo = now - 60 * 1000;
    const burstAgo = now - burstWindowMs;

    const list = (state.buckets.get(safeIp) || []).filter((t) => t > hourAgo);

    const inBurst = list.filter((t) => t > burstAgo).length;
    if (inBurst >= burstLimit) {
      state.bans.set(safeIp, now + banMs);
      state.buckets.set(safeIp, list);
      return {
        allowed: false,
        banned: true,
        retryAfter: Math.ceil(banMs / 1000),
        reason: 'Permintaan terlalu cepat. Akses sementara dibatasi untuk melindungi server.'
      };
    }

    const inMinute = list.filter((t) => t > minAgo).length;
    if (inMinute >= minuteLimit) {
      state.buckets.set(safeIp, list);
      return {
        allowed: false,
        banned: false,
        retryAfter: 60,
        reason: `Batas ${minuteLimit} permintaan per menit tercapai.`
      };
    }

    if (list.length >= hourLimit) {
      state.buckets.set(safeIp, list);
      return {
        allowed: false,
        banned: false,
        retryAfter: 300,
        reason: `Batas ${hourLimit} permintaan per jam tercapai.`
      };
    }

    list.push(now);
    state.buckets.set(safeIp, list);
    prune(now);

    return {
      allowed: true,
      banned: false,
      retryAfter: 0,
      remainingMinute: minuteLimit - inMinute - 1
    };
  };
}

module.exports = {
  getClientIp,
  isAllowedOrigin,
  applyApiSecurityHeaders,
  createRateLimiter
};
