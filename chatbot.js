/*! Copyright (c) 2026 Perdy. All Rights Reserved. */
/* Ruang DeepTalk AI — Floating Chatbot Widget (terhubung ke OpenAI Responses API via /api/openai-chat) */

(function () {
  if (document.getElementById('rdai-fab')) return;

  const STORAGE_KEY = 'rd_openai_chat_v1';
  const API_URL = '/api/openai-chat';
  const MAX_SAVED_MESSAGES = 40;
  const WELCOME_TEXT = 'Halo! Aku **Ruang DeepTalk AI**. Kamu bisa bercerita, berdiskusi soal perasaan & kehidupan, atau bertanya tentang fitur website ini. Ada yang ingin kamu obrolkan hari ini?';

  const STARTERS = [
    'Aku mau cerita hari ini',
    'Bantu aku mengatasi overthinking',
    'Apa saja fitur di Ruang DeepTalk?'
  ];

  const state = {
    open: false,
    busy: false,
    configured: null,
    messages: loadMessages()
  };

  function loadMessages() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return [];
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed.slice(-MAX_SAVED_MESSAGES) : [];
    } catch {
      return [];
    }
  }

  function saveMessages() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state.messages.slice(-MAX_SAVED_MESSAGES)));
    } catch {}
  }

  function escapeHtml(str) {
    return String(str || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function formatMarkdownLite(raw) {
    const safe = escapeHtml(raw);
    const lines = safe.split('\n');
    let html = '';
    let inList = false;

    for (const line of lines) {
      const trimmed = line.trim();
      if (/^[-*•]\s+/.test(trimmed)) {
        if (!inList) { html += '<ul>'; inList = true; }
        const item = trimmed
          .replace(/^[-*•]\s+/, '')
          .replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
          .replace(/\*(.+?)\*/g, '<em>$1</em>');
        html += `<li>${item}</li>`;
      } else {
        if (inList) { html += '</ul>'; inList = false; }
        if (trimmed) {
          const para = trimmed
            .replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
            .replace(/\*(.+?)\*/g, '<em>$1</em>');
          html += `<p>${para}</p>`;
        }
      }
    }
    if (inList) html += '</ul>';
    return html || `<p>${safe}</p>`;
  }

  // Bangun elemen DOM widget
  const fab = document.createElement('button');
  fab.id = 'rdai-fab';
  fab.type = 'button';
  fab.className = 'rdai-fab';
  fab.setAttribute('aria-label', 'Buka Ruang DeepTalk AI');
  fab.setAttribute('aria-expanded', 'false');
  fab.innerHTML = `
    <span class="rdai-fab-icon" aria-hidden="true">
      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
        <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"></path>
      </svg>
    </span>
    <span class="rdai-fab-label">DeepTalk AI</span>
  `;

  const panel = document.createElement('section');
  panel.id = 'rdai-panel';
  panel.className = 'rdai-panel';
  panel.hidden = true;
  panel.setAttribute('role', 'dialog');
  panel.setAttribute('aria-label', 'Ruang DeepTalk AI');
  panel.innerHTML = `
    <header class="rdai-header">
      <div class="rdai-brand">
        <div class="rdai-avatar" aria-hidden="true">AI</div>
        <div class="rdai-title-wrap">
          <h2 class="rdai-title">Ruang DeepTalk AI</h2>
          <p id="rdai-status" class="rdai-status">
            <span class="rdai-status-dot" aria-hidden="true"></span>
            <span id="rdai-status-text">Teman cerita &amp; diskusi</span>
          </p>
        </div>
      </div>
      <div class="rdai-header-actions">
        <button type="button" id="rdai-new-chat" class="rdai-icon-btn" title="Obrolan baru" aria-label="Mulai obrolan baru">+</button>
        <button type="button" id="rdai-clear-chat" class="rdai-icon-btn danger" title="Hapus percakapan" aria-label="Hapus percakapan">🗑</button>
        <button type="button" id="rdai-close" class="rdai-icon-btn" title="Tutup" aria-label="Tutup chatbot">×</button>
      </div>
    </header>
    <div id="rdai-messages" class="rdai-messages" aria-live="polite"></div>
    <footer class="rdai-footer">
      <form id="rdai-form" class="rdai-form" autocomplete="off">
        <textarea
          id="rdai-input"
          class="rdai-input"
          rows="1"
          maxlength="2000"
          placeholder="Tulis ceritamu atau pertanyaan..."
          aria-label="Tulis pesan untuk Ruang DeepTalk AI"
        ></textarea>
        <button type="submit" id="rdai-send" class="rdai-send" aria-label="Kirim pesan">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
            <line x1="22" y1="2" x2="11" y2="13"></line>
            <polygon points="22 2 15 22 11 13 2 9 22 2"></polygon>
          </svg>
        </button>
      </form>
      <p class="rdai-hint">Bukan pengganti psikolog klinis · Percakapan tersimpan di perangkatmu</p>
    </footer>
  `;

  document.body.appendChild(fab);
  document.body.appendChild(panel);

  const msgWrap = panel.querySelector('#rdai-messages');
  const form = panel.querySelector('#rdai-form');
  const input = panel.querySelector('#rdai-input');
  const sendBtn = panel.querySelector('#rdai-send');
  const statusEl = panel.querySelector('#rdai-status');
  const statusText = panel.querySelector('#rdai-status-text');

  function scrollBottom() {
    requestAnimationFrame(() => {
      msgWrap.scrollTop = msgWrap.scrollHeight;
    });
  }

  function appendMessageEl(role, text, isError = false) {
    const row = document.createElement('div');
    row.className = `rdai-msg-row ${role === 'user' ? 'user' : 'assistant'}`;
    const bubble = document.createElement('div');
    bubble.className = `rdai-bubble ${role === 'user' ? 'user' : 'assistant'}${isError ? ' error' : ''}`;
    if (role === 'user') {
      bubble.textContent = text;
    } else {
      bubble.innerHTML = formatMarkdownLite(text);
    }
    row.appendChild(bubble);
    msgWrap.appendChild(row);
    scrollBottom();
    return row;
  }

  function renderAllMessages() {
    msgWrap.innerHTML = '';
    appendMessageEl('assistant', WELCOME_TEXT);

    if (state.messages.length === 0) {
      const startersEl = document.createElement('div');
      startersEl.className = 'rdai-starters';
      STARTERS.forEach((label) => {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'rdai-starter-btn';
        btn.textContent = label;
        btn.addEventListener('click', () => sendMessage(label));
        startersEl.appendChild(btn);
      });
      msgWrap.appendChild(startersEl);
    } else {
      for (const m of state.messages) {
        appendMessageEl(m.role, m.text);
      }
    }
    scrollBottom();
  }

  function appendTypingIndicator() {
    const row = document.createElement('div');
    row.className = 'rdai-msg-row assistant';
    row.id = 'rdai-typing-row';
    row.innerHTML = `
      <div class="rdai-bubble assistant" aria-label="Ruang DeepTalk AI sedang mengetik">
        <div class="rdai-typing"><span></span><span></span><span></span></div>
      </div>
    `;
    msgWrap.appendChild(row);
    scrollBottom();
    return row;
  }

  async function checkStatus() {
    try {
      const res = await fetch(API_URL, { cache: 'no-store' });
      if (!res.ok) return;
      const data = await res.json();
      state.configured = Boolean(data.configured);
      if (state.configured) {
        statusEl.classList.remove('warn');
        statusText.textContent = 'Online · Siap menemani';
      } else {
        statusEl.classList.add('warn');
        statusText.textContent = 'Menunggu konfigurasi API Key';
      }
    } catch {
      // Biarkan status default bila sedang offline
    }
  }

  function setOpen(open) {
    state.open = Boolean(open);
    panel.hidden = !state.open;
    fab.classList.toggle('is-open', state.open);
    fab.setAttribute('aria-expanded', String(state.open));
    fab.setAttribute('aria-label', state.open ? 'Tutup Ruang DeepTalk AI' : 'Buka Ruang DeepTalk AI');

    if (state.open) {
      fab.querySelector('.rdai-fab-icon').innerHTML = `
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round">
          <line x1="18" y1="6" x2="6" y2="18"></line>
          <line x1="6" y1="6" x2="18" y2="18"></line>
        </svg>`;
      renderAllMessages();
      if (state.configured === null) checkStatus();
      setTimeout(() => input.focus(), 80);
    } else {
      fab.querySelector('.rdai-fab-icon').innerHTML = `
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
          <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"></path>
        </svg>`;
    }
  }

  function clearConversation(askConfirm) {
    if (askConfirm && state.messages.length > 0) {
      if (!window.confirm('Hapus seluruh percakapan Ruang DeepTalk AI di perangkat ini?')) return;
    }
    state.messages = [];
    saveMessages();
    renderAllMessages();
    input.focus();
  }

  function autoResize() {
    input.style.height = 'auto';
    input.style.height = `${Math.min(96, Math.max(40, input.scrollHeight))}px`;
  }

  async function sendMessage(rawText) {
    const text = String(rawText || '').trim();
    if (!text || state.busy) return;

    // Hilangkan starter chips pada pesan pertama
    const oldStarters = msgWrap.querySelector('.rdai-starters');
    if (oldStarters) oldStarters.remove();

    const historySnapshot = state.messages.slice(-16).map((m) => ({
      role: m.role,
      text: m.text
    }));

    state.messages.push({ role: 'user', text });
    saveMessages();
    appendMessageEl('user', text);

    input.value = '';
    autoResize();
    state.busy = true;
    sendBtn.disabled = true;

    const typingRow = appendTypingIndicator();

    try {
      const res = await fetch(API_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          message: text,
          history: historySnapshot
        })
      });

      const data = await res.json().catch(() => ({}));
      if (typingRow && typingRow.parentNode) typingRow.remove();

      if (!res.ok || !data.reply) {
        const errMsg = data.error || 'Maaf, terjadi kendala saat menghubungi AI. Coba kirim ulang sebentar ya.';
        appendMessageEl('assistant', errMsg, true);
        if (data.code === 'OPENAI_NOT_CONFIGURED') {
          statusEl.classList.add('warn');
          statusText.textContent = 'Menunggu konfigurasi API Key';
        }
      } else {
        state.messages.push({ role: 'assistant', text: data.reply });
        saveMessages();
        appendMessageEl('assistant', data.reply);
        statusEl.classList.remove('warn');
        statusText.textContent = 'Online · Siap menemani';
      }
    } catch {
      if (typingRow && typingRow.parentNode) typingRow.remove();
      appendMessageEl('assistant', 'Koneksi terputus. Periksa jaringan internetmu lalu coba kirim ulang ya.', true);
    } finally {
      state.busy = false;
      sendBtn.disabled = false;
      input.focus();
    }
  }

  // Event listeners
  fab.addEventListener('click', () => setOpen(!state.open));
  panel.querySelector('#rdai-close').addEventListener('click', () => setOpen(false));
  panel.querySelector('#rdai-new-chat').addEventListener('click', () => clearConversation(false));
  panel.querySelector('#rdai-clear-chat').addEventListener('click', () => clearConversation(true));

  form.addEventListener('submit', (e) => {
    e.preventDefault();
    sendMessage(input.value);
  });

  input.addEventListener('input', autoResize);
  input.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      sendMessage(input.value);
    }
  });

  // Tutup dengan tombol Escape
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && state.open) setOpen(false);
  });

  // Geser posisi tombol di mobile saat berada di dalam ruang chat agar tidak menutupi tombol Kirim/VN
  const roomScreen = document.getElementById('roomScreen');
  if (roomScreen && 'MutationObserver' in window) {
    const syncRoomState = () => {
      document.body.classList.toggle('rdai-room-active', !roomScreen.hidden);
    };
    syncRoomState();
    const obs = new MutationObserver(syncRoomState);
    obs.observe(roomScreen, { attributes: true, attributeFilter: ['hidden'] });
  }
})();
