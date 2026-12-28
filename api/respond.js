/*! Copyright (c) 2026 Perdy. All Rights Reserved. */
/* Vercel Serverless Function: POST /api/respond */

const { generateContextualReply } = require('../responder');

async function callGeminiReply(payload) {
  const apiKey = process.env.GEMINI_API_KEY || '';
  const model = process.env.GEMINI_MODEL || 'gemini-2.5-flash';
  if (!apiKey) return null;

  const { compName, topic, activeCard, message, history } = payload;
  const systemPrompt = [
    `Kamu adalah asisten refleksi di web "Ruang DeepTalk" (karya Perdy) yang terinspirasi dari pendekatan psikologi **${compName || 'Carl Rogers'}** untuk topik "${topic || 'Umum'}".`,
    `Kemampuanmu seperti ChatGPT / Claude:`,
    `1) Jika pengguna BERTANYA apa pun, jawab dengan akurat, jelas, terstruktur, dan mudah dipahami.`,
    `2) Jika pengguna BERCERITA atau menghadapi masalah, tanggapi langsung sesuai fakta nyata mereka, berikan saran & solusi realistis berbentuk poin (- ...), lalu akhiri dengan 1 paragraf refleksi mendalam bergaya pendekatan **${compName || 'Carl Rogers'}** agar pengguna benar-benar terefleksi.`,
    `3) Jangan mengaku sebagai psikolog sungguhan yang sedang membuka terapi klinis; sampaikan dengan hangat dan manusiawi dalam bahasa Indonesia.`
  ].join(' ');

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

  const contextPrefix = activeCard && activeCard.q ? `[Kartu aktif: "${activeCard.q}"]\n` : '';
  contents.push({
    role: 'user',
    parts: [{ text: `${contextPrefix}${String(message || '').slice(0, 2000)}` }]
  });

  const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`;
  const response = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      systemInstruction: { parts: [{ text: systemPrompt }] },
      contents,
      generationConfig: { temperature: 0.7, maxOutputTokens: 700 }
    }),
    signal: AbortSignal.timeout(15000)
  });

  if (!response.ok) return null;
  const data = await response.json();
  const replyText = data?.candidates?.[0]?.content?.parts?.[0]?.text?.trim();
  if (!replyText) return null;
  return { reply: replyText, mode: 'ai', model };
}

module.exports = async function handler(req, res) {
  if (req.method !== 'POST') {
    res.status(405).json({ error: 'Method not allowed' });
    return;
  }

  const payload = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : (req.body || {});
  const message = String(payload.message || '').trim();
  if (!message) {
    res.status(400).json({ error: 'Pesan kosong' });
    return;
  }

  const fallback = generateContextualReply(payload);
  let result = null;
  try {
    result = await callGeminiReply(payload);
  } catch {
    result = null;
  }

  if (result) {
    res.status(200).json({
      reply: result.reply,
      detectedFacts: fallback.detectedFacts,
      mode: 'ai',
      model: result.model
    });
  } else {
    res.status(200).json({
      reply: fallback.reply,
      detectedFacts: fallback.detectedFacts,
      mode: 'contextual'
    });
  }
};
