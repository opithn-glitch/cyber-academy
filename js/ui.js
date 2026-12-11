/* نوافذ التطبيق: الحوارات، قوائم الخيارات، معاينة الصور، وشاشات الانتظار. */
import { t } from './i18n.js';
import {
  $, icon, escapeHtml, escapeAttr, showToast, copyText, downloadBlob,
  openExternal, shareFile, sanitizeFileName, fetchTimeout, formatBytes
} from './utils.js';

const modalStack = [];
let restoreFocus = null;

function lockScroll() {
  document.body.classList.add('modal-open');
}

function unlockScrollIfNeeded() {
  if (!modalStack.length) {
    document.body.classList.remove('modal-open');
    if (restoreFocus && typeof restoreFocus.focus === 'function') {
      try { restoreFocus.focus({ preventScroll: true }); } catch { /* ignore */ }
    }
    restoreFocus = null;
  }
}

function trapFocus(event) {
  if (event.key !== 'Tab' || !modalStack.length) return;
  const active = modalStack[modalStack.length - 1];
  const root = active.root;
  const focusable = [...root.querySelectorAll('button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])')]
    .filter((el) => !el.disabled && el.getClientRects().length);
  if (!focusable.length) return;
  const first = focusable[0];
  const last = focusable[focusable.length - 1];
  if (event.shiftKey && document.activeElement === first) {
    event.preventDefault();
    last.focus();
  } else if (!event.shiftKey && document.activeElement === last) {
    event.preventDefault();
    first.focus();
  }
}

document.addEventListener('keydown', (event) => {
  if (event.key === 'Escape' && modalStack.length) {
    const top = modalStack[modalStack.length - 1];
    if (!top.persistent) {
      event.preventDefault();
      top.close('escape');
    }
  }
  trapFocus(event);
});

export function openModal(options = {}) {
  const {
    title = '',
    subtitle = '',
    body = '',
    actions = [],
    size = 'medium',
    className = '',
    persistent = false,
    onClose = null,
    bodyClass = ''
  } = options;

  if (!modalStack.length) restoreFocus = document.activeElement;
  const backdrop = document.createElement('div');
  backdrop.className = 'modal-backdrop';
  const titleId = `modal-title-${Math.random().toString(36).slice(2, 8)}`;
  backdrop.innerHTML = `
    <section class="modal modal-${size} ${className}" role="dialog" aria-modal="true" aria-labelledby="${titleId}" tabindex="-1">
      <header class="modal-head">
        <div class="modal-heading">
          <h2 id="${titleId}"></h2>
          ${subtitle ? '<p class="modal-subtitle"></p>' : ''}
        </div>
        <button class="icon-btn modal-close" type="button" aria-label="${escapeAttr(t('common.close'))}" title="${escapeAttr(t('common.close'))}">${icon('i-x')}</button>
      </header>
      <div class="modal-body ${bodyClass}"></div>
      <footer class="modal-actions"></footer>
    </section>`;
  const modal = backdrop.querySelector('.modal');
  const titleEl = backdrop.querySelector('h2');
  const subtitleEl = backdrop.querySelector('.modal-subtitle');
  const bodyEl = backdrop.querySelector('.modal-body');
  const actionsEl = backdrop.querySelector('.modal-actions');
  titleEl.textContent = title;
  if (subtitleEl) subtitleEl.textContent = subtitle;
  if (body instanceof Node) bodyEl.appendChild(body);
  else bodyEl.innerHTML = body;

  const handle = {
    root: backdrop,
    modal,
    body: bodyEl,
    footer: actionsEl,
    persistent,
    close(reason = 'close') {
      if (!backdrop.isConnected) return;
      const index = modalStack.findIndex((item) => item.root === backdrop);
      if (index >= 0) modalStack.splice(index, 1);
      backdrop.classList.add('modal-leave');
      setTimeout(() => {
        backdrop.remove();
        unlockScrollIfNeeded();
        if (typeof onClose === 'function') onClose(reason);
      }, 180);
    },
    setTitle(value) {
      titleEl.textContent = value;
    },
    setSubtitle(value) {
      if (subtitleEl) subtitleEl.textContent = value;
    },
    setActions(list = []) {
      renderActions(actionsEl, list, handle);
    },
    setBody(content) {
      bodyEl.innerHTML = '';
      if (content instanceof Node) bodyEl.appendChild(content);
      else bodyEl.innerHTML = content;
    }
  };

  renderActions(actionsEl, actions, handle);
  let backdropDown = false;
  backdrop.addEventListener('pointerdown', (event) => {
    if (event.target === backdrop) backdropDown = true;
  });
  backdrop.addEventListener('pointerup', (event) => {
    if (backdropDown && event.target === backdrop && !persistent) handle.close('backdrop');
    backdropDown = false;
  });
  backdrop.querySelector('.modal-close').addEventListener('click', () => handle.close('close'));
  modalStack.push({ root: backdrop, close: handle.close, persistent });
  document.getElementById('modalRoot').appendChild(backdrop);
  lockScroll();
  requestAnimationFrame(() => {
    backdrop.classList.add('modal-in');
    const focusTarget = modal.querySelector('input, textarea, select, button.primary, button');
    if (focusTarget) setTimeout(() => { try { focusTarget.focus({ preventScroll: true }); } catch { /* ignore */ } }, 80);
    else modal.focus();
  });
  return handle;
}

function renderActions(container, actions, handle) {
  if (!container) return;
  container.innerHTML = '';
  if (!actions || !actions.length) {
    container.classList.add('hidden');
    return;
  }
  container.classList.remove('hidden');
  for (const action of actions) {
    if (!action) continue;
    const button = document.createElement('button');
    button.type = 'button';
    button.className = `btn ${action.kind === 'danger' ? 'btn-danger' : action.kind === 'primary' ? 'btn-primary' : action.kind === 'ghost' ? 'btn-ghost' : 'btn-secondary'} ${action.className || ''}`;
    if (action.icon) button.innerHTML = `${icon(action.icon)}<span></span>`;
    else button.innerHTML = '<span></span>';
    button.querySelector('span:last-child').textContent = action.label || '';
    if (action.disabled) button.disabled = true;
    button.addEventListener('click', async (event) => {
      if (action.loading) {
        button.disabled = true;
        const original = button.innerHTML;
        button.innerHTML = `<span class="spinner"></span><span>${escapeHtml(action.label || '')}</span>`;
        try {
          const result = await action.onClick?.(handle, event);
          if (result === false) return;
        } finally {
          button.disabled = false;
          button.innerHTML = original;
        }
      } else {
        const result = await action.onClick?.(handle, event);
        if (result === false) return;
      }
      if (action.close === false) return;
      handle.close('action');
    });
    container.appendChild(button);
  }
}

export function confirmDialog(options = {}) {
  const {
    title = t('common.confirm'),
    message = '',
    confirmLabel = t('common.confirm'),
    cancelLabel = t('common.cancel'),
    danger = false,
    iconName = 'i-alert'
  } = options;
  return new Promise((resolve) => {
    let settled = false;
    const settle = (value) => {
      if (settled) return;
      settled = true;
      resolve(value);
      if (value) modal.close('confirm');
    };
    const modal = openModal({
      title,
      size: 'small',
      className: 'confirm-modal',
      body: `<div class="confirm-content"><div class="confirm-icon ${danger ? 'danger' : ''}">${icon(iconName)}</div><p>${escapeHtml(message)}</p></div>`,
      actions: [
        { label: cancelLabel, kind: 'secondary', onClick: () => { settle(false); } },
        { label: confirmLabel, kind: danger ? 'danger' : 'primary', onClick: () => { settle(true); } }
      ],
      onClose: () => settle(false)
    });
  });
}

export function openActionSheet(options = {}) {
  const { title = '', subtitle = '', actions = [], iconName = '' } = options;
  const items = actions.map((action) => `
    <button class="sheet-item ${action.kind || ''}" type="button" data-id="${escapeAttr(action.id || '')}" ${action.disabled ? 'disabled' : ''}>
      <span class="sheet-icon">${icon(action.icon || 'i-file')}</span>
      <span class="sheet-copy"><strong>${escapeHtml(action.label || '')}</strong>${action.description ? `<small>${escapeHtml(action.description)}</small>` : ''}</span>
      ${icon('i-chevron-right', 'sheet-chevron')}
    </button>`).join('');
  const body = `
    ${iconName ? `<div class="sheet-hero">${icon(iconName)}</div>` : ''}
    <div class="sheet-list">${items}</div>`;
  const modal = openModal({
    title,
    subtitle,
    body,
    size: 'sheet',
    className: 'action-sheet',
    bodyClass: 'sheet-body'
  });
  modal.body.querySelectorAll('.sheet-item').forEach((button, index) => {
    const action = actions[index];
    button.addEventListener('click', async () => {
      modal.close('action');
      if (action?.onClick) await action.onClick();
    });
  });
  return modal;
}

export function openPrompt(options = {}) {
  const {
    title = '',
    message = '',
    label = '',
    placeholder = '',
    value = '',
    type = 'text',
    submitLabel = t('common.confirm'),
    cancelLabel = t('common.cancel'),
    required = true
  } = options;
  return new Promise((resolve) => {
    let settled = false;
    const settle = (result) => {
      if (settled) return;
      settled = true;
      resolve(result);
      modal.close('prompt');
    };
    const body = `
      ${message ? `<p class="dialog-message">${escapeHtml(message)}</p>` : ''}
      <label class="field-label">${escapeHtml(label)}</label>
      <input class="field-input prompt-input" type="${escapeAttr(type)}" value="${escapeAttr(value)}" placeholder="${escapeAttr(placeholder)}" autocomplete="off" ${required ? 'required' : ''}>
      <div class="field-error hidden"></div>`;
    const modal = openModal({
      title,
      body,
      size: 'small',
      actions: [
        { label: cancelLabel, kind: 'secondary', onClick: () => { settle(null); } },
        {
          label: submitLabel,
          kind: 'primary',
          onClick: () => {
            const input = modal.body.querySelector('.prompt-input');
            const error = modal.body.querySelector('.field-error');
            const val = input?.value?.trim() || '';
            if (required && !val) {
              error.textContent = t('common.required');
              error.classList.remove('hidden');
              input?.focus();
              return false;
            }
            settle(val);
          }
        }
      ],
      onClose: () => settle(null)
    });
    const input = modal.body.querySelector('.prompt-input');
    input?.addEventListener('keydown', (event) => {
      if (event.key === 'Enter') {
        event.preventDefault();
        modal.footer.querySelector('.btn-primary')?.click();
      }
    });
  });
}

export function busyOverlay(title, subtitle = '', options = {}) {
  const el = document.createElement('div');
  el.className = 'busy-overlay';
  el.innerHTML = `
    <div class="busy-card ${options.compact ? 'compact' : ''}">
      <div class="busy-spinner"><span class="spinner spinner-lg"></span></div>
      <h3 class="busy-title"></h3>
      <p class="busy-subtitle"></p>
      <div class="busy-actions hidden"></div>
    </div>`;
  el.querySelector('.busy-title').textContent = title || t('common.loading');
  el.querySelector('.busy-subtitle').textContent = subtitle;
  const titleEl = el.querySelector('.busy-title');
  const subtitleEl = el.querySelector('.busy-subtitle');
  const actionsEl = el.querySelector('.busy-actions');
  document.getElementById('screenRoot').appendChild(el);
  document.body.classList.add('modal-open');
  return {
    el,
    update(nextSubtitle, nextTitle) {
      if (nextTitle) titleEl.textContent = nextTitle;
      subtitleEl.textContent = nextSubtitle || '';
    },
    setError(message, actionLabel, action) {
      el.querySelector('.busy-spinner').innerHTML = `<span class="busy-error">${icon('i-alert')}</span>`;
      titleEl.textContent = t('common.error');
      subtitleEl.textContent = message;
      actionsEl.innerHTML = '';
      if (actionLabel && action) {
        const btn = document.createElement('button');
        btn.className = 'btn btn-primary';
        btn.type = 'button';
        btn.textContent = actionLabel;
        btn.addEventListener('click', action);
        actionsEl.appendChild(btn);
        actionsEl.classList.remove('hidden');
      }
    },
    close() {
      el.classList.add('busy-leave');
      setTimeout(() => {
        el.remove();
        if (!modalStack.length) document.body.classList.remove('modal-open');
      }, 200);
    }
  };
}

/* ------------------------------ Image viewer ----------------------------- */

export function openImageViewer(images, startIndex = 0, options = {}) {
  const list = (Array.isArray(images) ? images : [images]).filter(Boolean).map((img) => (
    typeof img === 'string' ? { url: img, name: '' } : img
  ));
  if (!list.length) return;
  let index = Math.max(0, Math.min(startIndex, list.length - 1));
  let scale = 1;
  let x = 0;
  let y = 0;
  let dragging = false;
  let startX = 0;
  let startY = 0;
  let baseX = 0;
  let baseY = 0;
  let pinchStart = 0;
  let pinchBase = 1;
  let moved = false;

  const root = document.createElement('div');
  root.className = 'image-viewer';
  root.innerHTML = `
    <header class="viewer-head">
      <button class="icon-btn viewer-close" type="button" aria-label="${escapeAttr(t('common.close'))}">${icon('i-x')}</button>
      <div class="viewer-title"><strong></strong><small></small></div>
      <div class="viewer-actions">
        <button class="icon-btn viewer-share" type="button" aria-label="${escapeAttr(t('common.download'))}" title="${escapeAttr(t('common.download'))}">${icon('i-download')}</button>
        <a class="icon-btn viewer-open" target="_blank" rel="noopener" aria-label="${escapeAttr(t('file.openNew'))}" title="${escapeAttr(t('file.openNew'))}">${icon('i-external')}</a>
      </div>
    </header>
    <div class="viewer-stage">
      <img class="viewer-img" alt="" draggable="false">
      <div class="viewer-loading"><span class="spinner spinner-lg"></span></div>
      <div class="viewer-error hidden"><p></p><button class="btn btn-secondary viewer-retry" type="button"></button></div>
    </div>
    <footer class="viewer-footer">
      <button class="icon-btn viewer-prev" type="button">${icon('i-arrow-left')}</button>
      <span class="viewer-count"></span>
      <button class="icon-btn viewer-next" type="button">${icon('i-arrow-right')}</button>
    </footer>`;
  const img = root.querySelector('.viewer-img');
  const title = root.querySelector('.viewer-title strong');
  const subtitle = root.querySelector('.viewer-title small');
  const loading = root.querySelector('.viewer-loading');
  const errorBox = root.querySelector('.viewer-error');
  const count = root.querySelector('.viewer-count');
  const prev = root.querySelector('.viewer-prev');
  const next = root.querySelector('.viewer-next');
  const stage = root.querySelector('.viewer-stage');
  const openLink = root.querySelector('.viewer-open');
  const shareBtn = root.querySelector('.viewer-share');

  function current() {
    return list[index];
  }

  function resetTransform() {
    scale = 1;
    x = 0;
    y = 0;
    applyTransform(false);
  }

  function applyTransform(animate = true) {
    img.style.transition = animate ? 'transform .18s ease-out' : 'none';
    img.style.transform = `translate3d(${x}px, ${y}px, 0) scale(${scale})`;
    img.classList.toggle('zoomed', scale > 1.02);
  }

  function clampPan() {
    const rect = stage.getBoundingClientRect();
    const w = img.clientWidth * scale;
    const h = img.clientHeight * scale;
    const maxX = Math.max(0, (w - rect.width) / 2 + 40);
    const maxY = Math.max(0, (h - rect.height) / 2 + 40);
    x = Math.max(-maxX, Math.min(maxX, x));
    y = Math.max(-maxY, Math.min(maxY, y));
  }

  function update() {
    const item = current();
    if (!item) return;
    title.textContent = item.name || t('memories.image');
    subtitle.textContent = t('memories.viewerHint');
    count.textContent = `${index + 1} / ${list.length}`;
    prev.disabled = index <= 0;
    next.disabled = index >= list.length - 1;
    openLink.href = item.url || '#';
    loading.classList.remove('hidden');
    errorBox.classList.add('hidden');
    img.style.visibility = 'hidden';
    resetTransform();
    img.alt = item.name || '';
    img.src = item.url;
  }

  function loadError() {
    loading.classList.add('hidden');
    img.style.visibility = 'hidden';
    errorBox.querySelector('p').textContent = t('memories.error');
    errorBox.querySelector('.viewer-retry').textContent = t('common.retry');
    errorBox.classList.remove('hidden');
  }

  img.addEventListener('load', () => {
    loading.classList.add('hidden');
    img.style.visibility = 'visible';
    applyTransform(false);
  });
  img.addEventListener('error', loadError);
  errorBox.querySelector('.viewer-retry').addEventListener('click', () => {
    img.src = '';
    setTimeout(update, 30);
  });

  function close() {
    root.classList.add('image-viewer-leave');
    setTimeout(() => {
      root.remove();
      if (!modalStack.length) document.body.classList.remove('modal-open');
    }, 180);
  }
  root.querySelector('.viewer-close').addEventListener('click', close);
  document.addEventListener('keydown', function onKey(event) {
    if (!root.isConnected) {
      document.removeEventListener('keydown', onKey);
      return;
    }
    if (event.key === 'Escape') close();
    if (event.key === 'ArrowLeft') go(-1);
    if (event.key === 'ArrowRight') go(1);
    if (event.key === '+' || event.key === '=') zoomBy(1.25);
    if (event.key === '-') zoomBy(0.8);
  });

  prev.addEventListener('click', () => go(-1));
  next.addEventListener('click', () => go(1));

  function go(dir) {
    const newIndex = index + dir;
    if (newIndex < 0 || newIndex >= list.length) return;
    index = newIndex;
    update();
  }

  function zoomBy(factor, centerX, centerY) {
    const rect = stage.getBoundingClientRect();
    const cx = centerX == null ? rect.width / 2 : centerX;
    const cy = centerY == null ? rect.height / 2 : centerY;
    const nextScale = Math.max(1, Math.min(6, scale * factor));
    if (Math.abs(nextScale - scale) < 0.001) return;
    const ratio = nextScale / scale;
    x = (x - (cx - rect.width / 2)) * ratio + (cx - rect.width / 2);
    y = (y - (cy - rect.height / 2)) * ratio + (cy - rect.height / 2);
    scale = nextScale;
    clampPan();
    applyTransform();
  }

  stage.addEventListener('wheel', (event) => {
    event.preventDefault();
    const rect = stage.getBoundingClientRect();
    zoomBy(event.deltaY < 0 ? 1.12 : 0.89, event.clientX - rect.left, event.clientY - rect.top);
  }, { passive: false });

  const pointers = new Map();
  stage.addEventListener('pointerdown', (event) => {
    pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
    stage.setPointerCapture?.(event.pointerId);
    if (pointers.size === 1) {
      dragging = true;
      moved = false;
      startX = event.clientX;
      startY = event.clientY;
      baseX = x;
      baseY = y;
    } else if (pointers.size === 2) {
      dragging = false;
      const pts = [...pointers.values()];
      pinchStart = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
      pinchBase = scale;
    }
  });
  stage.addEventListener('pointermove', (event) => {
    if (!pointers.has(event.pointerId)) return;
    pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
    if (pointers.size === 2) {
      const pts = [...pointers.values()];
      const dist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
      if (pinchStart > 0) {
        const rect = stage.getBoundingClientRect();
        const cx = (pts[0].x + pts[1].x) / 2 - rect.left;
        const cy = (pts[0].y + pts[1].y) / 2 - rect.top;
        const target = Math.max(1, Math.min(6, pinchBase * (dist / pinchStart)));
        const factor = target / scale;
        if (Math.abs(factor - 1) > 0.01) zoomBy(factor, cx, cy);
      }
      return;
    }
    if (!dragging) return;
    const dx = event.clientX - startX;
    const dy = event.clientY - startY;
    if (Math.hypot(dx, dy) > 4) moved = true;
    if (scale > 1.02) {
      x = baseX + dx;
      y = baseY + dy;
      clampPan();
      applyTransform(false);
    }
  });
  const endPointer = (event) => {
    const wasSingle = pointers.size === 1;
    pointers.delete(event.pointerId);
    if (pointers.size < 2) pinchStart = 0;
    if (wasSingle && dragging && !moved && scale <= 1.02) {
      const rect = stage.getBoundingClientRect();
      if (event.clientX < rect.left + rect.width * 0.25) go(-1);
      else if (event.clientX > rect.left + rect.width * 0.75) go(1);
    }
    dragging = false;
  };
  stage.addEventListener('pointerup', endPointer);
  stage.addEventListener('pointercancel', endPointer);

  stage.addEventListener('dblclick', (event) => {
    const rect = stage.getBoundingClientRect();
    if (scale > 1.02) {
      scale = 1;
      x = 0;
      y = 0;
    } else {
      scale = 2.4;
      x = -(event.clientX - rect.left - rect.width / 2) * (scale - 1);
      y = -(event.clientY - rect.top - rect.height / 2) * (scale - 1);
      clampPan();
    }
    applyTransform();
  });

  shareBtn.addEventListener('click', async () => {
    const item = current();
    if (!item) return;
    try {
      const response = await fetchTimeout(item.url);
      if (!response.ok) throw new Error('fetch failed');
      const blob = await response.blob();
      const type = blob.type || 'image/jpeg';
      const ext = type.split('/')[1]?.replace('jpeg', 'jpg') || 'jpg';
      const file = new File([blob], `${sanitizeFileName(item.name || 'image')}.${ext}`, { type });
      const shared = await shareFile(file, item.name || t('memories.image'));
      if (!shared) downloadBlob(blob, file.name);
    } catch {
      showToast(t('toasts.downloadFailed'), 'error');
    }
  });

  document.body.appendChild(root);
  document.body.classList.add('modal-open');
  requestAnimationFrame(() => root.classList.add('image-viewer-in'));
  update();
  return { close, go };
}

/* ------------------------------ Text preview ----------------------------- */

export function openTextPreview(options = {}) {
  const { name = '', text = '', rawUrl = '', downloadName = '' } = options;
  const content = String(text || '');
  const body = `
    <div class="text-preview-toolbar">
      <span class="chip chip-soft">${escapeHtml(formatBytes(new Blob([content]).size))}</span>
      <button class="btn btn-ghost btn-sm copy-preview" type="button">${icon('i-copy')}<span>${escapeHtml(t('common.copy'))}</span></button>
    </div>
    <pre class="text-preview" tabindex="0"></pre>`;
  const modal = openModal({
    title: name || t('preview_title'),
    subtitle: t('text_preview_note'),
    body,
    size: 'large',
    actions: [
      rawUrl ? { label: t('file.openNew'), kind: 'secondary', icon: 'i-external', onClick: () => openExternal(rawUrl) } : null,
      rawUrl ? {
        label: t('common.download'),
        kind: 'primary',
        icon: 'i-download',
        onClick: async () => {
          try {
            const response = await fetchTimeout(rawUrl);
            if (!response.ok) throw new Error('failed');
            downloadBlob(await response.blob(), downloadName || name || 'download');
          } catch {
            showToast(t('toasts.downloadFailed'), 'error');
          }
        }
      } : null
    ].filter(Boolean)
  });
  modal.body.querySelector('.text-preview').textContent = content;
  modal.body.querySelector('.copy-preview').addEventListener('click', async () => {
    if (await copyText(content)) showToast(t('toasts.copied'), 'success');
  });
  return modal;
}

/* ------------------------------ Video modal ----------------------------- */

export function openVideoModal(options = {}) {
  const { title = '', embedUrl = '', youtubeUrl = '', description = '' } = options;
  const body = `
    <div class="video-player-wrap">
      ${embedUrl ? `<iframe class="video-iframe" src="${escapeAttr(embedUrl)}" title="${escapeAttr(title)}" allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share" allowfullscreen referrerpolicy="strict-origin-when-cross-origin"></iframe>` : `<div class="video-unavailable">${icon('i-play')}<p>${escapeHtml(t('videos.videoUnavailable'))}</p></div>`}
    </div>
    ${description ? `<p class="video-description">${escapeHtml(description)}</p>` : ''}
    <p class="modal-note">${escapeHtml(t('videos.playerNote'))}</p>`;
  const actions = youtubeUrl
    ? [{ label: t('videos.watchOnYouTube'), kind: 'primary', icon: 'i-youtube', onClick: () => openExternal(youtubeUrl) }]
    : [];
  return openModal({
    title: title || t('videos.playerTitle'),
    subtitle: t('videos.subtitle'),
    body,
    size: 'video',
    className: 'video-modal',
    actions
  });
}
