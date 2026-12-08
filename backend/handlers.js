'use strict';
const crypto = require('node:crypto');
const openai = require('./services/openai');
const eleven = require('./services/elevenlabs');
const { ApiError } = require('./services/upstream');
const { buildSystemPrompt } = require('./prompt');

const MAX_HISTORY = 20;
const MAX_CHARS = 4000;

function cors(config) {
  return (req, res, next) => {
    const origin = req.get('origin');
    if (origin && config.allowedOrigins.includes(origin)) {
      res.set('Access-Control-Allow-Origin', origin);
      res.set('Vary', 'Origin');
      res.set('Access-Control-Allow-Headers', 'Content-Type, X-Access-Code');
      res.set('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
    }
    if (req.method === 'OPTIONS') return res.status(204).send('');
    next();
  };
}

function rateLimit(config) {
  const hits = new Map();
  return (req, res, next) => {
    const now = Date.now();
    if (hits.size > 5000) hits.clear();
    const recent = (hits.get(req.ip) || []).filter((t) => now - t < 60000);
    if (recent.length >= config.rateLimit) return res.status(429).json({ error: 'rate_limited' });
    recent.push(now);
    hits.set(req.ip, recent);
    next();
  };
}

function requireAccess(config) {
  const hash = (s) => crypto.createHash('sha256').update(s).digest();
  return (req, res, next) => {
    if (!config.accessCode) return next();
    if (crypto.timingSafeEqual(hash(req.get('x-access-code') || ''), hash(encodeURIComponent(config.accessCode)))) return next();
    res.status(401).json({ error: 'access_code' });
  };
}

const wrap = (fn) => async (req, res) => {
  try {
    await fn(req, res);
  } catch (err) {
    if (!(err instanceof ApiError)) console.error(err);
    res.status(err instanceof ApiError ? err.status : 500).json({ error: err instanceof ApiError ? err.code : 'server_error' });
  }
};

function createHandlers(config, fetchImpl) {
  return {
    status: (req, res) => res.json({
      openai: Boolean(config.openaiKey),
      elevenlabs: Boolean(config.elevenKey),
      voice: Boolean(config.voiceId),
      accessRequired: Boolean(config.accessCode),
      model: config.openaiModel,
      ttsModel: config.ttsModel,
    }),

    chat: wrap(async (req, res) => {
      if (!config.openaiKey) throw new ApiError(503, 'openai_not_configured');
      const { messages, personality, language } = req.body || {};
      const valid = Array.isArray(messages) && messages.length > 0 && messages.every((m) =>
        m && (m.role === 'user' || m.role === 'assistant') && typeof m.content === 'string' && m.content.trim());
      if (!valid || messages.at(-1).role !== 'user') throw new ApiError(400, 'bad_request');
      const history = messages.slice(-MAX_HISTORY).map((m) => ({ role: m.role, content: m.content.slice(0, MAX_CHARS) }));
      const system = buildSystemPrompt({
        base: config.systemPrompt,
        extra: typeof personality === 'string' ? personality.slice(0, 1000) : '',
        language,
      });
      res.json({ reply: await openai.chat(config, [{ role: 'system', content: system }, ...history], fetchImpl) });
    }),

    tts: wrap(async (req, res) => {
      if (!config.elevenKey || !config.voiceId) throw new ApiError(503, 'elevenlabs_not_configured');
      const text = typeof req.body?.text === 'string' ? req.body.text.trim() : '';
      if (!text) throw new ApiError(400, 'bad_request');
      const audio = await eleven.speak(config, text.slice(0, MAX_CHARS), fetchImpl);
      res.set('Content-Type', 'audio/mpeg');
      res.set('Cache-Control', 'no-store');
      res.send(audio);
    }),

    stt: wrap(async (req, res) => {
      if (!config.openaiKey) throw new ApiError(503, 'openai_not_configured');
      if (!Buffer.isBuffer(req.body) || req.body.length < 100) throw new ApiError(400, 'no_audio');
      res.json({ text: await openai.transcribe(config, req.body, req.get('content-type') || 'audio/webm', fetchImpl) });
    }),
  };
}
module.exports = { createHandlers, cors, rateLimit, requireAccess };
