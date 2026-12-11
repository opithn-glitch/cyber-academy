/* فتح الملفات ومعاينتها وتحميلها ومشاركتها. */
import { t } from './i18n.js';
import { fetchFileBlob, fileRawUrl } from './github.js';
import {
  fileKind, kindInfo, isPreviewable, labelForKind, formatBytes, icon, escapeHtml,
  escapeAttr, showToast, downloadBlob, shareFile, sanitizeFileName, sha256Hex,
  fileExtension, mimeForFile, readFileAsArrayBuffer
} from './utils.js';
import {
  openModal, openActionSheet, openTextPreview, openImageViewer, busyOverlay
} from './ui.js';
import {
  readTextPreview, extractTextFromItem, localItemFromFile
} from './file-tools.js';
import { openPdfViewer } from './pdf-viewer.js';
import { openAnalysisForItem } from './analysis.js';

let pendingPicker = null;
let pickerBound = false;

function bindPicker() {
  if (pickerBound) return;
  pickerBound = true;
  const input = document.getElementById('globalFilePicker');
  if (!input) return;
  input.addEventListener('change', () => {
    const file = input.files && input.files[0] ? input.files[0] : null;
    const resolve = pendingPicker;
    pendingPicker = null;
    input.value = '';
    if (resolve) resolve(file);
  });
  input.addEventListener('cancel', () => {
    const resolve = pendingPicker;
    pendingPicker = null;
    if (resolve) resolve(null);
  });
}

export function pickLocalFile({ accept = '' } = {}) {
  bindPicker();
  return new Promise((resolve) => {
    const input = document.getElementById('globalFilePicker');
    if (!input) {
      resolve(null);
      return;
    }
    if (pendingPicker) pendingPicker(null);
    pendingPicker = resolve;
    input.value = '';
    input.accept = accept || '.pdf,image/*,text/*,.doc,.docx,.ppt,.pptx,.xls,.xlsx,.zip,.apk';
    input.click();
  });
}

export async function handleLocalFile(file, { announce = true } = {}) {
  if (!file) return null;
  if (file.size > 160 * 1024 * 1024) {
    showToast(t('toasts.fileTooLarge'), 'error');
    return null;
  }
  let item;
  try {
    item = await localItemFromFile(file);
  } catch {
    showToast(t('toasts.invalidFile'), 'error');
    return null;
  }
  if (announce) showToast(t('toasts.fileOpened'), 'success');
  await openItem(item);
  return item;
}

export async function openLocalFilePicker(options = {}) {
  const file = await pickLocalFile(options);
  if (file) return handleLocalFile(file);
  return null;
}

function itemUrl(item) {
  if (!item) return '';
  if (item.source === 'local') return item.objectUrl || '';
  return fileRawUrl(item);
}

export async function openItem(item, options = {}) {
  if (!item) return;
  const kind = fileKind(item.name || item.path || '');
  if (kind === 'pdf') {
    return openPdfViewer({
      item,
      onAnalyze: (pdfItem, viewerApi) => openAnalysisForItem(pdfItem, {
        onOpenChats: () => {
          try { viewerApi.close(true); } catch { /* ignore */ }
        }
      })
    });
  }
  if (kind === 'image') {
    const url = itemUrl(item);
    if (!url) {
      showToast(t('file.notPreviewable'), 'info');
      return;
    }
    return openImageViewer([{ url, name: item.name }], 0);
  }
  if (kind === 'video' || kind === 'audio') {
    return openMediaModal(item, kind);
  }
  if (kind === 'text' || kind === 'code') {
    const loader = busyOverlay(t('analysis.reading'), item.name, { compact: true });
    try {
      const text = await readTextPreview(item);
      loader.close();
      return openTextPreview({
        name: item.name,
        text,
        rawUrl: itemUrl(item),
        downloadName: item.name
      });
    } catch (error) {
      loader.close();
      showToast(t('file.notPreviewable'), 'error');
      return openFileInfo(item);
    }
  }
  if (kind === 'docx' || kind === 'pptx' || kind === 'xlsx') {
    const loader = busyOverlay(t('analysis.extracting'), item.name, { compact: true });
    try {
      const result = await extractTextFromItem(item);
      loader.close();
      if (!result.text) throw new Error('empty');
      return openTextPreview({
        name: item.name,
        text: result.text,
        rawUrl: itemUrl(item),
        downloadName: item.name
      });
    } catch {
      loader.close();
      showToast(t('file.previewUnavailable'), 'info');
      return openFileInfo(item);
    }
  }
  if (kind === 'apk' || kind === 'exe') {
    return openFileInfo(item);
  }
  if (kind === 'archive') {
    return openFileInfo(item);
  }
  return openFileInfo(item);
}

function isAnalyzable(kind) {
  return ['pdf', 'image', 'text', 'code', 'docx', 'pptx', 'xlsx'].includes(kind);
}

export function openFileActions(item) {
  if (!item) return;
  const kind = fileKind(item.name || item.path || '');
  const info = kindInfo(kind);
  const actions = [];
  if (isPreviewable(kind) || ['docx', 'pptx', 'xlsx'].includes(kind)) {
    actions.push({
      label: t('file.preview'),
      icon: 'i-eye',
      onClick: () => openItem(item)
    });
  }
  if (isAnalyzable(kind)) {
    actions.push({
      label: t('file.analyze'),
      description: t('pdf.analyzeHint'),
      icon: 'i-sparkles',
      onClick: () => openAnalysisForItem(item)
    });
  }
  actions.push({
    label: t('file.download'),
    icon: 'i-download',
    onClick: () => downloadItem(item)
  });
  actions.push({
    label: t('file.share'),
    icon: 'i-share',
    onClick: () => shareItem(item)
  });
  actions.push({
    label: t('file.info'),
    icon: 'i-info',
    onClick: () => openFileInfo(item)
  });
  if (item.source !== 'local') {
    actions.push({
      label: t('file.openNew'),
      icon: 'i-external',
      onClick: () => {
        const url = item.htmlUrl || item.downloadUrl || fileRawUrl(item);
        if (url) window.open(url, '_blank', 'noopener,noreferrer');
      }
    });
  }
  openActionSheet({
    title: item.name,
    subtitle: `${labelForKind(kind)}${item.size ? ` · ${formatBytes(item.size)}` : ''}`,
    iconName: info.icon,
    actions
  });
}

async function itemFile(item) {
  if (item?.file instanceof File) return item.file;
  const blob = await fetchFileBlob(item);
  return new File([blob], sanitizeFileName(item.name || 'file'), { type: mimeForFile(item.name || '') });
}

export async function downloadItem(item) {
  if (!item) return;
  showToast(t('file.downloading'), 'info', 1500);
  try {
    if (item.file instanceof File) {
      downloadBlob(item.file, sanitizeFileName(item.name || item.file.name || 'download'));
      showToast(t('file.downloadComplete'), 'success');
      return;
    }
    const blob = await fetchFileBlob(item);
    downloadBlob(blob, sanitizeFileName(item.name || 'download'));
    showToast(t('file.downloadComplete'), 'success');
  } catch {
    const url = item.downloadUrl || item.htmlUrl || fileRawUrl(item);
    if (url) window.open(url, '_blank', 'noopener,noreferrer');
    else showToast(t('file.downloadFailed'), 'error');
  }
}

export async function shareItem(item) {
  if (!item) return;
  try {
    const file = await itemFile(item);
    if (navigator.canShare && navigator.canShare({ files: [file] })) {
      const result = await shareFile(file, item.name || t('common.share'));
      if (result) {
        showToast(t('toasts.shared'), 'success');
        return;
      }
      return;
    }
    downloadBlob(file, sanitizeFileName(item.name || file.name || 'download'));
    showToast(t('file.shareUnsupported'), 'info');
  } catch {
    showToast(t('toasts.shareFailed'), 'error');
  }
}

export function openFileInfo(item) {
  if (!item) return;
  const kind = fileKind(item.name || item.path || '');
  const info = kindInfo(kind);
  const isRisky = kind === 'apk' || kind === 'exe' || kind === 'archive';
  const warning = kind === 'apk' ? t('file.apkWarning') : kind === 'exe' ? t('file.exeWarning') : '';
  const source = item.source === 'local' ? t('file.local') : t('file.github');
  const hashId = `hash-${Math.random().toString(36).slice(2, 8)}`;
  const body = `
    <div class="file-info-hero">
      <span class="file-info-icon tone-${info.tone}">${icon(info.icon)}</span>
      <div>
        <h3>${escapeHtml(item.name || t('file.unknown'))}</h3>
        <p>${escapeHtml(labelForKind(kind))} ${item.size ? `· ${escapeHtml(formatBytes(item.size))}` : ''}</p>
      </div>
    </div>
    ${warning ? `<div class="inline-alert danger">${icon('i-alert')}<div><strong>${escapeHtml(t('file.securityWarning'))}</strong><p>${escapeHtml(warning)}</p></div></div>` : ''}
    <div class="info-grid">
      <div class="info-cell"><span>${escapeHtml(t('file.type'))}</span><strong>${escapeHtml(labelForKind(kind))}</strong></div>
      <div class="info-cell"><span>${escapeHtml(t('file.size'))}</span><strong>${escapeHtml(formatBytes(item.size || 0) || t('common.unknown'))}</strong></div>
      <div class="info-cell wide"><span>${escapeHtml(t('file.path'))}</span><strong dir="ltr">${escapeHtml(item.path || item.name || '')}</strong></div>
      <div class="info-cell"><span>${escapeHtml(t('file.source'))}</span><strong>${escapeHtml(source)}</strong></div>
    </div>
    <div class="hash-panel">
      <div class="hash-head">
        <div><strong>${escapeHtml(t('file.hash'))}</strong><p>${escapeHtml(t('file.securityNotice'))}</p></div>
        <button class="btn btn-secondary btn-sm verify-hash" type="button" data-target="${escapeAttr(hashId)}">${icon('i-key')}<span>${escapeHtml(t('file.verifyHash'))}</span></button>
      </div>
      <code class="hash-value" id="${escapeAttr(hashId)}">—</code>
    </div>
    ${isRisky ? `<div class="inline-alert warning">${icon('i-shield')}<p>${escapeHtml(t('file.securityNotice'))}</p></div>` : ''}`;
  const modal = openModal({
    title: t('file.info'),
    subtitle: item.name || '',
    body,
    size: 'medium',
    actions: [
      { label: t('common.close'), kind: 'secondary' },
      {
        label: t('file.download'),
        kind: 'primary',
        icon: 'i-download',
        onClick: () => downloadItem(item)
      }
    ]
  });
  const verify = modal.body.querySelector('.verify-hash');
  const hashEl = modal.body.querySelector('.hash-value');
  verify.addEventListener('click', async () => {
    verify.disabled = true;
    const original = verify.innerHTML;
    verify.innerHTML = `<span class="spinner"></span><span>${escapeHtml(t('file.verifying'))}</span>`;
    try {
      let buffer;
      if (item.file instanceof File) buffer = await readFileAsArrayBuffer(item.file);
      else if (item.buffer instanceof ArrayBuffer) buffer = item.buffer;
      else buffer = await (await fetchFileBlob(item)).arrayBuffer();
      hashEl.textContent = await sha256Hex(buffer);
      hashEl.classList.add('has-value');
    } catch {
      hashEl.textContent = t('file.hashFailed');
    } finally {
      verify.disabled = false;
      verify.innerHTML = original;
    }
  });
}

function openMediaModal(item, kind) {
  const source = itemUrl(item);
  const isVideo = kind === 'video';
  const body = `
    <div class="media-player ${isVideo ? 'is-video' : 'is-audio'}">
      ${isVideo
        ? `<video controls playsinline autoplay preload="metadata" src="${escapeAttr(source)}"></video>`
        : `<div class="audio-art">${icon('i-play')}</div><audio controls autoplay src="${escapeAttr(source)}"></audio>`}
    </div>
    <p class="modal-note">${escapeHtml(t('videos.localNote'))}</p>`;
  const modal = openModal({
    title: item.name || t('videos.videoPlayer'),
    subtitle: isVideo ? t('file.video') : t('file.audio'),
    body,
    size: 'video',
    actions: [
      { label: t('common.close'), kind: 'secondary' },
      { label: t('common.download'), kind: 'primary', icon: 'i-download', onClick: () => downloadItem(item) }
    ]
  });
  const media = modal.body.querySelector('video, audio');
  media?.addEventListener('error', () => {
    const error = document.createElement('p');
    error.className = 'media-error';
    error.textContent = t('videos.localVideoError');
    modal.body.appendChild(error);
  });
  modal.body.querySelector('video')?.play?.().catch(() => {});
}
