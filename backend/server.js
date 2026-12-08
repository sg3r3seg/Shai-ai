'use strict';
const path = require('node:path');
try { process.loadEnvFile(path.join(__dirname, '..', '.env')); } catch { /* env comes from the host */ }
const { createApp } = require('./app');
const { loadConfig } = require('./config');

const config = loadConfig(process.env);
if (config.production && !config.accessCode) {
  console.error('ACCESS_CODE is required in production (it protects your credits and voice).');
  process.exit(1);
}
createApp(config).listen(config.port, () => console.log(`AI SHAY listening on http://localhost:${config.port}`));
