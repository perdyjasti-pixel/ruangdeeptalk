/*! Copyright (c) 2026 Perdy. All Rights Reserved. */
/* Pelacak kunjungan ringan Ruang DeepTalk (localStorage + /api/track) */

(function () {
  const STORE_KEY = 'rd_analytics_v1';

  function getWibDateParts(ts = Date.now()) {
    const wib = new Date(ts + 7 * 60 * 60 * 1000);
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
    if (r.includes(window.location.hostname.toLowerCase())) return 'Internal';
    return 'Lainnya';
  }

  function inc(obj, key) {
    obj[key] = (obj[key] || 0) + 1;
  }

  function normalizePage(pathname) {
    if (!pathname || pathname === '/index.html') return '/';
    return pathname;
  }

  function isMobileDevice() {
    return /android|iphone|ipad|ipod|mobile/i.test(navigator.userAgent || '') || window.innerWidth <= 768;
  }

  function recordLocal(page, ref, device) {
    let data = {
      total: 0,
      daily: {},
      monthly: {},
      yearly: {},
      pages: {},
      referrers: {},
      devices: { Mobile: 0, Desktop: 0 }
    };
    try {
      const raw = localStorage.getItem(STORE_KEY);
      if (raw) data = { ...data, ...JSON.parse(raw) };
    } catch {}

    const { day, month, year } = getWibDateParts();
    const refGroup = classifyReferrer(ref);

    data.total = (data.total || 0) + 1;
    inc(data.daily, day);
    inc(data.monthly, month);
    inc(data.yearly, year);
    inc(data.pages, page);
    data.devices = data.devices || { Mobile: 0, Desktop: 0 };
    inc(data.devices, device);
    data.referrers = data.referrers || {};
    if (refGroup !== 'Internal') {
      inc(data.referrers, refGroup);
    }

    try {
      localStorage.setItem(STORE_KEY, JSON.stringify(data));
    } catch {}
  }

  // Don't count visits to analytics dashboard itself as public page traffic
  const page = normalizePage(window.location.pathname);
  if (page === '/analytics.html' || page === '/analytics') return;

  const ref = document.referrer || '';
  const device = isMobileDevice() ? 'Mobile' : 'Desktop';

  recordLocal(page, ref, device);

  // Send non-blocking event to /api/track
  try {
    const payload = JSON.stringify({ page, referrer: ref, device });
    if (navigator.sendBeacon) {
      const blob = new Blob([payload], { type: 'application/json' });
      navigator.sendBeacon('/api/track', blob);
    } else {
      fetch('/api/track', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: payload,
        keepalive: true
      }).catch(() => {});
    }
  } catch {}
})();
