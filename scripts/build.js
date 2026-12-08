// Builds dist/ for static hosting (Vercel). Set API_BASE to the backend URL.
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const root = path.join(__dirname, '..');
const dist = path.join(root, 'dist');
fs.rmSync(dist, { recursive: true, force: true });
fs.cpSync(path.join(root, 'frontend'), dist, { recursive: true });
fs.cpSync(path.join(root, 'public'), dist, { recursive: true });
fs.cpSync(path.join(root, 'assets'), path.join(dist, 'assets'), { recursive: true });
const base = (process.env.API_BASE || '').replace(/\/$/, '');
fs.writeFileSync(path.join(dist, 'config.js'), `window.AI_SHAY_API = ${JSON.stringify(base)};\n`);
console.log('Built dist/ with API base:', base || '(same origin)');
