/*! Copyright (c) 2026 Perdy. All Rights Reserved. */
/* Lightweight visitor tracker API for Vercel Serverless (POST to record, GET to read stats) */

const store = globalThis.__RD_ANALYTICS_STORE__ || {
  total: 0,
  daily: {},      // { "2026-12-29": 12 }
  monthly: {},    // { "2026-12": 45 }
  yearly: {},     // { "2026": 120 }
  pages: {},      // { "/": 30, "/artikel.html": 15 }
  referrers: {},  // { "Google": 10, "Langsung": 20 }
  devices: { Mobile: 0, Desktop: 0 }
};
globalThis.__RD_ANALYTICS_STORE__ = store;

function getDateParts(ts = Date.now()) {
  const d = new Date(ts);
  // Format in WIB (UTC+7) for Indonesia
  const wib = new Date(d.getTime() + 7 * 60 * 60 * 1000);
  const yyyy = wib.getUTCFullYear();
  const mm = String(wib.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(wib.getUTCDate()).padStart(2, '0');
  return {
    day: `${yyyy}-${mm}-${dd}`,
    month: `${yyyy}-${mm}`,
    year: `${yyyy}`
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

function inc(obj, key) {
  obj[key] = (obj[key] || 0) + 1;
}

module.exports = function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');

  if (req.method === 'GET') {
    res.status(200).json({
      source: 'server-memory',
      note: 'Statistik memori server bersifat sementara tanpa database eksternal. Untuk pencatatan global permanen, gunakan Google Analytics 4.',
      stats: store
    });
    return;
  }

  if (req.method === 'POST') {
    try {
      const body = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : (req.body || {});
      const page = String(body.page || '/').slice(0, 80);
      const refGroup = classifyReferrer(body.referrer);
      const device = body.device === 'Mobile' ? 'Mobile' : 'Desktop';
      const { day, month, year } = getDateParts();

      // Skip tracking internal navigation refreshes
      if (refGroup !== 'Internal') {
        inc(store.referrers, refGroup);
      } else if (!Object.keys(store.referrers).length) {
        inc(store.referrers, 'Langsung');
      }

      store.total += 1;
      inc(store.daily, day);
      inc(store.monthly, month);
      inc(store.yearly, year);
      inc(store.pages, page);
      inc(store.devices, device);

      res.status(200).json({ ok: true, total: store.total });
    } catch {
      res.status(400).json({ error: 'Payload tidak valid' });
    }
    return;
  }

  res.status(405).json({ error: 'Method not allowed' });
};
