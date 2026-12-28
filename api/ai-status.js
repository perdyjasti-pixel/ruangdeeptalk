/*! Copyright (c) 2026 Perdy. All Rights Reserved. */
/* Vercel Serverless Function: GET /api/ai-status */

module.exports = function handler(req, res) {
  const apiKey = process.env.GEMINI_API_KEY || '';
  const model = process.env.GEMINI_MODEL || 'gemini-2.5-flash';
  res.status(200).json({
    aiEnabled: Boolean(apiKey),
    model: apiKey ? model : null
  });
};
