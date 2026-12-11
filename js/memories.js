/* معرض ذكريات الطلاب من مجلد Student memories. */
import { t } from './i18n.js';
import { fetchContents, repoIsConfigured, GithubError, fileRawUrl, repoWebUrl } from './github.js';
import { icon, escapeHtml, escapeAttr, showToast, fileKind, baseName } from './utils.js';
import { openImageViewer } from './ui.js';
import { openSettings } from './settings.js';

function errorMessage(error) {
  const code = error instanceof GithubError ? error.code : 'bad_response';
  if (code === 'not_found') return t('repo.notFound');
  if (code === 'rate_limit') return t('repo.rateLimit');
  if (code === 'offline') return t('repo.noCache');
  if (code === 'network') return t('repo.network');
  if (code === 'unauthorized') return t('repo.unauthorized');
  if (code === 'forbidden') return t('repo.forbidden');
  if (code === 'not_configured') return t('lectures.repoSetupMessage');
  return t('repo.badResponse');
}

export function renderMemories(view) {
  view.dataset.route = 'memories';
  let images = [];
  let loading = false;
  let offline = false;
  let error = null;
  let setup = !repoIsConfigured();

  view.innerHTML = `
    <section class="screen memories-screen">
      <header class="page-head memories-page-head">
        <div class="page-heading">
          <span class="eyebrow">${escapeHtml(t('memories.folder'))}</span>
          <h1 class="page-title">${escapeHtml(t('memories.title'))}</h1>
          <p class="page-subtitle">${escapeHtml(t('memories.subtitle'))}</p>
        </div>
        <div class="page-actions">
          <button class="icon-btn memories-github" type="button" aria-label="${escapeAttr(t('lectures.viewOnGithub'))}" title="${escapeAttr(t('lectures.viewOnGithub'))}">${icon('i-github')}</button>
          <button class="btn btn-secondary memories-refresh" type="button">${icon('i-refresh')}<span>${escapeHtml(t('memories.refresh'))}</span></button>
        </div>
      </header>
      <div class="memories-notice hidden"></div>
      <div class="memories-gallery" aria-live="polite"></div>
      <footer class="memories-foot">
        <span>${icon('i-gallery')}${escapeHtml(t('memories.sourceNote'))}</span>
        <span>${escapeHtml(t('videos.historyNote'))}</span>
      </footer>
    </section>`;

  const gallery = view.querySelector('.memories-gallery');
  const refreshBtn = view.querySelector('.memories-refresh');
  const notice = view.querySelector('.memories-notice');
  const githubBtn = view.querySelector('.memories-github');

  function setNotice(kind, text) {
    notice.className = `memories-notice ${kind || 'hidden'}`;
    notice.innerHTML = text ? `${icon(kind === 'offline' ? 'i-cloud-off' : 'i-info')}<span>${escapeHtml(text)}</span>` : '';
  }

  function skeleton() {
    gallery.innerHTML = `<div class="memories-grid">${Array.from({ length: 8 }, (_, i) => `<div class="memory-skeleton skeleton" style="--delay:${i * 45}ms"></div>`).join('')}</div>`;
  }

  function emptyState(isSetup = false) {
    gallery.innerHTML = `
      <div class="empty-state memories-empty">
        <span class="empty-icon">${icon('i-gallery')}</span>
        <h2>${escapeHtml(isSetup ? t('lectures.repoSetupTitle') : t('memories.emptyTitle'))}</h2>
        <p>${escapeHtml(isSetup ? t('lectures.repoSetupMessage') : t('memories.emptyMessage'))}</p>
        <div class="empty-actions">
          ${isSetup ? `<button class="btn btn-primary memories-settings" type="button">${icon('i-settings')}<span>${escapeHtml(t('common.openSettings'))}</span></button>` : ''}
          <button class="btn btn-secondary memories-retry" type="button">${icon('i-refresh')}<span>${escapeHtml(t('common.retry'))}</span></button>
        </div>
      </div>`;
    gallery.querySelector('.memories-settings')?.addEventListener('click', openSettings);
    gallery.querySelector('.memories-retry')?.addEventListener('click', () => load({ force: true }));
  }

  function errorState(err) {
    gallery.innerHTML = `
      <div class="empty-state memories-empty error-state">
        <span class="empty-icon">${icon('i-alert')}</span>
        <h2>${escapeHtml(t('common.error'))}</h2>
        <p>${escapeHtml(errorMessage(err))}</p>
        <div class="empty-actions">
          <button class="btn btn-primary memories-retry" type="button">${icon('i-refresh')}<span>${escapeHtml(t('common.retry'))}</span></button>
        </div>
      </div>`;
    gallery.querySelector('.memories-retry').addEventListener('click', () => load({ force: true }));
  }

  function renderGallery() {
    setNotice(offline ? 'offline' : '', offline ? t('lectures.offlineCache') : '');
    if (!images.length) {
      emptyState(false);
      return;
    }
    gallery.innerHTML = `
      <div class="memories-count"><span class="chip chip-soft">${escapeHtml(t('memories.count', { count: images.length }))}</span></div>
      <div class="memories-grid">
        ${images.map((item, index) => `
          <button class="memory-card" type="button" data-memory="${index}" aria-label="${escapeAttr(item.name || t('memories.open'))}">
            <span class="memory-image-wrap">
              <img src="${escapeAttr(fileRawUrl(item))}" alt="${escapeAttr(item.name || t('memories.imageAlt'))}" loading="lazy" decoding="async">
              <span class="memory-zoom">${icon('i-expand')}</span>
            </span>
            <span class="memory-caption"><strong>${escapeHtml(item.name || t('memories.image'))}</strong><small>${escapeHtml(item.path || '')}</small></span>
          </button>`).join('')}
      </div>`;
    gallery.querySelectorAll('.memory-card').forEach((card) => {
      card.addEventListener('click', () => {
        const index = Number(card.dataset.memory) || 0;
        openImageViewer(images.map((item) => ({ url: fileRawUrl(item), name: item.name })), index);
      });
    });
    gallery.querySelectorAll('img').forEach((img) => {
      img.addEventListener('error', () => {
        img.closest('.memory-card')?.classList.add('broken');
      });
    });
  }

  async function collectImages(path, { force = false, depth = 0 } = {}) {
    const result = await fetchContents(path, { force });
    if (result.offline || result.stale) offline = true;
    const dirs = [];
    for (const item of result.items) {
      if (item.type === 'dir' || item.type === 'tree') {
        if (depth < 2) dirs.push(item.path);
        continue;
      }
      if (fileKind(item.name) === 'image') images.push(item);
    }
    for (const dir of dirs) {
      await collectImages(dir, { force, depth: depth + 1 });
    }
  }

  async function load({ force = false } = {}) {
    if (loading) return;
    if (!repoIsConfigured()) {
      setup = true;
      setNotice('', '');
      emptyState(true);
      return;
    }
    loading = true;
    setup = false;
    error = null;
    offline = false;
    images = [];
    skeleton();
    refreshBtn.disabled = true;
    refreshBtn.classList.add('is-spinning');
    setNotice('', '');
    try {
      await collectImages('Student memories', { force });
      renderGallery();
      if (force) showToast(t('lectures.refreshSuccess'), 'success');
    } catch (err) {
      error = err;
      errorState(err);
    } finally {
      loading = false;
      refreshBtn.disabled = false;
      refreshBtn.classList.remove('is-spinning');
    }
  }

  refreshBtn.addEventListener('click', () => load({ force: true }));
  githubBtn.addEventListener('click', () => {
    if (!repoIsConfigured()) {
      openSettings();
      return;
    }
    window.open(repoWebUrl('Student memories'), '_blank', 'noopener,noreferrer');
  });

  load();
}
