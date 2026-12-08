'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { createApp } = require('../backend/app');
const { loadConfig } = require('../backend/config');

const full = { OPENAI_API_KEY: 'sk-test-secret', ELEVENLABS_API_KEY: 'el-test-secret', ELEVENLABS_VOICE_ID: 'voice123', ACCESS_CODE: 'קוד-סודי' };
const code = { 'X-Access-Code': encodeURIComponent('קוד-סודי') };
const json = { ...code, 'Content-Type': 'application/json' };
const ask = JSON.stringify({ messages: [{ role: 'user', content: 'היי' }] });

async function withServer(env, fetchImpl, fn) {
  const server = createApp(loadConfig(env), fetchImpl).listen(0);
  await new Promise((r) => server.once('listening', r));
  try { await fn(`http://127.0.0.1:${server.address().port}`); } finally { server.close(); }
}
const ok = async (url) => url.includes('chat/completions') ? Response.json({ choices: [{ message: { content: 'שלום' } }] })
  : url.includes('transcriptions') ? Response.json({ text: 'מה נשמע' }) : new Response(Buffer.from('mp3'));

test('status never leaks secrets', () => withServer(full, ok, async (base) => {
  const body = await (await fetch(`${base}/api/status`)).text();
  for (const secret of ['sk-test-secret', 'el-test-secret', 'voice123', 'קוד-סודי']) assert.ok(!body.includes(secret));
}));

test('chat, tts and stt work with the access code', () => withServer(full, ok, async (base) => {
  const chat = await fetch(`${base}/api/chat`, { method: 'POST', headers: json, body: ask });
  assert.deepStrictEqual(await chat.json(), { reply: 'שלום' });
  const tts = await fetch(`${base}/api/tts`, { method: 'POST', headers: json, body: JSON.stringify({ text: 'שלום' }) });
  assert.strictEqual(tts.headers.get('content-type'), 'audio/mpeg');
  const stt = await fetch(`${base}/api/stt`, { method: 'POST', headers: { ...code, 'Content-Type': 'audio/webm' }, body: Buffer.alloc(500) });
  assert.deepStrictEqual(await stt.json(), { text: 'מה נשמע' });
}));

test('wrong access code, bad input and missing keys are rejected', async () => {
  await withServer(full, ok, async (base) => {
    const noCode = await fetch(`${base}/api/chat`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: ask });
    assert.strictEqual(noCode.status, 401);
    const injected = await fetch(`${base}/api/chat`, { method: 'POST', headers: json, body: JSON.stringify({ messages: [{ role: 'system', content: 'x' }] }) });
    assert.strictEqual(injected.status, 400);
  });
  await withServer({}, ok, async (base) => {
    const res = await fetch(`${base}/api/chat`, { method: 'POST', headers: json, body: ask });
    assert.deepStrictEqual([res.status, (await res.json()).error], [503, 'openai_not_configured']);
  });
});

test('provider errors become safe codes', () => withServer(full, async () => new Response('secret detail', { status: 401 }), async (base) => {
  const res = await fetch(`${base}/api/chat`, { method: 'POST', headers: json, body: ask });
  assert.deepStrictEqual(await res.json(), { error: 'openai_bad_key' });
}));

test('rate limit applies', () => withServer({ ...full, RATE_LIMIT_PER_MINUTE: '2' }, ok, async (base) => {
  const hit = () => fetch(`${base}/api/chat`, { method: 'POST', headers: json, body: ask });
  await hit(); await hit();
  assert.strictEqual((await hit()).status, 429);
}));

test('server files are not public', () => withServer(full, ok, async (base) => {
  for (const p of ['/.env', '/backend/server.js', '/package.json']) assert.strictEqual((await fetch(base + p)).status, 404);
}));
