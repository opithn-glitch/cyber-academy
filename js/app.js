/* نقطة تشغيل الموقع: التوجيه، المظهر، والوظائف العامة. */
import { t, applyTranslations } from './i18n.js';
import {
  state, loadSettings, loadConversations, loadVideoState, storageAvailable
} from './store.js';
import { showToast } from './utils.js';
import { currentRoute } from './nav.js';
import { applyAppearance } from './theme.js';
import { renderHome } from './home.js';
import { renderLibrary } from './library.js';
import { renderAssistant } from './assistant.js';
import { renderVideos } from './videos.js';
import { renderMemories } from './memories.js';
import { openSettings } from './settings.js';
import { openLocalFilePicker } from './files.js';
import { guardSite } from './password-gate.js';

const view = document.getElementById('view');

function setActiveNav(route) {
  document.querySelectorAll('[data-route]').forEach((link) => {
    const active = link.dataset.route === route;
    link.classList.toggle('active', active);
    if (active) link.setAttribute('aria-current', 'page');
    else link.removeAttribute('aria-current');
  });
  document.body.dataset.route = route;
}

function updateShellLabels() {
  const settingsButtons = [document.getElementById('topbarSettings'), document.getElementById('sidebarSettings')];
  settingsButtons.forEach((button) => {
    if (!button) return;
    button.setAttribute('aria-label', t('nav.settings'));
    button.setAttribute('title', t('nav.settings'));
  });
  const memoriesLink = document.querySelector('.topbar-actions a[data-route="memories"]');
  if (memoriesLink) {
    memoriesLink.setAttribute('aria-label', t('nav.memories'));
    memoriesLink.setAttribute('title', t('nav.memories'));
  }
  const footer = document.querySelector('.side-footer span:last-child');
  if (footer) footer.textContent = navigator.onLine === false ? t('toasts.offline') : t('app.onlineReady');
}

function renderError(error) {
  console.error(error);
  view.innerHTML = `
    <div class="empty-state app-error">
      <span class="empty-icon"><svg class="ui-icon"><use href="#i-alert"></use></svg></span>
      <h2>${t('common.error')}</h2>
      <p>${t('lectures.errorMessage')}</p>
      <div class="empty-actions">
        <button class="btn btn-primary" type="button" id="appReload">${t('common.retry')}</button>
      </div>
    </div>`;
  view.querySelector('#appReload')?.addEventListener('click', () => window.location.reload());
}

function renderRoute({ preserveScroll = false } = {}) {
  const { route, params } = currentRoute();
  const scrollY = window.scrollY;
  try {
    if (route === 'home') renderHome(view);
    else if (route === 'lectures') renderLibrary(view, { root: 'lectures', subject: params.subject || params.path || '' });
    else if (route === 'tools') renderLibrary(view, { root: 'tools', path: params.path || '' });
    else if (route === 'assistant') renderAssistant(view);
    else if (route === 'videos') renderVideos(view);
    else if (route === 'memories') renderMemories(view);
    else renderHome(view);
    setActiveNav(route);
    view.classList.remove('route-enter');
    void view.offsetWidth;
    view.classList.add('route-enter');
    if (preserveScroll) window.scrollTo({ top: scrollY });
    else window.scrollTo({ top: 0 });
  } catch (error) {
    renderError(error);
  }
}

function bindShell() {
  document.getElementById('topbarSettings')?.addEventListener('click', openSettings);
  document.getElementById('sidebarSettings')?.addEventListener('click', openSettings);
  document.getElementById('sidebarOpenPdf')?.addEventListener('click', () => {
    openLocalFilePicker({ accept: '.pdf,application/pdf' });
  });

  window.addEventListener('hashchange', () => renderRoute());
  window.addEventListener('app:settings-changed', () => {
    applyAppearance(state.settings);
    applyTranslations(document);
    updateShellLabels();
    renderRoute({ preserveScroll: true });
  });
  window.addEventListener('app:data-changed', () => {
    renderRoute({ preserveScroll: true });
  });
  window.addEventListener('online', () => {
    document.documentElement.classList.remove('is-offline');
    updateShellLabels();
    showToast(t('app.onlineReady'), 'success', 1800);
  });
  window.addEventListener('offline', () => {
    document.documentElement.classList.add('is-offline');
    updateShellLabels();
    showToast(t('toasts.offline'), 'info', 2600);
  });

  if (navigator.onLine === false) document.documentElement.classList.add('is-offline');
}

function registerServiceWorker() {
  if (!('serviceWorker' in navigator)) return;
  if (!/^https?:$/.test(window.location.protocol)) return;
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('sw.js').catch(() => {
      /* offline mode remains available through the browser cache */
    });
  });
}

function init() {
  loadSettings();
  loadConversations();
  loadVideoState();
  applyAppearance(state.settings);
  applyTranslations(document);
  updateShellLabels();
  if (!window.location.hash) {
    try { window.history.replaceState(null, '', `${window.location.pathname}${window.location.search}#home`); } catch { /* ignore */ }
  }
  bindShell();
  renderRoute();
  registerServiceWorker();
  if (!storageAvailable()) {
    showToast(t('settings.storageNote'), 'error', 5000);
  }
}

async function boot() {
  loadSettings();
  applyAppearance(state.settings);
  applyTranslations(document);
  await guardSite();
  init();
}

boot();
