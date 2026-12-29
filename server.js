/*! Copyright (c) 2026 Perdy. All Rights Reserved. */
const http = require('http');
const fs = require('fs');
const path = require('path');
const { generateContextualReply } = require('./responder');
const openaiChatHandler = require('./api/openai-chat');

const PORT = Number(process.env.PORT) || 8080;
const HOST = process.env.K_SERVICE ? '0.0.0.0' : '127.0.0.1';
const ROOT = __dirname;

// Zero-dependency .env loader for local usage
(function loadEnvFile() {
  const envPath = path.join(ROOT, '.env');
  if (!fs.existsSync(envPath)) return;
  const lines = fs.readFileSync(envPath, 'utf8').split(/\r?\n/);
  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const eqIdx = trimmed.indexOf('=');
    if (eqIdx === -1) continue;
    const key = trimmed.slice(0, eqIdx).trim();
    const val = trimmed.slice(eqIdx + 1).trim().replace(/^["']|["']$/g, '');
    if (key && !(key in process.env)) {
      process.env[key] = val;
    }
  }
})();

const GEMINI_API_KEY = process.env.GEMINI_API_KEY || '';
const GEMINI_MODEL = process.env.GEMINI_MODEL || 'gemini-2.5-flash';

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
  '.txt': 'text/plain; charset=utf-8',
  '.xml': 'application/xml; charset=utf-8'
};

function readJsonBody(req, maxBytes = 64 * 1024) {
  return new Promise((resolve, reject) => {
    let total = 0;
    const chunks = [];
    req.on('data', (chunk) => {
      total += chunk.length;
      if (total > maxBytes) {
        reject(new Error('Body too large'));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => {
      try {
        resolve(JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}'));
      } catch (err) {
        reject(err);
      }
    });
    req.on('error', reject);
  });
}

async function callGeminiReply(payload) {
  if (!GEMINI_API_KEY) return null;
  const { compName, topic, activeCard, message, history } = payload;

  const systemPrompt = [
    `Kamu adalah asisten refleksi di web "Ruang DeepTalk" (karya Perdy) yang terinspirasi dari pendekatan psikologi **${compName || 'Carl Rogers'}** untuk topik "${topic || 'Umum'}".`,
    `Kemampuanmu seperti ChatGPT / Claude:`,
    `1) Jika pengguna BERTANYA apa pun, jawab dengan akurat, jelas, terstruktur, dan mudah dipahami.`,
    `2) Jika pengguna BERCERITA atau menghadapi masalah, tanggapi langsung sesuai fakta nyata mereka, berikan saran & solusi realistis berbentuk poin (- ...), lalu akhiri dengan 1 paragraf refleksi mendalam bergaya pendekatan **${compName || 'Carl Rogers'}** agar pengguna benar-benar terefleksi.`,
    `3) Jangan mengaku sebagai psikolog sungguhan yang sedang membuka terapi klinis; sampaikan dengan hangat dan manusiawi dalam bahasa Indonesia.`
  ].join(' ');

  // Build proper multi-turn Gemini contents array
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

  const contextPrefix = activeCard && activeCard.q
    ? `[Kartu aktif di ruang: "${activeCard.q}"]\n`
    : '';
  contents.push({
    role: 'user',
    parts: [{ text: `${contextPrefix}${String(message || '').slice(0, 2000)}` }]
  });

  const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(GEMINI_MODEL)}:generateContent?key=${encodeURIComponent(GEMINI_API_KEY)}`;
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      systemInstruction: { parts: [{ text: systemPrompt }] },
      contents,
      generationConfig: {
        temperature: 0.7,
        maxOutputTokens: 700
      }
    }),
    signal: AbortSignal.timeout(15000)
  });

  if (!res.ok) {
    console.error(`Gemini API error: ${res.status}`);
    return null;
  }

  const data = await res.json();
  const replyText = data?.candidates?.[0]?.content?.parts?.[0]?.text?.trim();
  if (!replyText) return null;
  return { reply: replyText, mode: 'ai', model: GEMINI_MODEL };
}

const server = http.createServer(async (req, res) => {
  const urlPath = (req.url || '/').split('?')[0];

  if (urlPath === '/health') {
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ ok: true }));
    return;
  }

  if (urlPath === '/api/openai-chat') {
    if (req.method === 'POST') {
      try {
        req.body = await readJsonBody(req);
      } catch {
        req.body = null;
      }
    }
    await openaiChatHandler(req, res);
    return;
  }

  if (urlPath === '/api/ai-status' && req.method === 'GET') {
    res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
    res.end(JSON.stringify({
      aiEnabled: Boolean(GEMINI_API_KEY),
      model: GEMINI_API_KEY ? GEMINI_MODEL : null
    }));
    return;
  }

  if (urlPath === '/api/respond' && req.method === 'POST') {
    try {
      const payload = await readJsonBody(req);
      const message = String(payload.message || '').trim();
      if (!message) {
        res.writeHead(400, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ error: 'Pesan kosong' }));
        return;
      }

      const fallback = generateContextualReply(payload);
      let result = null;
      try {
        result = await callGeminiReply(payload);
      } catch {
        result = null;
      }

      const responseData = result
        ? {
            reply: result.reply,
            detectedFacts: fallback.detectedFacts,
            mode: 'ai',
            model: result.model
          }
        : {
            reply: fallback.reply,
            detectedFacts: fallback.detectedFacts,
            mode: 'contextual'
          };

      res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
      res.end(JSON.stringify(responseData));
    } catch {
      res.writeHead(400, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ error: 'Permintaan tidak valid' }));
    }
    return;
  }

  const safePath = path.normalize(urlPath === '/' ? '/index.html' : urlPath).replace(/^(\.\.[\/\\])+/, '');
  let filePath = path.join(ROOT, safePath);

  if (!filePath.startsWith(ROOT)) {
    res.writeHead(403);
    res.end('Forbidden');
    return;
  }

  fs.stat(filePath, (err, stats) => {
    if (err || !stats.isFile()) {
      filePath = path.join(ROOT, 'index.html');
    }
    const ext = path.extname(filePath).toLowerCase();
    res.writeHead(200, { 'Content-Type': MIME[ext] || 'application/octet-stream' });
    fs.createReadStream(filePath).pipe(res);
  });
});

if (require.main === module) {
  server.listen(PORT, HOST, () => {
    console.log(`Ruang DeepTalk running at http://localhost:${PORT} (AI: ${GEMINI_API_KEY ? GEMINI_MODEL : 'contextual fallback'})`);
  });
}

module.exports = server;
