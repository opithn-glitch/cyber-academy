/* عارض PDF مع الرسم والكتابة والتحريك والتصدير — نسخة الويب من PdfAnnotationView. */
import { t } from './i18n.js';
import { state, saveSettings, loadAnnotations, saveAnnotations } from './store.js';
import { PDF_COLORS, PDF_TEXT_SIZES, PDF_STROKE_WIDTHS } from './data.js';
import { fetchFileBytes } from './github.js';
import { ensurePdfRuntime, pdfDocumentOptions } from './pdf-runtime.js';
import {
  icon, escapeHtml, escapeAttr, showToast, sha256Hex, baseName, sanitizeFileName,
  downloadBlob, shareFile, clamp, debounce, formatBytes, openExternal, readFileAsArrayBuffer
} from './utils.js';
import { openModal, openPrompt, confirmDialog, openActionSheet, busyOverlay } from './ui.js';

const BASE_PAGE_WIDTH = 1600;
const MAX_UNDO = 30;
let activeViewer = null;

function pageShape(value) {
  return {
    strokes: Array.isArray(value?.strokes) ? value.strokes : [],
    notes: Array.isArray(value?.notes) ? value.notes : []
  };
}

function cloneValue(value) {
  try { return structuredClone(value); } catch { return JSON.parse(JSON.stringify(value)); }
}

function toolLabelKey(tool) {
  return { view: 'pdf.hand', draw: 'pdf.draw', text: 'pdf.text', erase: 'pdf.eraser' }[tool] || 'pdf.hand';
}

function toolIcon(tool) {
  return { view: 'i-hand', draw: 'i-pen', text: 'i-type', erase: 'i-eraser' }[tool] || 'i-hand';
}

export async function openPdfViewer(options = {}) {
  if (activeViewer) {
    try { activeViewer.close(true); } catch { /* ignore */ }
  }
  const item = options.item || {};
  if (!item || (!item.path && !item.name && !item.file)) {
    showToast(t('pdf.noFile'), 'error');
    return null;
  }

  const itemName = item.name || baseName(item.path || '') || t('pdf.filenameFallback');
  const sourceText = item.source === 'local' ? t('file.local') : t('analysis.sourceGitHub');
  const root = document.createElement('div');
  root.className = 'pdf-screen';
  root.innerHTML = `
    <div class="pdf-shell">
    <header class="pdf-topbar">
      <button class="pdf-back pdf-close" type="button" aria-label="${escapeAttr(t('common.back'))}" title="${escapeAttr(t('common.back'))}">${icon('i-arrow-left', 'rtl-flip')}<span>${escapeHtml(t('common.back'))}</span></button>
      <div class="pdf-heading">
        <strong class="pdf-title"></strong>
        <span class="pdf-subtitle"><span class="pdf-source"></span><span class="pdf-dot">•</span><span class="pdf-auto-label">${escapeHtml(t('pdf.autoSaved'))}</span></span>
      </div>
      <div class="pdf-head-actions">
        <button class="icon-btn pdf-analyze" type="button" aria-label="${escapeAttr(t('pdf.openAnalysis'))}" title="${escapeAttr(t('pdf.openAnalysis'))}">${icon('i-sparkles')}</button>
        <button class="icon-btn pdf-more" type="button" aria-label="${escapeAttr(t('common.more'))}" title="${escapeAttr(t('common.more'))}">${icon('i-more')}</button>
      </div>
    </header>
    <div class="pdf-toolbar" role="toolbar" aria-label="${escapeAttr(t('pdf.toolbarLabel'))}">
      <div class="pdf-tool-group pdf-tool-modes">
        <button class="pdf-tool" type="button" data-tool="view" aria-pressed="false" title="${escapeAttr(t('pdf.hand'))}" aria-label="${escapeAttr(t('pdf.hand'))}">${icon('i-hand')}<span class="pdf-tool-text">${escapeHtml(t('pdf.hand'))}</span></button>
        <button class="pdf-tool" type="button" data-tool="draw" aria-pressed="false" title="${escapeAttr(t('pdf.draw'))}" aria-label="${escapeAttr(t('pdf.draw'))}">${icon('i-pen')}<span class="pdf-tool-text">${escapeHtml(t('pdf.draw'))}</span></button>
        <button class="pdf-tool" type="button" data-tool="text" aria-pressed="false" title="${escapeAttr(t('pdf.text'))}" aria-label="${escapeAttr(t('pdf.text'))}">${icon('i-type')}<span class="pdf-tool-text">${escapeHtml(t('pdf.text'))}</span></button>
        <button class="pdf-tool" type="button" data-tool="erase" aria-pressed="false" title="${escapeAttr(t('pdf.eraser'))}" aria-label="${escapeAttr(t('pdf.eraser'))}">${icon('i-eraser')}<span class="pdf-tool-text">${escapeHtml(t('pdf.eraser'))}</span></button>
      </div>
      <span class="pdf-tool-sep"></span>
      <div class="pdf-tool-group">
        <button class="pdf-tool pdf-zoom-out" type="button" title="${escapeAttr(t('pdf.zoomOut'))}" aria-label="${escapeAttr(t('pdf.zoomOut'))}">${icon('i-zoom-out')}<span class="pdf-tool-text">${escapeHtml(t('pdf.zoomOut'))}</span></button>
        <button class="pdf-tool pdf-fit" type="button" title="${escapeAttr(t('pdf.fit'))}" aria-label="${escapeAttr(t('pdf.fit'))}">${icon('i-fit')}<span class="pdf-tool-text">${escapeHtml(t('pdf.fit'))}</span></button>
        <button class="pdf-tool pdf-zoom-in" type="button" title="${escapeAttr(t('pdf.zoomIn'))}" aria-label="${escapeAttr(t('pdf.zoomIn'))}">${icon('i-zoom-in')}<span class="pdf-tool-text">${escapeHtml(t('pdf.zoomIn'))}</span></button>
      </div>
      <span class="pdf-tool-sep"></span>
      <div class="pdf-tool-group">
        <button class="pdf-tool pdf-color-btn" type="button" title="${escapeAttr(t('pdf.inkColor'))}" aria-label="${escapeAttr(t('pdf.inkColor'))}"><span class="pdf-color-swatch"></span><span class="pdf-tool-text">${escapeHtml(t('pdf.inkColor'))}</span></button>
        <button class="pdf-tool pdf-size-btn" type="button" title="${escapeAttr(t('pdf.style'))}" aria-label="${escapeAttr(t('pdf.style'))}">${icon('i-type')}<span class="pdf-tool-text">${escapeHtml(t('pdf.style'))}</span></button>
        <button class="pdf-tool pdf-undo" type="button" title="${escapeAttr(t('pdf.undo'))}" aria-label="${escapeAttr(t('pdf.undo'))}">${icon('i-undo')}<span class="pdf-tool-text">${escapeHtml(t('pdf.undo'))}</span></button>
        <button class="pdf-tool pdf-clear" type="button" title="${escapeAttr(t('pdf.clear'))}" aria-label="${escapeAttr(t('pdf.clear'))}">${icon('i-trash')}<span class="pdf-tool-text">${escapeHtml(t('pdf.clear'))}</span></button>
      </div>
    </div>
    <div class="pdf-viewport" tabindex="0" aria-label="${escapeAttr(t('pdf.title'))}">
      <div class="pdf-world">
        <div class="pdf-page">
          <canvas class="pdf-canvas"></canvas>
          <canvas class="pdf-annot"></canvas>
          <div class="pdf-notes"></div>
        </div>
      </div>
      <div class="pdf-initial">
        <span class="spinner spinner-lg"></span>
        <strong>${escapeHtml(t('pdf.loading'))}</strong>
        <small class="pdf-progress-text"></small>
      </div>
      <div class="pdf-page-loading hidden"><span class="spinner"></span></div>
      <div class="pdf-error hidden">
        <div class="pdf-error-icon">${icon('i-alert')}</div>
        <strong>${escapeHtml(t('common.error'))}</strong>
        <p class="pdf-error-text"></p>
        <div class="pdf-error-actions">
          <button class="btn btn-secondary pdf-error-close" type="button">${escapeHtml(t('common.close'))}</button>
          <button class="btn btn-primary pdf-error-retry" type="button">${escapeHtml(t('common.retry'))}</button>
        </div>
      </div>
      <div class="pdf-eraser-cursor hidden"></div>
      <div class="pdf-hint hidden">
        <span class="pdf-hint-icon">${icon('i-info')}</span>
        <span class="pdf-hint-text">${escapeHtml(t('pdf.hint'))}</span>
        <button class="pdf-hint-dismiss" type="button" aria-label="${escapeAttr(t('common.dismiss'))}">${icon('i-x')}</button>
      </div>
    </div>
    <footer class="pdf-footer" aria-label="${escapeAttr(t('pdf.pageNavLabel'))}">
      <button class="pdf-page-prev" type="button" aria-label="${escapeAttr(t('pdf.previousPage'))}">${icon('i-chevron-left', 'rtl-flip')}</button>
      <button class="pdf-page-indicator" type="button" aria-label="${escapeAttr(t('pdf.pageNavLabel'))}"><span>1 / 1</span></button>
      <button class="pdf-page-next" type="button" aria-label="${escapeAttr(t('pdf.nextPage'))}">${icon('i-chevron-right', 'rtl-flip')}</button>
      <span class="pdf-footer-note">${escapeHtml(t('pdf.hint'))}</span>
      <span class="pdf-save-status" aria-live="polite"><span class="pdf-save-dot"></span><span class="pdf-save-text">${escapeHtml(t('pdf.autoSaved'))}</span></span>
    </footer>
    </div>`;

  const refs = {
    title: root.querySelector('.pdf-title'),
    source: root.querySelector('.pdf-source'),
    analyze: root.querySelector('.pdf-analyze'),
    more: root.querySelector('.pdf-more'),
    close: root.querySelector('.pdf-close'),
    toolbar: root.querySelector('.pdf-toolbar'),
    tools: [...root.querySelectorAll('[data-tool]')],
    zoomOut: root.querySelector('.pdf-zoom-out'),
    zoomIn: root.querySelector('.pdf-zoom-in'),
    fit: root.querySelector('.pdf-fit'),
    colorBtn: root.querySelector('.pdf-color-btn'),
    colorSwatch: root.querySelector('.pdf-color-swatch'),
    sizeBtn: root.querySelector('.pdf-size-btn'),
    undo: root.querySelector('.pdf-undo'),
    clear: root.querySelector('.pdf-clear'),
    viewport: root.querySelector('.pdf-viewport'),
    world: root.querySelector('.pdf-world'),
    pageEl: root.querySelector('.pdf-page'),
    pdfCanvas: root.querySelector('.pdf-canvas'),
    annotCanvas: root.querySelector('.pdf-annot'),
    notes: root.querySelector('.pdf-notes'),
    initial: root.querySelector('.pdf-initial'),
    progress: root.querySelector('.pdf-progress-text'),
    pageLoading: root.querySelector('.pdf-page-loading'),
    error: root.querySelector('.pdf-error'),
    errorText: root.querySelector('.pdf-error-text'),
    errorRetry: root.querySelector('.pdf-error-retry'),
    errorClose: root.querySelector('.pdf-error-close'),
    eraserCursor: root.querySelector('.pdf-eraser-cursor'),
    hint: root.querySelector('.pdf-hint'),
    hintDismiss: root.querySelector('.pdf-hint-dismiss'),
    prev: root.querySelector('.pdf-page-prev'),
    next: root.querySelector('.pdf-page-next'),
    pageIndicator: root.querySelector('.pdf-page-indicator span'),
    saveDot: root.querySelector('.pdf-save-dot'),
    saveText: root.querySelector('.pdf-save-text'),
    autoLabel: root.querySelector('.pdf-auto-label')
  };
  refs.title.textContent = itemName;
  refs.source.textContent = sourceText;
  refs.analyze.classList.toggle('hidden', typeof options.onAnalyze !== 'function');
  refs.colorSwatch.style.background = state.settings.pdfInkColor || PDF_COLORS[0].hex;

  const pdfCtx = refs.pdfCanvas.getContext('2d');
  const annotCtx = refs.annotCanvas.getContext('2d', { willReadFrequently: false });
  let pdfDoc = null;
  let pdfTask = null;
  let page = null;
  let pageNumber = 1;
  let numPages = 0;
  let baseW = 0;
  let baseH = 0;
  let scale = 1;
  let offsetX = 0;
  let offsetY = 0;
  let fitScale = 1;
  let minScale = 0.05;
  let maxScale = 8;
  let currentTool = 'view';
  let inkColor = state.settings.pdfInkColor || PDF_COLORS[0].hex;
  let textSizeId = state.settings.pdfTextSize || 'medium';
  let strokeSizeId = state.settings.pdfStrokeWidth || 'medium';
  let docId = item.docId || '';
  let annotations = { pages: {} };
  let undoStacks = {};
  let renderTask = null;
  let renderToken = 0;
  let dirty = false;
  let saveTimer = 0;
  let closed = false;
  let pdfBytes = null;
  let pdfBlob = null;
  let pointers = new Map();
  let gesture = null;
  let currentStroke = null;
  let eraseChanged = false;
  let suppressUntilAllUp = false;
  let spaceDown = false;
  let noteDrag = null;
  let hintSeen = Boolean(state.settings.pdfHintSeen);
  let loadAttempt = 0;
  let lastPageClick = 0;

  document.getElementById('screenRoot').appendChild(root);
  document.body.classList.add('pdf-open');
  requestAnimationFrame(() => root.classList.add('pdf-screen-in'));

  const api = {
    root,
    item,
    close: (immediate = false) => close(immediate),
    setTool: (name) => setTool(name),
    getDocumentId: () => docId,
    getPageNumber: () => pageNumber
  };
  activeViewer = api;

  function updateSaveStatus(mode = 'saved') {
    const labels = {
      saved: t('pdf.autoSaved'),
      saving: t('common.loading'),
      error: t('pdf.saveFailed')
    };
    refs.saveText.textContent = labels[mode] || labels.saved;
    refs.saveDot.classList.toggle('is-saving', mode === 'saving');
    refs.saveDot.classList.toggle('is-error', mode === 'error');
    refs.saveDot.classList.toggle('is-saved', mode === 'saved');
    refs.autoLabel.textContent = labels[mode] || labels.saved;
  }

  function setProgress(text = '') {
    refs.progress.textContent = text;
  }

  function showLoadError(error) {
    if (closed) return;
    refs.initial.classList.add('hidden');
    refs.pageLoading.classList.add('hidden');
    refs.error.classList.remove('hidden');
    let message = t('pdf.error');
    if (error?.code === 'offline' || error?.name === 'TypeError') message = t('repo.network');
    if (error?.name === 'PasswordException') message = t('pdf.passwordError');
    if (error?.message && error.message !== 'Error') message = `${message}`;
    refs.errorText.textContent = message;
  }

  refs.errorClose.addEventListener('click', () => close());
  refs.errorRetry.addEventListener('click', () => {
    refs.error.classList.add('hidden');
    refs.initial.classList.remove('hidden');
    start().catch(showLoadError);
  });
  refs.close.addEventListener('click', () => close());
  refs.hintDismiss.addEventListener('click', () => {
    hintSeen = true;
    saveSettings({ pdfHintSeen: true });
    refs.hint.classList.add('hidden');
  });
  refs.analyze.addEventListener('click', () => {
    if (typeof options.onAnalyze === 'function') options.onAnalyze(item, api);
  });
  refs.more.addEventListener('click', openMoreMenu);
  refs.tools.forEach((btn) => btn.addEventListener('click', () => setTool(btn.dataset.tool)));
  refs.zoomOut.addEventListener('click', () => zoomBy(0.83));
  refs.zoomIn.addEventListener('click', () => zoomBy(1.2));
  refs.fit.addEventListener('click', () => fitPage());
  refs.colorBtn.addEventListener('click', openColorPicker);
  refs.sizeBtn.addEventListener('click', openSizePicker);
  refs.undo.addEventListener('click', undo);
  refs.clear.addEventListener('click', clearPage);
  refs.prev.addEventListener('click', () => goToPage(pageNumber - 1));
  refs.next.addEventListener('click', () => goToPage(pageNumber + 1));
  refs.pageIndicator.parentElement.addEventListener('click', jumpToPage);
  refs.viewport.addEventListener('pointerdown', onPointerDown);
  refs.viewport.addEventListener('pointermove', onPointerMove);
  refs.viewport.addEventListener('pointerup', onPointerEnd);
  refs.viewport.addEventListener('pointercancel', onPointerEnd);
  refs.viewport.addEventListener('pointerleave', onPointerLeave);
  refs.viewport.addEventListener('wheel', onWheel, { passive: false });
  refs.viewport.addEventListener('dblclick', onDoubleClick);
  document.addEventListener('keydown', onKeyDown);
  document.addEventListener('keyup', onKeyUp);
  window.addEventListener('resize', onResize);
  if (typeof ResizeObserver !== 'undefined') {
    const observer = new ResizeObserver(() => {
      if (!closed && baseW) {
        clampOffsets();
        applyTransform(false);
      }
    });
    observer.observe(refs.viewport);
    api._resizeObserver = observer;
  }
  setTool('view');
  updateSaveStatus('saved');

  function showHintIfNeeded() {
    if (hintSeen) {
      refs.hint.classList.add('hidden');
      return;
    }
    refs.hint.classList.remove('hidden');
  }

  function markHintSeen() {
    if (hintSeen) return;
    hintSeen = true;
    saveSettings({ pdfHintSeen: true });
    refs.hint.classList.add('hidden');
  }

  async function start() {
    if (closed) return;
    const attempt = ++loadAttempt;
    refs.initial.classList.remove('hidden');
    refs.pageLoading.classList.add('hidden');
    refs.error.classList.add('hidden');
    setProgress(t('pdf.loading'));
    try {
      if (!pdfBytes) {
        if (item.file instanceof Blob) {
          setProgress(t('analysis.preparing'));
          pdfBytes = await readFileAsArrayBuffer(item.file);
          item.buffer = pdfBytes;
        } else if (item.buffer instanceof ArrayBuffer) {
          pdfBytes = item.buffer;
        } else {
          setProgress(t('analysis.downloading'));
          pdfBytes = await fetchFileBytes(item);
          item.buffer = pdfBytes;
        }
      }
      if (closed || attempt !== loadAttempt) return;
      if (!pdfBytes || !pdfBytes.byteLength) throw new Error('empty pdf');
      pdfBlob = new Blob([pdfBytes], { type: 'application/pdf' });
      if (!docId) {
        setProgress(t('analysis.extracting'));
        docId = await sha256Hex(pdfBytes);
      }
      item.docId = docId;
      const stored = loadAnnotations(docId);
      annotations = {
        pages: stored.pages && typeof stored.pages === 'object' ? stored.pages : {},
        updatedAt: stored.updatedAt || 0,
        name: stored.name || itemName
      };
      const restoredCount = Object.values(annotations.pages).reduce((sum, value) => {
        const data = pageShape(value);
        return sum + data.strokes.length + data.notes.length;
      }, 0);
      const pdfjs = ensurePdfRuntime();
      setProgress(t('pdf.opening'));
      pdfTask = pdfjs.getDocument(pdfDocumentOptions(pdfBytes.slice(0)));
      let passwordPending = false;
      pdfTask.onPassword = (updatePassword, reason) => {
        if (closed || passwordPending) return;
        passwordPending = true;
        const wrong = reason === pdfjs.PasswordResponses.INCORRECT_PASSWORD;
        openPrompt({
          title: t('pdf.passwordTitle'),
          message: wrong ? t('pdf.passwordError') : t('pdf.passwordHint'),
          label: t('pdf.passwordTitle'),
          placeholder: '••••••••',
          type: 'password',
          submitLabel: t('pdf.passwordSubmit')
        }).then((password) => {
          passwordPending = false;
          if (closed) return;
          if (password === null) {
            close(true);
            return;
          }
          updatePassword(password);
        });
      };
      pdfDoc = await pdfTask.promise;
      if (closed || attempt !== loadAttempt) return;
      numPages = pdfDoc.numPages || 0;
      if (!numPages) throw new Error('empty pdf');
      pageNumber = 1;
      await renderCurrentPage({ fit: true });
      if (closed || attempt !== loadAttempt) return;
      refs.initial.classList.add('hidden');
      updatePageControls();
      updateSaveStatus('saved');
      root.classList.add('pdf-ready');
      showHintIfNeeded();
      if (restoredCount > 0) {
        showToast(t('pdf.annotationsRestored'), 'info', 2600);
      }
    } catch (error) {
      if (closed) return;
      if (error?.name === 'RenderingCancelledException') return;
      if (error?.name === 'PasswordException') {
        showLoadError(error);
        return;
      }
      if (attempt === loadAttempt) showLoadError(error);
    }
  }

  function computeFitScale() {
    const rect = refs.viewport.getBoundingClientRect();
    const width = Math.max(120, rect.width || window.innerWidth);
    const height = Math.max(120, rect.height || window.innerHeight);
    fitScale = Math.min((width - 34) / baseW, (height - 34) / baseH);
    fitScale = clamp(fitScale, 0.03, 3);
    minScale = Math.max(0.03, fitScale * 0.35);
    maxScale = 9;
    return fitScale;
  }

  function centerPage() {
    const rect = refs.viewport.getBoundingClientRect();
    if (baseW * scale <= rect.width - 16) offsetX = (rect.width - baseW * scale) / 2;
    else offsetX = 24;
    if (baseH * scale <= rect.height - 16) offsetY = (rect.height - baseH * scale) / 2;
    else offsetY = 24;
    clampOffsets(false);
  }

  function clampOffsets(apply = true) {
    if (!baseW || !baseH) return;
    const rect = refs.viewport.getBoundingClientRect();
    const dw = baseW * scale;
    const dh = baseH * scale;
    const pad = 48;
    if (dw <= rect.width - 12) offsetX = (rect.width - dw) / 2;
    else offsetX = clamp(offsetX, rect.width - dw - pad, pad);
    if (dh <= rect.height - 12) offsetY = (rect.height - dh) / 2;
    else offsetY = clamp(offsetY, rect.height - dh - pad, pad);
    if (apply) applyTransform(false);
  }

  function applyTransform(animate = false) {
    refs.world.style.transition = animate ? 'transform .16s cubic-bezier(.2,.7,.2,1)' : 'none';
    refs.world.style.transform = `translate3d(${offsetX}px, ${offsetY}px, 0) scale(${scale})`;
  }

  function fitPage(notify = false) {
    if (!baseW || !baseH) return;
    computeFitScale();
    scale = fitScale;
    centerPage();
    applyTransform(false);
    root.classList.add('pdf-ready');
    if (notify) showToast(t('pdf.fit'), 'info', 1200);
  }

  function settleOffsets() {
    if (!baseW || !baseH) return;
    computeFitScale();
    if (!Number.isFinite(scale) || scale <= 0) scale = fitScale;
    if (scale < minScale) scale = minScale;
    const rect = refs.viewport.getBoundingClientRect();
    offsetX = (rect.width - baseW * scale) / 2;
    if (baseH * scale > rect.height - 12) offsetY = 20;
    else offsetY = (rect.height - baseH * scale) / 2;
    clampOffsets(false);
    applyTransform(false);
    root.classList.add('pdf-ready');
  }

  function zoomBy(factor, clientX, clientY) {
    if (!baseW || !baseH) return;
    const rect = refs.viewport.getBoundingClientRect();
    const px = clientX == null ? rect.width / 2 : clientX - rect.left;
    const py = clientY == null ? rect.height / 2 : clientY - rect.top;
    const bx = (px - offsetX) / scale;
    const by = (py - offsetY) / scale;
    const nextScale = clamp(scale * factor, minScale, maxScale);
    if (Math.abs(nextScale - scale) < 0.0001) return;
    scale = nextScale;
    offsetX = px - bx * scale;
    offsetY = py - by * scale;
    clampOffsets(false);
    applyTransform(false);
  }

  function updatePageControls() {
    refs.pageIndicator.textContent = t('pdf.pageOf', { current: pageNumber, total: numPages || 1 });
    refs.pageIndicator.parentElement.setAttribute('aria-label', t('pdf.pageOf', { current: pageNumber, total: numPages || 1 }));
    refs.prev.disabled = pageNumber <= 1;
    refs.next.disabled = pageNumber >= numPages;
    root.dataset.page = String(pageNumber);
  }

  async function renderCurrentPage({ fit = false } = {}) {
    if (!pdfDoc || closed) return;
    const token = ++renderToken;
    refs.pageLoading.classList.remove('hidden');
    refs.pageEl.classList.add('is-rendering');
    if (renderTask) {
      try { renderTask.cancel(); } catch { /* ignore */ }
      renderTask = null;
    }
    try {
      const nextPage = await pdfDoc.getPage(pageNumber);
      if (closed || token !== renderToken) return;
      page = nextPage;
      const vp1 = page.getViewport({ scale: 1 });
      const baseScale = BASE_PAGE_WIDTH / Math.max(1, vp1.width);
      const viewport = page.getViewport({ scale: baseScale });
      baseW = Math.max(1, Math.floor(viewport.width));
      baseH = Math.max(1, Math.floor(viewport.height));
      refs.pageEl.style.width = `${baseW}px`;
      refs.pageEl.style.height = `${baseH}px`;
      refs.pdfCanvas.width = baseW;
      refs.pdfCanvas.height = baseH;
      refs.annotCanvas.width = baseW;
      refs.annotCanvas.height = baseH;
      refs.notes.style.width = `${baseW}px`;
      refs.notes.style.height = `${baseH}px`;
      annotCtx.clearRect(0, 0, baseW, baseH);
      pdfCtx.save();
      pdfCtx.fillStyle = '#ffffff';
      pdfCtx.fillRect(0, 0, baseW, baseH);
      pdfCtx.restore();
      // Canvas 2D inherits direction from the page. The app is RTL, but PDF
      // pages are coordinate-based LTR surfaces; without this, glyphs can be
      // reordered or offset for both Arabic and English PDFs.
      pdfCtx.direction = 'ltr';
      pdfCtx.textAlign = 'left';
      pdfCtx.textBaseline = 'alphabetic';
      currentStroke = null;
      eraseChanged = false;
      renderTask = page.render({ canvasContext: pdfCtx, viewport });
      await renderTask.promise;
      renderTask = null;
      if (closed || token !== renderToken) return;
      renderAnnotations();
      renderNotes();
      updatePageControls();
      settleOffsets();
      if (fit) fitPage(false);
      refs.pageLoading.classList.add('hidden');
      refs.initial.classList.add('hidden');
      refs.pageEl.classList.remove('is-rendering');
      root.classList.add('pdf-ready');
    } catch (error) {
      if (error?.name === 'RenderingCancelledException') return;
      if (closed || token !== renderToken) return;
      refs.pageLoading.classList.add('hidden');
      refs.pageEl.classList.remove('is-rendering');
      showLoadError(error);
    }
  }

  async function goToPage(target) {
    if (!pdfDoc || closed) return;
    const next = clamp(Number(target) || 1, 1, numPages || 1);
    if (next === pageNumber) return;
    flushSave();
    finishGesture();
    pageNumber = next;
    currentStroke = null;
    gesture = null;
    pointers.clear();
    suppressUntilAllUp = false;
    await renderCurrentPage({ fit: false });
  }

  async function jumpToPage() {
    const value = await openPrompt({
      title: t('pdf.page'),
      message: t('pdf.pageNavLabel'),
      label: t('pdf.pageOf', { current: pageNumber, total: numPages }),
      type: 'number',
      value: String(pageNumber),
      submitLabel: t('common.open')
    });
    if (value === null) return;
    const number = Number(value);
    if (Number.isFinite(number)) goToPage(number);
  }

  function setTool(name) {
    currentTool = ['view', 'draw', 'text', 'erase'].includes(name) ? name : 'view';
    refs.tools.forEach((btn) => {
      const active = btn.dataset.tool === currentTool;
      btn.classList.toggle('active', active);
      btn.setAttribute('aria-pressed', active ? 'true' : 'false');
    });
    refs.notes.classList.toggle('text-mode', currentTool === 'text');
    refs.viewport.dataset.tool = currentTool;
    refs.eraserCursor.classList.toggle('hidden', currentTool !== 'erase');
    refs.viewport.classList.toggle('pdf-cursor-draw', currentTool === 'draw');
    refs.viewport.classList.toggle('pdf-cursor-text', currentTool === 'text');
    refs.viewport.classList.toggle('pdf-cursor-erase', currentTool === 'erase');
    if (currentTool !== 'erase') refs.eraserCursor.classList.add('hidden');
  }

  function getPageData(pageNo = pageNumber, create = true) {
    const key = String(pageNo);
    if (!annotations.pages[key] && create) annotations.pages[key] = { strokes: [], notes: [] };
    const value = annotations.pages[key];
    if (!value && !create) return { strokes: [], notes: [] };
    const shaped = pageShape(value);
    if (create) annotations.pages[key] = shaped;
    return shaped;
  }

  function pushUndo(pageNo = pageNumber) {
    const key = String(pageNo);
    if (!undoStacks[key]) undoStacks[key] = [];
    undoStacks[key].push(cloneValue(getPageData(pageNo, false)));
    if (undoStacks[key].length > MAX_UNDO) undoStacks[key].shift();
  }

  function markDirty() {
    dirty = true;
    updateSaveStatus('saving');
    scheduleSave();
  }

  function scheduleSave() {
    clearTimeout(saveTimer);
    saveTimer = setTimeout(() => saveNow(false), 550);
  }

  function saveNow(reportError = false) {
    clearTimeout(saveTimer);
    if (!docId) return false;
    if (!dirty) {
      updateSaveStatus('saved');
      return true;
    }
    try {
      const ok = saveAnnotations(docId, { pages: annotations.pages, name: itemName });
      if (!ok) throw new Error('save failed');
      dirty = false;
      updateSaveStatus('saved');
      return true;
    } catch {
      updateSaveStatus('error');
      if (reportError) showToast(t('pdf.saveFailed'), 'error');
      return false;
    }
  }

  function flushSave() {
    if (dirty) saveNow(false);
    else clearTimeout(saveTimer);
  }

  function drawStrokeOn(ctx, stroke, width, height) {
    const points = Array.isArray(stroke?.points) ? stroke.points : [];
    if (!points.length) return;
    const color = stroke.color || inkColor;
    const lineWidth = Math.max(1, Number(stroke.width || PDF_STROKE_WIDTHS.medium) * width);
    ctx.save();
    ctx.strokeStyle = color;
    ctx.fillStyle = color;
    ctx.lineWidth = lineWidth;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    if (points.length === 1) {
      const p = points[0];
      ctx.beginPath();
      ctx.arc(p[0] * width, p[1] * height, Math.max(1, lineWidth / 2), 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
      return;
    }
    ctx.beginPath();
    ctx.moveTo(points[0][0] * width, points[0][1] * height);
    if (points.length === 2) {
      ctx.lineTo(points[1][0] * width, points[1][1] * height);
    } else {
      for (let i = 1; i < points.length - 1; i += 1) {
        const current = points[i];
        const next = points[i + 1];
        const mx = ((current[0] + next[0]) / 2) * width;
        const my = ((current[1] + next[1]) / 2) * height;
        ctx.quadraticCurveTo(current[0] * width, current[1] * height, mx, my);
      }
      const last = points[points.length - 1];
      ctx.lineTo(last[0] * width, last[1] * height);
    }
    ctx.stroke();
    ctx.restore();
  }

  function renderAnnotations() {
    if (!baseW || !baseH) return;
    annotCtx.clearRect(0, 0, baseW, baseH);
    const data = getPageData(pageNumber, false);
    data.strokes.forEach((stroke) => drawStrokeOn(annotCtx, stroke, baseW, baseH));
  }

  function drawLiveSegment(stroke, from, to) {
    if (!baseW || !baseH) return;
    annotCtx.save();
    annotCtx.strokeStyle = stroke.color || inkColor;
    annotCtx.fillStyle = stroke.color || inkColor;
    annotCtx.lineWidth = Math.max(1, Number(stroke.width || PDF_STROKE_WIDTHS.medium) * baseW);
    annotCtx.lineCap = 'round';
    annotCtx.lineJoin = 'round';
    annotCtx.beginPath();
    annotCtx.moveTo(from[0] * baseW, from[1] * baseH);
    annotCtx.lineTo(to[0] * baseW, to[1] * baseH);
    annotCtx.stroke();
    annotCtx.restore();
  }

  function undo() {
    const stack = undoStacks[String(pageNumber)];
    if (!stack || !stack.length) {
      showToast(t('pdf.undoEmpty'), 'info');
      return;
    }
    annotations.pages[String(pageNumber)] = stack.pop();
    renderAnnotations();
    renderNotes();
    markDirty();
  }

  async function clearPage() {
    const data = getPageData(pageNumber, false);
    if (!data.strokes.length && !data.notes.length) {
      showToast(t('pdf.undoEmpty'), 'info');
      return;
    }
    const confirmed = await confirmDialog({
      title: t('pdf.clearConfirmTitle'),
      message: t('pdf.clearConfirm'),
      confirmLabel: t('pdf.clear'),
      danger: true
    });
    if (!confirmed) return;
    pushUndo();
    annotations.pages[String(pageNumber)] = { strokes: [], notes: [] };
    renderAnnotations();
    renderNotes();
    markDirty();
    showToast(t('toasts.annotationsCleared'), 'success');
  }

  function pagePoint(clientX, clientY) {
    const rect = refs.viewport.getBoundingClientRect();
    const baseX = (clientX - rect.left - offsetX) / scale;
    const baseY = (clientY - rect.top - offsetY) / scale;
    return {
      x: baseX,
      y: baseY,
      nx: baseX / baseW,
      ny: baseY / baseH,
      inside: baseX >= 0 && baseY >= 0 && baseX <= baseW && baseY <= baseH
    };
  }

  function distanceToSegment(px, py, x1, y1, x2, y2) {
    const dx = x2 - x1;
    const dy = y2 - y1;
    if (dx === 0 && dy === 0) return Math.hypot(px - x1, py - y1);
    const t = clamp(((px - x1) * dx + (py - y1) * dy) / (dx * dx + dy * dy), 0, 1);
    return Math.hypot(px - (x1 + t * dx), py - (y1 + t * dy));
  }

  function strokeTouchesPoint(stroke, px, py, radius) {
    const points = stroke.points || [];
    if (!points.length) return false;
    const xs = points.map((p) => p[0] * baseW);
    const ys = points.map((p) => p[1] * baseH);
    if (points.length === 1) return Math.hypot(px - xs[0], py - ys[0]) <= radius;
    for (let i = 1; i < points.length; i += 1) {
      if (distanceToSegment(px, py, xs[i - 1], ys[i - 1], xs[i], ys[i]) <= radius) return true;
    }
    return false;
  }

  function eraseAt(baseX, baseY) {
    const data = getPageData(pageNumber, true);
    const radius = Math.max(10, baseW * 0.016);
    const next = data.strokes.filter((stroke) => !strokeTouchesPoint(stroke, baseX, baseY, radius));
    if (next.length !== data.strokes.length) {
      data.strokes = next;
      eraseChanged = true;
      renderAnnotations();
    }
  }

  function makeId(prefix = 'note') {
    return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
  }

  function renderNotes() {
    if (!refs.notes) return;
    refs.notes.innerHTML = '';
    const data = getPageData(pageNumber, false);
    for (const note of data.notes) {
      if (!note || !String(note.text || '').trim()) continue;
      const el = document.createElement('div');
      el.className = 'pdf-note';
      el.dataset.noteId = note.id || '';
      el.setAttribute('dir', 'auto');
      const x = clamp(Number(note.x) || 0.05, 0.005, 0.97);
      const y = clamp(Number(note.y) || 0.05, 0.005, 0.97);
      const size = clamp(Number(note.size) || PDF_TEXT_SIZES.medium, 0.012, 0.14);
      const maxWidth = Math.max(baseW * 0.15, Math.min(baseW * 0.58, baseW - x * baseW - 10));
      el.style.left = `${x * baseW}px`;
      el.style.top = `${y * baseH}px`;
      el.style.color = note.color || inkColor;
      el.style.fontSize = `${size * baseW}px`;
      el.style.maxWidth = `${maxWidth}px`;
      el.style.lineHeight = '1.35';
      el.textContent = String(note.text);
      el.addEventListener('pointerdown', (event) => {
        if (currentTool !== 'text' || event.button === 2) return;
        event.preventDefault();
        event.stopPropagation();
        markHintSeen();
        const startX = event.clientX;
        const startY = event.clientY;
        const startNx = x;
        const startNy = y;
        let dragging = false;
        let snapshotPushed = false;
        noteDrag = { id: note.id, el };
        try { el.setPointerCapture(event.pointerId); } catch { /* ignore */ }
        const onMove = (moveEvent) => {
          moveEvent.preventDefault();
          moveEvent.stopPropagation();
          const dx = moveEvent.clientX - startX;
          const dy = moveEvent.clientY - startY;
          if (!dragging && Math.hypot(dx, dy) < 5) return;
          if (!dragging) {
            dragging = true;
            if (!snapshotPushed) { pushUndo(); snapshotPushed = true; }
            el.classList.add('dragging');
          }
          const nextX = clamp(startNx + dx / (baseW * scale), 0.005, 0.97);
          const nextY = clamp(startNy + dy / (baseH * scale), 0.005, 0.97);
          note.x = nextX;
          note.y = nextY;
          el.style.left = `${nextX * baseW}px`;
          el.style.top = `${nextY * baseH}px`;
          el.style.maxWidth = `${Math.max(baseW * 0.15, Math.min(baseW * 0.58, baseW - nextX * baseW - 10))}px`;
        };
        const onUp = (upEvent) => {
          upEvent.preventDefault();
          upEvent.stopPropagation();
          el.removeEventListener('pointermove', onMove);
          el.removeEventListener('pointerup', onUp);
          el.removeEventListener('pointercancel', onUp);
          noteDrag = null;
          el.classList.remove('dragging');
          if (dragging) {
            markDirty();
            renderNotes();
          } else {
            openNoteEditor(note, false);
          }
        };
        el.addEventListener('pointermove', onMove);
        el.addEventListener('pointerup', onUp);
        el.addEventListener('pointercancel', onUp);
      });
      refs.notes.appendChild(el);
    }
  }

  function sizeKeyForValue(value) {
    const number = Number(value);
    return Object.entries(PDF_TEXT_SIZES).find(([, size]) => Math.abs(size - number) < 0.0005)?.[0] || 'medium';
  }

  function openNoteEditor(note = null, isNew = false, anchor = null) {
    const editing = Boolean(note && !isNew);
    let chosenSize = Number(editing ? note.size : PDF_TEXT_SIZES[textSizeId]) || PDF_TEXT_SIZES.medium;
    const selectedKey = sizeKeyForValue(chosenSize);
    const sizeButtons = [
      ['small', t('pdf.sizeSmall')],
      ['medium', t('pdf.sizeMedium')],
      ['large', t('pdf.sizeLarge')]
    ].map(([key, label]) => `<button class=\"pdf-size-chip ${key === selectedKey ? 'active' : ''}\" type=\"button\" data-note-size=\"${key}\">${escapeHtml(label)}</button>`).join('');
    const body = `
      <div class=\"pdf-note-editor\">
        <label class=\"field-label\" for=\"pdfNoteText\">${escapeHtml(t('pdf.text'))}</label>
        <textarea id=\"pdfNoteText\" class=\"field-input pdf-note-input\" rows=\"4\" maxlength=\"2400\" dir=\"auto\" placeholder=\"${escapeAttr(t('pdf.notePlaceholder'))}\"></textarea>
        <div class=\"field-label\">${escapeHtml(t('pdf.textSize'))}</div>
        <div class=\"pdf-size-chips\">${sizeButtons}</div>
        <p class=\"modal-note\">${escapeHtml(t('pdf.noteMoveHint'))}</p>
      </div>`;
    const actions = [];
    if (editing) {
      actions.push({
        label: t('common.delete'),
        kind: 'danger',
        icon: 'i-trash',
        onClick: async () => {
          const confirmed = await confirmDialog({
            title: t('pdf.noteDelete'),
            message: t('pdf.clearConfirm'),
            confirmLabel: t('common.delete'),
            danger: true
          });
          if (!confirmed) return false;
          pushUndo();
          const data = getPageData(pageNumber, true);
          data.notes = data.notes.filter((n) => n.id !== note.id);
          renderNotes();
          markDirty();
          return true;
        }
      });
    }
    actions.push({ label: t('common.cancel'), kind: 'secondary', onClick: () => {} });
    actions.push({
      label: t('pdf.noteSave'),
      kind: 'primary',
      icon: 'i-check',
      onClick: () => {
        const textarea = modal.body.querySelector('.pdf-note-input');
        const text = textarea.value.trim();
        if (!text) {
          textarea.classList.add('invalid');
          textarea.focus();
          return false;
        }
        pushUndo();
        if (editing) {
          note.text = text;
          note.size = chosenSize;
        } else {
          const x = clamp(Number(anchor?.x) || 0.05, 0.005, 0.9);
          const y = clamp(Number(anchor?.y) || 0.05, 0.005, 0.94);
          getPageData(pageNumber, true).notes.push({
            id: makeId('note'),
            x,
            y,
            text,
            size: chosenSize,
            color: inkColor
          });
        }
        renderNotes();
        markDirty();
        return true;
      }
    });
    const modal = openModal({
      title: editing ? t('pdf.noteEdit') : t('pdf.noteAdd'),
      subtitle: t('pdf.noteMoveHint'),
      body,
      actions,
      size: 'medium',
      className: 'pdf-note-modal'
    });
    const textarea = modal.body.querySelector('.pdf-note-input');
    textarea.value = editing ? note.text : '';
    textarea.addEventListener('input', () => textarea.classList.remove('invalid'));
    modal.body.querySelectorAll('[data-note-size]').forEach((button) => {
      button.addEventListener('click', () => {
        chosenSize = PDF_TEXT_SIZES[button.dataset.noteSize] || PDF_TEXT_SIZES.medium;
        modal.body.querySelectorAll('[data-note-size]').forEach((el) => el.classList.toggle('active', el === button));
      });
    });
    requestAnimationFrame(() => setTimeout(() => textarea.focus(), 80));
    return modal;
  }

  function openColorPicker() {
    const grid = PDF_COLORS.map((color) => `
      <button class=\"pdf-color-option ${color.hex === inkColor ? 'active' : ''}\" type=\"button\" data-color=\"${escapeAttr(color.hex)}\" title=\"${escapeAttr(t(color.labelKey))}\">
        <span class=\"pdf-color-circle\" style=\"--color:${escapeAttr(color.hex)}\"></span>
        <span>${escapeHtml(t(color.labelKey))}</span>
      </button>`).join('');
    const modal = openModal({
      title: t('pdf.inkColor'),
      body: `<div class=\"pdf-color-grid\">${grid}</div><p class=\"modal-note\">${escapeHtml(t('pdf.strokeSizeHint'))}</p>`,
      size: 'small',
      actions: [{ label: t('common.close'), kind: 'secondary' }]
    });
    modal.body.querySelectorAll('[data-color]').forEach((button) => {
      button.addEventListener('click', () => {
        inkColor = button.dataset.color;
        saveSettings({ pdfInkColor: inkColor });
        refs.colorSwatch.style.background = inkColor;
        modal.body.querySelectorAll('[data-color]').forEach((el) => el.classList.toggle('active', el === button));
        modal.close('color');
      });
    });
  }

  function openSizePicker() {
    let chosenText = textSizeId;
    let chosenStroke = strokeSizeId;
    const textChips = [
      ['small', t('pdf.sizeSmall')],
      ['medium', t('pdf.sizeMedium')],
      ['large', t('pdf.sizeLarge')]
    ].map(([key, label]) => `<button class=\"pdf-size-chip ${key === chosenText ? 'active' : ''}\" type=\"button\" data-choice=\"text\" data-value=\"${key}\">${escapeHtml(label)}</button>`).join('');
    const strokeChips = [
      ['thin', t('pdf.strokeThin')],
      ['medium', t('pdf.strokeMedium')],
      ['thick', t('pdf.strokeThick')]
    ].map(([key, label]) => `<button class=\"pdf-size-chip ${key === chosenStroke ? 'active' : ''}\" type=\"button\" data-choice=\"stroke\" data-value=\"${key}\">${escapeHtml(label)}</button>`).join('');
    const modal = openModal({
      title: t('pdf.styleTitle'),
      body: `
        <div class=\"pdf-size-section\">
          <div class=\"field-label\">${escapeHtml(t('pdf.textSize'))}</div>
          <div class=\"pdf-size-chips\">${textChips}</div>
          <p class=\"field-hint\">${escapeHtml(t('pdf.textSizeHint'))}</p>
        </div>
        <div class=\"pdf-size-section\">
          <div class=\"field-label\">${escapeHtml(t('pdf.strokeSize'))}</div>
          <div class=\"pdf-size-chips\">${strokeChips}</div>
          <p class=\"field-hint\">${escapeHtml(t('pdf.strokeSizeHint'))}</p>
        </div>`,
      size: 'small',
      actions: [{ label: t('common.close'), kind: 'secondary' }]
    });
    modal.body.querySelectorAll('[data-choice]').forEach((button) => {
      button.addEventListener('click', () => {
        const group = button.dataset.choice;
        const value = button.dataset.value;
        if (group === 'text') chosenText = value;
        else chosenStroke = value;
        modal.body.querySelectorAll(`[data-choice=\"${group}\"]`).forEach((el) => el.classList.toggle('active', el === button));
        saveSettings({ pdfTextSize: chosenText, pdfStrokeWidth: chosenStroke });
        textSizeId = chosenText;
        strokeSizeId = chosenStroke;
      });
    });
  }

  function wrapNoteLines(ctx, text, maxWidth) {
    const lines = [];
    const paragraphs = String(text || '').split('\n');
    for (const paragraph of paragraphs) {
      if (!paragraph.trim()) { lines.push(''); continue; }
      let line = '';
      const words = paragraph.split(/\s+/);
      for (const word of words) {
        const candidate = line ? `${line} ${word}` : word;
        if (line && ctx.measureText(candidate).width > maxWidth) {
          lines.push(line);
          line = word;
        } else {
          line = candidate;
        }
        while (line.length > 1 && ctx.measureText(line).width > maxWidth) {
          let cut = line.length - 1;
          while (cut > 1 && ctx.measureText(line.slice(0, cut)).width > maxWidth) cut -= 1;
          lines.push(line.slice(0, cut));
          line = line.slice(cut);
        }
      }
      if (line) lines.push(line);
    }
    return lines;
  }

  function drawNotesOnCanvas(ctx, width, height) {
    const data = getPageData(pageNumber, false);
    const noteStyle = getComputedStyle(refs.notes);
    const fontFamily = noteStyle.fontFamily || 'sans-serif';
    for (const note of data.notes) {
      const text = String(note.text || '');
      if (!text.trim()) continue;
      const x = clamp(Number(note.x) || 0.05, 0.005, 0.97) * width;
      const y = clamp(Number(note.y) || 0.05, 0.005, 0.97) * height;
      const fontSize = clamp(Number(note.size) || PDF_TEXT_SIZES.medium, 0.012, 0.14) * width;
      const maxWidth = Math.max(width * 0.15, Math.min(width * 0.58, width - x - 10));
      const isRtl = /[\u0600-\u06FF]/.test(text);
      ctx.save();
      ctx.font = `600 ${fontSize}px ${fontFamily}`;
      ctx.textBaseline = 'top';
      ctx.direction = isRtl ? 'rtl' : 'ltr';
      ctx.textAlign = isRtl ? 'right' : 'left';
      ctx.fillStyle = note.color || inkColor;
      ctx.shadowColor = 'rgba(0, 0, 0, 0.75)';
      ctx.shadowBlur = 4;
      ctx.shadowOffsetY = 1;
      const lines = wrapNoteLines(ctx, text, maxWidth);
      const lineHeight = fontSize * 1.35;
      const startX = isRtl ? x + maxWidth : x;
      lines.forEach((line, index) => {
        ctx.fillText(line, startX, y + index * lineHeight);
      });
      ctx.restore();
    }
  }

  function exportPage() {
    if (!baseW || !baseH) return;
    showToast(t('pdf.exporting'), 'info', 1200);
    try {
      const canvas = document.createElement('canvas');
      canvas.width = baseW;
      canvas.height = baseH;
      const ctx = canvas.getContext('2d');
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, baseW, baseH);
      ctx.drawImage(refs.pdfCanvas, 0, 0, baseW, baseH);
      ctx.drawImage(refs.annotCanvas, 0, 0, baseW, baseH);
      drawNotesOnCanvas(ctx, baseW, baseH);
      const base = sanitizeFileName(itemName.replace(/\.pdf$/i, '') || 'document');
      canvas.toBlob((blob) => {
        if (!blob) {
          showToast(t('pdf.exportFailed'), 'error');
          return;
        }
        downloadBlob(blob, `${base}-page-${pageNumber}.png`);
        showToast(t('common.done'), 'success');
      }, 'image/png');
    } catch {
      showToast(t('pdf.exportFailed'), 'error');
    }
  }

  function downloadPdf() {
    if (!pdfBlob) {
      showToast(t('pdf.exportFailed'), 'error');
      return;
    }
    downloadBlob(pdfBlob, sanitizeFileName(itemName || 'document.pdf'));
    showToast(t('pdf.downloadStarted'), 'success');
  }

  async function sharePdf() {
    try {
      const file = item.file instanceof File
        ? item.file
        : new File([pdfBlob], sanitizeFileName(itemName || 'document.pdf'), { type: 'application/pdf' });
      if (navigator.canShare && navigator.canShare({ files: [file] })) {
        const shared = await shareFile(file, itemName || t('pdf.title'));
        if (shared) showToast(t('toasts.shared'), 'success');
        return;
      }
    } catch {
      /* fall through to download */
    }
    downloadPdf();
  }

  async function copyPdfLink() {
    const url = item.downloadUrl || item.htmlUrl || item.objectUrl || '';
    if (!url) return;
    try {
      if (navigator.clipboard && window.isSecureContext) await navigator.clipboard.writeText(url);
      else {
        const area = document.createElement('textarea');
        area.value = url;
        document.body.appendChild(area);
        area.select();
        document.execCommand('copy');
        area.remove();
      }
      showToast(t('toasts.copied'), 'success');
    } catch {
      showToast(t('file.copiedLink'), 'info');
    }
  }

  function openMoreMenu() {
    const actions = [];
    if (typeof options.onAnalyze === 'function') {
      actions.push({
        label: t('pdf.openAnalysis'),
        description: t('pdf.analyzeHint'),
        icon: 'i-sparkles',
        onClick: () => options.onAnalyze(item, api)
      });
    }
    actions.push(
      { label: t('pdf.downloadPdf'), icon: 'i-download', onClick: downloadPdf },
      { label: t('pdf.sharePdf'), icon: 'i-share', onClick: sharePdf },
      { label: t('pdf.exportPage'), icon: 'i-file-image', onClick: exportPage }
    );
    if (item.source !== 'local' && (item.downloadUrl || item.htmlUrl)) {
      actions.push({ label: t('file.copyLink'), icon: 'i-copy', onClick: copyPdfLink });
      actions.push({
        label: t('file.openNew'),
        icon: 'i-external',
        onClick: () => openExternal(item.downloadUrl || item.htmlUrl)
      });
    }
    openActionSheet({
      title: itemName,
      subtitle: `${t('pdf.title')} · ${formatBytes(item.size || pdfBytes?.byteLength || 0)}`,
      iconName: 'i-file-text',
      actions
    });
  }

  function updateEraserCursor(event) {
    if (currentTool !== 'erase' || closed) {
      refs.eraserCursor.classList.add('hidden');
      return;
    }
    const rect = refs.viewport.getBoundingClientRect();
    const size = clamp(baseW * 0.032 * scale, 18, 72);
    refs.eraserCursor.style.width = `${size}px`;
    refs.eraserCursor.style.height = `${size}px`;
    refs.eraserCursor.style.left = `${event.clientX - rect.left}px`;
    refs.eraserCursor.style.top = `${event.clientY - rect.top}px`;
    refs.eraserCursor.classList.remove('hidden');
  }

  function startStroke(point) {
    const data = getPageData(pageNumber, true);
    pushUndo();
    const stroke = {
      id: makeId('stroke'),
      color: inkColor,
      width: PDF_STROKE_WIDTHS[strokeSizeId] || PDF_STROKE_WIDTHS.medium,
      points: [[clamp(point.nx, 0, 1), clamp(point.ny, 0, 1)]]
    };
    data.strokes.push(stroke);
    currentStroke = stroke;
    renderAnnotations();
  }

  function cancelActiveStroke() {
    if (!currentStroke) return;
    const key = String(pageNumber);
    const data = getPageData(pageNumber, true);
    data.strokes = data.strokes.filter((stroke) => stroke.id !== currentStroke.id);
    if (undoStacks[key]?.length) undoStacks[key].pop();
    currentStroke = null;
    renderAnnotations();
  }

  function cancelEraseChanges() {
    if (gesture?.type !== 'erase') return;
    if (!eraseChanged) {
      const key = String(pageNumber);
      if (undoStacks[key]?.length) undoStacks[key].pop();
      return;
    }
    const key = String(pageNumber);
    if (undoStacks[key]?.length) {
      annotations.pages[key] = undoStacks[key].pop();
      eraseChanged = false;
      renderAnnotations();
    }
  }

  function finishGesture() {
    if (gesture?.type === 'draw') {
      if (currentStroke) {
        currentStroke = null;
        renderAnnotations();
        markDirty();
      }
    } else if (gesture?.type === 'erase') {
      if (eraseChanged) markDirty();
      else {
        const stack = undoStacks[String(pageNumber)];
        if (stack?.length) stack.pop();
      }
    }
    pointers.clear();
    gesture = null;
    currentStroke = null;
    eraseChanged = false;
    noteDrag = null;
    suppressUntilAllUp = false;
    refs.eraserCursor.classList.add('hidden');
  }

  function beginPinch() {
    const points = [...pointers.values()];
    if (points.length < 2) return;
    const [a, b] = points;
    gesture = {
      type: 'pinch',
      startDist: Math.max(1, Math.hypot(a.x - b.x, a.y - b.y)),
      startScale: scale,
      startOffsetX: offsetX,
      startOffsetY: offsetY,
      startMidX: (a.x + b.x) / 2,
      startMidY: (a.y + b.y) / 2
    };
    suppressUntilAllUp = true;
  }

  function onPointerDown(event) {
    if (closed) return;
    if (event.pointerType === 'mouse' && event.button !== 0 && event.button !== 1) return;
    if (event.target.closest('.pdf-hint-dismiss, .pdf-error, .pdf-initial, .pdf-page-loading')) return;
    if (noteDrag) return;
    refs.viewport.focus({ preventScroll: true });
    markHintSeen();
    pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
    try { refs.viewport.setPointerCapture(event.pointerId); } catch { /* ignore */ }
    if (pointers.size === 1) {
      if (suppressUntilAllUp) {
        gesture = { type: 'ignore' };
        event.preventDefault();
        return;
      }
      const point = pagePoint(event.clientX, event.clientY);
      const forcePan = spaceDown || event.button === 1;
      if (forcePan || currentTool === 'view') {
        gesture = {
          type: 'pan',
          startX: event.clientX,
          startY: event.clientY,
          startOffsetX: offsetX,
          startOffsetY: offsetY,
          moved: false
        };
      } else if (currentTool === 'text') {
        gesture = {
          type: 'tap',
          startX: event.clientX,
          startY: event.clientY,
          startOffsetX: offsetX,
          startOffsetY: offsetY,
          moved: false
        };
      } else if (currentTool === 'draw') {
        if (point.inside) {
          startStroke(point);
          gesture = { type: 'draw' };
        } else {
          gesture = {
            type: 'pan',
            startX: event.clientX,
            startY: event.clientY,
            startOffsetX: offsetX,
            startOffsetY: offsetY,
            moved: false
          };
        }
      } else if (currentTool === 'erase') {
        if (point.inside) {
          pushUndo();
          eraseChanged = false;
          gesture = { type: 'erase' };
          eraseAt(point.x, point.y);
          updateEraserCursor(event);
        } else {
          gesture = {
            type: 'pan',
            startX: event.clientX,
            startY: event.clientY,
            startOffsetX: offsetX,
            startOffsetY: offsetY,
            moved: false
          };
        }
      }
    } else if (pointers.size === 2) {
      if (gesture?.type === 'draw') cancelActiveStroke();
      if (gesture?.type === 'erase') cancelEraseChanges();
      beginPinch();
    }
    event.preventDefault();
  }

  function onPointerMove(event) {
    if (closed || noteDrag) return;
    if (pointers.has(event.pointerId)) pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
    if (suppressUntilAllUp && gesture?.type !== 'pinch') return;
    if (!gesture) {
      updateEraserCursor(event);
      return;
    }
    if (pointers.size >= 2 && gesture.type !== 'pinch') {
      if (gesture.type === 'draw') cancelActiveStroke();
      if (gesture.type === 'erase') cancelEraseChanges();
      beginPinch();
    }
    if (gesture.type === 'pinch') {
      if (pointers.size < 2) return;
      const [a, b] = [...pointers.values()];
      const dist = Math.max(1, Math.hypot(a.x - b.x, a.y - b.y));
      const midX = (a.x + b.x) / 2;
      const midY = (a.y + b.y) / 2;
      const rect = refs.viewport.getBoundingClientRect();
      const basePointX = (gesture.startMidX - rect.left - gesture.startOffsetX) / gesture.startScale;
      const basePointY = (gesture.startMidY - rect.top - gesture.startOffsetY) / gesture.startScale;
      scale = clamp(gesture.startScale * (dist / gesture.startDist), minScale, maxScale);
      offsetX = midX - rect.left - basePointX * scale;
      offsetY = midY - rect.top - basePointY * scale;
      clampOffsets(false);
      applyTransform(false);
      event.preventDefault();
      return;
    }
    if (gesture.type === 'pan') {
      const dx = event.clientX - gesture.startX;
      const dy = event.clientY - gesture.startY;
      if (Math.hypot(dx, dy) > 3) gesture.moved = true;
      offsetX = gesture.startOffsetX + dx;
      offsetY = gesture.startOffsetY + dy;
      clampOffsets(false);
      applyTransform(false);
      event.preventDefault();
      return;
    }
    if (gesture.type === 'tap') {
      const dx = event.clientX - gesture.startX;
      const dy = event.clientY - gesture.startY;
      if (Math.hypot(dx, dy) > 6) {
        gesture.type = 'pan';
        gesture.moved = true;
        offsetX = gesture.startOffsetX + dx;
        offsetY = gesture.startOffsetY + dy;
        clampOffsets(false);
        applyTransform(false);
      }
      event.preventDefault();
      return;
    }
    if (gesture.type === 'draw' && currentStroke) {
      const point = pagePoint(event.clientX, event.clientY);
      if (!point.inside) return;
      const nx = clamp(point.nx, 0, 1);
      const ny = clamp(point.ny, 0, 1);
      const last = currentStroke.points[currentStroke.points.length - 1];
      const distance = Math.hypot((nx - last[0]) * baseW, (ny - last[1]) * baseH);
      if (distance >= 1.4) {
        currentStroke.points.push([nx, ny]);
        drawLiveSegment(currentStroke, last, [nx, ny]);
      }
      event.preventDefault();
      return;
    }
    if (gesture.type === 'erase') {
      const point = pagePoint(event.clientX, event.clientY);
      if (point.inside) eraseAt(point.x, point.y);
      updateEraserCursor(event);
      event.preventDefault();
    }
  }

  function onPointerEnd(event) {
    if (closed || noteDrag) return;
    if (!pointers.has(event.pointerId) && gesture?.type !== 'pinch') return;
    pointers.delete(event.pointerId);
    if (gesture?.type === 'pinch') {
      if (pointers.size < 2) {
        gesture = null;
        if (!pointers.size) suppressUntilAllUp = false;
      }
      return;
    }
    if (gesture?.type === 'draw') {
      currentStroke = null;
      renderAnnotations();
      markDirty();
      gesture = null;
    } else if (gesture?.type === 'erase') {
      if (eraseChanged) markDirty();
      else {
        const stack = undoStacks[String(pageNumber)];
        if (stack?.length) stack.pop();
      }
      eraseChanged = false;
      gesture = null;
    } else if (gesture?.type === 'tap') {
      const point = pagePoint(event.clientX, event.clientY);
      const dx = event.clientX - gesture.startX;
      const dy = event.clientY - gesture.startY;
      if (!gesture.moved && Math.hypot(dx, dy) <= 6 && point.inside) {
        openNoteEditor(null, true, { x: clamp(point.nx, 0.005, 0.9), y: clamp(point.ny, 0.005, 0.94) });
      }
      gesture = null;
    } else {
      gesture = null;
    }
    if (!pointers.size) {
      suppressUntilAllUp = false;
      if (currentTool !== 'erase') refs.eraserCursor.classList.add('hidden');
    }
  }

  function onPointerLeave() {
    if (!gesture) refs.eraserCursor.classList.add('hidden');
  }

  function onWheel(event) {
    if (closed) return;
    event.preventDefault();
    const rect = refs.viewport.getBoundingClientRect();
    if (event.ctrlKey || event.metaKey) {
      const factor = event.deltaY < 0 ? 1.12 : 0.89;
      zoomBy(factor, event.clientX, event.clientY);
      return;
    }
    const unit = event.deltaMode === 1 ? 18 : event.deltaMode === 2 ? rect.height : 1;
    offsetX -= (event.deltaX || 0) * unit;
    offsetY -= (event.deltaY || 0) * unit;
    clampOffsets(false);
    applyTransform(false);
  }

  function onDoubleClick(event) {
    if (closed || currentTool !== 'view' || event.button !== 0) return;
    event.preventDefault();
    if (scale > fitScale * 1.08) {
      fitPage(false);
    } else {
      zoomBy(2.15, event.clientX, event.clientY);
    }
  }

  function onKeyDown(event) {
    if (closed) return;
    if (document.querySelector('.modal-backdrop')) return;
    const tag = String(event.target?.tagName || '').toLowerCase();
    const editing = ['input', 'textarea', 'select'].includes(tag) || event.target?.isContentEditable;
    if (editing) return;
    if (event.code === 'Space') {
      spaceDown = true;
      refs.viewport.classList.add('space-pan');
      event.preventDefault();
      return;
    }
    if (event.key === 'Escape') {
      event.preventDefault();
      close();
      return;
    }
    if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
      event.preventDefault();
      const delta = event.key === 'ArrowLeft' ? -1 : 1;
      goToPage(pageNumber + delta);
      return;
    }
    if (event.key === 'ArrowUp' || event.key === 'ArrowDown') {
      event.preventDefault();
      offsetY += event.key === 'ArrowUp' ? 70 : -70;
      clampOffsets(false);
      applyTransform(false);
      return;
    }
    if (event.key === '+' || event.key === '=') { event.preventDefault(); zoomBy(1.2); return; }
    if (event.key === '-' || event.key === '_') { event.preventDefault(); zoomBy(0.83); return; }
    if (event.key === '0') { event.preventDefault(); fitPage(false); return; }
    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'z') {
      event.preventDefault();
      undo();
      return;
    }
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    const key = event.key.toLowerCase();
    if (key === 'v') setTool('view');
    if (key === 'd') setTool('draw');
    if (key === 't') setTool('text');
    if (key === 'e') setTool('erase');
  }

  function onKeyUp(event) {
    if (event.code === 'Space') {
      spaceDown = false;
      refs.viewport.classList.remove('space-pan');
    }
  }

  function onResize() {
    if (closed || !baseW) return;
    clampOffsets(false);
    applyTransform(false);
  }

  function handleVisibility() {
    if (document.hidden) flushSave();
  }

  function close(immediate = false) {
    if (closed) return;
    finishGesture();
    flushSave();
    closed = true;
    document.removeEventListener('keydown', onKeyDown);
    document.removeEventListener('keyup', onKeyUp);
    document.removeEventListener('visibilitychange', handleVisibility);
    window.removeEventListener('resize', onResize);
    window.removeEventListener('beforeunload', flushSave);
    try { api._resizeObserver?.disconnect(); } catch { /* ignore */ }
    if (renderTask) {
      try { renderTask.cancel(); } catch { /* ignore */ }
      renderTask = null;
    }
    if (pdfTask) {
      try { pdfTask.destroy(); } catch { /* ignore */ }
      pdfTask = null;
    }
    if (pdfDoc) {
      try { pdfDoc.destroy(); } catch { /* ignore */ }
      pdfDoc = null;
    }
    if (activeViewer === api) activeViewer = null;
    const cleanup = () => {
      root.remove();
      if (!document.querySelector('.pdf-screen')) document.body.classList.remove('pdf-open');
    };
    if (immediate) cleanup();
    else {
      root.classList.add('pdf-screen-out');
      setTimeout(cleanup, 180);
    }
  }

  document.addEventListener('visibilitychange', handleVisibility);
  window.addEventListener('beforeunload', flushSave);
  start().catch(showLoadError);
  return api;
}
