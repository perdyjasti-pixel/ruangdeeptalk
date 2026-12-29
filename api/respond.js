/*! Copyright (c) 2026 Perdy. All Rights Reserved. */
/* Backend API: POST /api/respond — Terintegrasi langsung di room chat Ruang DeepTalk */

const { generateContextualReply } = require('../responder');

const RATE_MINUTE_LIMIT = 20;
const RATE_HOUR_LIMIT = 80;
const MAX_MESSAGE_LEN = 2000;
const rateBuckets = globalThis.__RD_RESPOND_RATE__ || new Map();
globalThis.__RD_RESPOND_RATE__ = rateBuckets;

function getClientIp(req) {
  const fwd = req.headers && req.headers['x-forwarded-for'];
  if (typeof fwd === 'string' && fwd.trim()) return fwd.split(',')[0].trim();
  return req.socket?.remoteAddress || 'unknown';
}

function checkRateLimit(ip) {
  const now = Date.now();
  const oneMinAgo = now - 60 * 1000;
  const oneHourAgo = now - 60 * 60 * 1000;
  const list = (rateBuckets.get(ip) || []).filter((t) => t > oneHourAgo);
  if (list.filter((t) => t > oneMinAgo).length >= RATE_MINUTE_LIMIT) {
    return { allowed: false, retryAfter: 60 };
  }
  if (list.length >= RATE_HOUR_LIMIT) {
    return { allowed: false, retryAfter: 300 };
  }
  list.push(now);
  rateBuckets.set(ip, list);
  return { allowed: true };
}

function buildSystemPrompt(compName, topic) {
  return [
    `Kamu adalah asisten refleksi dan teman cerita di ruang chat utama website "Ruang DeepTalk" (karya Perdy), dengan pendekatan psikologi yang terinspirasi dari **${compName || 'Carl Rogers'}** untuk topik "${topic || 'Umum'}".`,
    'Gunakan bahasa Indonesia yang hangat, empatik, ramah, realistis, dan natural (tidak kaku dan tidak template).',
    'Aturan:',
    '1. Tanggapi langsung sesuai fakta dan emosi nyata yang diceritakan pengguna — jangan salah menangkap suasana (misalnya jika pengguna sedang senang atau jatuh cinta, ikut hangat dan suportif).',
    '2. Jika pengguna bertanya atau meminta saran (cinta, PDKT, move on, kerja, keluarga, pertemanan, overthinking, atau pertanyaan umum apa pun), berikan jawaban yang jelas, praktis, dan terstruktur (boleh pakai **teks tebal** atau poin singkat - ...).',
    '3. Akhiri dengan 1 paragraf singkat refleksi hangat khas pendekatan **' + (compName || 'Carl Rogers') + '** yang nyambung dengan cerita pengguna.',
    '4. Pahami konteks percakapan sebelumnya agar obrolan terasa nyambung seperti ChatGPT.',
    '5. Kamu bukan psikolog klinis; bila pengguna dalam krisis berat, sarankan dengan lembut menghubungi tenaga profesional.'
  ].join('\n');
}

function extractOpenAiText(data) {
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

async function callOpenAiReply(payload) {
  const apiKey = (process.env.OPENAI_API_KEY || '').trim();
  const model = (process.env.OPENAI_MODEL || 'gpt-4.1-mini').trim();
  if (!apiKey) return { result: null, errorCode: null };

  const { compName, topic, message, history } = payload;
  const input = [];
  if (Array.isArray(history)) {
    for (const h of history.slice(-14)) {
      if (!h || !h.text) continue;
      input.push({
        role: h.role === 'assistant' ? 'assistant' : 'user',
        content: String(h.text).slice(0, 1200)
      });
    }
  }
  input.push({ role: 'user', content: String(message || '').slice(0, MAX_MESSAGE_LEN) });

  const response = await fetch('https://api.openai.com/v1/responses', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${apiKey}`
    },
    body: JSON.stringify({
      model,
      instructions: buildSystemPrompt(compName, topic),
      input,
      max_output_tokens: 750,
      temperature: 0.75
    }),
    signal: AbortSignal.timeout(22000)
  });

  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    const errCode = data?.error?.code || `OPENAI_${response.status}`;
    console.error('OpenAI Responses API error in /api/respond:', response.status, errCode);
    return { result: null, errorCode: errCode };
  }

  const replyText = extractOpenAiText(data);
  if (!replyText) return { result: null, errorCode: 'empty_output' };
  return { result: { reply: replyText, mode: 'ai', provider: 'openai', model: data.model || model }, errorCode: null };
}

async function callGeminiReply(payload) {
  const apiKey = (process.env.GEMINI_API_KEY || '').trim();
  const model = (process.env.GEMINI_MODEL || 'gemini-2.5-flash').trim();
  if (!apiKey) return null;

  const { compName, topic, message, history } = payload;
  const contents = [];
  if (Array.isArray(history)) {
    for (const h of history.slice(-10)) {
      if (!h || !h.text) continue;
      contents.push({
        role: h.role === 'assistant' ? 'model' : 'user',
        parts: [{ text: String(h.text).slice(0, 1200) }]
      });
    }
  }
  contents.push({ role: 'user', content: undefined, parts: [{ text: String(message || '').slice(0, MAX_MESSAGE_LEN) }] });

  const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`;
  const response = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      systemInstruction: { parts: [{ text: buildSystemPrompt(compName, topic) }] },
      contents: contents.map((c) => ({ role: c.role, parts: c.parts })),
      generationConfig: { temperature: 0.7, maxOutputTokens: 700 }
    }),
    signal: AbortSignal.timeout(15000)
  });

  if (!response.ok) return null;
  const data = await response.json();
  const replyText = data?.candidates?.[0]?.content?.parts?.[0]?.text?.trim();
  if (!replyText) return null;
  return { reply: replyText, mode: 'ai', provider: 'gemini', model };
}

function sendJson(res, status, payload, extraHeaders = {}) {
  const headers = {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    ...extraHeaders
  };
  if (typeof res.status === 'function' && typeof res.json === 'function') {
    for (const [k, v] of Object.entries(headers)) res.setHeader(k, v);
    res.status(status).json(payload);
    return;
  }
  res.writeHead(status, headers);
  res.end(JSON.stringify(payload));
}

module.exports = async function handler(req, res) {
  if (req.method !== 'POST') {
    sendJson(res, 405, { error: 'Method not allowed' });
    return;
  }

  const ip = getClientIp(req);
  const limit = checkRateLimit(ip);
  if (!limit.allowed) {
    sendJson(res, 429, { error: 'Terlalu banyak pesan dalam waktu singkat. Tunggu sebentar lalu coba lagi ya.' }, { 'Retry-After': String(limit.retryAfter) });
    return;
  }

  let payload = {};
  try {
    payload = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : (req.body || {});
  } catch {
    sendJson(res, 400, { error: 'Format pesan tidak valid' });
    return;
  }

  const message = String(payload.message || '').trim();
  if (!message) {
    sendJson(res, 400, { error: 'Pesan kosong' });
    return;
  }

  const fallback = generateContextualReply(payload);
  let result = null;
  let aiErrorCode = null;

  // 1. Prioritaskan OpenAI Responses API (OPENAI_API_KEY)
  try {
    const oa = await callOpenAiReply(payload);
    result = oa.result;
    aiErrorCode = oa.errorCode;
  } catch {
    aiErrorCode = 'openai_timeout';
  }

  // 2. Jika OpenAI tidak tersedia, coba Gemini (GEMINI_API_KEY)
  if (!result) {
    try {
      result = await callGeminiReply(payload);
    } catch {
      result = null;
    }
  }

  if (result) {
    sendJson(res, 200, {
      reply: result.reply,
      detectedFacts: fallback.detectedFacts,
      mode: 'ai',
      provider: result.provider,
      model: result.model
    });
  } else {
    sendJson(res, 200, {
      reply: fallback.reply,
      detectedFacts: fallback.detectedFacts,
      mode: 'contextual',
      aiErrorCode
    });
  }
};
