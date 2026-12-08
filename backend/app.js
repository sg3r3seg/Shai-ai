'use strict';
const path = require('node:path');
const express = require('express');
const { createHandlers, cors, rateLimit, requireAccess } = require('./handlers');

const root = path.join(__dirname, '..');

function createApp(config, fetchImpl) {
  const app = express();
  const h = createHandlers(config, fetchImpl);
  app.disable('x-powered-by');
  app.set('trust proxy', 1); // Render sits behind one proxy

  app.use((req, res, next) => {
    res.set('X-Content-Type-Options', 'nosniff');
    res.set('X-Frame-Options', 'DENY');
    res.set('Referrer-Policy', 'no-referrer');
    next();
  });

  app.use('/api', cors(config));
  app.get('/api/health', (req, res) => res.json({ ok: true }));
  app.get('/api/status', h.status);
  const guard = [rateLimit(config), requireAccess(config)];
  app.post('/api/chat', guard, express.json({ limit: '200kb' }), h.chat);
  app.post('/api/tts', guard, express.json({ limit: '50kb' }), h.tts);
  app.post('/api/stt', guard, express.raw({ type: 'audio/*', limit: '10mb' }), h.stt);
  app.use('/api', (req, res) => res.status(404).json({ error: 'not_found' }));

  // Only these three folders are public; backend/ and .env are never served.
  app.use(express.static(path.join(root, 'frontend')));
  app.use(express.static(path.join(root, 'public')));
  app.use('/assets', express.static(path.join(root, 'assets')));

  app.use((err, req, res, next) => {
    res.status(err.status || 500).json({ error: err.status === 413 ? 'too_large' : 'bad_request' });
  });
  return app;
}
module.exports = { createApp };
