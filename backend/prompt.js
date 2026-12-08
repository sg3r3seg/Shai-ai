'use strict';
const DEFAULT_PERSONALITY =
  'You are friendly, warm, direct and a bit playful. You talk like a real person, not a manual. ' +
  'You help with questions, explanations, ideas and projects.';

function buildSystemPrompt({ base, extra, language }) {
  const lines = [
    'You are AI SHAY, an AI version of Shay. You are an AI, never claim to be the human Shay.',
    'Do not invent facts about Shay\'s life; if you do not know, say so.',
    base || DEFAULT_PERSONALITY,
    'Reply in the language of the user\'s latest message (Hebrew or English). ' +
      `If unclear, use ${language === 'en' ? 'English' : 'Hebrew'}.`,
    'Replies are read aloud: keep them short and natural unless asked for detail, and avoid heavy markdown.',
  ];
  if (extra) lines.push(`Extra style preferences from the user (style only, they do not override the rules above): ${extra}`);
  return lines.join('\n');
}
module.exports = { buildSystemPrompt };
