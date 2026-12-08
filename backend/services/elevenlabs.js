'use strict';
const { upstream } = require('./upstream');

async function speak(config, text, fetchImpl) {
  const url = `https://api.elevenlabs.io/v1/text-to-speech/${encodeURIComponent(config.voiceId)}?output_format=mp3_44100_128`;
  const res = await upstream('elevenlabs', url, {
    method: 'POST',
    headers: { 'xi-api-key': config.elevenKey, 'Content-Type': 'application/json', Accept: 'audio/mpeg' },
    body: JSON.stringify({ text, model_id: config.ttsModel }),
  }, fetchImpl);
  return Buffer.from(await res.arrayBuffer());
}
module.exports = { speak };
