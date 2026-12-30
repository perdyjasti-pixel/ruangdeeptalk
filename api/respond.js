/*! Copyright (c) 2026 Perdy. All Rights Reserved. */
/* Backend API: POST /api/respond — Terintegrasi langsung di room chat Ruang DeepTalk
 * Mendukung OpenAI Responses API (sk-...), Gemini (AIza...), Groq (gsk_...), dan OpenRouter (sk-or-...).
 */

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
    `Kamu adalah asisten AI cerdas sekaligus teman cerita di ruang chat utama website "Ruang DeepTalk" (karya Perdy), dengan gaya hangat yang terinspirasi dari pendekatan **${compName || 'Carl Rogers'}** (${topic || 'Umum'}).`,
    'Kemampuanmu seperti ChatGPT / Claude:',
    '1. Jika pengguna meminta apa pun (merangkai kata/gombalan, menjelaskan konsep, ide kreatif, curhat, tips hubungan, kerja, belajar, atau pertanyaan umum), JAWAB LANGSUNG sesuai permintaan dengan natural, ramah, dan membantu.',
    '2. Jika pengguna bercerita/curhat, tanggapi sesuai fakta & emosi nyata mereka, berikan saran praktis bila cocok, dan tambahkan 1 kalimat refleksi hangat.',
    '3. Jangan menjawab kaku atau template. Gunakan bahasa Indonesia yang santai, sopan, dan enak dibaca (boleh pakai **teks tebal** atau poin singkat - ...).',
    '4. Pahami konteks percakapan sebelumnya agar obrolan terus nyambung.',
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

function buildChatMessages(compName, topic, message, history) {
  const messages = [{ role: 'system', content: buildSystemPrompt(compName, topic) }];
  if (Array.isArray(history)) {
    for (const h of history.slice(-14)) {
      if (!h || !h.text) continue;
      messages.push({
        role: h.role === 'assistant' ? 'assistant' : 'user',
        content: String(h.text).slice(0, 1200)
      });
    }
  }
  messages.push({ role: 'user', content: String(message || '').slice(0, MAX_MESSAGE_LEN) });
  return messages;
}

async function callOpenAiResponses(apiKey, payload) {
  const model = (process.env.OPENAI_MODEL || 'gpt-4.1-mini').trim();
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
      temperature: 0.8
    }),
    signal: AbortSignal.timeout(22000)
  });

  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    return { result: null, errorCode: data?.error?.code || `OPENAI_${response.status}` };
  }
  const replyText = extractOpenAiText(data);
  if (!replyText) return { result: null, errorCode: 'empty_output' };
  return { result: { reply: replyText, mode: 'ai', provider: 'openai', model: data.model || model }, errorCode: null };
}

async function callOpenAiCompatChat(url, apiKey, model, payload, provider) {
  const messages = buildChatMessages(payload.compName, payload.topic, payload.message, payload.history);
  const response = await fetch(url, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${apiKey}`
    },
    body: JSON.stringify({
      model,
      messages,
      max_tokens: 750,
      temperature: 0.8
    }),
    signal: AbortSignal.timeout(22000)
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    return { result: null, errorCode: data?.error?.code || `${provider.toUpperCase()}_${response.status}` };
  }
  const replyText = data?.choices?.[0]?.message?.content?.trim();
  if (!replyText) return { result: null, errorCode: 'empty_output' };
  return { result: { reply: replyText, mode: 'ai', provider, model: data.model || model }, errorCode: null };
}

const ALLOWED_AUDIO_MIMES = new Set([
  'audio/webm',
  'audio/mp4',
  'audio/mpeg',
  'audio/mp3',
  'audio/ogg',
  'audio/wav',
  'audio/x-wav',
  'audio/aac',
  'audio/flac',
  'audio/3gpp',
  'audio/x-m4a',
  'audio/m4a'
]);

function normalizeAudioMime(raw) {
  const base = String(raw || '').split(';')[0].trim().toLowerCase();
  if (ALLOWED_AUDIO_MIMES.has(base)) {
    if (base === 'audio/m4a' || base === 'audio/x-m4a') return 'audio/mp4';
    if (base === 'audio/mp3') return 'audio/mpeg';
    if (base === 'audio/x-wav') return 'audio/wav';
    return base;
  }
  return 'audio/webm';
}

function parseAudioJsonReply(rawText) {
  const cleaned = String(rawText || '')
    .trim()
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();
  try {
    const parsed = JSON.parse(cleaned);
    if (parsed && typeof parsed === 'object' && typeof parsed.reply === 'string') {
      return {
        transcript: typeof parsed.transcript === 'string' ? parsed.transcript.trim() : '',
        reply: parsed.reply.trim()
      };
    }
  } catch {
    // Fallback to raw text below
  }
  return { transcript: '', reply: String(rawText || '').trim() };
}

async function callGeminiReply(apiKey, payload) {
  const envModel = (process.env.GEMINI_MODEL || '').trim();
  const modelsToTry = envModel
    ? [envModel, 'gemini-3.5-flash-lite', 'gemini-3.8-flash', 'gemini-4-hydrogen']
    : ['gemini-3.5-flash-lite', 'gemini-3.8-flash', 'gemini-4-hydrogen'];
  const uniqueModels = [...new Set(modelsToTry)];

  const { compName, topic, message, history, audioBase64, audioMimeType } = payload;
  const hasAudio = typeof audioBase64 === 'string' && audioBase64.length > 0;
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

  const userParts = [];
  if (hasAudio) {
    userParts.push({
      inlineData: {
        mimeType: normalizeAudioMime(audioMimeType),
        data: audioBase64
      }
    });
    const extraNote = String(message || '').trim();
    userParts.push({
      text: [
        'Pengguna mengirim VOICE NOTE (rekaman suara asli di atas).',
        '1. Dengarkan baik-baik dan tuliskan transkrip akurat bahasa Indonesia dari apa yang diucapkan pengguna ke field "transcript".',
        '2. Jika suara hening, terlalu pelan, atau tidak terdengar kata-kata yang jelas, isi "transcript": "" lalu minta pengguna dengan ramah untuk berbicara sedikit lebih dekat ke mikrofon atau mengecek izin mic (jangan bercanda bilang tombol kepencet).',
        '3. Jika ucapan terdengar jelas, tanggapi langsung isi ucapan/pertanyaan/cerita pengguna dengan hangat, natural, dan membantu di field "reply".',
        extraNote ? `Catatan transkrip awal dari browser (boleh dikoreksi sesuai audio asli): "${extraNote.slice(0, 600)}"` : '',
        'Balas HANYA dalam format JSON valid: {"transcript": "...", "reply": "..."}'
      ].filter(Boolean).join('\n')
    });
  } else {
    userParts.push({ text: String(message || '').slice(0, MAX_MESSAGE_LEN) });
  }
  contents.push({ role: 'user', parts: userParts });

  let lastErrorCode = 'GEMINI_ERROR';
  for (const model of uniqueModels) {
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`;
    const genConfig = { temperature: 0.8, maxOutputTokens: 850 };
    if (hasAudio) genConfig.responseMimeType = 'application/json';

    const response = await fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-goog-api-key': apiKey
      },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: buildSystemPrompt(compName, topic) }] },
        contents,
        generationConfig: genConfig
      }),
      signal: AbortSignal.timeout(25000)
    });

    const data = await response.json().catch(() => ({}));
    if (!response.ok) {
      const reason = data?.error?.details?.find?.((d) => d?.reason)?.reason;
      lastErrorCode = reason || data?.error?.status || `GEMINI_${response.status}`;
      if (response.status === 404 || lastErrorCode === 'NOT_FOUND') {
        continue;
      }
      return { result: null, errorCode: lastErrorCode };
    }
    const rawText = data?.candidates?.[0]?.content?.parts?.[0]?.text?.trim();
    if (!rawText) {
      lastErrorCode = 'empty_output';
      continue;
    }
    if (hasAudio) {
      const parsed = parseAudioJsonReply(rawText);
      if (!parsed.reply) {
        lastErrorCode = 'empty_output';
        continue;
      }
      return {
        result: { reply: parsed.reply, transcript: parsed.transcript, mode: 'ai', provider: 'gemini', model },
        errorCode: null
      };
    }
    return { result: { reply: rawText, mode: 'ai', provider: 'gemini', model }, errorCode: null };
  }
  return { result: null, errorCode: lastErrorCode };
}

async function callByKeyPrefix(apiKey, payload, envHint) {
  if (!apiKey) return { result: null, errorCode: null };
  if (apiKey.startsWith('AIza') || apiKey.startsWith('AQ.')) {
    return callGeminiReply(apiKey, payload);
  }
  if (apiKey.startsWith('gsk_')) {
    const model = (process.env.GROQ_MODEL || 'llama-3.3-70b-versatile').trim();
    return callOpenAiCompatChat('https://api.groq.com/openai/v1/chat/completions', apiKey, model, payload, 'groq');
  }
  if (apiKey.startsWith('sk-or-')) {
    const model = (process.env.OPENROUTER_MODEL || 'meta-llama/llama-3.3-70b-instruct:free').trim();
    return callOpenAiCompatChat('https://openrouter.ai/api/v1/chat/completions', apiKey, model, payload, 'openrouter');
  }
  if (envHint === 'gemini') {
    return callGeminiReply(apiKey, payload);
  }
  if (envHint === 'groq') {
    const model = (process.env.GROQ_MODEL || 'llama-3.3-70b-versatile').trim();
    return callOpenAiCompatChat('https://api.groq.com/openai/v1/chat/completions', apiKey, model, payload, 'groq');
  }
  if (envHint === 'openrouter') {
    const model = (process.env.OPENROUTER_MODEL || 'meta-llama/llama-3.3-70b-instruct:free').trim();
    return callOpenAiCompatChat('https://openrouter.ai/api/v1/chat/completions', apiKey, model, payload, 'openrouter');
  }
  return callOpenAiResponses(apiKey, payload);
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
  const rawAudio = typeof payload.audioBase64 === 'string' ? payload.audioBase64.trim() : '';
  const hasAudio = rawAudio.length > 0;
  if (hasAudio && rawAudio.length > 5_500_000) {
    sendJson(res, 413, { error: 'Ukuran voice note terlalu besar. Coba rekam maksimal 2–3 menit ya.' });
    return;
  }
  if (!message && !hasAudio) {
    sendJson(res, 400, { error: 'Pesan kosong' });
    return;
  }

  const safePayload = {
    ...payload,
    message,
    audioBase64: hasAudio ? rawAudio : '',
    audioMimeType: hasAudio ? normalizeAudioMime(payload.audioMimeType) : ''
  };

  const fallback = generateContextualReply(safePayload);
  let result = null;
  let aiErrorCode = null;

  const cleanKey = (v) => String(v || '').trim().replace(/^['"]+|['"]+$/g, '').trim();
  const candidates = [
    { key: cleanKey(process.env.OPENAI_API_KEY), envHint: 'openai' },
    { key: cleanKey(process.env.GROQ_API_KEY), envHint: 'groq' },
    { key: cleanKey(process.env.OPENROUTER_API_KEY), envHint: 'openrouter' },
    { key: cleanKey(process.env.GEMINI_API_KEY), envHint: 'gemini' }
  ].filter((c) => Boolean(c.key));

  for (const { key, envHint } of candidates) {
    // Only send raw audio inlineData to Gemini; skip non-Gemini providers if there's no text transcript
    const isGemini = key.startsWith('AIza') || key.startsWith('AQ.') || envHint === 'gemini';
    if (hasAudio && !isGemini && !message) continue;
    try {
      const attempt = await callByKeyPrefix(key, safePayload, envHint);
      if (attempt.result) {
        result = attempt.result;
        aiErrorCode = null;
        break;
      }
      aiErrorCode = attempt.errorCode;
    } catch {
      aiErrorCode = 'provider_timeout';
    }
  }

  if (result) {
    const out = {
      reply: result.reply,
      detectedFacts: (fallback.detectedFacts || []).filter(Boolean),
      mode: 'ai',
      provider: result.provider,
      model: result.model
    };
    if (typeof result.transcript === 'string' && result.transcript.length > 0) {
      out.transcript = result.transcript;
    }
    sendJson(res, 200, out);
  } else if (hasAudio && !message) {
    sendJson(res, 200, {
      reply: 'Maaf, voice note-mu barusan belum berhasil terbaca oleh server. Rekaman suaramu tetap tersimpan di atas—coba kirim ulang VN atau ketik singkat ceritamu ya!',
      detectedFacts: [],
      mode: 'contextual',
      aiErrorCode
    });
  } else {
    sendJson(res, 200, {
      reply: fallback.reply,
      detectedFacts: (fallback.detectedFacts || []).filter(Boolean),
      mode: 'contextual',
      aiErrorCode
    });
  }
};
