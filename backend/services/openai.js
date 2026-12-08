'use strict';
const { upstream, ApiError } = require('./upstream');

async function chat(config, messages, fetchImpl) {
  const res = await upstream('openai', 'https://api.openai.com/v1/chat/completions', {
    method: 'POST',
    headers: { Authorization: `Bearer ${config.openaiKey}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ model: config.openaiModel, messages }),
  }, fetchImpl);
  const data = await res.json();
  const reply = data.choices?.[0]?.message?.content?.trim();
  if (!reply) throw new ApiError(502, 'openai_error');
  return reply;
}

async function transcribe(config, audio, mime, fetchImpl) {
  const ext = mime.includes('mp4') ? 'mp4' : mime.includes('ogg') ? 'ogg' : mime.includes('wav') ? 'wav' : 'webm';
  const form = new FormData();
  form.append('file', new Blob([audio], { type: mime }), `speech.${ext}`);
  form.append('model', config.transcribeModel);
  const res = await upstream('openai', 'https://api.openai.com/v1/audio/transcriptions', {
    method: 'POST',
    headers: { Authorization: `Bearer ${config.openaiKey}` },
    body: form,
  }, fetchImpl);
  return ((await res.json()).text || '').trim();
}
module.exports = { chat, transcribe };
