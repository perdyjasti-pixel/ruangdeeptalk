/*! Copyright (c) 2026 Perdy. All Rights Reserved. */
/* Ruang DeepTalk — Logika Interaktif (Story Dialog, Kartu, Catatan, Mode Berdua, Audio Retro) */

const STORAGE_KEY = 'ruang_deeptalk_state_v1';

const state = {
  activeCompId: null,
  activeCard: null,
  openedCodes: new Set(),
  savedCodes: new Set(),
  answers: [], // { id, compId, compName, code, level, question, answer, createdAt }
  customCards: [], // { compId, code, level, q, follow }
  soundOn: true,
  typingTimer: null,
  fullDialogText: '',
  deckFilter: 'ALL',
  journalTab: 'all',
  duoCard: null,
  duoStep: 1,
  duoP1: '',
  duoP2: '',
  chatHistory: []
};

let audioCtx = null;

function playBlip(freq = 520, dur = 0.028) {
  if (!state.soundOn) return;
  try {
    if (!audioCtx) audioCtx = new (window.AudioContext || window.webkitAudioContext)();
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    osc.type = 'square';
    osc.frequency.value = freq;
    gain.gain.value = 0.025;
    osc.connect(gain);
    gain.connect(audioCtx.destination);
    osc.start();
    osc.stop(audioCtx.currentTime + dur);
  } catch {
    // Ignore audio errors when autoplay is blocked
  }
}

function loadState() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return;
    const data = JSON.parse(raw);
    if (Array.isArray(data.savedCodes)) state.savedCodes = new Set(data.savedCodes);
    if (Array.isArray(data.answers)) state.answers = data.answers;
    if (Array.isArray(data.customCards)) state.customCards = data.customCards;
    if (typeof data.soundOn === 'boolean') state.soundOn = data.soundOn;
  } catch {
    // Ignore malformed localStorage
  }
}

function saveState() {
  try {
    localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({
        savedCodes: Array.from(state.savedCodes),
        answers: state.answers,
        customCards: state.customCards,
        soundOn: state.soundOn
      })
    );
  } catch {
    // Ignore storage quota errors
  }
}

function getAllCardsFor(compId) {
  const comp = COMPANIONS.find((c) => c.id === compId);
  if (!comp) return [];
  const custom = state.customCards
    .filter((c) => c.compId === compId)
    .map((c) => ({ ...c, isCustom: true }));
  return [...custom, ...comp.cards];
}

function findCardByCode(code) {
  for (const c of COMPANIONS) {
    const found = getAllCardsFor(c.id).find((k) => k.code === code);
    if (found) return { card: found, comp: c };
  }
  return null;
}

function getActiveComp() {
  return COMPANIONS.find((c) => c.id === state.activeCompId) || COMPANIONS[0];
}

function escapeHtml(str) {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function showToast(msg) {
  const toast = document.getElementById('toast');
  toast.textContent = msg;
  toast.hidden = false;
  clearTimeout(showToast._t);
  showToast._t = setTimeout(() => {
    toast.hidden = true;
  }, 2200);
}

function updateCounts() {
  const savedTotal = state.savedCodes.size + state.answers.length;
  document.getElementById('lobbyProgressText').textContent =
    `${COMPANIONS.length} pendekatan psikolog terkenal siap merefleksikan ceritamu`;
  document.getElementById('lobbySavedCount').textContent = savedTotal;
  document.getElementById('roomSavedCount').textContent = savedTotal;
  document.getElementById('countAnswers').textContent = state.answers.length;
  document.getElementById('countSaved').textContent = state.savedCodes.size;

  const userMsgCount = state.chatHistory.filter((h) => h.role === 'user').length;
  document.getElementById('bannerCount').textContent = 'Siap bantu';
  document.getElementById('sessionCounter').innerHTML =
    `Pesan obrolan: <strong>${userMsgCount}</strong>`;

  const soundBtn = document.getElementById('btnSoundToggle');
  soundBtn.textContent = state.soundOn ? '🔊' : '🔇';
  soundBtn.setAttribute('aria-pressed', String(state.soundOn));
}

/* ==================== LOBI RENDER ==================== */
function renderLobby() {
  const wrap = document.getElementById('lobbyCards');
  wrap.innerHTML = '';

  COMPANIONS.forEach((comp) => {
    const cardEl = document.createElement('article');
    cardEl.className = 'lobi-card';
    cardEl.style.setProperty('--card-tint', comp.tint);
    cardEl.style.setProperty('--accent-btn', comp.accentBtn);

    cardEl.innerHTML = `
      <div class="lobi-card-top">
        <button type="button" class="lobi-char-btn" data-enter-comp="${comp.id}">
          <div class="lobi-sprite-box">
            <span class="bubble-klik">Klik!</span>
            ${renderPixelCharacter(comp, 58)}
          </div>
          <div class="lobi-char-meta">
            <div class="lobi-topic-row">
              <span class="lobi-topic-name">${escapeHtml(comp.topic)}</span>
            </div>
            <div class="lobi-companion">Pendekatan ${escapeHtml(comp.name)}</div>
            <div class="lobi-vibe">${escapeHtml(comp.vibe)}</div>
          </div>
        </button>
        <button type="button" class="lobi-quick-btn" data-enter-comp="${comp.id}" title="Mulai chat & refleksi">
          <span>💬</span>
          <span>Mulai Chat</span>
        </button>
      </div>
      <div class="lobi-card-bot">
        <button type="button" class="lobi-mini-btn" data-enter-comp="${comp.id}">Cerita &amp; refleksi</button>
        <button type="button" class="lobi-mini-btn" data-open-history="${comp.id}">Lihat riwayat</button>
      </div>
    `;
    wrap.appendChild(cardEl);
  });

  wrap.querySelectorAll('[data-enter-comp]').forEach((btn) => {
    btn.addEventListener('click', () => enterRoom(btn.dataset.enterComp));
  });
  wrap.querySelectorAll('[data-open-history]').forEach((btn) => {
    btn.addEventListener('click', openJournalModal);
  });

  updateCounts();
}

/* ==================== ROOM & DIALOG ==================== */
function typeDialog(text, showProp = false) {
  const comp = getActiveComp();
  const dialogText = document.getElementById('dialogText');
  const dialogName = document.getElementById('dialogName');
  const dialogArrow = document.getElementById('dialogArrow');
  const charWrap = document.getElementById('roomCharacterWrap');
  const propEl = document.getElementById('roomFolderProp');

  clearInterval(state.typingTimer);
  state.fullDialogText = text;
  dialogName.textContent = comp.name;
  dialogText.textContent = '';
  dialogArrow.style.visibility = 'hidden';
  propEl.hidden = !showProp;
  charWrap.classList.add('talking');

  let i = 0;
  state.typingTimer = setInterval(() => {
    i++;
    dialogText.textContent = text.slice(0, i);
    if (i % 4 === 0) playBlip(480 + (i % 3) * 45, 0.02);
    if (i >= text.length) {
      clearInterval(state.typingTimer);
      state.typingTimer = null;
      dialogArrow.style.visibility = 'visible';
      charWrap.classList.remove('talking');
    }
  }, 20);
}

function finishDialogTyping() {
  if (!state.typingTimer) return;
  clearInterval(state.typingTimer);
  state.typingTimer = null;
  document.getElementById('dialogText').textContent = state.fullDialogText;
  document.getElementById('dialogArrow').style.visibility = 'visible';
  document.getElementById('roomCharacterWrap').classList.remove('talking');
}

function enterRoom(compId) {
  const comp = COMPANIONS.find((c) => c.id === compId) || COMPANIONS[0];
  state.activeCompId = comp.id;
  state.activeCard = null;
  state.deckFilter = 'ALL';
  state.chatHistory = [];

  document.getElementById('lobbyScreen').hidden = true;
  document.getElementById('roomScreen').hidden = false;
  document.getElementById('roomSubtitle').textContent = comp.roomTitle;
  document.getElementById('roomCharacterSprite').innerHTML = renderPixelCharacter(comp, 68);
  document.getElementById('chatLog').innerHTML = '';

  renderSuggestionChips(comp);
  updateCounts();

  appendBotBubble(comp.name, comp.greeting, [], { showCopy: false });
  appendNoteBox('Tip: Ketik apa saja — cerita masalahmu, pertanyaan hidup, atau minta saran &amp; solusi. Aku akan membalas sesuai realita ceritamu.');
  typeDialog(comp.greeting, false);
  playBlip(640, 0.05);
}

function returnToLobby() {
  clearInterval(state.typingTimer);
  state.typingTimer = null;
  stopSpeech();
  if (vnState.recording) stopVoiceNote(false);
  document.getElementById('roomScreen').hidden = true;
  document.getElementById('lobbyScreen').hidden = false;
  renderLobby();
}

function renderSuggestionChips(comp) {
  const bar = document.getElementById('suggestionChips');
  bar.innerHTML = '';
  comp.quickReplies.forEach((label) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'chip';
    btn.textContent = label;
    btn.addEventListener('click', () => handleUserQuery(label, null));
    bar.appendChild(btn);
  });
}

function scrollChatBottom() {
  const log = document.getElementById('chatLog');
  requestAnimationFrame(() => {
    log.scrollTop = log.scrollHeight;
  });
}

function scrollChatToElementTop(el, offset = 6) {
  const log = document.getElementById('chatLog');
  if (!log || !el) return;
  requestAnimationFrame(() => {
    const logRect = log.getBoundingClientRect();
    const elRect = el.getBoundingClientRect();
    log.scrollTop = Math.max(0, log.scrollTop + (elRect.top - logRect.top) - offset);
  });
}

const VOICE_TUNING = {
  cinta: { rate: 0.96, pitch: 1.04 },
  mimpi: { rate: 0.95, pitch: 0.94 },
  healing: { rate: 0.9, pitch: 0.92 },
  teman: { rate: 0.98, pitch: 1.0 },
  filosofi: { rate: 0.94, pitch: 0.96 }
};

let activeSpeakBtn = null;

function cleanTextForSpeech(raw) {
  return String(raw || '')
    .replace(/\*\*(.+?)\*\*/g, '$1')
    .replace(/\*(.+?)\*/g, '$1')
    .replace(/^[-*•]\s+/gm, '')
    .replace(/\n+/g, '. ')
    .replace(/\s{2,}/g, ' ')
    .trim();
}

function stopSpeech() {
  if ('speechSynthesis' in window) {
    try { window.speechSynthesis.cancel(); } catch {}
  }
  if (activeSpeakBtn) {
    activeSpeakBtn.classList.remove('speaking');
    activeSpeakBtn.textContent = '🔊 Dengar';
    activeSpeakBtn = null;
  }
}

function speakText(raw, compId, btnEl = null) {
  if (!('speechSynthesis' in window)) {
    showToast('Browser ini belum mendukung balasan suara');
    return;
  }
  const alreadyThisBtn = btnEl && activeSpeakBtn === btnEl;
  stopSpeech();
  if (alreadyThisBtn) return;

  const cleaned = cleanTextForSpeech(raw);
  if (!cleaned) return;

  const utter = new SpeechSynthesisUtterance(cleaned);
  utter.lang = 'id-ID';
  const tune = VOICE_TUNING[compId] || { rate: 0.95, pitch: 1 };
  utter.rate = tune.rate;
  utter.pitch = tune.pitch;

  const voices = window.speechSynthesis.getVoices ? window.speechSynthesis.getVoices() : [];
  const idVoice = voices.find((v) => /^id(-|_)/i.test(v.lang)) || voices.find((v) => /indones/i.test(v.name));
  if (idVoice) utter.voice = idVoice;

  if (btnEl) {
    activeSpeakBtn = btnEl;
    btnEl.classList.add('speaking');
    btnEl.textContent = '⏹ Berhenti';
  }
  utter.onend = () => {
    if (activeSpeakBtn === btnEl && btnEl) {
      btnEl.classList.remove('speaking');
      btnEl.textContent = '🔊 Dengar';
      activeSpeakBtn = null;
    }
  };
  utter.onerror = () => {
    if (activeSpeakBtn === btnEl && btnEl) {
      btnEl.classList.remove('speaking');
      btnEl.textContent = '🔊 Dengar';
      activeSpeakBtn = null;
    }
  };

  try {
    window.speechSynthesis.speak(utter);
  } catch {
    stopSpeech();
  }
}

function formatTimer(sec) {
  const m = String(Math.floor(sec / 60)).padStart(2, '0');
  const s = String(sec % 60).padStart(2, '0');
  return `${m}:${s}`;
}

function appendUserBubble(text, vnMeta = null) {
  const log = document.getElementById('chatLog');
  const row = document.createElement('div');
  row.className = 'bubble-row user';
  const badgeHtml = vnMeta
    ? `<div class="vn-badge">🎤 Suaramu · ${escapeHtml(vnMeta.duration || '00:01')}</div>`
    : '';
  const audioHtml = vnMeta && vnMeta.audioUrl
    ? `<audio class="vn-audio" controls preload="metadata" src="${escapeHtml(vnMeta.audioUrl)}"></audio>`
    : '';
  row.innerHTML = `<div class="bubble user">${badgeHtml}${audioHtml}<div class="vn-text">${escapeHtml(text)}</div></div>`;
  log.appendChild(row);
  scrollChatBottom();
  return row.querySelector('.vn-text');
}

function formatChatText(raw) {
  const safe = escapeHtml(String(raw || ''));
  const lines = safe.split('\n');
  let html = '';
  let inList = false;

  for (const line of lines) {
    const trimmed = line.trim();
    if (/^[-*•]\s+/.test(trimmed)) {
      if (!inList) { html += '<ul>'; inList = true; }
      const item = trimmed.replace(/^[-*•]\s+/, '').replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>');
      html += `<li>${item}</li>`;
    } else {
      if (inList) { html += '</ul>'; inList = false; }
      if (trimmed) {
        const para = trimmed.replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>');
        html += `<p>${para}</p>`;
      }
    }
  }
  if (inList) html += '</ul>';
  return html || `<p>${safe}</p>`;
}

function appendTypingBubble(sender) {
  const log = document.getElementById('chatLog');
  const row = document.createElement('div');
  row.className = 'bubble-row bot';
  row.id = 'typingBubble';
  row.innerHTML = `
    <div class="bubble-sender-row">
      <div class="bubble-sender">${escapeHtml(sender)}</div>
      <span class="ai-mini-badge">mengetik…</span>
    </div>
    <div class="bubble bot"><div class="typing-dots" aria-label="Sedang mengetik"><span></span><span></span><span></span></div></div>
  `;
  log.appendChild(row);
  scrollChatBottom();
  return row;
}

function appendBotBubble(sender, text, detectedFacts = [], opts = {}) {
  const log = document.getElementById('chatLog');
  const row = document.createElement('div');
  row.className = 'bubble-row bot';
  const isAi = opts.mode === 'ai';
  const showCopy = opts.showCopy !== false && String(text || '').length > 40;
  const tagsHtml = Array.isArray(detectedFacts) && detectedFacts.length
    ? `<div class="fact-tags">${detectedFacts.map((t) => `<span class="fact-tag">${escapeHtml(t)}</span>`).join('')}</div>`
    : '';
  row.innerHTML = `
    <div class="bubble-sender-row">
      <div class="bubble-sender">${escapeHtml(sender)}</div>
      ${isAi ? '<span class="ai-mini-badge">AI</span>' : ''}
    </div>
    <div class="bubble bot">
      <div class="bubble-formatted">${formatChatText(text)}</div>
      ${tagsHtml}
      ${showCopy ? `
        <div class="bubble-actions-row">
          <button type="button" class="bubble-copy-btn" data-act="speak">🔊 Dengar</button>
          <button type="button" class="bubble-copy-btn" data-act="copy">Salin jawaban</button>
        </div>` : ''}
    </div>
  `;
  const speakBtn = row.querySelector('[data-act="speak"]');
  if (speakBtn) {
    speakBtn.addEventListener('click', () => speakText(text, state.activeCompId, speakBtn));
  }
  const copyBtn = row.querySelector('[data-act="copy"]');
  if (copyBtn) {
    copyBtn.addEventListener('click', () => copyText(text, 'Jawaban disalin!'));
  }
  log.appendChild(row);
  if (opts.autoScroll !== false) scrollChatBottom();
  return { row, speakBtn };
}

function appendNoteBox(html, opts = {}) {
  const log = document.getElementById('chatLog');
  const box = document.createElement('div');
  box.className = 'note-box';
  box.innerHTML = html;
  log.appendChild(box);
  if (opts.autoScroll !== false) scrollChatBottom();
}

function buildCardElement(card, comp, featured = false) {
  const isSaved = state.savedCodes.has(card.code);
  const el = document.createElement('article');
  el.className = featured ? 'kartu featured' : 'kartu';
  el.innerHTML = `
    <div class="kartu-top">
      <span class="kartu-code">${escapeHtml(card.code)}${card.isCustom ? ' ★' : ''}</span>
      <span class="kartu-level ${escapeHtml(card.level)}">${escapeHtml(card.level)}</span>
    </div>
    <p class="kartu-q">${escapeHtml(card.q)}</p>
    ${card.follow ? `<p class="kartu-follow"><strong>Lanjutan:</strong> ${escapeHtml(card.follow)}</p>` : ''}
    <div class="kartu-actions">
      <button type="button" class="k-btn primary" data-act="answer">Jawab di bawah</button>
      <button type="button" class="k-btn ${isSaved ? 'saved' : ''}" data-act="save">${isSaved ? '♥ Tersimpan' : '♡ Simpan'}</button>
      <button type="button" class="k-btn" data-act="copy">Salin</button>
      <button type="button" class="k-btn duo" data-act="duo">👥 Mode Berdua</button>
    </div>
  `;

  el.querySelector('[data-act="answer"]').addEventListener('click', () => {
    state.activeCard = card;
    const input = document.getElementById('chatInput');
    input.placeholder = `Jawab kartu ${card.code}: tulis isi hatimu di sini...`;
    input.focus();
    typeDialog(`Silakan jawab kartu ${card.code} dengan tenang ya. Jawabanmu otomatis tersimpan di Catatan.`, true);
    showToast(`Fokus ke kartu ${card.code}`);
  });

  el.querySelector('[data-act="save"]').addEventListener('click', (e) => {
    toggleSaveCard(card.code, e.currentTarget);
  });

  el.querySelector('[data-act="copy"]').addEventListener('click', () => {
    const text = `[Ruang DeepTalk · ${card.code} · ${card.level}]\n"${card.q}"${card.follow ? `\nLanjutan: ${card.follow}` : ''}`;
    copyText(text, 'Pertanyaan disalin!');
  });

  el.querySelector('[data-act="duo"]').addEventListener('click', () => {
    openDuoModal(card, comp);
  });

  return el;
}

function appendCardShelf(cards, comp) {
  const log = document.getElementById('chatLog');
  const shelf = document.createElement('div');
  shelf.className = 'rak';
  cards.forEach((card) => {
    state.openedCodes.add(card.code);
    shelf.appendChild(buildCardElement(card, comp, cards.length === 1));
  });
  log.appendChild(shelf);
  updateCounts();
  scrollChatBottom();
}

function drawCards(compId, levelFilter = null, count = 3) {
  const comp = COMPANIONS.find((c) => c.id === compId) || getActiveComp();
  let pool = getAllCardsFor(comp.id);
  if (levelFilter) {
    const filtered = pool.filter((k) => k.level === levelFilter);
    if (filtered.length) pool = filtered;
  }

  // Prefer unopened cards first
  const unopened = pool.filter((k) => !state.openedCodes.has(k.code));
  const source = unopened.length >= count ? unopened : pool;
  const shuffled = [...source].sort(() => Math.random() - 0.5);
  const picked = shuffled.slice(0, Math.min(count, shuffled.length));

  if (!picked.length) return;
  state.activeCard = picked[0];

  const intro =
    count === 1
      ? `Ini satu kartu buat kamu (${picked[0].code}). Ketuk "Jawab di bawah" kalau sudah siap bercerita.`
      : `Aku pilihkan ${picked.length} kartu untuk malam ini. Geser ke samping buat lihat semuanya ya!`;
  appendBotBubble(comp.name, intro);
  appendCardShelf(picked, comp);
  typeDialog(picked[0].q, true);
  playBlip(560, 0.04);
}

async function fetchStoryReply(comp, card, text, vnMeta = null) {
  const payload = {
    compId: comp.id,
    compName: comp.name,
    topic: comp.topic,
    activeCard: card ? { code: card.code, q: card.q, follow: card.follow || '' } : null,
    message: text,
    history: state.chatHistory.slice(-6)
  };
  if (vnMeta && vnMeta.audioBase64) {
    payload.audioBase64 = vnMeta.audioBase64;
    payload.audioMimeType = vnMeta.audioMimeType || 'audio/webm';
  }

  try {
    const res = await fetch('/api/respond', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    });
    if (res.ok) {
      const data = await res.json();
      if (data && data.reply) return data;
    }
  } catch {
    // Fallback to client-side contextual responder when opened statically
  }

  if (vnMeta && vnMeta.audioBase64 && !text) {
    return {
      reply: 'Maaf, voice note-mu belum berhasil terbaca karena koneksi terputus. Rekaman suaramu masih bisa diputar di atas—coba kirim ulang atau ketik ceritamu ya.',
      detectedFacts: []
    };
  }

  if (window.RuangDeepTalkResponder) {
    return window.RuangDeepTalkResponder.generateContextualReply(payload);
  }
  return {
    reply: EMPATHY_REPLIES[Math.floor(Math.random() * EMPATHY_REPLIES.length)],
    detectedFacts: []
  };
}

async function handleUserQuery(rawText, vnMeta = null) {
  const isVnAudio = Boolean(vnMeta && vnMeta.audioBase64);
  const text = String(rawText || '').trim();
  if (!text && !isVnAudio) return;
  const comp = getActiveComp();

  const initialBubbleText = text || 'Mendengarkan & membaca suaramu…';
  const bubbleTextEl = appendUserBubble(initialBubbleText, vnMeta);
  document.getElementById('chatInput').value = '';

  const card = state.activeCard;
  const entry = {
    id: `ans_${Date.now()}`,
    compId: comp.id,
    compName: comp.name,
    code: vnMeta ? 'VN' : (card ? card.code : 'CERITA'),
    level: card ? card.level : 'BEBAS',
    question: vnMeta ? `Voice Note (${vnMeta.duration})` : (card ? card.q : 'Curhatan bebas malam ini'),
    answer: text || `Voice Note (${vnMeta.duration})`,
    createdAt: new Date().toLocaleString('id-ID', { dateStyle: 'medium', timeStyle: 'short' })
  };
  state.answers.unshift(entry);
  const historyItem = { role: 'user', text: text || `[Voice Note ${vnMeta.duration}]` };
  state.chatHistory.push(historyItem);
  saveState();
  updateCounts();

  const submitBtn = document.getElementById('chatSubmitBtn');
  submitBtn.disabled = true;
  typeDialog(isVnAudio ? 'Sebentar ya, aku lagi mendengarkan voice note kamu…' : 'Sebentar ya, aku lagi mikirin jawaban & refleksi terbaik buat kamu…', false);
  const typingEl = appendTypingBubble(comp.name);

  const result = await fetchStoryReply(comp, card, text, vnMeta);
  if (typingEl && typingEl.parentNode) typingEl.parentNode.removeChild(typingEl);
  submitBtn.disabled = false;

  if (vnMeta) {
    const finalTranscript = (result && typeof result.transcript === 'string' && result.transcript.trim())
      ? result.transcript.trim()
      : text;
    if (finalTranscript) {
      if (bubbleTextEl) bubbleTextEl.textContent = finalTranscript;
      entry.answer = finalTranscript;
      historyItem.text = finalTranscript;
      saveState();
    } else if (bubbleTextEl) {
      bubbleTextEl.textContent = `🎤 Voice Note (${vnMeta.duration || '00:01'})`;
    }
  }

  const replyText = result.reply;
  state.chatHistory.push({ role: 'assistant', text: replyText });
  if (state.chatHistory.length > 20) state.chatHistory = state.chatHistory.slice(-20);

  const botMsg = appendBotBubble(comp.name, replyText, result.detectedFacts || [], { mode: result.mode, showCopy: true, autoScroll: false });
  appendNoteBox(`📖 Tersimpan di <strong>Riwayat Obrolan</strong>.${vnMeta ? ' Rekaman suaramu bisa diputar ulang di gelembung VN di atas.' : ''}`, { autoScroll: false });
  scrollChatToElementTop(botMsg.row, 8);
  const plainForDialog = replyText.replace(/\*\*/g, '').replace(/\n+/g, ' ').slice(0, 220);
  typeDialog(plainForDialog, true);
  playBlip(720, 0.05);
}

function toggleSaveCard(code, btnEl) {
  if (state.savedCodes.has(code)) {
    state.savedCodes.delete(code);
    if (btnEl) {
      btnEl.classList.remove('saved');
      btnEl.textContent = '♡ Simpan';
    }
    showToast('Dihapus dari tersimpan');
  } else {
    state.savedCodes.add(code);
    if (btnEl) {
      btnEl.classList.add('saved');
      btnEl.textContent = '♥ Tersimpan';
    }
    showToast('Kartu disimpan ke Catatan!');
  }
  saveState();
  updateCounts();
}

function copyText(text, successMsg) {
  if (navigator.clipboard && navigator.clipboard.writeText) {
    navigator.clipboard.writeText(text).then(() => showToast(successMsg)).catch(() => fallbackCopy(text, successMsg));
  } else {
    fallbackCopy(text, successMsg);
  }
}

function fallbackCopy(text, successMsg) {
  const ta = document.createElement('textarea');
  ta.value = text;
  document.body.appendChild(ta);
  ta.select();
  try {
    document.execCommand('copy');
    showToast(successMsg);
  } catch {
    showToast('Gagal menyalin');
  }
  document.body.removeChild(ta);
}

/* ==================== MODAL RAK KARTU ==================== */
function openDeckModal() {
  const comp = getActiveComp();
  document.getElementById('deckModalTitle').textContent = `Rak Kartu · ${comp.topic}`;
  document.getElementById('deckModalSub').textContent = `Ditemani ${comp.name} — ketuk kartu untuk dibuka di dialog`;
  renderDeckFilters();
  renderDeckGrid();
  document.getElementById('deckModal').hidden = false;
}

function renderDeckFilters() {
  const bar = document.getElementById('deckFilters');
  const levels = ['ALL', 'RINGAN', 'DALAM', 'JUJUR', 'MALAM'];
  bar.innerHTML = '';
  levels.forEach((lvl) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `chip-filter ${state.deckFilter === lvl ? 'active' : ''}`;
    btn.textContent = lvl === 'ALL' ? 'Semua' : lvl;
    btn.addEventListener('click', () => {
      state.deckFilter = lvl;
      renderDeckFilters();
      renderDeckGrid();
    });
    bar.appendChild(btn);
  });
}

function renderDeckGrid() {
  const comp = getActiveComp();
  const grid = document.getElementById('deckGrid');
  let cards = getAllCardsFor(comp.id);
  if (state.deckFilter !== 'ALL') {
    cards = cards.filter((c) => c.level === state.deckFilter);
  }
  grid.innerHTML = '';

  cards.forEach((card) => {
    const isSaved = state.savedCodes.has(card.code);
    const el = document.createElement('div');
    el.className = 'deck-item';
    el.innerHTML = `
      <div class="deck-item-top">
        <span class="kartu-code">${escapeHtml(card.code)}${card.isCustom ? ' ★' : ''}</span>
        <span class="kartu-level ${escapeHtml(card.level)}">${escapeHtml(card.level)}</span>
      </div>
      <p class="deck-item-q">${escapeHtml(card.q)}</p>
      <div class="deck-item-actions">
        <button type="button" class="k-btn primary" data-pick>Buka di kamar</button>
        <button type="button" class="k-btn ${isSaved ? 'saved' : ''}" data-save>${isSaved ? '♥' : '♡'}</button>
        <button type="button" class="k-btn" data-duo>Berdua</button>
      </div>
    `;
    el.querySelector('[data-pick]').addEventListener('click', () => {
      document.getElementById('deckModal').hidden = true;
      if (document.getElementById('roomScreen').hidden) {
        enterRoom(comp.id);
      }
      state.activeCard = card;
      state.openedCodes.add(card.code);
      appendBotBubble(comp.name, `Kita buka kartu ${card.code} dari rak ya:`);
      appendCardShelf([card], comp);
      typeDialog(card.q, true);
    });
    el.querySelector('[data-save]').addEventListener('click', (e) => {
      toggleSaveCard(card.code, e.currentTarget);
      e.currentTarget.textContent = state.savedCodes.has(card.code) ? '♥' : '♡';
    });
    el.querySelector('[data-duo]').addEventListener('click', () => {
      document.getElementById('deckModal').hidden = true;
      openDuoModal(card, comp);
    });
    grid.appendChild(el);
  });
}

/* ==================== MODAL BUKU CATATAN ==================== */
function openJournalModal() {
  updateCounts();
  renderJournalList();
  document.getElementById('journalModal').hidden = false;
}

function renderJournalList() {
  const list = document.getElementById('journalList');
  list.innerHTML = '';

  const showAnswers = state.journalTab === 'all' || state.journalTab === 'answers';
  const showSaved = state.journalTab === 'all' || state.journalTab === 'saved';

  let count = 0;

  if (showAnswers) {
    state.answers.forEach((ans) => {
      count++;
      const el = document.createElement('div');
      el.className = 'journal-item';
      el.innerHTML = `
        <div class="deck-item-top">
          <span class="kartu-code">${escapeHtml(ans.code)} · ${escapeHtml(ans.compName)}</span>
          <span class="kartu-level ${escapeHtml(ans.level)}">${escapeHtml(ans.level)}</span>
        </div>
        <div class="journal-q">${escapeHtml(ans.question)}</div>
        <p class="journal-ans">${escapeHtml(ans.answer)}</p>
        <div class="journal-meta">
          <span>${escapeHtml(ans.createdAt)}</span>
          <button type="button" class="k-btn" data-del-ans="${ans.id}">Hapus</button>
        </div>
      `;
      el.querySelector('[data-del-ans]').addEventListener('click', () => {
        state.answers = state.answers.filter((a) => a.id !== ans.id);
        saveState();
        updateCounts();
        renderJournalList();
      });
      list.appendChild(el);
    });
  }

  if (showSaved) {
    state.savedCodes.forEach((code) => {
      const found = findCardByCode(code);
      if (!found) return;
      count++;
      const el = document.createElement('div');
      el.className = 'journal-item';
      el.innerHTML = `
        <div class="deck-item-top">
          <span class="kartu-code">${escapeHtml(code)} · Tersimpan</span>
          <span class="kartu-level ${escapeHtml(found.card.level)}">${escapeHtml(found.card.level)}</span>
        </div>
        <div class="journal-q">${escapeHtml(found.card.q)}</div>
        <div class="journal-meta">
          <span>Pojok ${escapeHtml(found.comp.name)}</span>
          <button type="button" class="k-btn saved" data-unsave="${escapeHtml(code)}">Buang</button>
        </div>
      `;
      el.querySelector('[data-unsave]').addEventListener('click', () => {
        state.savedCodes.delete(code);
        saveState();
        updateCounts();
        renderJournalList();
      });
      list.appendChild(el);
    });
  }

  if (count === 0) {
    list.innerHTML = `
      <div class="journal-empty">
        Belum ada catatan di sini.<br><br>
        Mulai buka kartu di kamar, jawab pertanyaan, atau ketuk tombol <strong>Simpan</strong> untuk menyimpan cerita favoritmu!
      </div>
    `;
  }
}

/* ==================== MODAL MODE BERDUA ==================== */
function openDuoModal(card, comp) {
  state.duoCard = card;
  state.duoStep = 1;
  state.duoP1 = '';
  state.duoP2 = '';

  document.getElementById('duoCardPreview').innerHTML = `
    <div class="kartu-top" style="margin-bottom:6px">
      <span class="kartu-code">${escapeHtml(card.code)} · ${escapeHtml(comp.name)}</span>
      <span class="kartu-level ${escapeHtml(card.level)}">${escapeHtml(card.level)}</span>
    </div>
    <p class="kartu-q">${escapeHtml(card.q)}</p>
  `;
  renderDuoBody();
  document.getElementById('duoModal').hidden = false;
}

function renderDuoBody() {
  const body = document.getElementById('duoBody');
  if (state.duoStep === 1) {
    body.innerHTML = `
      <span class="duo-turn-badge">Giliran Orang ke-1</span>
      <p style="margin:0;font-size:13px;color:#cbd5e1">Jangan mengintip ya! Tulis jawabanmu dulu, lalu oper layar ke teman atau pasanganmu.</p>
      <textarea id="duoInput" class="field-input field-textarea" rows="3" placeholder="Jawaban orang ke-1..."></textarea>
      <button type="button" id="duoNextBtn" class="btn-gold">Simpan &amp; Oper ke Orang ke-2</button>
    `;
    document.getElementById('duoNextBtn').addEventListener('click', () => {
      const val = document.getElementById('duoInput').value.trim();
      if (!val) {
        showToast('Tulis jawabanmu dulu ya');
        return;
      }
      state.duoP1 = val;
      state.duoStep = 2;
      renderDuoBody();
    });
  } else if (state.duoStep === 2) {
    body.innerHTML = `
      <span class="duo-turn-badge" style="background:#1f8a5b;color:#fff">Giliran Orang ke-2</span>
      <p style="margin:0;font-size:13px;color:#cbd5e1">Jawaban orang ke-1 sudah disembunyikan. Sekarang giliranmu menjawab!</p>
      <textarea id="duoInput" class="field-input field-textarea" rows="3" placeholder="Jawaban orang ke-2..."></textarea>
      <button type="button" id="duoRevealBtn" class="btn-gold">Buka Kedua Jawaban!</button>
    `;
    document.getElementById('duoRevealBtn').addEventListener('click', () => {
      const val = document.getElementById('duoInput').value.trim();
      if (!val) {
        showToast('Tulis jawabanmu dulu ya');
        return;
      }
      state.duoP2 = val;
      state.duoStep = 3;
      renderDuoBody();
    });
  } else {
    body.innerHTML = `
      <div class="duo-compare">
        <div class="duo-ans-card">
          <h4>Orang ke-1</h4>
          <p>${escapeHtml(state.duoP1)}</p>
        </div>
        <div class="duo-ans-card">
          <h4 style="color:#1f8a5b">Orang ke-2</h4>
          <p>${escapeHtml(state.duoP2)}</p>
        </div>
      </div>
      <button type="button" id="duoCopyBtn" class="btn-gold">Salin hasil cerita berdua</button>
    `;
    document.getElementById('duoCopyBtn').addEventListener('click', () => {
      const recap = `[Mode Berdua · ${state.duoCard.code}]\nPertanyaan: "${state.duoCard.q}"\n\nOrang ke-1: ${state.duoP1}\nOrang ke-2: ${state.duoP2}`;
      copyText(recap, 'Hasil berdua disalin!');
    });
  }
}

/* ==================== MODAL BUAT KARTU ==================== */
function openCreateModal() {
  if (state.activeCompId) {
    document.getElementById('newCardTopic').value = state.activeCompId;
  }
  document.getElementById('createModal').hidden = false;
}

function handleCreateCard(e) {
  e.preventDefault();
  const compId = document.getElementById('newCardTopic').value;
  const level = document.getElementById('newCardLevel').value;
  const q = document.getElementById('newCardQuestion').value.trim();
  const follow = document.getElementById('newCardFollow').value.trim();

  if (!q) return;
  const comp = COMPANIONS.find((c) => c.id === compId) || COMPANIONS[0];
  const prefix = comp.name.charAt(0).toUpperCase();
  const num = state.customCards.filter((c) => c.compId === compId).length + 1;
  const code = `${prefix}K-${String(num).padStart(2, '0')}`;

  state.customCards.unshift({ compId, code, level, q, follow });
  saveState();
  updateCounts();

  document.getElementById('createCardForm').reset();
  document.getElementById('createModal').hidden = true;
  showToast(`Kartu ${code} ditambahkan!`);

  if (!document.getElementById('lobbyScreen').hidden) {
    renderLobby();
  } else if (state.activeCompId === compId) {
    const newCard = { compId, code, level, q, follow, isCustom: true };
    appendBotBubble(comp.name, `Kartu barumu (${code}) sudah masuk ke rak! Ini dia:`);
    appendCardShelf([newCard], comp);
    typeDialog(q, true);
  }
}

/* ==================== INIT & EVENTS ==================== */
function bindEvents() {
  document.getElementById('btnSwitchCompanion').addEventListener('click', returnToLobby);
  document.getElementById('btnSoundToggle').addEventListener('click', () => {
    state.soundOn = !state.soundOn;
    if (!state.soundOn) stopSpeech();
    saveState();
    updateCounts();
    showToast(state.soundOn ? 'Suara & VN aktif' : 'Suara dimatikan');
  });

  document.getElementById('cabinetBtn').addEventListener('click', openJournalModal);
  document.getElementById('wallBanner').addEventListener('click', openJournalModal);
  document.getElementById('deskLampBtn').addEventListener('click', () => {
    const quote = CALM_QUOTES[Math.floor(Math.random() * CALM_QUOTES.length)];
    typeDialog(quote, false);
    showToast('☕ Kata tenang malam ini');
    playBlip(440, 0.05);
  });

  const promptStory = () => {
    const input = document.getElementById('chatInput');
    typeDialog('Ada yang sedang kamu pikirkan atau alami? Ceritakan saja di bawah, aku bantu cari solusinya bareng.', true);
    if (input) input.focus();
  };
  document.getElementById('roomCharacterWrap').addEventListener('click', promptStory);
  document.getElementById('roomCharacterWrap').addEventListener('keydown', (e) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      promptStory();
    }
  });

  document.getElementById('dialogBox').addEventListener('click', finishDialogTyping);

  document.getElementById('chatForm').addEventListener('submit', (e) => {
    e.preventDefault();
    handleUserQuery(document.getElementById('chatInput').value);
  });

  document.getElementById('btnOpenJournalFromLobby').addEventListener('click', openJournalModal);
  document.getElementById('btnOpenJournal').addEventListener('click', openJournalModal);
  document.getElementById('btnCreateCardFromLobby')?.addEventListener('click', openCreateModal);
  document.getElementById('btnAddCardFromDeck')?.addEventListener('click', () => {
    document.getElementById('deckModal').hidden = true;
    openCreateModal();
  });

  document.getElementById('createCardForm').addEventListener('submit', handleCreateCard);

  document.querySelectorAll('[data-close-modal]').forEach((el) => {
    el.addEventListener('click', () => {
      document.getElementById(el.dataset.closeModal).hidden = true;
    });
  });

  document.querySelectorAll('#journalTabs [data-jtab]').forEach((tab) => {
    tab.addEventListener('click', () => {
      document.querySelectorAll('#journalTabs [data-jtab]').forEach((t) => t.classList.remove('active'));
      tab.classList.add('active');
      state.journalTab = tab.dataset.jtab;
      renderJournalList();
    });
  });

  document.getElementById('btnCopyRecap').addEventListener('click', () => {
    if (state.answers.length === 0) {
      showToast('Belum ada jawaban untuk disalin');
      return;
    }
    const lines = ['📖 Rekap Deep Talk — Ruang DeepTalk', ''];
    state.answers.slice(0, 10).forEach((a, i) => {
      lines.push(`${i + 1}. [${a.code}] ${a.question}`);
      lines.push(`   Jawabanku: ${a.answer}`);
      lines.push('');
    });
    copyText(lines.join('\n'), 'Rekap cerita disalin!');
  });

  document.getElementById('btnClearJournal').addEventListener('click', () => {
    if (!state.answers.length && !state.savedCodes.size) {
      showToast('Catatan sudah kosong');
      return;
    }
    if (!confirm('Hapus semua jawaban dan kartu tersimpan di perangkat ini?')) return;
    state.answers = [];
    state.savedCodes.clear();
    saveState();
    updateCounts();
    renderJournalList();
    showToast('Catatan dibersihkan');
  });
  document.getElementById('btnVoiceNote')?.addEventListener('click', () => {
    if (vnState.recording) {
      stopVoiceNote(true);
    } else {
      startVoiceNote();
    }
  });
  document.getElementById('btnVnStopSend')?.addEventListener('click', () => stopVoiceNote(true));
  document.getElementById('btnVnCancel')?.addEventListener('click', () => stopVoiceNote(false));
}

/* ==================== VOICE NOTE (SPEECH-TO-TEXT id-ID) ==================== */
const vnState = {
  recognition: null,
  recording: false,
  shouldSend: false,
  finalText: '',
  interimText: '',
  seconds: 0,
  timerId: null
};

function resetVnUi() {
  clearInterval(vnState.timerId);
  vnState.timerId = null;
  vnState.recording = false;
  vnState.seconds = 0;
  const bar = document.getElementById('vnBar');
  const btn = document.getElementById('btnVoiceNote');
  const timer = document.getElementById('vnTimer');
  if (bar) bar.hidden = true;
  if (btn) {
    btn.classList.remove('recording');
    btn.setAttribute('aria-pressed', 'false');
    btn.textContent = '🎤';
  }
  if (timer) timer.textContent = '00:00';
}

function releaseMediaStream() {
  if (vnState.mediaStream) {
    vnState.mediaStream.getTracks().forEach((t) => {
      try { t.stop(); } catch {}
    });
    vnState.mediaStream = null;
  }
}

function pickAudioMimeType() {
  if (!window.MediaRecorder || typeof MediaRecorder.isTypeSupported !== 'function') return '';
  const candidates = [
    'audio/webm;codecs=opus',
    'audio/webm',
    'audio/mp4',
    'audio/ogg;codecs=opus',
    'audio/ogg'
  ];
  for (const t of candidates) {
    try {
      if (MediaRecorder.isTypeSupported(t)) return t;
    } catch {}
  }
  return '';
}

function blobToBase64(blob) {
  return new Promise((resolve) => {
    try {
      const reader = new FileReader();
      reader.onloadend = () => {
        const result = String(reader.result || '');
        const idx = result.indexOf(',');
        resolve(idx >= 0 ? result.slice(idx + 1) : '');
      };
      reader.onerror = () => resolve('');
      reader.readAsDataURL(blob);
    } catch {
      resolve('');
    }
  });
}

async function startVoiceNote() {
  stopSpeech();
  const SpeechRec = window.SpeechRecognition || window.webkitSpeechRecognition;
  const hasMedia = Boolean(navigator.mediaDevices && navigator.mediaDevices.getUserMedia && window.MediaRecorder);
  if (!SpeechRec && !hasMedia) {
    showToast('Browser ini belum mendukung rekam VN — coba buka di Chrome!');
    return;
  }

  vnState.recording = true;
  vnState.shouldSend = false;
  vnState.finalText = '';
  vnState.interimText = '';
  vnState.audioChunks = [];
  vnState.seconds = 0;

  const bar = document.getElementById('vnBar');
  const btn = document.getElementById('btnVoiceNote');
  const input = document.getElementById('chatInput');
  const status = document.getElementById('vnStatusText');
  const timer = document.getElementById('vnTimer');

  if (bar) bar.hidden = false;
  if (btn) {
    btn.classList.add('recording');
    btn.setAttribute('aria-pressed', 'true');
    btn.textContent = '⏹';
  }
  if (status) status.textContent = 'Merekam suaramu…';
  if (timer) timer.textContent = '00:00';

  vnState.timerId = setInterval(() => {
    vnState.seconds += 1;
    if (timer) timer.textContent = formatTimer(vnState.seconds);
  }, 1000);

  // 1) Record REAL user voice via MediaRecorder (sent directly to Gemini AI!)
  if (hasMedia) {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      vnState.mediaStream = stream;
      const mimeType = pickAudioMimeType();
      const recorder = mimeType ? new MediaRecorder(stream, { mimeType }) : new MediaRecorder(stream);
      vnState.mediaRecorder = recorder;
      recorder.ondataavailable = (e) => {
        if (e.data && e.data.size > 0) vnState.audioChunks.push(e.data);
      };
      recorder.start(250);
    } catch {
      showToast('Izinkan akses mikrofon di browser untuk merekam suaramu!');
      resetVnUi();
      return;
    }
  }

  // 2) Optional live Speech-to-Text preview (kept non-blocking; Gemini reads the real audio!)
  if (SpeechRec) {
    try {
      const rec = new SpeechRec();
      rec.lang = 'id-ID';
      rec.continuous = true;
      rec.interimResults = true;
      vnState.recognition = rec;

      rec.onresult = (event) => {
        let interim = '';
        let finalStr = '';
        for (let i = 0; i < event.results.length; i++) {
          const res = event.results[i];
          if (res.isFinal) finalStr += res[0].transcript + ' ';
          else interim += res[0].transcript;
        }
        vnState.finalText = finalStr.trim();
        vnState.interimText = interim.trim();
        const combined = `${vnState.finalText} ${vnState.interimText}`.trim();
        if (input) input.value = combined;
      };

      rec.onerror = () => {
        // Keep MediaRecorder running even if SpeechRecognition fails
      };

      rec.start();
    } catch {
      vnState.recognition = null;
    }
  }

  showToast('🎤 Merekam suaramu… tekan Kirim VN jika selesai!');
}

function stopVoiceNote(sendAfter) {
  vnState.shouldSend = Boolean(sendAfter);
  const duration = formatTimer(Math.max(1, vnState.seconds));
  const input = document.getElementById('chatInput');
  const transcript = `${vnState.finalText} ${vnState.interimText}`.trim() || (input ? input.value.trim() : '');

  if (vnState.recognition) {
    try {
      if (sendAfter) vnState.recognition.stop();
      else vnState.recognition.abort();
    } catch {}
    vnState.recognition = null;
  }

  const finishSend = (audioUrl, audioBase64 = '', audioMimeType = '') => {
    releaseMediaStream();
    resetVnUi();
    if (!sendAfter) {
      if (input) input.value = '';
      showToast('VN dibatalkan');
      return;
    }
    if (!transcript && !audioBase64) {
      showToast('Rekaman terlalu pendek / kosong. Coba rekam ulang ya!');
      return;
    }
    handleUserQuery(transcript, {
      duration,
      audioUrl: audioUrl || '',
      audioBase64: audioBase64 || '',
      audioMimeType: audioMimeType || ''
    });
  };

  if (vnState.mediaRecorder && vnState.mediaRecorder.state !== 'inactive') {
    const rec = vnState.mediaRecorder;
    vnState.mediaRecorder = null;
    rec.onstop = async () => {
      let audioUrl = '';
      let audioBase64 = '';
      const rawMime = rec.mimeType || 'audio/webm';
      if (sendAfter && vnState.audioChunks && vnState.audioChunks.length > 0) {
        const blob = new Blob(vnState.audioChunks, { type: rawMime });
        audioUrl = URL.createObjectURL(blob);
        if (blob.size > 0 && blob.size <= 3.5 * 1024 * 1024) {
          audioBase64 = await blobToBase64(blob);
        } else if (blob.size > 3.5 * 1024 * 1024) {
          showToast('VN terlalu panjang (>3,5 MB). Rekam lebih singkat agar terbaca AI ya!');
        }
      }
      vnState.audioChunks = [];
      finishSend(audioUrl, audioBase64, rawMime);
    };
    try {
      rec.stop();
    } catch {
      finishSend('');
    }
  } else {
    finishSend('');
  }
}

async function checkAiStatus() {
  const pill = document.getElementById('aiStatusPill');
  if (!pill) return;
  try {
    const res = await fetch('/api/ai-status');
    if (!res.ok) throw new Error('no status');
    const data = await res.json();
    pill.hidden = false;
    if (data.aiEnabled) {
      pill.textContent = '✨ AI Aktif';
      pill.classList.remove('fallback');
    } else {
      pill.textContent = 'Mode Cerita';
      pill.classList.add('fallback');
    }
  } catch {
    pill.hidden = false;
    pill.textContent = 'Mode Cerita';
    pill.classList.add('fallback');
  }
}

loadState();
bindEvents();
renderLobby();
checkAiStatus();
