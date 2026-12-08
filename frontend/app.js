'use strict';
(() => {
  const $ = (id) => document.getElementById(id);
  const API = window.AI_SHAY_API || '';

  // Storage can be blocked (private mode); the app still works in memory.
  const load = (key, fallback) => { try { return JSON.parse(localStorage.getItem(key)) ?? fallback; } catch { return fallback; } };
  const save = (key, value) => { try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* ignore */ } };

  const settings = { language: 'he', speed: 1, volume: 1, autoplay: true, personality: '', accessCode: '', ...load('aishay.settings', {}) };
  let chats = load('aishay.chats', []);
  let currentId = chats[0]?.id;
  let busy = false;
  let voiceMode = false;
  let recorder = null;
  let micState = 'Idle';
  let status = null;

  const t = (key) => window.STRINGS[settings.language][key];
  const persist = () => { save('aishay.settings', settings); save('aishay.chats', chats.slice(0, 50)); };
  const newId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);

  function current() {
    let c = chats.find((x) => x.id === currentId);
    if (!c) { c = { id: newId(), messages: [] }; chats.unshift(c); currentId = c.id; }
    return c;
  }

  // ---------- UI ----------
  function showError(code) {
    const errors = t('err');
    const banner = $('banner');
    banner.textContent = errors[code] || errors.generic;
    banner.hidden = false;
    clearTimeout(showError.timer);
    showError.timer = setTimeout(() => { banner.hidden = true; }, 6000);
  }

  function setMic(state) {
    micState = state;
    $('micStatus').textContent = t(`mic${state}`);
    document.body.dataset.mic = state.toLowerCase();
  }

  function applyLanguage() {
    const he = settings.language === 'he';
    document.documentElement.lang = settings.language;
    document.documentElement.dir = he ? 'rtl' : 'ltr';
    document.querySelectorAll('[data-i18n]').forEach((el) => { el.textContent = t(el.dataset.i18n); });
    $('langToggle').textContent = he ? 'EN' : 'עב';
    $('language').value = settings.language;
    $('input').placeholder = t('placeholder');
    $('voiceBtn').textContent = t(voiceMode ? 'endVoice' : 'startVoice');
    $('micBtn').title = t('startVoice');
    setMic(micState);
    renderMessages();
    renderHistory();
    renderStatus();
  }

  function showView(name) {
    document.querySelectorAll('.view').forEach((v) => v.classList.toggle('active', v.id === `view-${name}`));
    document.querySelectorAll('nav [data-view]').forEach((b) => b.classList.toggle('active', b.dataset.view === name));
    if (name === 'settings') fetchStatus();
    if (name === 'chat') $('messages').scrollTop = $('messages').scrollHeight;
  }

  function renderMessages() {
    const list = $('messages');
    list.textContent = '';
    const messages = current().messages;
    const shown = messages.length ? messages : [{ role: 'assistant', content: t('welcome') }];
    for (const m of shown) {
      const li = document.createElement('li');
      li.className = m.role;
      const p = document.createElement('p');
      p.dir = 'auto';
      p.textContent = m.content; // textContent only: model output is never parsed as HTML
      li.append(p);
      if (m.role === 'assistant' && messages.length) {
        const b = document.createElement('button');
        b.className = 'play';
        b.textContent = t('play');
        b.onclick = () => { unlockAudio(); speak(m.content); };
        li.append(b);
      }
      list.append(li);
    }
    if (busy) {
      const li = document.createElement('li');
      li.className = 'assistant typing';
      li.innerHTML = '<i></i><i></i><i></i>';
      list.append(li);
    }
    list.scrollTop = list.scrollHeight;
  }

  function renderHistory() {
    const list = $('historyList');
    list.textContent = '';
    for (const c of chats.filter((x) => x.messages.length)) {
      const li = document.createElement('li');
      const b = document.createElement('button');
      b.dir = 'auto';
      b.textContent = c.messages[0].content.slice(0, 40) || t('empty');
      b.classList.toggle('active', c.id === currentId);
      b.onclick = () => { stopAudio(); currentId = c.id; renderMessages(); renderHistory(); showView('chat'); };
      li.append(b);
      list.append(li);
    }
  }

  function renderStatus() {
    const list = $('statusList');
    list.textContent = '';
    if (!status) return;
    for (const [label, ok, detail] of [['OpenAI', status.openai, status.model], ['ElevenLabs', status.elevenlabs, status.ttsModel], [t('voiceId'), status.voice, '']]) {
      const li = document.createElement('li');
      li.className = ok ? 'ok' : 'bad';
      li.textContent = `${ok ? '✔' : '✖'} ${label}: ${t(ok ? 'configured' : 'missing')} ${ok ? detail : ''}`;
      list.append(li);
    }
  }

  async function fetchStatus() {
    try { status = await (await api('/api/status')).json(); renderStatus(); } catch (e) { showError(e.message); }
  }

  // ---------- API ----------
  async function api(path, options = {}) {
    let res;
    try {
      res = await fetch(API + path, { ...options, headers: { ...options.headers, 'X-Access-Code': encodeURIComponent(settings.accessCode) } });
    } catch { throw new Error('network'); }
    if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error || 'generic');
    return res;
  }
  const postJson = (path, body) => api(path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });

  // ---------- Audio playback ----------
  const audio = new Audio();
  const SILENCE = 'data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEAQB8AAIA+AAACABAAZGF0YQAAAAA=';
  let unlocked = false;
  let ttsRun = 0;
  let audioUrl = '';

  // Mobile browsers only allow sound after a user gesture.
  function unlockAudio() {
    if (unlocked) return;
    unlocked = true;
    audio.src = SILENCE;
    audio.play().catch(() => { unlocked = false; });
  }

  function speakingUi(on) {
    document.body.classList.toggle('speaking', on);
    $('playPause').textContent = on ? '⏸' : '▶';
  }

  async function speak(text) {
    stopAudio();
    const run = ttsRun;
    const res = await postJson('/api/tts', { text }).catch((e) => { showError(e.message); return null; });
    if (!res || run !== ttsRun) return finishedSpeaking(run);
    audioUrl = URL.createObjectURL(await res.blob());
    audio.src = audioUrl;
    audio.defaultPlaybackRate = audio.playbackRate = settings.speed;
    audio.preservesPitch = true;
    audio.volume = settings.volume;
    $('player').hidden = false;
    try { await audio.play(); if (voiceMode) setMic('Speaking'); } catch { speakingUi(false); showError('play_blocked'); }
  }

  function stopAudio() {
    ttsRun++;
    audio.pause();
    if (audioUrl) { URL.revokeObjectURL(audioUrl); audioUrl = ''; audio.removeAttribute('src'); }
    speakingUi(false);
    $('player').hidden = true;
  }

  function finishedSpeaking(run) {
    if (run !== ttsRun) return;
    speakingUi(false);
    $('player').hidden = true;
    if (voiceMode) listen();
  }

  audio.onplaying = () => { if (audioUrl) speakingUi(true); };
  audio.onpause = () => speakingUi(false);
  audio.onended = () => { if (audioUrl) finishedSpeaking(ttsRun); };

  // ---------- Chat ----------
  async function send(text) {
    text = text.trim();
    if (!text || busy) return;
    stopAudio();
    const chat = current();
    chat.messages.push({ role: 'user', content: text });
    busy = true;
    if (voiceMode) setMic('Thinking');
    persist(); renderMessages(); renderHistory();
    let reply = '';
    try {
      const res = await postJson('/api/chat', { messages: chat.messages.slice(-20), personality: settings.personality, language: settings.language });
      reply = (await res.json()).reply;
      chat.messages.push({ role: 'assistant', content: reply });
    } catch (e) {
      chat.messages.pop();
      $('input').value = text; // keep the text so it can be resent
      showError(e.message);
      endVoice();
    }
    busy = false;
    persist(); renderMessages(); renderHistory();
    if (!reply || chat.id !== currentId) return;
    if (settings.autoplay || voiceMode) await speak(reply);
  }

  // ---------- Microphone ----------
  async function listen() {
    if (recorder || busy) return;
    if (!navigator.mediaDevices?.getUserMedia || !window.MediaRecorder) { showError('mic_unsupported'); return endVoice(); }
    stopAudio();
    recorder = 'starting';
    let stream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    } catch {
      recorder = null; showError('mic_denied'); return endVoice();
    }
    if (recorder !== 'starting') { stream.getTracks().forEach((x) => x.stop()); return; }

    const rec = new MediaRecorder(stream);
    const chunks = [];
    const ctx = new (window.AudioContext || window.webkitAudioContext)();
    ctx.resume();
    const analyser = ctx.createAnalyser();
    ctx.createMediaStreamSource(stream).connect(analyser);
    const samples = new Uint8Array(analyser.fftSize);
    const started = Date.now();
    let lastSound = 0;

    // Stop after 1.5s of silence following speech, 8s with no speech, or 60s total.
    const timer = setInterval(() => {
      analyser.getByteTimeDomainData(samples);
      const level = Math.sqrt(samples.reduce((s, v) => s + (v - 128) ** 2, 0) / samples.length);
      const now = Date.now();
      if (level > 6) lastSound = now;
      if ((lastSound && now - lastSound > 1500) || (!lastSound && now - started > 8000) || now - started > 60000) rec.stop();
    }, 100);

    rec.ondataavailable = (e) => { if (e.data.size) chunks.push(e.data); };
    rec.onstop = async () => {
      clearInterval(timer);
      ctx.close();
      stream.getTracks().forEach((x) => x.stop());
      const { cancelled, manual } = rec;
      recorder = null;
      if (cancelled) return setMic('Idle');
      if (!lastSound && !manual) { showError('no_speech'); return endVoice(); }
      setMic('Processing');
      busy = true;
      try {
        const type = (rec.mimeType || 'audio/webm').split(';')[0];
        const res = await api('/api/stt', { method: 'POST', headers: { 'Content-Type': type }, body: new Blob(chunks, { type }) });
        const { text } = await res.json();
        busy = false;
        if (!text) { showError('no_speech'); return endVoice(); }
        $('heard').textContent = `${t('heard')} ${text}`;
        await send(text);
        if (!voiceMode) setMic('Idle');
      } catch (e) {
        busy = false; showError(e.message); endVoice();
      }
    };
    recorder = rec;
    rec.start();
    setMic('Listening');
  }

  function stopListening(cancel) {
    if (recorder === 'starting') recorder = null;
    else if (recorder) { recorder.cancelled = cancel; recorder.manual = !cancel; if (recorder.state !== 'inactive') recorder.stop(); }
  }

  function endVoice() {
    voiceMode = false;
    stopListening(true);
    $('voiceBtn').textContent = t('startVoice');
    setMic('Idle');
  }

  // ---------- Events ----------
  document.querySelectorAll('[data-view]').forEach((b) => { b.onclick = () => { if (b.dataset.view !== 'home') endVoice(); showView(b.dataset.view); }; });
  $('voiceBtn').onclick = () => {
    unlockAudio();
    if (voiceMode) { endVoice(); stopAudio(); return; }
    voiceMode = true;
    $('voiceBtn').textContent = t('endVoice');
    listen();
  };
  $('micBtn').onclick = () => { unlockAudio(); if (recorder) stopListening(false); else listen(); };
  $('composer').onsubmit = (e) => {
    e.preventDefault();
    unlockAudio();
    if (busy) return;
    const text = $('input').value;
    $('input').value = '';
    send(text);
  };
  $('input').onkeydown = (e) => { if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); $('composer').requestSubmit(); } };
  $('playPause').onclick = () => { if (audio.paused) audio.play().catch(() => showError('play_blocked')); else audio.pause(); };
  $('stop').onclick = () => { endVoice(); stopAudio(); };
  $('newChat').onclick = () => { stopAudio(); currentId = null; current(); renderMessages(); renderHistory(); showView('chat'); };
  $('clearChat').onclick = () => {
    if (busy || !confirm(t('confirmDelete'))) return;
    stopAudio(); chats = chats.filter((c) => c.id !== currentId); currentId = chats[0]?.id; persist(); renderMessages(); renderHistory();
  };
  $('deleteAll').onclick = () => {
    if (busy || !confirm(t('confirmDelete'))) return;
    stopAudio(); chats = []; currentId = null; persist(); renderMessages(); renderHistory();
  };
  $('exportAll').onclick = () => {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([JSON.stringify(chats, null, 2)], { type: 'application/json' }));
    a.download = 'ai-shay-history.json';
    a.click();
  };
  const setLanguage = (v) => { settings.language = v; persist(); applyLanguage(); };
  $('langToggle').onclick = () => setLanguage(settings.language === 'he' ? 'en' : 'he');
  $('language').onchange = (e) => setLanguage(e.target.value);

  for (const [id, prop] of [['speed', 'value'], ['volume', 'value'], ['autoplay', 'checked'], ['personality', 'value'], ['accessCode', 'value']]) {
    const el = $(id);
    el[prop] = settings[id];
    el.oninput = () => {
      settings[id] = id === 'speed' || id === 'volume' ? Number(el.value) : el[prop];
      if (id === 'speed') { audio.playbackRate = audio.defaultPlaybackRate = settings.speed; $('speedOut').textContent = `×${settings.speed}`; }
      if (id === 'volume') audio.volume = settings.volume;
      persist();
    };
  }
  $('speedOut').textContent = `×${settings.speed}`;

  // Avatar: Shay's photo if assets/shay.jpg exists, otherwise the faceless placeholder.
  document.querySelectorAll('.avatar').forEach((el) => {
    const img = document.createElement('img');
    img.alt = 'AI SHAY';
    img.onerror = () => { img.onerror = null; el.classList.remove('photo'); img.src = 'assets/avatar-placeholder.svg'; };
    el.classList.add('photo');
    img.src = 'assets/shay.jpg';
    el.append(img);
  });

  applyLanguage();
})();
