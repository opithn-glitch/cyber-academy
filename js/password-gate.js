/* بوابة كلمة السر: تتحقق من كلمة السر من ملف المستودع قبل فتح الموقع. */
import { REPO_DEFAULTS } from './data.js';
import { t } from './i18n.js';
import { fetchTimeout, sha256Hex } from './utils.js';

const PASSWORD_SEGMENTS = ['password', 'password'];
const FETCH_TIMEOUT = 15000;
const LAST_PASSWORD_KEY = 'cyber-academy.site.last-password';
const DEVELOPER_PASSWORD_SHA256 = '564086cbedb2dbfb26c1ea5c85db4cccf7d1d23f883de9f72d4dcc22861503a9';

let gatePromise = null;
let resolveGate = null;
let bound = false;
let busy = false;
let unlocked = false;
let lockEl = null;
let appShell = null;
let input = null;
let errorEl = null;
let submitBtn = null;
let submitLabel = null;
let revealBtn = null;
let developerBtn = null;
let developerLabel = null;

function byId(id) {
  return document.getElementById(id);
}

function passwordFileUrl() {
  const { owner, repo, branch } = REPO_DEFAULTS;
  const path = PASSWORD_SEGMENTS.map((segment) => encodeURIComponent(segment)).join('/');
  const url = new URL(
    `https://raw.githubusercontent.com/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/${encodeURIComponent(branch)}/${path}`
  );
  url.searchParams.set('t', String(Date.now()));
  return url.toString();
}

function normalizePassword(value) {
  return String(value == null ? '' : value).replace(/^\uFEFF/, '').trim();
}

function readRememberedPassword() {
  try {
    return localStorage.getItem(LAST_PASSWORD_KEY) || '';
  } catch {
    return '';
  }
}

function rememberPassword(password) {
  try {
    if (password) localStorage.setItem(LAST_PASSWORD_KEY, password);
  } catch {
    /* memory is optional: private mode or disabled storage must not block access */
  }
}

async function readRemotePassword() {
  let response;
  try {
    response = await fetchTimeout(passwordFileUrl(), {
      cache: 'no-store',
      headers: { Accept: 'text/plain' }
    }, FETCH_TIMEOUT);
  } catch {
    throw new Error('network');
  }
  if (response.status === 404) throw new Error('missing');
  if (!response.ok) throw new Error('http');
  let raw = '';
  try {
    raw = await response.text();
  } catch {
    throw new Error('network');
  }
  const password = normalizePassword(raw);
  if (!password) throw new Error('missing');
  return password;
}

function showError(message) {
  if (!errorEl || !input) return;
  errorEl.textContent = message;
  errorEl.hidden = false;
  input.classList.add('is-invalid');
  input.focus();
  input.select();
}

function clearError() {
  if (!errorEl || !input) return;
  errorEl.hidden = true;
  errorEl.textContent = '';
  input.classList.remove('is-invalid');
}

function setBusy(value, mode = 'remote') {
  busy = value;
  if (!input || !submitBtn) return;
  input.disabled = value;
  submitBtn.disabled = value;
  const remoteBusy = value && mode === 'remote';
  submitBtn.classList.toggle('is-busy', remoteBusy);
  submitBtn.setAttribute('aria-busy', String(remoteBusy));
  if (submitLabel) submitLabel.textContent = t(remoteBusy ? 'lock.checking' : 'lock.submit');
  if (developerBtn) {
    developerBtn.disabled = value;
    const developerBusy = value && mode === 'developer';
    developerBtn.classList.toggle('is-busy', developerBusy);
    developerBtn.setAttribute('aria-busy', String(developerBusy));
  }
  if (developerLabel) {
    developerLabel.textContent = t(value && mode === 'developer' ? 'lock.checking' : 'lock.developerSubmit');
  }
  if (!value && errorEl && !errorEl.hidden) {
    input.focus();
    input.select();
  }
}

function updateRevealButton() {
  if (!input || !revealBtn) return;
  const visible = input.type === 'text';
  revealBtn.setAttribute('aria-label', t(visible ? 'lock.hidePassword' : 'lock.showPassword'));
  revealBtn.setAttribute('title', t(visible ? 'lock.hidePassword' : 'lock.showPassword'));
  revealBtn.setAttribute('aria-pressed', String(visible));
  const use = revealBtn.querySelector('use');
  if (use) use.setAttribute('href', visible ? '#i-eye-off' : '#i-eye');
}

function toggleReveal() {
  if (!input) return;
  input.type = input.type === 'password' ? 'text' : 'password';
  updateRevealButton();
  input.focus();
}

function unlockSite() {
  if (unlocked) return;
  unlocked = true;
  document.body.classList.remove('site-locked');
  if (appShell) {
    appShell.hidden = false;
    appShell.removeAttribute('inert');
    appShell.removeAttribute('aria-hidden');
  }
  if (lockEl) {
    lockEl.setAttribute('aria-hidden', 'true');
    lockEl.setAttribute('inert', '');
    lockEl.classList.add('lock-screen-out');
    setTimeout(() => lockEl?.remove(), 260);
  }
  if (resolveGate) {
    const resolve = resolveGate;
    resolveGate = null;
    resolve();
  }
}

async function attemptUnlock() {
  if (busy || unlocked) return;
  if (!input) return;
  const entered = normalizePassword(input.value);
  if (!entered) {
    showError(t('lock.required'));
    return;
  }
  clearError();
  setBusy(true, 'remote');
  try {
    const expected = await readRemotePassword();
    if (entered === expected) {
      rememberPassword(entered);
      unlockSite();
      return;
    }
    showError(t('lock.wrong'));
  } catch (error) {
    const missing = error && error.message === 'missing';
    showError(t(missing ? 'lock.missing' : 'lock.error'));
  } finally {
    if (!unlocked) setBusy(false, 'remote');
  }
}

async function attemptDeveloperUnlock() {
  if (busy || unlocked) return;
  if (!input) return;
  const entered = normalizePassword(input.value);
  if (!entered) {
    showError(t('lock.required'));
    return;
  }
  clearError();
  setBusy(true, 'developer');
  try {
    const hash = await sha256Hex(entered);
    if (hash === DEVELOPER_PASSWORD_SHA256) {
      rememberPassword(entered);
      unlockSite();
      return;
    }
    showError(t('lock.developerWrong'));
  } catch {
    showError(t('lock.error'));
  } finally {
    if (!unlocked) setBusy(false, 'developer');
  }
}

function bindGate() {
  if (bound) return;
  bound = true;

  lockEl = byId('siteLock');
  appShell = byId('appShell');
  input = byId('sitePassword');
  errorEl = byId('siteLockError');
  submitBtn = byId('siteLockSubmit');
  submitLabel = byId('siteLockSubmitLabel');
  revealBtn = byId('sitePasswordReveal');
  developerBtn = byId('siteLockDeveloper');
  developerLabel = byId('siteLockDeveloperLabel');

  if (!input || !submitBtn) return;

  if (revealBtn) {
    revealBtn.addEventListener('click', toggleReveal);
    updateRevealButton();
  }
  submitBtn.addEventListener('click', attemptUnlock);
  if (developerBtn) developerBtn.addEventListener('click', attemptDeveloperUnlock);
  input.addEventListener('keydown', (event) => {
    if (event.key === 'Enter') {
      event.preventDefault();
      attemptUnlock();
    }
  });
  input.addEventListener('input', () => {
    if (errorEl && !errorEl.hidden) clearError();
  });
  const remembered = readRememberedPassword();
  if (remembered) {
    input.value = remembered;
    try { input.setSelectionRange(remembered.length, remembered.length); } catch { /* ignore */ }
  }
  input.focus();
}

export function guardSite() {
  if (!gatePromise) {
    gatePromise = new Promise((resolve) => {
      resolveGate = resolve;
    });
  }
  bindGate();
  return gatePromise;
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', () => { guardSite(); }, { once: true });
} else {
  guardSite();
}
