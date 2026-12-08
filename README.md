# AI SHAY — Your Personal AI Assistant

Hebrew (RTL) and English voice and text assistant, an AI version of Shay.
Node.js + Express backend, plain HTML/CSS/JS frontend. OpenAI for chat and speech-to-text, ElevenLabs for the voice.

## Run locally
Requires Node 20.12+.
```bash
npm install
cp .env.example .env   # fill in your keys
npm start              # http://localhost:3000
npm test
```

## Environment variables
| Name | Required | Purpose |
|---|---|---|
| `OPENAI_API_KEY` | yes | chat and transcription |
| `ELEVENLABS_API_KEY` | yes | speech |
| `ELEVENLABS_VOICE_ID` | yes | your own cloned voice (ElevenLabs → Voices → copy ID) |
| `ACCESS_CODE` | in production | stops strangers using your credits and voice; enter it once in Settings |
| `OPENAI_MODEL`, `OPENAI_TRANSCRIBE_MODEL`, `ELEVENLABS_MODEL_ID` | no | model overrides (`eleven_v3` speaks Hebrew) |
| `SYSTEM_PROMPT` | no | replaces the default personality |
| `ALLOWED_ORIGINS` | split hosting | frontend URL(s) allowed by CORS |

## Avatar photo
Save the photo as `assets/shay.jpg`.

## Deploy
**Simplest: Render only** (serves site and API together). Render → New → Blueprint → pick this repo (`render.yaml`), then fill in the variables.

**Optional: Vercel frontend + Render backend.** Import the repo in Vercel and set `API_BASE=https://<your-service>.onrender.com`; set `ALLOWED_ORIGINS=https://<your-app>.vercel.app` on Render.

GitHub Pages cannot run the backend. Microphone access needs HTTPS (or localhost).

## Privacy and voice consent
Use only your own voice recordings. Keys stay on the server. Conversation history is stored only in your browser.
Text and recordings are sent to OpenAI and ElevenLabs for processing.
