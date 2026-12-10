// AI Chat Application - app.js
// Vanilla JS, no framework dependencies, browser/WebView compatible

(function() {
  'use strict';

  // ===== Constants =====
  const DB_NAME = 'aiChatHistory';
  const DB_VERSION = 1;
  const SESSIONS_STORE = 'sessions';
  const MESSAGES_STORE = 'messages';
  const CONFIG_KEY = 'aiChatConfig';
  const SEVEN_DAYS = 7 * 24 * 60 * 60 * 1000;

  // ===== DOM References =====
  const $ = (sel) => document.querySelector(sel);

  const dom = {
    app: $('#app'),
    messages: $('#messages'),
    input: $('#input'),
    sendBtn: $('#btn-send'),
    cameraBtn: $('#btn-camera'),
    cameraInput: $('#cameraInput'),
    preview: $('#preview'),
    status: $('#status'),
    settingsModal: $('#settings-modal'),
    settingsClose: $('#btn-settings-close'),
    settingsSave: $('#btn-save-settings'),
    historyModal: $('#history-modal'),
    historyClose: $('#btn-history-close'),
    historyList: $('#history-list'),
    newSessionBtn: $('#btn-new-session'),
    cleanupBtn: $('#btn-cleanup'),
    historyBtn: $('#btn-history'),
    settingsBtn: $('#btn-settings'),
    
    cfgEndpoint: $('#cfg-endpoint'),
    cfgApikey: $('#cfg-apikey'),
    cfgModel: $('#cfg-model'),
    cfgSystem: $('#cfg-system'),
    cfgTemperature: $('#cfg-temperature'),
    cfgMaxtokens: $('#cfg-maxtokens'),
    cfgStreaming: $('#cfg-streaming'),
    cfgContext: $('#cfg-context'),
    lightbox: $('#lightbox'),
    lightboxImg: $('#lightbox-img'),
    lightboxClose: $('#lightbox-close'),
  };

  // ===== State =====
  const state = {
    currentSessionId: null,
    sessions: [],
    messages: [],
    config: {},
    pendingImage: null, // { dataUrl, blob }
    isSending: false,
  };

  // ===== IndexedDB =====
  function openDB() {
    return new Promise((resolve, reject) => {
      const req = indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = (e) => {
        const db = e.target.result;
        if (!db.objectStoreNames.contains(SESSIONS_STORE)) {
          db.createObjectStore(SESSIONS_STORE, { keyPath: 'id' });
        }
        if (!db.objectStoreNames.contains(MESSAGES_STORE)) {
          db.createObjectStore(MESSAGES_STORE, { keyPath: 'id', autoIncrement: true });
        }
      };
      req.onsuccess = (e) => resolve(e.target.result);
      req.onerror = (e) => reject(e.target.error);
    });
  }

  let db = null;

  async function ensureDB() {
    if (!db) db = await openDB();
    return db;
  }

  async function dbPut(storeName, value) {
    const d = await ensureDB();
    return new Promise((resolve, reject) => {
      const tx = d.transaction(storeName, 'readwrite');
      tx.objectStore(storeName).put(value);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  }

  async function dbGetAll(storeName) {
    const d = await ensureDB();
    return new Promise((resolve, reject) => {
      const tx = d.transaction(storeName, 'readonly');
      const req = tx.objectStore(storeName).getAll();
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
  }

  async function dbDelete(storeName, key) {
    const d = await ensureDB();
    return new Promise((resolve, reject) => {
      const tx = d.transaction(storeName, 'readwrite');
      tx.objectStore(storeName).delete(key);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  }

  // ===== Config =====
  function loadConfig() {
    try {
      const raw = localStorage.getItem(CONFIG_KEY);
      state.config = raw ? JSON.parse(raw) : {};
    } catch (e) {
      state.config = {};
    }
  }

  function saveConfig(cfg) {
    state.config = cfg;
    localStorage.setItem(CONFIG_KEY, JSON.stringify(cfg));
  }

  function getConfig() {
    return state.config;
  }

  // ===== Session Management =====
  async function createSession() {
    const session = {
      id: Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 8),
      createdAt: Date.now(),
      lastActivityAt: Date.now(),
      title: '新会话',
    };
    await dbPut(SESSIONS_STORE, session);
    state.sessions.push(session);
    await switchSession(session.id);
    return session;
  }

  async function switchSession(sessionId) {
    state.currentSessionId = sessionId;
    const session = state.sessions.find(s => s.id === sessionId);
    if (session) {
      session.lastActivityAt = Date.now();
      await dbPut(SESSIONS_STORE, session);
    }
    state.messages = await getMessagesForSession(sessionId);
    renderMessages();
    renderSessionList();
  }

  async function getMessagesForSession(sessionId) {
    const all = await dbGetAll(MESSAGES_STORE);
    return all.filter(m => m.sessionId === sessionId).sort((a, b) => a.timestamp - b.timestamp);
  }

  async function deleteOldSessions() {
    const sevenDaysAgo = Date.now() - SEVEN_DAYS;
    const sessions = await dbGetAll(SESSIONS_STORE);
    const oldSessions = sessions.filter(s => s.lastActivityAt < sevenDaysAgo);
    const count = oldSessions.length;
    for (const s of oldSessions) {
      await dbDelete(SESSIONS_STORE, s.id);
      const msgs = await dbGetAll(MESSAGES_STORE);
      for (const m of msgs) {
        if (m.sessionId === s.id) await dbDelete(MESSAGES_STORE, m.id);
      }
    }
    state.sessions = state.sessions.filter(s => s.lastActivityAt >= sevenDaysAgo);
    if (state.currentSessionId && !state.sessions.find(s => s.id === state.currentSessionId)) {
      state.currentSessionId = null;
      state.messages = [];
    }
    renderMessages();
    renderSessionList();
    return count;
  }

  // ===== Message Operations =====
  async function addMessage(role, text, imageBlob, imageUrl) {
    const msg = {
      sessionId: state.currentSessionId,
      role,
      timestamp: Date.now(),
      text,
      imageBlob: imageBlob || null,
      imageUrl: imageUrl || null,
    };
    await dbPut(MESSAGES_STORE, msg);
    state.messages.push(msg);
    const session = state.sessions.find(s => s.id === state.currentSessionId);
    if (session) {
      session.lastActivityAt = Date.now();
      // 每次消息更新都重新归纳标题：取最近几条用户消息拼起来
      session.title = await deriveSessionTitle(session.id);
      await dbPut(SESSIONS_STORE, session);
    }
    renderMessages();
    renderSessionList();
  }

  // 归纳会话标题：优先用最近的助手回复（AI 总结意图）与用户消息拼接
  async function deriveSessionTitle(sessionId) {
    const msgs = await getMessagesForSession(sessionId);
    const userMsgs = msgs.filter(m => m.role === 'user');
    const asstMsgs = msgs.filter(m => m.role === 'assistant');
    // 优先用最近的 AI 回复（它总结了会话意图），再用用户消息补充
    const userRecent = userMsgs.slice(-5).map(m => m.text).filter(Boolean);
    const asstRecent = asstMsgs.slice(-2).map(m => m.text).filter(Boolean);
    const combined = asstRecent.concat(userRecent).join(' ');
    if (combined.trim()) return deriveTitle(combined);
    return '拍照对话';
  }

  // ===== Rendering =====
  function renderMessages() {
    dom.messages.innerHTML = '';
    if (state.messages.length === 0) {
      dom.messages.innerHTML = '<div class="message assistant"><div class="message-bubble" style="color:var(--text-muted)">开始对话吧</div></div>';
      return;
    }
    for (const msg of state.messages) {
      const div = document.createElement('div');
      div.className = 'message ' + msg.role;

      // 头像
      const avatar = document.createElement('div');
      avatar.className = 'avatar';
      avatar.textContent = msg.role === 'user' ? '我' : '学';
      div.appendChild(avatar);

      // 消息内容区
      const contentDiv = document.createElement('div');
      contentDiv.className = 'message-content';

      const bubble = document.createElement('div');
      bubble.className = 'message-bubble';

      if (msg.imageUrl) {
        const img = document.createElement('img');
        img.src = msg.imageUrl;
        img.className = 'msg-image';
        img.alt = '图片';
        img.style.maxWidth = '200px';
        img.style.borderRadius = 'var(--radius)';
        img.addEventListener('click', () => openLightbox(msg.imageUrl));
        bubble.appendChild(img);
      }

      // 旧数据兼容：[图片] 占位不渲染；新数据 text 为空
      const displayText = (msg.text === '[图片]') ? '' : (msg.text || '');
      if (displayText) {
        if (msg.role === 'assistant') {
          bubble.innerHTML = bubble.innerHTML ? bubble.innerHTML + '<br>' : '';
          const span = document.createElement('span');
          span.innerHTML = renderMarkdown(displayText);
          bubble.appendChild(span);
        } else {
          const span = document.createElement('span');
          span.style.display = 'block';
          span.textContent = displayText;
          if (bubble.firstChild) {
            // 已有图片时换行显示文字
            bubble.appendChild(document.createElement('br'));
          }
          bubble.appendChild(span);
        }
      }

      contentDiv.appendChild(bubble);

      const ts = document.createElement('div');
      ts.className = 'timestamp';
      ts.textContent = new Date(msg.timestamp).toLocaleString('zh-CN');
      contentDiv.appendChild(ts);
      div.appendChild(contentDiv);

      dom.messages.appendChild(div);
    }
    // 渲染数学公式
    dom.messages.querySelectorAll('.message.assistant .message-bubble').forEach((b) => {
      renderMath(b);
    });
    scrollToBottom();
  }

  function renderMarkdown(text) {
    if (typeof marked !== 'undefined' && marked.parse) {
      try {
        // 先保护 LaTeX 公式，防止 marked 转义反斜杠
        const placeholders = [];
        let safe = text;
        safe = safe.replace(/\$\$([\s\S]+?)\$\$/g, (m, tex) => {
          placeholders.push('$' + tex + '$');
          return '\u2421KATEX_BLOCK_' + (placeholders.length - 1) + '\u2422';
        });
        safe = safe.replace(/\$([^\$\n]+?)\$/g, (m, tex) => {
          placeholders.push('$' + tex + '$');
          return '\u2421KATEX_INLINE_' + (placeholders.length - 1) + '\u2422';
        });
        let out = marked.parse(safe);
        for (let i = 0; i < placeholders.length; i++) {
          const blockM = '\u2421KATEX_BLOCK_' + i + '\u2422';
          const inlineM = '\u2421KATEX_INLINE_' + i + '\u2422';
          if (out.indexOf(blockM) !== -1) {
            out = out.replace(blockM, placeholders[i]);
          } else if (out.indexOf(inlineM) !== -1) {
            out = out.replace(inlineM, placeholders[i]);
          }
        }
        return out;
      } catch (e) {
        return escapeHtml(text);
      }
    }
    return escapeHtml(text);
  }

  function escapeHtml(text) {
    const d = document.createElement('div');
    d.textContent = text;
    return d.innerHTML;
  }

  // 用 KaTeX 渲染容器内的数学公式（行内 $...$ 与块级 $$...$$）
  function renderMath(container) {
    if (!container || typeof katex === 'undefined') return;
    const walker = document.createTreeWalker(container, NodeFilter.SHOW_TEXT);
    const textNodes = [];
    while (walker.nextNode()) textNodes.push(walker.currentNode);
    for (const node of textNodes) {
      const text = node.nodeValue;
      if (!text.includes('$')) continue;
      const frag = document.createDocumentFragment();
      let consumed = false;
      let lastIdx = 0;
      let m;
      const blockRe = /\$\$([\s\S]+?)\$\$/g;
      while ((m = blockRe.exec(text)) !== null) {
        consumed = true;
        if (m.index > lastIdx) frag.appendChild(document.createTextNode(text.slice(lastIdx, m.index)));
        const span = document.createElement('span');
        span.className = 'katex-block';
        try {
          katex.render(m[1], span, { displayMode: true, throwOnError: false });
        } catch (e) {
          span.textContent = m[0];
        }
        frag.appendChild(span);
        lastIdx = m.index + m[0].length;
      }
      if (consumed) {
        frag.appendChild(document.createTextNode(text.slice(lastIdx)));
        node.parentNode.replaceChild(frag, node);
        continue;
      }
      const inlineRe = /\$([^\$\n]+?)\$/g;
      let consumed2 = false;
      lastIdx = 0;
      while ((m = inlineRe.exec(text)) !== null) {
        consumed2 = true;
        if (m.index > lastIdx) frag.appendChild(document.createTextNode(text.slice(lastIdx, m.index)));
        const span = document.createElement('span');
        try {
          katex.render(m[1], span, { displayMode: false, throwOnError: false });
        } catch (e) {
          span.textContent = m[0];
        }
        frag.appendChild(span);
        lastIdx = m.index + m[0].length;
      }
      if (consumed2) {
        frag.appendChild(document.createTextNode(text.slice(lastIdx)));
        node.parentNode.replaceChild(frag, node);
      }
    }
  }

  // 从消息内容归纳会话标题（改进版：去填充词 + 关键词提取）
  function deriveTitle(text) {
    if (!text) return '拍照对话';
    // 去掉 Markdown 标记、公式、代码块、链接
    let cleaned = String(text)
      .replace(/\$\$?[^$]*\$\$?/g, '')
      .replace(/\`\`\`[\s\S]*?\`\`\`/g, '')
      .replace(/\`[^\`]*\`/g, '')
      .replace(/!\[[^\]]*\]\([^)]*\)/g, '')
      .replace(/\[([^\]]*)\]\([^)]*\)/g, '$1')
      .replace(/[#>*~\-]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
    if (!cleaned) return '拍照对话';
    // 去掉开头的填充词
    cleaned = cleaned
      .replace(/^(?:帮我|请问|你好|我想|我想问|可以|麻烦|老师|学霸|学习搭子)[，,。！？!?.\s]*/i, '')
      .trim();
    if (!cleaned) return '拍照对话';
    const firstSentence = cleaned.split(/[。！？!?.\n]/)[0] || cleaned;
    const t = firstSentence.trim();
    return t.length > 20 ? t.slice(0, 20) + '…' : t;
  }

  // 为历史会话补全标题（兼容早期标题为"新会话"的记录）
  async function backfillSessionTitles() {
    let changed = false;
    for (const s of state.sessions) {
      if (s.title && s.title !== '新会话') continue;
      const title = await deriveSessionTitle(s.id);
      if (title && title !== s.title) {
        s.title = title;
        await dbPut(SESSIONS_STORE, s);
        changed = true;
      }
    }
    return changed;
  }

  function renderSessionList() {
    dom.historyList.innerHTML = '';
    // 按最后活跃时间倒序（最新的在最上面）
    const sorted = [...state.sessions].sort((a, b) => (b.lastActivityAt || 0) - (a.lastActivityAt || 0));
    for (const s of sorted) {
      const li = document.createElement('li');
      li.className = s.id === state.currentSessionId ? 'active' : '';
      li.innerHTML = '<div class="session-title">' + escapeHtml(s.title) + '</div>' +
        '<div class="session-meta">' + new Date(s.lastActivityAt).toLocaleString('zh-CN') + '</div>';
      li.addEventListener('click', () => switchSession(s.id));
      dom.historyList.appendChild(li);
    }
  }

  // ===== Image Handling =====
  function handleImageFile(file) {
    if (!file || !file.type.startsWith('image/')) return;
    const reader = new FileReader();
    reader.onload = (e) => {
      state.pendingImage = { dataUrl: e.target.result, blob: file };
      showPreview(file);
    };
    reader.readAsDataURL(file);
  }

  function showPreview(file) {
    dom.preview.classList.remove('hidden');
    dom.preview.innerHTML = '';
    const img = document.createElement('img');
    img.src = URL.createObjectURL(file);
    img.style.width = '48px';
    img.style.height = '48px';
    img.style.objectFit = 'cover';
    img.style.borderRadius = 'var(--radius)';
    const removeBtn = document.createElement('button');
    removeBtn.className = 'remove-btn';
    removeBtn.textContent = '✕';
    removeBtn.addEventListener('click', () => {
      state.pendingImage = null;
      dom.preview.classList.add('hidden');
      dom.preview.innerHTML = '';
    });
    dom.preview.appendChild(img);
    dom.preview.appendChild(removeBtn);
  }

  // ===== Settings =====
  function openSettings() {
    const cfg = getConfig();
    dom.cfgEndpoint.value = cfg.endpoint || '';
    dom.cfgApikey.value = cfg.apiKey || '';
    dom.cfgModel.value = cfg.model || '';
    dom.cfgSystem.value = cfg.system || '';
    dom.cfgTemperature.value = cfg.temperature !== undefined ? cfg.temperature : '';
    dom.cfgMaxtokens.value = cfg.maxTokens !== undefined ? cfg.maxTokens : '';
    dom.cfgStreaming.checked = cfg.streaming !== false;
    dom.cfgContext.value = cfg.contextTurns !== undefined ? cfg.contextTurns : '';
    dom.settingsModal.classList.remove('hidden');
  }

  function closeSettings() {
    dom.settingsModal.classList.add('hidden');
  }

  function saveSettings() {
    const cfg = {
      endpoint: dom.cfgEndpoint.value.trim(),
      apiKey: dom.cfgApikey.value.trim(),
      model: dom.cfgModel.value.trim(),
      system: dom.cfgSystem.value.trim(),
      temperature: dom.cfgTemperature.value ? parseFloat(dom.cfgTemperature.value) : undefined,
      maxTokens: dom.cfgMaxtokens.value ? parseInt(dom.cfgMaxtokens.value, 10) : undefined,
      streaming: dom.cfgStreaming.checked,
      contextTurns: dom.cfgContext.value ? parseInt(dom.cfgContext.value, 10) : undefined,
    };
    if (!cfg.endpoint || !cfg.apiKey || !cfg.model) {
      showStatus('请填写 endpoint、API Key 和 Model', 'error');
      return;
    }
    saveConfig(cfg);
    closeSettings();
    showStatus('设置已保存');
  }

  function validateConfig() {
    const cfg = getConfig();
    if (!cfg.endpoint || !cfg.apiKey || !cfg.model) {
      showStatus('请先在设置中配置 endpoint、API Key 和 Model', 'error');
      return false;
    }
    return true;
  }

  // ===== Chat =====
  async function sendChat() {
    if (state.isSending) return;
    const text = dom.input.value.trim();
    if (!text && !state.pendingImage) return;
    if (!validateConfig()) return;

    state.isSending = true;
    dom.sendBtn.disabled = true;
    dom.input.disabled = true;

    // 纯图片消息：text 存空字符串，避免 [图片] 占位
    const userText = text;
    const imageBlobSnapshot = state.pendingImage ? state.pendingImage.blob : null;
    const imageUrlSnapshot = state.pendingImage ? state.pendingImage.dataUrl : null;

    // 立即清空输入框与图片预览，不等 AI 响应
    state.pendingImage = null;
    dom.input.value = '';
    dom.input.style.height = 'auto';
    dom.preview.classList.add('hidden');
    dom.preview.innerHTML = '';

    await addMessage('user', userText, imageBlobSnapshot, imageUrlSnapshot);
    scrollToBottom();

      // 组装 OpenAI Chat Completions 请求
    const cfg = getConfig();
    const contextTurns = cfg.contextTurns || 10;
    const recentMessages = state.messages.slice(-contextTurns * 2);

    const apiMessages = [];
    if (cfg.system) {
      apiMessages.push({ role: 'system', content: cfg.system });
    }
    // 隐藏系统提示：附加当前时间戳，让模型能感知时间
    const now = new Date();
    const tsStr = now.toLocaleString('zh-CN', { hour12: false });
    apiMessages.push({ role: 'system', content: '当前时间：' + tsStr });

    for (const msg of recentMessages) {
      if (msg.role === 'user') {
        const contentParts = [];
        if (msg.text && msg.text !== '[图片]') {
          contentParts.push({ type: 'text', text: msg.text });
        }
        if (msg.imageUrl) {
          contentParts.push({ type: 'image_url', image_url: { url: msg.imageUrl } });
        }
        if (contentParts.length === 0) {
          contentParts.push({ type: 'text', text: msg.text || '' });
        }
        apiMessages.push({ role: 'user', content: contentParts });
      } else {
        apiMessages.push({ role: 'assistant', content: msg.text || '' });
      }
    }

    const currentContentParts = [];
    if (text) {
      currentContentParts.push({ type: 'text', text: text });
    }
    if (imageUrlSnapshot) {
      currentContentParts.push({ type: 'image_url', image_url: { url: imageUrlSnapshot } });
    }
    if (currentContentParts.length === 0) {
      currentContentParts.push({ type: 'text', text: '' });
    }
    apiMessages.push({ role: 'user', content: currentContentParts });

    const requestBody = {
      model: cfg.model,
      messages: apiMessages,
      stream: cfg.streaming !== false,
    };
    if (cfg.temperature !== undefined) requestBody.temperature = cfg.temperature;
    if (cfg.maxTokens !== undefined) requestBody.max_tokens = cfg.maxTokens;

    try {
      if (requestBody.stream) {
        await sendStreamingRequest(requestBody);
      } else {
        await sendNonStreamingRequest(requestBody);
      }
    } catch (err) {
      // 移除"正在思考"占位气泡（如果还在）
      const pending = document.getElementById('pending-assistant-msg');
      if (pending) pending.remove();
      showStatus('请求失败: ' + err.message, 'error');
      await addMessage('assistant', '请求失败: ' + err.message);
    }

    state.isSending = false;
    dom.sendBtn.disabled = false;
    dom.input.disabled = false;
  }

  async function sendNonStreamingRequest(requestBody) {
    const cfg = getConfig();

    // 先显示"正在思考"占位气泡，请求完成后替换
    const msgDiv = document.createElement('div');
    msgDiv.className = 'message assistant';
    msgDiv.id = 'pending-assistant-msg';
    const avatar = document.createElement('div');
    avatar.className = 'avatar';
    avatar.textContent = '学';
    msgDiv.appendChild(avatar);
    const contentDiv = document.createElement('div');
    contentDiv.className = 'message-content';
    const bubble = document.createElement('div');
    bubble.className = 'message-bubble';
    bubble.innerHTML = '<div class="typing-indicator"><span class="typing-text">正在思考</span><span class="typing-dots"><i></i><i></i><i></i></span></div>';
    contentDiv.appendChild(bubble);
    msgDiv.appendChild(contentDiv);
    dom.messages.appendChild(msgDiv);
    scrollToBottom();

    const response = await fetch(cfg.endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': 'Bearer ' + cfg.apiKey,
      },
      body: JSON.stringify(requestBody),
    });

    if (!response.ok) {
      const errBody = await response.text();
      throw new Error('HTTP ' + response.status + ': ' + errBody);
    }

    const data = await response.json();
    const text = data.choices[0].message.content;
    await addMessage('assistant', text);
  }

  async function sendStreamingRequest(requestBody) {
    const cfg = getConfig();
    const response = await fetch(cfg.endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': 'Bearer ' + cfg.apiKey,
      },
      body: JSON.stringify(requestBody),
    });

    if (!response.ok) {
      const errBody = await response.text();
      throw new Error('HTTP ' + response.status + ': ' + errBody);
    }

    if (!response.body) {
      const data = await response.json();
      const text = data.choices[0].message.content;
      await addMessage('assistant', text);
      return;
    }

    const reader = response.body.getReader();
    const decoder = new TextDecoder();
    let fullText = '';

    const msgDiv = document.createElement('div');
    msgDiv.className = 'message assistant';

    // 头像 + 内容布局（与 renderMessages 一致）
    const avatar = document.createElement('div');
    avatar.className = 'avatar';
    avatar.textContent = '学';
    msgDiv.appendChild(avatar);

    const contentDiv = document.createElement('div');
    contentDiv.className = 'message-content';
    const bubble = document.createElement('div');
    bubble.className = 'message-bubble';
    contentDiv.appendChild(bubble);

    // 动态等待效果：三个跳动的点 + 提示文字，收到首个 token 后替换为正文
    const typing = document.createElement('div');
    typing.className = 'typing-indicator';
    typing.innerHTML = '<span class="typing-text">正在思考</span><span class="typing-dots"><i></i><i></i><i></i></span>';
    bubble.appendChild(typing);

    msgDiv.appendChild(contentDiv);
    dom.messages.appendChild(msgDiv);
    scrollToBottom();

    const removeTyping = () => { if (typing.parentNode) typing.remove(); };

    try {
      while (true) {
        const chunk = await reader.read();
        if (chunk.done) break;
        const text = decoder.decode(chunk.value, { stream: true });
        const lines = text.split('\n');
        for (const line of lines) {
          if (line.startsWith('data: ')) {
            const data = line.slice(6);
            if (data === '[DONE]') continue;
            try {
              const parsed = JSON.parse(data);
              const delta = parsed.choices[0] && parsed.choices[0].delta ? parsed.choices[0].delta.content : undefined;
              if (delta) {
                fullText += delta;
                removeTyping();
                bubble.innerHTML = renderMarkdown(fullText);
                if (typeof hljs !== 'undefined' && hljs.highlightElement) {
                  bubble.querySelectorAll('pre code').forEach((block) => {
                    hljs.highlightElement(block);
                  });
                }
                if (typeof renderMath === 'function') renderMath(bubble);
                scrollToBottom();
              }
            } catch (e) {
              // 跳过无法解析的行
            }
          }
        }
      }
    } finally {
      reader.releaseLock();
    }

    await addMessage('assistant', fullText);
  }

  function scrollToBottom() {
    dom.messages.scrollTop = dom.messages.scrollHeight;
  }

  // ===== Status =====
  function showStatus(msg, type) {
    dom.status.textContent = msg;
    dom.status.classList.remove('hidden');
    dom.status.style.background = type === 'error' ? 'var(--danger)' : 'var(--text)';
    clearTimeout(dom._statusTimer);
    dom._statusTimer = setTimeout(() => dom.status.classList.add('hidden'), 3000);
  }

  // ===== Event Handlers =====
  function setupEvents() {
    dom.sendBtn.addEventListener('click', sendChat);
    dom.input.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' && !e.shiftKey) {
        e.preventDefault();
        sendChat();
      }
    });

    dom.cameraBtn.addEventListener('click', () => {
      dom.cameraInput.click();
    });
    dom.cameraInput.addEventListener('change', (e) => {
      const file = e.target.files[0];
      if (file) handleImageFile(file);
      dom.cameraInput.value = '';
    });

    dom.settingsBtn.addEventListener('click', openSettings);
    dom.settingsClose.addEventListener('click', closeSettings);
    dom.settingsSave.addEventListener('click', saveSettings);
    

    dom.historyBtn.addEventListener('click', () => {
      renderSessionList();
      dom.historyModal.classList.remove('hidden');
    });
    dom.historyClose.addEventListener('click', () => {
      dom.historyModal.classList.add('hidden');
    });
    dom.historyModal.addEventListener('click', (e) => {
      if (e.target === dom.historyModal) dom.historyModal.classList.add('hidden');
    });

    dom.newSessionBtn.addEventListener('click', async () => {
      await createSession();
      dom.historyModal.classList.add('hidden');
      showStatus('新会话已创建');
    });

    dom.cleanupBtn.addEventListener('click', async () => {
      const count = await deleteOldSessions();
      showStatus('已清理 ' + count + ' 个会话');
    });

    
  }

  // ===== Lightbox（图片放大查看） =====
  function openLightbox(src) {
    dom.lightboxImg.src = src;
    dom.lightboxImg.style.transform = 'scale(1)';
    dom.lightbox.classList.remove('hidden');
  }

  function closeLightbox() {
    dom.lightbox.classList.add('hidden');
    dom.lightboxImg.src = '';
    dom.lightboxImg.style.transform = '';
  }

  function setupLightboxEvents() {
    dom.lightbox.addEventListener('click', (e) => {
      if (e.target === dom.lightbox || e.target === dom.lightboxImg) {
        closeLightbox();
      }
    });
    dom.lightboxClose.addEventListener('click', closeLightbox);
    dom.lightbox.addEventListener('dblclick', () => {
      const s = dom.lightboxImg.style.transform;
      dom.lightboxImg.style.transform = (s === 'scale(2)' || s === 'scale(3)') ? 'scale(1)' : 'scale(2)';
    });
    // 双指缩放（touch）
    let lastDist = 0;
    dom.lightbox.addEventListener('touchstart', (e) => {
      if (e.touches.length === 2) {
        lastDist = Math.hypot(
          e.touches[0].clientX - e.touches[1].clientX,
          e.touches[0].clientY - e.touches[1].clientY
        );
      }
    }, { passive: true });
    dom.lightbox.addEventListener('touchmove', (e) => {
      if (e.touches.length === 2) {
        e.preventDefault();
        const dist = Math.hypot(
          e.touches[0].clientX - e.touches[1].clientX,
          e.touches[0].clientY - e.touches[1].clientY
        );
        const scale = lastDist ? dist / lastDist : 1;
        const current = parseFloat(dom.lightboxImg.style.transform.replace(/[^0-9.]/g, '') || 1);
        const newScale = Math.min(5, Math.max(0.5, current * scale));
        dom.lightboxImg.style.transform = 'scale(' + newScale + ')';
        lastDist = dist;
      }
    }, { passive: false });

    // 滚轮缩放（桌面）
    dom.lightbox.addEventListener('wheel', (e) => {
      e.preventDefault();
      const current = parseFloat(dom.lightboxImg.style.transform.replace(/[^0-9.]/g, '') || 1);
      const delta = e.deltaY < 0 ? 1.15 : 0.87;
      const newScale = Math.min(5, Math.max(0.5, current * delta));
      dom.lightboxImg.style.transform = 'scale(' + newScale + ')';
    }, { passive: false });
  }

  // ===== Initialization =====
  async function init() {
    loadConfig();
    await ensureDB();
    state.sessions = await dbGetAll(SESSIONS_STORE);
    await backfillSessionTitles();
    if (state.sessions.length > 0) {
      state.sessions.sort((a, b) => b.lastActivityAt - a.lastActivityAt);
      await switchSession(state.sessions[0].id);
    } else {
      await createSession();
    }
    setupEvents();
    setupLightboxEvents();
    // 输入框自适应高度
    const inputEl = dom.input;
    inputEl.addEventListener('input', () => {
      inputEl.style.height = 'auto';
      inputEl.style.height = Math.min(inputEl.scrollHeight, 120) + 'px';
    });
    showStatus('就绪');
  }

  // 启动应用
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
