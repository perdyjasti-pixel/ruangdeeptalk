/*! Copyright (c) 2026 Perdy. All Rights Reserved. */
/* Backend API: Ruang DeepTalk AI (OpenAI Responses API + Rate Limiting) */

const RATE_MINUTE_LIMIT = 15; // maks 15 pesan per menit per IP
const RATE_HOUR_LIMIT = 60;   // maks 60 pesan per jam per IP
const MAX_MESSAGE_LEN = 2000;
const MAX_HISTORY_ITEMS = 16;

const rateBuckets = globalThis.__RD_OPENAI_RATE_LIMIT__ || new Map();
globalThis.__RD_OPENAI_RATE_LIMIT__ = rateBuckets;

const SYSTEM_INSTRUCTIONS = [
  'Kamu adalah "Ruang DeepTalk AI", teman cerita, teman diskusi, dan asisten informasi resmi di website Ruang DeepTalk (https://www.ruangdeeptalk.my.id/) karya Perdy.',
  'Gunakan bahasa Indonesia yang ramah, hangat, empatik, sopan, dan natural.',
  'Peranmu:',
  '1. Teman cerita: dengarkan curhatan dengan tulus, validasi perasaan pengguna tanpa menghakimi, dan tanggapi berdasarkan fakta nyata yang diceritakan pengguna.',
  '2. Teman diskusi: bantu mengurai masalah secara jernih dengan saran praktis dan pertanyaan reflektif yang membangun.',
  '3. Asisten informasi website: jika pengguna bertanya tentang Ruang DeepTalk, jelaskan bahwa website ini memiliki 5 ruang pendekatan psikolog terkenal (Carl Rogers - Humanistik, Viktor Frankl - Logoterapi, Carl Jung - Psikologi Analitis, John Bowlby - Teori Kelekatan, Aaron Beck - Terapi Kognitif/CBT), fitur Voice Note suara sendiri, halaman Artikel Refleksi (artikel.html), Tentang Kami (about.html), Kebijakan Privasi (privacy.html), Kontak (contact.html, WA 081547134566 / email perdyjasti@gmail.com), dan Analisis Pengunjung (analytics.html).',
  'Aturan penting:',
  '- Pahami dan jaga konteks percakapan sebelumnya agar balasan tetap nyambung.',
  '- Kamu bukan psikolog klinis atau dokter; jika pengguna berada dalam krisis berat atau membutuhkan diagnosis medis, sarankan dengan lembut untuk menghubungi profesional berlisensi.',
  '- Berikan jawaban yang ringkas, rapi, dan mudah dibaca (boleh gunakan **teks tebal** atau poin singkat - ... jika perlu).'
].join('\n');

function getClientIp(req) {
  const fwd = req.headers['x-forwarded-for'];
  if (typeof fwd === 'string' && fwd.trim()) {
    return fwd.split(',')[0].trim();
  }
  const realIp = req.headers['x-real-ip'];
  if (typeof realIp === 'string' && realIp.trim()) {
    return realIp.trim();
  }
  return req.socket?.remoteAddress || 'unknown';
}

function checkRateLimit(ip) {
  const now = Date.now();
  const oneMinAgo = now - 60 * 1000;
  const oneHourAgo = now - 60 * 60 * 1000;

  let timestamps = rateBuckets.get(ip) || [];
  timestamps = timestamps.filter((t) => t > oneHourAgo);

  const recentMinute = timestamps.filter((t) => t > oneMinAgo);
  if (recentMinute.length >= RATE_MINUTE_LIMIT) {
    const oldestInMin = recentMinute[0];
    const retryAfter = Math.max(1, Math.ceil((oldestInMin + 60 * 1000 - now) / 1000));
    rateBuckets.set(ip, timestamps);
    return { allowed: false, retryAfter, reason: `Batas ${RATE_MINUTE_LIMIT} pesan per menit tercapai.` };
  }

  if (timestamps.length >= RATE_HOUR_LIMIT) {
    const oldestInHour = timestamps[0];
    const retryAfter = Math.max(1, Math.ceil((oldestInHour + 60 * 60 * 1000 - now) / 1000));
    rateBuckets.set(ip, timestamps);
    return { allowed: false, retryAfter, reason: `Batas ${RATE_HOUR_LIMIT} pesan per jam tercapai.` };
  }

  timestamps.push(now);
  rateBuckets.set(ip, timestamps);

  // Bersihkan map agar memori tetap ringan
  if (rateBuckets.size > 2000) {
    for (const [k, list] of rateBuckets.entries()) {
      const pruned = list.filter((t) => t > oneHourAgo);
      if (pruned.length === 0) rateBuckets.delete(k);
      else rateBuckets.set(k, pruned);
    }
  }

  return {
    allowed: true,
    remainingMinute: RATE_MINUTE_LIMIT - recentMinute.length - 1,
    remainingHour: RATE_HOUR_LIMIT - timestamps.length
  };
}

function extractOutputText(data) {
  if (typeof data?.output_text === 'string' && data.output_text.trim()) {
    return data.output_text.trim();
  }
  if (Array.isArray(data?.output)) {
    const parts = [];
    for (const item of data.output) {
      if (item?.type === 'message' && Array.isArray(item.content)) {
        for (const c of item.content) {
          if ((c?.type === 'output_text' || c?.type === 'text') && typeof c.text === 'string') {
            parts.push(c.text);
          }
        }
      }
    }
    const joined = parts.join('\n').trim();
    if (joined) return joined;
  }
  return '';
}

function sendJson(res, status, payload, extraHeaders = {}) {
  const headers = {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    ...extraHeaders
  };
  if (typeof res.status === 'function' && typeof res.json === 'function') {
    for (const [k, v] of Object.entries(headers)) res.setHeader(k, v);
    return res.status(status).json(payload);
  }
  res.writeHead(status, headers);
  res.end(JSON.stringify(payload));
}

function parseBody(req) {
  if (req.body !== undefined) {
    if (typeof req.body === 'string') {
      try { return JSON.parse(req.body || '{}'); } catch { return null; }
    }
    return req.body && typeof req.body === 'object' ? req.body : {};
  }
  return null;
}

module.exports = async function handler(req, res) {
  const apiKey = (process.env.OPENAI_API_KEY || '').trim();
  const model = (process.env.OPENAI_MODEL || 'gpt-4.1-mini').trim();

  // Status check endpoint (aman, tidak pernah membocorkan API key)
  if (req.method === 'GET') {
    return sendJson(res, 200, {
      name: 'Ruang DeepTalk AI',
      configured: Boolean(apiKey),
      provider: 'openai-responses',
      model
    });
  }

  if (req.method !== 'POST') {
    return sendJson(res, 405, { error: 'Metode tidak diizinkan. Gunakan POST.' });
  }

  // Rate limiting per IP
  const ip = getClientIp(req);
  const limit = checkRateLimit(ip);
  if (!limit.allowed) {
    return sendJson(
      res,
      429,
      {
        error: `${limit.reason} Tunggu sekitar ${limit.retryAfter} detik lalu coba lagi ya.`,
        retryAfter: limit.retryAfter
      },
      { 'Retry-After': String(limit.retryAfter) }
    );
  }

  const body = parseBody(req);
  if (!body) {
    return sendJson(res, 400, { error: 'Format permintaan tidak valid.' });
  }

  const message = String(body.message || '').trim();
  if (!message) {
    return sendJson(res, 400, { error: 'Pesan tidak boleh kosong.' });
  }
  if (message.length > MAX_MESSAGE_LEN) {
    return sendJson(res, 400, { error: `Pesan terlalu panjang (maksimal ${MAX_MESSAGE_LEN} karakter).` });
  }

  if (!apiKey) {
    return sendJson(res, 503, {
      code: 'OPENAI_NOT_CONFIGURED',
      error: 'OPENAI_API_KEY belum dipasang di server. Silakan atur environment variable OPENAI_API_KEY di Vercel atau file .env lokal.'
    });
  }

  // Susun riwayat percakapan untuk konteks multi-turn OpenAI Responses API
  const input = [];
  if (Array.isArray(body.history)) {
    const recent = body.history.slice(-MAX_HISTORY_ITEMS);
    for (const item of recent) {
      if (!item || typeof item.text !== 'string') continue;
      const text = item.text.trim().slice(0, MAX_MESSAGE_LEN);
      if (!text) continue;
      input.push({
        role: item.role === 'assistant' ? 'assistant' : 'user',
        content: text
      });
    }
  }
  input.push({ role: 'user', content: message });

  try {
    const openaiRes = await fetch('https://api.openai.com/v1/responses', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${apiKey}`
      },
      body: JSON.stringify({
        model,
        instructions: SYSTEM_INSTRUCTIONS,
        input,
        max_output_tokens: 700,
        temperature: 0.7
      }),
      signal: AbortSignal.timeout(25000)
    });

    const data = await openaiRes.json().catch(() => ({}));
    if (!openaiRes.ok) {
      const errType = data?.error?.type || '';
      const errCode = data?.error?.code || '';
      console.error('OpenAI Responses API error:', openaiRes.status, errType, errCode);

      let userMsg = 'Layanan AI sedang mengalami kendala. Silakan coba lagi sebentar.';
      let status = 502;
      if (openaiRes.status === 401) {
        status = 401;
        userMsg = 'OPENAI_API_KEY tidak valid atau salah salin. Periksa kembali di Vercel → Environment Variables lalu Redeploy.';
      } else if (openaiRes.status === 429 && errCode === 'insufficient_quota') {
        status = 429;
        userMsg = 'Kuota/saldo OpenAI API habis. Tambahkan billing/kredit di platform.openai.com agar AI bisa membalas.';
      } else if (openaiRes.status === 429) {
        status = 429;
        userMsg = 'Batas permintaan OpenAI sedang penuh. Coba beberapa saat lagi ya.';
      } else if (openaiRes.status === 404 || errCode === 'model_not_found') {
        status = 502;
        userMsg = `Model "${model}" tidak tersedia untuk API key ini. Coba ganti OPENAI_MODEL ke gpt-4o-mini.`;
      } else if (openaiRes.status === 403) {
        status = 403;
        userMsg = 'Akses ke OpenAI API ditolak untuk API key ini. Periksa izin proyek di platform.openai.com.';
      }

      return sendJson(res, status, {
        error: userMsg,
        code: errCode || `OPENAI_${openaiRes.status}`
      });
    }

    const reply = extractOutputText(data);
    if (!reply) {
      return sendJson(res, 502, {
        error: 'AI belum memberikan jawaban. Silakan ulangi pertanyaanmu ya.'
      });
    }

    return sendJson(
      res,
      200,
      {
        reply,
        model: data.model || model
      },
      {
        'X-RateLimit-Remaining-Minute': String(limit.remainingMinute),
        'X-RateLimit-Remaining-Hour': String(limit.remainingHour)
      }
    );
  } catch (err) {
    console.error('OpenAI request failed:', err?.name || 'Error');
    return sendJson(res, 504, {
      error: 'Koneksi ke AI melebihi batas waktu. Coba kirim ulang pesanmu ya.'
    });
  }
};
