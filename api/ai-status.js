/*! Copyright (c) 2026 Perdy. All Rights Reserved. */
/* Vercel Serverless Function: GET /api/ai-status */

module.exports = function handler(req, res) {
  const cleanKey = (v) => String(v || '').trim().replace(/^['"]+|['"]+$/g, '').trim();
  const openaiKey = cleanKey(process.env.OPENAI_API_KEY);
  const groqKey = cleanKey(process.env.GROQ_API_KEY);
  const openrouterKey = cleanKey(process.env.OPENROUTER_API_KEY);
  const geminiKey = cleanKey(process.env.GEMINI_API_KEY);

  const activeKey = openaiKey || groqKey || openrouterKey || geminiKey;
  let provider = null;
  let model = null;
  let keyFormat = 'missing';

  if (activeKey) {
    if (activeKey.startsWith('AIza') || activeKey.startsWith('AQ.')) {
      provider = 'gemini';
      model = (process.env.GEMINI_MODEL || 'gemini-3.5-flash-lite').trim();
      keyFormat = activeKey.startsWith('AQ.') ? 'gemini_aq' : 'gemini_aiza';
    } else if (activeKey.startsWith('gsk_')) {
      provider = 'groq';
      model = (process.env.GROQ_MODEL || 'llama-3.3-70b-versatile').trim();
      keyFormat = 'groq_gsk';
    } else if (activeKey.startsWith('sk-or-')) {
      provider = 'openrouter';
      model = (process.env.OPENROUTER_MODEL || 'meta-llama/llama-3.3-70b-instruct:free').trim();
      keyFormat = 'openrouter_sk';
    } else if (activeKey.startsWith('sk-')) {
      provider = 'openai-responses';
      model = (process.env.OPENAI_MODEL || 'gpt-4.1-mini').trim();
      keyFormat = 'openai_sk';
    } else {
      provider = 'unknown';
      model = null;
      keyFormat = 'unrecognized_prefix';
    }
  }

  const payload = {
    aiEnabled: Boolean(activeKey),
    provider,
    model,
    keyFormat,
    keyLen: activeKey ? activeKey.length : 0
  };

  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Cache-Control', 'public, max-age=15, s-maxage=30, stale-while-revalidate=60');
  if (typeof res.status === 'function' && typeof res.json === 'function') {
    res.status(200).json(payload);
    return;
  }
  res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
  res.end(JSON.stringify(payload));
};
