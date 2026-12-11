/* تحليل الملفات بالذكاء الاصطناعي: استخراج، معاينة محلية، وحفظ النتيجة. */
import { t } from './i18n.js';
import { ANALYSIS_OPTIONS } from './data.js';
import {
  state, createConversation, saveConversation
} from './store.js';
import {
  icon, escapeHtml, escapeAttr, showToast, copyText, renderMarkdown,
  decorateMarkdown, formatBytes, labelForKind, fileKind, kindInfo, truncate
} from './utils.js';
import { openModal } from './ui.js';
import { extractTextFromItem, FileExtractError } from './file-tools.js';
import { fileRawUrl } from './github.js';
import { aiAvailable, analyzeContent, geminiErrorMessage } from './gemini.js';
import { navigate } from './nav.js';

const MAX_IMAGE_BYTES = 15 * 1024 * 1024;

function fileIcon(item) {
  const kind = fileKind(item?.name || item?.path || '');
  return kindInfo(kind).icon;
}

function sourceNote(item) {
  return item?.source === 'local' ? t('analysis.sourceLocal') : t('analysis.sourceGitHub');
}

function previewImage(item, result) {
  if (result?.image?.data) {
    return `data:${escapeAttr(result.image.mimeType || 'image/jpeg')};base64,${result.image.data}`;
  }
  if (item?.source === 'local' && item.objectUrl) return item.objectUrl;
  return fileRawUrl(item);
}

function errorText(error) {
  if (error instanceof FileExtractError) {
    if (error.code === 'unsupported' || error.code === 'office_legacy') return t('analysis.unsupported');
    if (error.code === 'empty_text') return t('analysis.emptyText');
    if (error.code === 'pdf_password') return t('pdf.passwordNeeded');
    if (error.code === 'pdf_error') return t('analysis.error');
    if (error.code === 'file_too_large') return t('analysis.fileTooLarge');
    return t('analysis.error');
  }
  if (error?.code === 'aborted') return '';
  const gemini = geminiErrorMessage(error);
  if (gemini) return gemini;
  return t('analysis.error');
}

export function openAnalysisForItem(item, options = {}) {
  if (!item) return null;
  let selected = ANALYSIS_OPTIONS[0];
  let busy = false;
  let disposed = false;
  let controller = null;
  let lastResult = null;
  let savedConversationId = null;
  const startedAt = Date.now();

  const optionCards = ANALYSIS_OPTIONS.map((option, index) => `
    <button class="analysis-option ${index === 0 ? 'active' : ''}" type="button" data-option="${escapeAttr(option.id)}">
      <span class="analysis-option-icon">${icon(option.icon)}</span>
      <span>${escapeHtml(t(option.labelKey))}</span>
      ${icon('i-check', 'analysis-option-check')}
    </button>`).join('');

  const kind = fileKind(item.name || item.path || '');
  const body = `
    <div class="analysis-panel">
      <div class="analysis-file-card">
        <span class="analysis-file-icon">${icon(fileIcon(item))}</span>
        <div class="analysis-file-copy">
          <strong>${escapeHtml(item.name || t('file.unknown'))}</strong>
          <small>${escapeHtml(labelForKind(kind))}${item.size ? ` · ${escapeHtml(formatBytes(item.size))}` : ''} · ${escapeHtml(sourceNote(item))}</small>
        </div>
      </div>

      <section class="analysis-section">
        <h3>${escapeHtml(t('analysis.selectType'))}</h3>
        <div class="analysis-options">${optionCards}</div>
      </section>

      <div class="analysis-start-row">
        <button class="btn btn-primary btn-lg analysis-start" type="button">
          ${icon('i-sparkles')}<span>${escapeHtml(t('analysis.start'))}</span>
        </button>
        <span class="analysis-disclaimer">${icon('i-shield')} ${escapeHtml(t('analysis.disclaimer'))}</span>
      </div>

      <div class="analysis-progress hidden">
        <div class="analysis-progress-head">
          <span class="spinner spinner-lg"></span>
          <div><strong>${escapeHtml(t('analysis.analyzing'))}</strong><p class="analysis-status"></p></div>
          <button class="btn btn-secondary btn-sm analysis-cancel" type="button">${escapeHtml(t('analysis.cancel'))}</button>
        </div>
        <div class="analysis-scan-line"></div>
      </div>

      <div class="analysis-error hidden">
        ${icon('i-alert')}
        <div><strong>${escapeHtml(t('analysis.errorTitle'))}</strong><p class="analysis-error-text"></p></div>
        <button class="btn btn-secondary btn-sm analysis-retry" type="button">${escapeHtml(t('analysis.retry'))}</button>
      </div>

      <div class="analysis-local hidden">
        <div class="analysis-result-head">
          <div><span class="eyebrow">${escapeHtml(t('analysis.demoResultTitle'))}</span><h3>${escapeHtml(t('analysis.result'))}</h3></div>
          <button class="btn btn-ghost btn-sm analysis-local-close" type="button">${escapeHtml(t('common.close'))}</button>
        </div>
        <p class="modal-note">${escapeHtml(t('analysis.demoResultNote'))}</p>
        <div class="analysis-local-content"></div>
      </div>

      <section class="analysis-result hidden">
        <div class="analysis-result-head">
          <div>
            <span class="eyebrow">${escapeHtml(t('analysis.result'))}</span>
            <h3 class="analysis-result-title"></h3>
            <p class="analysis-result-meta"></p>
          </div>
          <div class="analysis-result-actions">
            <button class="btn btn-ghost btn-sm analysis-copy" type="button">${icon('i-copy')}<span>${escapeHtml(t('analysis.copy'))}</span></button>
            <button class="btn btn-secondary btn-sm analysis-save" type="button">${icon('i-bookmark')}<span>${escapeHtml(t('analysis.saveToChats'))}</span></button>
          </div>
        </div>
        <div class="analysis-result-content markdown-body"></div>
        <div class="analysis-result-footer">
          <button class="btn btn-secondary btn-sm analysis-again" type="button">${icon('i-refresh')}<span>${escapeHtml(t('analysis.again'))}</span></button>
          <button class="btn btn-primary btn-sm analysis-open-chats hidden" type="button">${icon('i-ai')}<span>${escapeHtml(t('analysis.openChats'))}</span></button>
        </div>
      </section>
    </div>`;

  const modal = openModal({
    title: t('analysis.title'),
    subtitle: t('analysis.subtitle'),
    body,
    size: 'large',
    className: 'analysis-modal',
    actions: [{ label: t('common.close'), kind: 'secondary' }],
    onClose: () => {
      disposed = true;
      try { controller?.abort(); } catch { /* ignore */ }
      controller = null;
    }
  });

  const els = {
    options: modal.body.querySelectorAll('[data-option]'),
    start: modal.body.querySelector('.analysis-start'),
    progress: modal.body.querySelector('.analysis-progress'),
    progressStatus: modal.body.querySelector('.analysis-status'),
    cancel: modal.body.querySelector('.analysis-cancel'),
    error: modal.body.querySelector('.analysis-error'),
    errorText: modal.body.querySelector('.analysis-error-text'),
    retry: modal.body.querySelector('.analysis-retry'),
    local: modal.body.querySelector('.analysis-local'),
    localContent: modal.body.querySelector('.analysis-local-content'),
    localClose: modal.body.querySelector('.analysis-local-close'),
    result: modal.body.querySelector('.analysis-result'),
    resultTitle: modal.body.querySelector('.analysis-result-title'),
    resultMeta: modal.body.querySelector('.analysis-result-meta'),
    resultContent: modal.body.querySelector('.analysis-result-content'),
    copy: modal.body.querySelector('.analysis-copy'),
    save: modal.body.querySelector('.analysis-save'),
    again: modal.body.querySelector('.analysis-again'),
    openChats: modal.body.querySelector('.analysis-open-chats')
  };

  function setBusy(value) {
    busy = value;
    els.start.disabled = value;
    els.options.forEach((button) => { button.disabled = value; });
    els.progress.classList.toggle('hidden', !value);
    if (value) {
      els.error.classList.add('hidden');
      els.local.classList.add('hidden');
      els.result.classList.add('hidden');
    }
  }

  function setStatus(text) {
    els.progressStatus.textContent = text || '';
  }

  function showError(error) {
    setBusy(false);
    els.start.disabled = false;
    const text = errorText(error);
    if (!text) return;
    els.errorText.textContent = text;
    els.error.classList.remove('hidden');
    els.start.innerHTML = `${icon('i-refresh')}<span>${escapeHtml(t('analysis.retry'))}</span>`;
  }

  function showLocalPreview(result) {
    setBusy(false);
    els.progress.classList.add('hidden');
    els.local.classList.remove('hidden');
    els.localContent.innerHTML = '';
    if (result?.image) {
      if (item?.size > MAX_IMAGE_BYTES) {
        showError(new FileExtractError('file_too_large'));
        return;
      }
      const img = document.createElement('img');
      img.className = 'analysis-image-preview';
      img.alt = item.name || t('file.image');
      img.src = previewImage(item, result);
      els.localContent.appendChild(img);
      const note = document.createElement('p');
      note.className = 'modal-note';
      note.textContent = t('analysis.imageNote');
      els.localContent.appendChild(note);
    } else {
      const pre = document.createElement('pre');
      pre.className = 'analysis-text-preview';
      pre.dir = 'auto';
      pre.textContent = truncate(result?.text || '', 12000);
      if (!pre.textContent.trim()) {
        const p = document.createElement('p');
        p.className = 'analysis-empty';
        p.textContent = t('analysis.emptyText');
        els.localContent.appendChild(p);
      } else {
        els.localContent.appendChild(pre);
      }
    }
    els.start.disabled = false;
    els.start.innerHTML = `${icon('i-sparkles')}<span>${escapeHtml(t('analysis.start'))}</span>`;
  }

  function showResult(text, { extracted = '', truncated = false } = {}) {
    setBusy(false);
    lastResult = { text, extracted, option: selected, truncated };
    els.result.classList.remove('hidden');
    els.resultTitle.textContent = t(selected.labelKey);
    els.resultMeta.textContent = `${item.name || ''} · ${new Date().toLocaleString(state.settings.language === 'en' ? 'en-US' : 'ar-EG')}`;
    els.resultContent.innerHTML = renderMarkdown(text);
    decorateMarkdown(els.resultContent);
    els.copy.classList.remove('hidden');
    els.save.classList.remove('hidden');
    els.save.disabled = false;
    savedConversationId = null;
    els.save.innerHTML = `${icon('i-bookmark')}<span>${escapeHtml(t('analysis.saveToChats'))}</span>`;
    els.openChats.classList.add('hidden');
    if (truncated) {
      const note = document.createElement('p');
      note.className = 'analysis-truncated';
      note.textContent = t('analysis.truncated');
      els.resultContent.prepend(note);
    }
    els.start.innerHTML = `${icon('i-refresh')}<span>${escapeHtml(t('analysis.again'))}</span>`;
    requestAnimationFrame(() => els.result.scrollIntoView({ behavior: 'smooth', block: 'start' }));
  }

  async function runAnalysis() {
    if (busy || disposed) return;
    controller = new AbortController();
    setBusy(true);
    setStatus(t('analysis.preparing'));
    els.local.classList.add('hidden');
    els.result.classList.add('hidden');
    els.save.disabled = false;
    try {
      if (kind === 'image' && Number(item.size) > MAX_IMAGE_BYTES) {
        throw new FileExtractError('file_too_large');
      }
      const extractionTimer = setTimeout(() => {
        if (!disposed && busy) setStatus(t('analysis.extracting'));
      }, 500);
      let result;
      try {
        result = await extractTextFromItem(item, {
          onPage: (page, total) => {
            if (!disposed) setStatus(`${t('analysis.extracting')} · ${page}/${total}`);
          }
        });
      } finally {
        clearTimeout(extractionTimer);
      }
      if (disposed) return;
      if (!aiAvailable()) {
        showLocalPreview(result);
        return;
      }
      if (!result?.text?.trim() && !result?.image) {
        throw new FileExtractError('empty_text');
      }
      setStatus(t('analysis.sending'));
      let ai;
      try {
        ai = await analyzeContent({
          text: result.text || '',
          image: result.image || null,
          fileName: item.name || '',
          option: selected,
          signal: controller.signal
        });
      } catch (error) {
        if ((error?.code === 'invalid_key' || error?.code === 'no_vision') && result) {
          showLocalPreview(result);
          const note = document.createElement('p');
          note.className = 'analysis-truncated';
          note.textContent = error.code === 'no_vision' ? t('assistant.errorNoVision') : t('assistant.invalidKeyDemo');
          els.localContent.prepend(note);
          return;
        }
        throw error;
      }
      if (disposed) return;
      showResult(ai.text, {
        extracted: result.text || '',
        truncated: Boolean(result.truncated || ai.truncated)
      });
      showToast(t('analysis.done'), 'success');
    } catch (error) {
      if (disposed) return;
      if (error?.name === 'AbortError' || error?.code === 'aborted') {
        setBusy(false);
        els.start.disabled = false;
        return;
      }
      showError(error);
    } finally {
      controller = null;
    }
  }

  function saveAnalysisToChats() {
    if (!lastResult) return savedConversationId;
    if (savedConversationId) return savedConversationId;
    const title = t('analysis.documentTitle', { name: item.name || dateTitle() });
    const conversation = createConversation({ title });
    conversation.messages.push({
      role: 'user',
      text: `**${t(lastResult.option?.labelKey || selected.labelKey)}** — ${item.name || ''}\n${item.path ? `\`${item.path}\`` : ''}`.trim(),
      ts: Date.now()
    });
    conversation.messages.push({
      role: 'assistant',
      text: lastResult.text,
      ts: Date.now()
    });
    saveConversation(conversation);
    savedConversationId = conversation.id;
    els.save.innerHTML = `${icon('i-check')}<span>${escapeHtml(t('analysis.savedToChats'))}</span>`;
    els.save.disabled = true;
    els.openChats.classList.remove('hidden');
    showToast(t('analysis.savedToChats'), 'success');
    return savedConversationId;
  }

  function dateTitle() {
    return new Date(startedAt).toLocaleDateString();
  }

  els.options.forEach((button) => {
    button.addEventListener('click', () => {
      if (busy) return;
      selected = ANALYSIS_OPTIONS.find((option) => option.id === button.dataset.option) || ANALYSIS_OPTIONS[0];
      els.options.forEach((el) => el.classList.toggle('active', el === button));
    });
  });

  els.start.addEventListener('click', () => {
    els.error.classList.add('hidden');
    els.result.classList.add('hidden');
    els.start.innerHTML = `${icon('i-sparkles')}<span>${escapeHtml(t('analysis.start'))}</span>`;
    runAnalysis();
  });
  els.retry.addEventListener('click', () => {
    els.error.classList.add('hidden');
    runAnalysis();
  });
  els.cancel.addEventListener('click', () => {
    try { controller?.abort(); } catch { /* ignore */ }
    setBusy(false);
    els.start.disabled = false;
  });
  els.localClose.addEventListener('click', () => els.local.classList.add('hidden'));
  els.copy.addEventListener('click', async () => {
    if (!lastResult?.text) return;
    if (await copyText(lastResult.text)) showToast(t('analysis.copied'), 'success');
  });
  els.save.addEventListener('click', saveAnalysisToChats);
  els.openChats.addEventListener('click', () => {
    const id = saveAnalysisToChats();
    if (!id) return;
    try { sessionStorage.setItem('cyber.openChat', id); } catch { /* ignore */ }
    modal.close('open-chats');
    if (typeof options.onOpenChats === 'function') {
      try { options.onOpenChats(); } catch { /* ignore */ }
    }
    navigate('assistant');
  });
  els.again.addEventListener('click', () => {
    els.result.classList.add('hidden');
    els.error.classList.add('hidden');
    els.local.classList.add('hidden');
    els.start.disabled = false;
    els.start.innerHTML = `${icon('i-sparkles')}<span>${escapeHtml(t('analysis.start'))}</span>`;
    modal.body.querySelector('.analysis-section')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  });
  return modal;
}
