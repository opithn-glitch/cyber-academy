/* شاشة المساعد الذكي: محادثات محلية، وضع تجريبي، وإدارة السجل. */
import { t } from './i18n.js';
import { QUICK_PROMPTS } from './data.js';
import {
  state, loadConversations, getConversation, createConversation, saveConversation,
  deleteConversation, clearConversations, conversationTitleFrom, saveSettings
} from './store.js';
import {
  icon, escapeHtml, escapeAttr, showToast, renderMarkdown, decorateMarkdown,
  copyText, relTime, truncate, sleep
} from './utils.js';
import { openModal, confirmDialog } from './ui.js';
import { hasApiKey, aiAvailable, freeFallbackEnabled, sendChat, demoReply, geminiErrorMessage } from './gemini.js';

let activeConversationId = null;
let draft = '';
let controller = null;
let busy = false;
let requestToken = 0;

function historyListHtml(conversations, activeId) {
  if (!conversations.length) {
    return `<div class="history-empty">${icon('i-history')}<p>${escapeHtml(t('assistant.historyEmpty'))}</p></div>`;
  }
  return conversations.map((conversation) => {
    const title = conversation.title || t('assistant.titleFallback');
    const count = conversation.messages.filter((message) => message.role === 'user').length;
    return `
      <div class="history-item ${conversation.id === activeId ? 'active' : ''}" data-history="${escapeAttr(conversation.id)}" role="button" tabindex="0">
        <span class="history-icon">${icon('i-book')}</span>
        <span class="history-copy">
          <strong>${escapeHtml(title)}</strong>
          <small>${escapeHtml(relTime(conversation.updatedAt))} · ${escapeHtml(t('common.items', { count }))}</small>
        </span>
        <button class="icon-btn history-delete" type="button" data-delete-history="${escapeAttr(conversation.id)}" aria-label="${escapeAttr(t('assistant.deleteConversation'))}" title="${escapeAttr(t('assistant.deleteConversation'))}">${icon('i-trash')}</button>
      </div>`;
  }).join('');
}

function connectionInfo() {
  if (hasApiKey()) return { online: true, labelKey: 'assistant.connectedBadge', icon: 'i-check' };
  if (freeFallbackEnabled()) return { online: true, labelKey: 'assistant.freeBadge', icon: 'i-check' };
  return { online: false, labelKey: 'assistant.demoBadge', icon: 'i-key' };
}

export function renderAssistant(view) {
  view.dataset.route = 'assistant';
  if (controller) {
    try { controller.abort(); } catch { /* ignore */ }
    controller = null;
  }
  busy = false;
  requestToken += 1;
  loadConversations();
  try {
    const requested = sessionStorage.getItem('cyber.openChat');
    if (requested) {
      sessionStorage.removeItem('cyber.openChat');
      activeConversationId = requested;
    }
  } catch { /* ignore */ }

  let conversation = activeConversationId ? getConversation(activeConversationId) : null;
  if (!conversation) {
    activeConversationId = state.conversations[0]?.id || null;
    conversation = activeConversationId ? getConversation(activeConversationId) : null;
  }
  if (conversation && conversation.messages.length) draft = '';

  const quickHtml = QUICK_PROMPTS.map((prompt, index) => `
    <button class="quick-prompt" type="button" data-prompt="${escapeAttr(t(prompt.promptKey))}" style="--delay:${index * 60}ms">
      <span class="quick-icon">${icon(prompt.icon)}</span>
      <span>${escapeHtml(t(prompt.labelKey))}</span>
      ${icon('i-arrow-right', 'quick-arrow')}
    </button>`).join('');
  const connection = connectionInfo();

  view.innerHTML = `
    <section class="screen assistant-screen">
      <header class="page-head assistant-page-head">
        <div class="page-heading">
          <span class="eyebrow">${escapeHtml(t('assistant.modeLabel'))}</span>
          <h1 class="page-title">${escapeHtml(t('assistant.title'))}</h1>
          <p class="page-subtitle">${escapeHtml(t('assistant.subtitle'))}</p>
        </div>
        <div class="page-actions">
          <button class="icon-btn assistant-history-btn" type="button" aria-label="${escapeAttr(t('assistant.historyTitle'))}" title="${escapeAttr(t('assistant.historyTitle'))}">${icon('i-history')}</button>
          <button class="btn btn-secondary assistant-new" type="button">${icon('i-plus')}<span>${escapeHtml(t('assistant.newChat'))}</span></button>
        </div>
      </header>

      <div class="assistant-layout">
        <aside class="chat-sidebar">
          <div class="chat-sidebar-head">
            <div><span class="eyebrow">${escapeHtml(t('assistant.conversations'))}</span><strong>${escapeHtml(t('assistant.historyTitle'))}</strong></div>
            <button class="icon-btn assistant-clear" type="button" aria-label="${escapeAttr(t('assistant.clearAll'))}" title="${escapeAttr(t('assistant.clearAll'))}">${icon('i-trash')}</button>
          </div>
          <div class="history-list"></div>
          <div class="chat-sidebar-foot">${icon('i-shield')}<span>${escapeHtml(t('assistant.localSaveNote'))}</span></div>
        </aside>

        <section class="chat-panel">
          <div class="chat-toolbar">
            <div class="mode-switch" role="group" aria-label="${escapeAttr(t('assistant.modeLabel'))}">
              <button class="mode-chip ${state.settings.assistantMode !== 'cyber' ? 'active' : ''}" type="button" data-mode="study">${icon('i-book')}<span>${escapeHtml(t('assistant.modeStudy'))}</span></button>
              <button class="mode-chip ${state.settings.assistantMode === 'cyber' ? 'active' : ''}" type="button" data-mode="cyber">${icon('i-shield')}<span>${escapeHtml(t('assistant.modeCyber'))}</span></button>
            </div>
            <div class="assistant-connection">
              <span class="connection-pill ${connection.online ? 'online' : 'demo'}">
                ${icon(connection.icon)}
                <span>${escapeHtml(t(connection.labelKey))}</span>
              </span>
            </div>
          </div>

          <div class="chat-scroll" tabindex="0">
            <div class="chat-messages" aria-live="polite"></div>
          </div>

          <div class="composer-area">
            <form class="chat-composer">
              <textarea class="chat-input" rows="1" maxlength="8000" placeholder="${escapeAttr(t('assistant.hint'))}"></textarea>
              <div class="composer-bottom">
                <span class="composer-hint">${escapeHtml(t('assistant.enterHint'))}</span>
                <button class="chat-send" type="submit" aria-label="${escapeAttr(t('assistant.send'))}" title="${escapeAttr(t('assistant.send'))}">${icon('i-send')}</button>
              </div>
            </form>
            <p class="composer-note">${icon('i-shield')}${escapeHtml(t('assistant.localSaveNote'))}</p>
            <p class="composer-note free-privacy-note" ${connection.labelKey === 'assistant.freeBadge' ? '' : 'hidden'}>${icon('i-globe')}${escapeHtml(t('assistant.freePrivacyNote'))}</p>
          </div>
        </section>
      </div>
    </section>`;

  const messagesEl = view.querySelector('.chat-messages');
  const scrollEl = view.querySelector('.chat-scroll');
  const historyEl = view.querySelector('.history-list');
  const inputEl = view.querySelector('.chat-input');
  const sendBtn = view.querySelector('.chat-send');
  const composer = view.querySelector('.chat-composer');
  const newBtn = view.querySelector('.assistant-new');
  const clearBtn = view.querySelector('.assistant-clear');
  const historyBtn = view.querySelector('.assistant-history-btn');

  inputEl.value = draft;
  resizeInput();

  function currentConversation() {
    return activeConversationId ? getConversation(activeConversationId) : null;
  }

  function resizeInput() {
    inputEl.style.height = 'auto';
    inputEl.style.height = `${Math.min(180, Math.max(48, inputEl.scrollHeight))}px`;
  }

  function scrollToBottom(force = false) {
    requestAnimationFrame(() => {
      const nearBottom = scrollEl.scrollHeight - scrollEl.scrollTop - scrollEl.clientHeight < 240;
      if (force || nearBottom) scrollEl.scrollTo({ top: scrollEl.scrollHeight, behavior: 'smooth' });
    });
  }

  function welcomeHtml() {
    return `
      <div class="assistant-welcome">
        <div class="assistant-orb"><span>${icon('i-ai')}</span></div>
        <span class="eyebrow">${escapeHtml(t('assistant.name'))}</span>
        <h2>${escapeHtml(t('assistant.emptyTitle'))}</h2>
        <p>${escapeHtml(t('assistant.emptyMessage'))}</p>
        <div class="quick-prompts">${quickHtml}</div>
      </div>`;
  }

  function messageTime(ts) {
    try {
      return new Intl.DateTimeFormat(document.documentElement.lang === 'ar' ? 'ar-EG' : 'en-US', {
        hour: '2-digit', minute: '2-digit'
      }).format(new Date(ts || Date.now()));
    } catch {
      return '';
    }
  }

  function messageHtml(message, index) {
    if (message.role === 'user') {
      return `
        <article class="chat-msg msg-user" data-msg="${index}">
          <div class="msg-meta">${escapeHtml(t('assistant.you'))} · ${escapeHtml(messageTime(message.ts))}</div>
          <div class="msg-bubble">${escapeHtml(message.text || '')}</div>
        </article>`;
    }
    if (message.error) {
      return `
        <article class="chat-msg msg-ai msg-error" data-msg="${index}">
          <span class="msg-avatar">${icon('i-alert')}</span>
          <div class="msg-content">
            <div class="msg-meta">${escapeHtml(t('common.error'))}</div>
            <div class="msg-bubble error-bubble">${escapeHtml(message.text || t('assistant.errorGeneric'))}</div>
            <div class="msg-actions"><button class="btn btn-ghost btn-sm msg-retry" type="button">${icon('i-refresh')}<span>${escapeHtml(t('assistant.retry'))}</span></button></div>
          </div>
        </article>`;
    }
    return `
      <article class="chat-msg msg-ai" data-msg="${index}">
        <span class="msg-avatar">${icon('i-ai')}</span>
        <div class="msg-content">
          <div class="msg-meta">${escapeHtml(t('assistant.name'))}${message.demo ? ` · ${escapeHtml(t('assistant.demoBadge'))}` : message.provider === 'free' ? ` · ${escapeHtml(t('assistant.freeLabel'))}` : ''} · ${escapeHtml(messageTime(message.ts))}</div>
          <div class="msg-bubble markdown-body">${renderMarkdown(message.text || '')}</div>
          <div class="msg-actions">
            <button class="btn btn-ghost btn-sm msg-copy" type="button">${icon('i-copy')}<span>${escapeHtml(t('assistant.copy'))}</span></button>
          </div>
        </div>
      </article>`;
  }

  function typingHtml() {
    return `
      <article class="chat-msg msg-ai typing-msg">
        <span class="msg-avatar">${icon('i-ai')}</span>
        <div class="msg-content">
          <div class="msg-meta">${escapeHtml(t('assistant.name'))}</div>
          <div class="typing-bubble"><span></span><span></span><span></span><em>${escapeHtml(t('assistant.typing'))}</em></div>
        </div>
      </article>`;
  }

  function renderChat() {
    const conversation = currentConversation();
    if (!conversation || !conversation.messages.length) {
      messagesEl.innerHTML = welcomeHtml();
    } else {
      const items = conversation.messages.map(messageHtml);
      if (busy) items.push(typingHtml());
      messagesEl.innerHTML = items.join('');
      decorateMarkdown(messagesEl);
      messagesEl.querySelectorAll('.msg-copy').forEach((button) => {
        button.addEventListener('click', async () => {
          const article = button.closest('.chat-msg');
          const index = Number(article?.dataset.msg);
          const text = conversation.messages[index]?.text || '';
          if (await copyText(text)) showToast(t('assistant.copied'), 'success');
        });
      });
      messagesEl.querySelectorAll('.msg-retry').forEach((button) => {
        button.addEventListener('click', () => retryConversation(conversation));
      });
    }
    updateConnectionStatus();
    bindWelcome();
    updateComposer();
    scrollToBottom(true);
  }

  function updateConnectionStatus() {
    const pill = view.querySelector('.connection-pill');
    if (!pill) return;
    const connection = connectionInfo();
    pill.classList.toggle('online', connection.online);
    pill.classList.toggle('demo', !connection.online);
    pill.innerHTML = `${icon(connection.icon)}<span>${escapeHtml(t(connection.labelKey))}</span>`;
    const privacyNote = view.querySelector('.free-privacy-note');
    if (privacyNote) privacyNote.hidden = connection.labelKey !== 'assistant.freeBadge';
  }

  function bindWelcome() {
    messagesEl.querySelectorAll('[data-prompt]').forEach((button) => {
      button.addEventListener('click', () => {
        sendMessage(button.dataset.prompt || '');
      });
    });
  }

  function renderHistory() {
    historyEl.innerHTML = historyListHtml(state.conversations, activeConversationId);
    historyEl.querySelectorAll('[data-history]').forEach((row) => {
      const id = row.dataset.history;
      const open = () => selectConversation(id);
      row.addEventListener('click', (event) => {
        if (event.target.closest('[data-delete-history]')) return;
        open();
      });
      row.addEventListener('keydown', (event) => {
        if (event.key === 'Enter' || event.key === ' ') {
          event.preventDefault();
          open();
        }
      });
      row.querySelector('[data-delete-history]')?.addEventListener('click', (event) => {
        event.stopPropagation();
        removeConversation(id);
      });
    });
  }

  function selectConversation(id) {
    if (busy) {
      try { controller?.abort(); } catch { /* ignore */ }
      busy = false;
      controller = null;
    }
    activeConversationId = id;
    draft = '';
    inputEl.value = '';
    resizeInput();
    renderHistory();
    renderChat();
  }

  async function removeConversation(id) {
    const conversation = getConversation(id);
    const confirmed = await confirmDialog({
      title: t('assistant.deleteConversation'),
      message: t('assistant.confirmDelete'),
      confirmLabel: t('common.delete'),
      danger: true
    });
    if (!confirmed) return;
    deleteConversation(id);
    if (activeConversationId === id) {
      activeConversationId = state.conversations[0]?.id || null;
    }
    renderHistory();
    renderChat();
  }

  function updateComposer() {
    const hasDraft = Boolean(draft.trim());
    sendBtn.classList.toggle('is-stop', busy);
    sendBtn.innerHTML = busy ? icon('i-x') : icon('i-send');
    sendBtn.title = busy ? t('assistant.stop') : t('assistant.send');
    sendBtn.setAttribute('aria-label', busy ? t('assistant.stop') : t('assistant.send'));
    sendBtn.disabled = busy ? false : !hasDraft;
    view.querySelectorAll('.mode-chip').forEach((chip) => {
      chip.classList.toggle('active', chip.dataset.mode === state.settings.assistantMode);
    });
  }

  function ensureConversation(firstText) {
    let conversation = currentConversation();
    if (!conversation) {
      conversation = createConversation({
        title: conversationTitleFrom(firstText, t('assistant.titleFallback'))
      });
      activeConversationId = conversation.id;
    } else if (!conversation.title) {
      conversation.title = conversationTitleFrom(firstText, t('assistant.titleFallback'));
    }
    return conversation;
  }

  async function generateReply(conversation, token) {
    busy = true;
    controller = new AbortController();
    renderChat();
    renderHistory();
    try {
      const reply = await sendChat(conversation.messages, { signal: controller.signal });
      if (token !== requestToken) return;
      const notice = reply.fallbackReason === 'invalid_key' ? t('assistant.invalidKeyFallback') : '';
      conversation.messages.push({
        role: 'assistant',
        text: notice ? `${notice}\n\n${reply.text}` : reply.text,
        provider: reply.provider,
        fallbackReason: reply.fallbackReason || '',
        ts: Date.now()
      });
      saveConversation(conversation);
      busy = false;
      controller = null;
      renderChat();
      renderHistory();
    } catch (error) {
      if (token !== requestToken || error?.name === 'AbortError' || error?.code === 'aborted') {
        busy = false;
        controller = null;
        return;
      }
      if (error?.code === 'invalid_key') {
        const lastUser = [...conversation.messages].reverse().find((message) => message.role === 'user' && !message.error);
        scheduleDemoReply(conversation, lastUser?.text || '', token, t('assistant.invalidKeyDemo'));
        return;
      }
      const message = geminiErrorMessage(error) || t('assistant.errorGeneric');
      conversation.messages.push({
        role: 'assistant',
        error: true,
        errorCode: error?.code || 'generic',
        text: message,
        ts: Date.now()
      });
      saveConversation(conversation);
      busy = false;
      controller = null;
      renderChat();
      renderHistory();
    }
  }

  function scheduleDemoReply(conversation, prompt, token, notice = '') {
    const timer = setTimeout(() => {
      if (token !== requestToken) return;
      const reply = demoReply(prompt);
      conversation.messages.push({
        role: 'assistant',
        text: notice ? `${notice}\n\n${reply}` : reply,
        demo: true,
        ts: Date.now()
      });
      saveConversation(conversation);
      busy = false;
      controller = null;
      renderChat();
      renderHistory();
    }, 420);
    controller = { abort: () => clearTimeout(timer) };
  }

  async function sendMessage(forcedText = null) {
    if (busy) return;
    const text = String(forcedText ?? draft).trim();
    if (!text) {
      inputEl.focus();
      return;
    }
    const conversation = ensureConversation(text);
    conversation.messages.push({ role: 'user', text, ts: Date.now() });
    if (!conversation.title) conversation.title = conversationTitleFrom(text, t('assistant.titleFallback'));
    saveConversation(conversation);
    activeConversationId = conversation.id;
    draft = '';
    inputEl.value = '';
    resizeInput();
    busy = true;
    requestToken += 1;
    const token = requestToken;
    renderChat();
    renderHistory();
    if (!aiAvailable()) {
      scheduleDemoReply(conversation, text, token);
      return;
    }
    await generateReply(conversation, token);
  }

  function retryConversation(conversation) {
    if (busy) return;
    const lastError = [...conversation.messages].reverse().find((message) => message.error);
    if (!lastError) return;
    conversation.messages = conversation.messages.filter((message) => message !== lastError);
    saveConversation(conversation);
    const lastUser = [...conversation.messages].reverse().find((message) => message.role === 'user');
    if (!lastUser) {
      renderChat();
      return;
    }
    busy = true;
    requestToken += 1;
    const token = requestToken;
    renderChat();
    renderHistory();
    if (!aiAvailable()) {
      scheduleDemoReply(conversation, lastUser.text || '', token);
      return;
    }
    generateReply(conversation, token);
  }

  function stopGeneration() {
    if (!busy) return;
    try { controller?.abort(); } catch { /* ignore */ }
    controller = null;
    busy = false;
    requestToken += 1;
    renderChat();
    renderHistory();
  }

  function newChat() {
    if (busy) stopGeneration();
    activeConversationId = null;
    draft = '';
    inputEl.value = '';
    resizeInput();
    renderHistory();
    renderChat();
    inputEl.focus();
  }

  function openHistoryModal() {
    const modal = openModal({
      title: t('assistant.historyTitle'),
      subtitle: t('assistant.conversations'),
      body: `<div class="history-modal-list">${historyListHtml(state.conversations, activeConversationId)}</div>`,
      size: 'small',
      actions: [{ label: t('common.close'), kind: 'secondary' }]
    });
    modal.body.querySelectorAll('[data-history]').forEach((row) => {
      row.addEventListener('click', () => {
        selectConversation(row.dataset.history);
        modal.close('history');
      });
    });
    modal.body.querySelectorAll('[data-delete-history]').forEach((button) => {
      button.addEventListener('click', (event) => {
        event.stopPropagation();
        modal.close('delete');
        removeConversation(button.dataset.deleteHistory);
      });
    });
  }

  sendBtn.addEventListener('click', (event) => {
    if (busy) {
      event.preventDefault();
      stopGeneration();
    }
  });

  composer.addEventListener('submit', (event) => {
    event.preventDefault();
    if (busy) return;
    sendMessage();
  });
  inputEl.addEventListener('input', () => {
    draft = inputEl.value;
    resizeInput();
    updateComposer();
  });
  inputEl.addEventListener('keydown', (event) => {
    if (event.key === 'Enter' && !event.shiftKey) {
      event.preventDefault();
      if (!busy) sendMessage();
    }
  });
  newBtn.addEventListener('click', newChat);
  historyBtn.addEventListener('click', openHistoryModal);
  clearBtn.addEventListener('click', async () => {
    if (!state.conversations.length) return;
    const confirmed = await confirmDialog({
      title: t('assistant.clearAll'),
      message: t('assistant.confirmClearAll'),
      confirmLabel: t('common.delete'),
      danger: true
    });
    if (!confirmed) return;
    clearConversations();
    activeConversationId = null;
    draft = '';
    inputEl.value = '';
    resizeInput();
    renderHistory();
    renderChat();
    showToast(t('toasts.cleared'), 'success');
  });
  view.querySelectorAll('.mode-chip').forEach((chip) => {
    chip.addEventListener('click', () => {
      saveSettings({ assistantMode: chip.dataset.mode === 'cyber' ? 'cyber' : 'study' });
      updateComposer();
      showToast(chip.dataset.mode === 'cyber' ? t('assistant.cyberModeHint') : t('assistant.studyModeHint'), 'info', 1800);
    });
  });
  renderHistory();
  renderChat();
  if (!conversation || !conversation.messages.length) {
    setTimeout(() => inputEl.focus({ preventScroll: true }), 150);
  }
}
