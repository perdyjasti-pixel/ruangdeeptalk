/*! Copyright (c) 2026 Perdy. All Rights Reserved. */
/* Pelacak kunjungan realtime Ruang DeepTalk (localStorage + /api/track heartbeat) */

(function () {
  const STORE_KEY = 'rd_analytics_v1';
  const SID_KEY = 'rd_session_id_v1';
  const HEARTBEAT_MS = 20000;
  const MAX_LOCAL_EVENTS = 20;

  function getSessionId() {
    try {
      let sid = sessionStorage.getItem(SID_KEY);
      if (!sid) {
        sid = `s_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
        sessionStorage.setItem(SID_KEY, sid);
      }
      return sid;
    } catch {
      return `s_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
    }
  }

  function getWibDateParts(ts = Date.now()) {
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
    const now = Date.now();
    let data = {
      total: 0,
      daily: {},
      monthly: {},
      yearly: {},
      hourly: {},
      pages: {},
      referrers: {},
      devices: { Mobile: 0, Desktop: 0 },
      recentEvents: []
    };
    try {
      const raw = localStorage.getItem(STORE_KEY);
      if (raw) data = { ...data, ...JSON.parse(raw) };
    } catch {}

    const { day, month, year, hour } = getWibDateParts(now);
    const refGroup = classifyReferrer(ref);

    data.total = (data.total || 0) + 1;
    inc(data.daily, day);
    inc(data.monthly, month);
    inc(data.yearly, year);
    data.hourly = data.hourly || {};
    if (!data.hourly[day]) data.hourly[day] = {};
    inc(data.hourly[day], hour);
    const dayKeys = Object.keys(data.hourly).sort();
    while (dayKeys.length > 3) delete data.hourly[dayKeys.shift()];

    inc(data.pages, page);
    data.devices = data.devices || { Mobile: 0, Desktop: 0 };
    inc(data.devices, device);
    data.referrers = data.referrers || {};
    if (refGroup !== 'Internal') {
      inc(data.referrers, refGroup);
    }

    data.recentEvents = Array.isArray(data.recentEvents) ? data.recentEvents : [];
    data.recentEvents.unshift({
      id: `l_${now}_${Math.random().toString(36).slice(2, 6)}`,
      page,
      refGroup,
      device,
      country: '',
      ts: now
    });
    if (data.recentEvents.length > MAX_LOCAL_EVENTS) {
      data.recentEvents = data.recentEvents.slice(0, MAX_LOCAL_EVENTS);
    }

    try {
      localStorage.setItem(STORE_KEY, JSON.stringify(data));
    } catch {}
  }

  function sendEvent(payload) {
    try {
      const json = JSON.stringify(payload);
      if (navigator.sendBeacon && payload.type === 'visit') {
        const blob = new Blob([json], { type: 'application/json' });
        navigator.sendBeacon('/api/track', blob);
      } else {
        fetch('/api/track', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: json,
          keepalive: true
        }).catch(() => {});
      }
    } catch {}
  }

  function shouldRecordVisit(pageKey) {
    const WINDOW_MS = 30 * 60 * 1000;
    const now = Date.now();
    try {
      const raw = sessionStorage.getItem('rd_visited_pages_v1');
      const map = raw ? JSON.parse(raw) : {};
      if (map[pageKey] && (now - Number(map[pageKey])) < WINDOW_MS) {
        return false;
      }
      map[pageKey] = now;
      sessionStorage.setItem('rd_visited_pages_v1', JSON.stringify(map));
      return true;
    } catch {
      return true;
    }
  }

  // Don't count visits to analytics dashboard itself as public page traffic
  const page = normalizePage(window.location.pathname);
  if (page === '/analytics.html' || page === '/analytics') return;

  if (!shouldRecordVisit(page)) return;

  const ref = document.referrer || '';
  const device = isMobileDevice() ? 'Mobile' : 'Desktop';
  const sid = getSessionId();

  recordLocal(page, ref, device);
  sendEvent({ type: 'visit', sid, page, referrer: ref, device });
})();
