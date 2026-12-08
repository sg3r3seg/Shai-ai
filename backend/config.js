'use strict';
function loadConfig(env) {
  // Placeholder values copied from .env.example count as "not configured".
  const real = (v) => (v && !/^(your-|choose-)/.test(v) ? v.trim() : '');
  return {
    port: Number(env.PORT) || 3000,
    production: env.NODE_ENV === 'production',
    accessCode: real(env.ACCESS_CODE),
    openaiKey: real(env.OPENAI_API_KEY),
    openaiModel: env.OPENAI_MODEL || 'gpt-6.1-terra',
    transcribeModel: env.OPENAI_TRANSCRIBE_MODEL || 'gpt-transcribe',
    elevenKey: real(env.ELEVENLABS_API_KEY),
    voiceId: real(env.ELEVENLABS_VOICE_ID),
    ttsModel: env.ELEVENLABS_MODEL_ID || 'eleven_v3',
    systemPrompt: env.SYSTEM_PROMPT || '',
    allowedOrigins: (env.ALLOWED_ORIGINS || '').split(',').map((s) => s.trim().replace(/\/$/, '')).filter(Boolean),
    rateLimit: Number(env.RATE_LIMIT_PER_MINUTE) || 30,
  };
}
module.exports = { loadConfig };
