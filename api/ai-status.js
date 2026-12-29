/*! Copyright (c) 2026 Perdy. All Rights Reserved. */
/* Vercel Serverless Function: GET /api/ai-status */

module.exports = function handler(req, res) {
  const openaiKey = (process.env.OPENAI_API_KEY || '').trim();
  const openaiModel = (process.env.OPENAI_MODEL || 'gpt-4.1-mini').trim();
  const geminiKey = (process.env.GEMINI_API_KEY || '').trim();
  const geminiModel = (process.env.GEMINI_MODEL || 'gemini-2.5-flash').trim();

  const payload = openaiKey
    ? { aiEnabled: true, provider: 'openai-responses', model: openaiModel }
    : geminiKey
      ? { aiEnabled: true, provider: 'gemini', model: geminiModel }
      : { aiEnabled: false, provider: null, model: null };

  if (typeof res.status === 'function' && typeof res.json === 'function') {
    res.status(200).json(payload);
    return;
  }
  res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
  res.end(JSON.stringify(payload));
};
