/* أدوات مساعدة عامة: DOM، تنسيق الملفات، الشبكة، والنسخ والتحميل. */
import { t } from './i18n.js';

export const $ = (selector, root = document) => root.querySelector(selector);
export const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];

export function icon(name, cls = '') {
  return `<svg class="ui-icon ${cls}" aria-hidden="true"><use href="#${name}"></use></svg>`;
}

export function escapeHtml(value) {
  return String(value == null ? '' : value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function escapeAttr(value) {
  return escapeHtml(value).replace(/`/g, '&#96;');
}

export function stripTags(value) {
  return String(value || '').replace(/<[^>]*>/g, ' ');
}

export function debounce(fn, wait = 120) {
  let timer = 0;
  const debounced = (...args) => {
    clearTimeout(timer);
    timer = setTimeout(() => fn(...args), wait);
  };
  debounced.cancel = () => clearTimeout(timer);
  return debounced;
}

export function throttle(fn, wait = 32) {
  let last = 0;
  let timer = 0;
  return (...args) => {
    const now = performance.now();
    const remaining = wait - (now - last);
    if (remaining <= 0) {
      clearTimeout(timer);
      last = now;
      fn(...args);
    } else if (!timer) {
      timer = setTimeout(() => {
        last = performance.now();
        timer = 0;
        fn(...args);
      }, remaining);
    }
  };
}

export function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export function isOnline() {
  return navigator.onLine !== false;
}

export function formatBytes(bytes) {
  const n = Number(bytes);
  if (!Number.isFinite(n) || n < 0) return '';
  if (n < 1024) return `${n} B`;
  const units = ['KB', 'MB', 'GB', 'TB'];
  let value = n;
  let i = -1;
  do {
    value /= 1024;
    i += 1;
  } while (value >= 1024 && i < units.length - 1);
  const digits = value >= 10 || i >= 2 ? 0 : 1;
  return `${value.toFixed(digits).replace(/\.0$/, '')} ${units[i]}`;
}

export function fileExtension(name = '') {
  const base = String(name).split('/').pop() || '';
  const idx = base.lastIndexOf('.');
  if (idx <= 0) return '';
  return base.slice(idx + 1).toLowerCase();
}

const KIND_BY_EXT = {
  pdf: 'pdf',
  png: 'image', jpg: 'image', jpeg: 'image', gif: 'image', webp: 'image', svg: 'image', bmp: 'image', avif: 'image', heic: 'image', ico: 'image',
  mp4: 'video', webm: 'video', mov: 'video', m4v: 'video', ogv: 'video', mkv: 'video',
  mp3: 'audio', wav: 'audio', ogg: 'audio', m4a: 'audio', aac: 'audio', flac: 'audio',
  txt: 'text', md: 'text', rtf: 'text', csv: 'text',
  json: 'code', xml: 'code', html: 'code', htm: 'code', css: 'code', js: 'code', mjs: 'code', ts: 'code', tsx: 'code', jsx: 'code',
  java: 'code', c: 'code', h: 'code', cpp: 'code', cc: 'code', hpp: 'code', cs: 'code', py: 'code', rb: 'code', php: 'code',
  sh: 'code', bash: 'code', zsh: 'code', sql: 'code', go: 'code', rs: 'code', swift: 'code', kt: 'code', dart: 'code',
  yml: 'code', yaml: 'code', toml: 'code', ini: 'code', conf: 'code', log: 'text',
  docx: 'docx', doc: 'docx', pptx: 'pptx', ppt: 'pptx', xlsx: 'xlsx', xls: 'xlsx',
  zip: 'archive', rar: 'archive', '7z': 'archive', tar: 'archive', gz: 'archive', bz2: 'archive', xz: 'archive',
  apk: 'apk', aab: 'apk', exe: 'exe', msi: 'exe', bat: 'exe', cmd: 'exe', bin: 'exe', dmg: 'exe', iso: 'archive'
};

export function fileKind(name, isDir = false) {
  if (isDir) return 'folder';
  const ext = fileExtension(name);
  return KIND_BY_EXT[ext] || 'other';
}

export function kindInfo(kind) {
  const map = {
    folder: { icon: 'i-folder', labelKey: 'file.folder', tone: 'primary' },
    pdf: { icon: 'i-file-text', labelKey: 'file.pdf', tone: 'danger' },
    image: { icon: 'i-file-image', labelKey: 'file.image', tone: 'info' },
    video: { icon: 'i-file-video', labelKey: 'file.video', tone: 'purple' },
    audio: { icon: 'i-play', labelKey: 'file.audio', tone: 'orange' },
    text: { icon: 'i-file-text', labelKey: 'file.text', tone: 'secondary' },
    code: { icon: 'i-file-code', labelKey: 'file.code', tone: 'warning' },
    docx: { icon: 'i-file-text', labelKey: 'file.text', tone: 'info' },
    pptx: { icon: 'i-file-text', labelKey: 'file.text', tone: 'orange' },
    xlsx: { icon: 'i-file-text', labelKey: 'file.text', tone: 'primary' },
    archive: { icon: 'i-archive', labelKey: 'file.archive', tone: 'warning' },
    apk: { icon: 'i-phone', labelKey: 'file.unknown', tone: 'purple' },
    exe: { icon: 'i-lock', labelKey: 'file.unknown', tone: 'danger' },
    other: { icon: 'i-file', labelKey: 'file.unknown', tone: 'secondary' }
  };
  return map[kind] || map.other;
}

export function isTextLike(kind, ext = '') {
  return kind === 'text' || kind === 'code' || ['txt', 'md', 'csv', 'json', 'log'].includes(String(ext).toLowerCase());
}

export function isOfficeLike(kind) {
  return ['docx', 'pptx', 'xlsx'].includes(kind);
}

export function canPreviewImage(kind) {
  return kind === 'image';
}

export function isPreviewable(kind) {
  return ['pdf', 'image', 'video', 'audio', 'text', 'code', 'docx', 'pptx', 'xlsx'].includes(kind);
}

export function normalizePath(path) {
  return String(path || '')
    .replace(/\\/g, '/')
    .replace(/^\/+|\/+$/g, '')
    .replace(/\/{2,}/g, '/');
}

export function joinPath(...parts) {
  return normalizePath(parts.filter((p) => p !== null && p !== undefined && p !== '').join('/'));
}

export function parentPath(path) {
  const clean = normalizePath(path);
  if (!clean) return '';
  const parts = clean.split('/');
  parts.pop();
  return parts.join('/');
}

export function baseName(path) {
  const clean = String(path || '');
  const parts = clean.split('/').filter(Boolean);
  return parts[parts.length - 1] || clean;
}

export function encodePath(path) {
  return normalizePath(path)
    .split('/')
    .filter(Boolean)
    .map((p) => encodeURIComponent(p))
    .join('/');
}

export function rawGithubUrl({ owner, repo, branch, path }) {
  return `https://raw.githubusercontent.com/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/${encodeURIComponent(branch)}/${encodePath(path)}`;
}

export function githubContentsUrl({ owner, repo, path = '', branch = 'main' }, token = '') {
  const base = `https://api.github.com/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/contents/${encodePath(path)}`;
  const url = new URL(base);
  if (branch) url.searchParams.set('ref', branch);
  if (token) url.searchParams.set('access_token', token);
  return url.toString();
}

export function githubTreeUrl({ owner, repo, branch = 'main' }, token = '') {
  const base = `https://api.github.com/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/git/trees/${encodeURIComponent(branch)}?recursive=1`;
  return token ? `${base}&access_token=${encodeURIComponent(token)}` : base;
}

export function githubHtmlUrl({ owner, repo, branch = 'main', path = '' }) {
  return `https://github.com/${owner}/${repo}/tree/${encodeURIComponent(branch)}/${encodePath(path)}`;
}

export function fetchTimeout(resource, options = {}, timeout = 30000) {
  const external = options.signal;
  const controller = new AbortController();
  const onAbort = () => {
    try { controller.abort(external?.reason); } catch { controller.abort(); }
  };
  if (external) {
    if (external.aborted) onAbort();
    else external.addEventListener('abort', onAbort, { once: true });
  }
  const timer = setTimeout(() => controller.abort(), timeout);
  return fetch(resource, { ...options, signal: controller.signal }).finally(() => {
    clearTimeout(timer);
    if (external) external.removeEventListener('abort', onAbort);
  });
}

export async function fetchJson(url, options = {}, timeout = 30000) {
  const response = await fetchTimeout(url, {
    ...options,
    headers: {
      Accept: 'application/vnd.github+json',
      'X-GitHub-Api-Version': '2022-11-28',
      ...(options.headers || {})
    }
  }, timeout);
  const text = await response.text();
  let data = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    data = null;
  }
  if (!response.ok) {
    const error = new Error(`HTTP ${response.status}`);
    error.status = response.status;
    error.data = data;
    error.response = response;
    throw error;
  }
  return data;
}

export async function sha256Hex(data) {
  try {
    const bytes = typeof data === 'string' ? new TextEncoder().encode(data) : data;
    const digest = await crypto.subtle.digest('SHA-256', bytes);
    return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('');
  } catch {
    const text = typeof data === 'string' ? data : new TextDecoder().decode(data);
    let h1 = 0x811c9dc5;
    let h2 = 0x1000193;
    for (let i = 0; i < text.length; i += 1) {
      const c = text.charCodeAt(i);
      h1 ^= c;
      h1 = Math.imul(h1, 0x01000193) >>> 0;
      h2 ^= c + i;
      h2 = Math.imul(h2, 0x85ebca6b) >>> 0;
    }
    return `${h1.toString(16).padStart(8, '0')}${h2.toString(16).padStart(8, '0')}`.repeat(4).slice(0, 64);
  }
}

export async function copyText(text) {
  const value = String(text == null ? '' : text);
  try {
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(value);
      return true;
    }
  } catch {
    /* fall through */
  }
  try {
    const area = document.createElement('textarea');
    area.value = value;
    area.setAttribute('readonly', '');
    area.style.cssText = 'position:fixed;top:-1000px;opacity:0';
    document.body.appendChild(area);
    area.select();
    const ok = document.execCommand('copy');
    area.remove();
    return ok;
  } catch {
    return false;
  }
}

export function downloadBlob(blob, filename) {
  try {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename || 'download';
    a.rel = 'noopener';
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 30000);
    return true;
  } catch {
    return false;
  }
}

export async function shareFile(file, title = '', text = '') {
  try {
    if (navigator.canShare && navigator.canShare({ files: [file] })) {
      await navigator.share({ files: [file], title, text });
      return true;
    }
  } catch (err) {
    if (err && err.name === 'AbortError') return false;
  }
  return false;
}

export function sanitizeFileName(name = 'file') {
  return String(name).replace(/[\\/:*?"<>|]+/g, '-').replace(/\s+/g, ' ').trim().slice(0, 120) || 'file';
}

export function renderMarkdown(markdown) {
  const text = String(markdown || '');
  try {
    if (window.marked && window.DOMPurify) {
      marked.setOptions({ gfm: true, breaks: true });
      const html = marked.parse(text);
      return DOMPurify.sanitize(html, {
        USE_PROFILES: { html: true },
        ADD_ATTR: ['target', 'rel']
      });
    }
  } catch {
    /* fall through */
  }
  return escapeHtml(text).replace(/\n/g, '<br>');
}

export function decorateMarkdown(root) {
  root.querySelectorAll('a').forEach((a) => {
    a.setAttribute('target', '_blank');
    a.setAttribute('rel', 'noopener noreferrer');
  });
  root.querySelectorAll('pre').forEach((pre) => {
    if (!pre.querySelector('code')) return;
    pre.classList.add('code-block');
  });
}

export function truncate(text, max = 160) {
  const clean = String(text || '').replace(/\s+/g, ' ').trim();
  return clean.length > max ? `${clean.slice(0, max).trim()}…` : clean;
}

export function parseNumber(value) {
  const n = Number(String(value || '').replace(/[^\d]/g, ''));
  return Number.isFinite(n) ? n : 0;
}

export function formatViews(views) {
  const value = Number(views);
  if (!Number.isFinite(value) || value <= 0) return '';
  try {
    return new Intl.NumberFormat(document.documentElement.lang === 'ar' ? 'ar-EG' : 'en-US', {
      notation: 'compact',
      maximumFractionDigits: 1
    }).format(value);
  } catch {
    return String(value);
  }
}

export function openExternal(url) {
  if (!url) return false;
  try {
    const win = window.open(url, '_blank', 'noopener,noreferrer');
    if (!win) location.href = url;
    return true;
  } catch {
    location.href = url;
    return false;
  }
}

export function escapeRegExp(value) {
  return String(value).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

export function isAppleMobile() {
  return /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
}

export function isTouchDevice() {
  return 'ontouchstart' in window || navigator.maxTouchPoints > 0;
}

export function isStandalone() {
  return window.matchMedia?.('(display-mode: standalone)').matches || window.navigator.standalone === true;
}

export function mimeForFile(name) {
  const ext = fileExtension(name);
  const map = {
    pdf: 'application/pdf',
    png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', webp: 'image/webp', gif: 'image/gif', svg: 'image/svg+xml', avif: 'image/avif',
    mp4: 'video/mp4', webm: 'video/webm', mov: 'video/quicktime', m4v: 'video/mp4', ogv: 'video/ogg',
    mp3: 'audio/mpeg', wav: 'audio/wav', ogg: 'audio/ogg', m4a: 'audio/mp4',
    txt: 'text/plain', md: 'text/markdown', csv: 'text/csv', json: 'application/json', xml: 'application/xml',
    html: 'text/html', css: 'text/css', js: 'text/javascript',
    docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    pptx: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
    xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    zip: 'application/zip', apk: 'application/vnd.android.package-archive'
  };
  return map[ext] || 'application/octet-stream';
}

export function labelForKind(kind) {
  return t(kindInfo(kind).labelKey);
}

export function showToast(message, type = 'default', duration = 3200) {
  const stack = document.getElementById('toastStack');
  if (!stack) return;
  const toast = document.createElement('div');
  toast.className = `toast toast-${type}`;
  const iconName = type === 'success' ? 'i-check-circle' : type === 'error' ? 'i-alert' : type === 'info' ? 'i-info' : 'i-sparkles';
  toast.innerHTML = `${icon(iconName)}<span class="toast-text"></span><button class="toast-close" type="button" aria-label="${escapeAttr(t('common.close'))}">${icon('i-x')}</button>`;
  toast.querySelector('.toast-text').textContent = String(message || '');
  const removeToast = () => {
    toast.classList.add('toast-out');
    setTimeout(() => toast.remove(), 220);
  };
  toast.querySelector('.toast-close').addEventListener('click', removeToast);
  stack.appendChild(toast);
  requestAnimationFrame(() => toast.classList.add('toast-in'));
  setTimeout(removeToast, duration);
}

export function setButtonLoading(button, loading, label = '') {
  if (!button) return;
  if (loading) {
    button.dataset.originalHtml = button.innerHTML;
    button.disabled = true;
    button.classList.add('is-loading');
    button.innerHTML = `<span class="spinner"></span>${label ? `<span>${escapeHtml(label)}</span>` : ''}`;
  } else {
    button.disabled = false;
    button.classList.remove('is-loading');
    if (button.dataset.originalHtml) {
      button.innerHTML = button.dataset.originalHtml;
      delete button.dataset.originalHtml;
    }
  }
}

export function relTime(ts) {
  const diff = Math.max(0, Date.now() - Number(ts || Date.now()));
  const mins = Math.floor(diff / 60000);
  if (mins < 1) return t('common.justNow');
  if (mins < 60) return t('common.minutesAgo', { count: mins });
  const hours = Math.floor(mins / 60);
  if (hours < 24) return t('common.hoursAgo', { count: hours });
  const days = Math.floor(hours / 24);
  if (days < 30) return t('common.daysAgo', { count: days });
  try {
    return new Intl.DateTimeFormat(document.documentElement.lang === 'ar' ? 'ar-EG' : 'en-US', { dateStyle: 'medium' }).format(new Date(ts));
  } catch {
    return new Date(ts).toLocaleDateString();
  }
}

export function dedupeBy(list, getter) {
  const seen = new Set();
  return list.filter((item) => {
    const key = getter(item);
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

export function hexToRgba(hex, alpha = 1) {
  const value = String(hex || '').replace('#', '');
  if (value.length !== 6) return hex;
  const r = parseInt(value.slice(0, 2), 16);
  const g = parseInt(value.slice(2, 4), 16);
  const b = parseInt(value.slice(4, 6), 16);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

export function readFileAsArrayBuffer(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(reader.error || new Error('read failed'));
    reader.readAsArrayBuffer(file);
  });
}

export function readFileAsText(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(reader.error || new Error('read failed'));
    reader.readAsText(file);
  });
}

export function readFileAsDataUrl(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(reader.error || new Error('read failed'));
    reader.readAsDataURL(file);
  });
}

export function arrayBufferToBase64(buffer) {
  const bytes = new Uint8Array(buffer);
  let binary = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return btoa(binary);
}
