/* مكتبة المحاضرات والأدوات: محاضرات مرتبة حسب المواد، بحث، وفتح الملفات. */
import { t } from './i18n.js';
import {
  fetchContents, fetchTree, searchAll, repoIsConfigured, GithubError
} from './github.js';
import {
  icon, escapeHtml, escapeAttr, showToast, formatBytes, fileKind, kindInfo,
  labelForKind, normalizePath, joinPath, parentPath, debounce
} from './utils.js';
import { openItem, openFileActions, openLocalFilePicker, handleLocalFile } from './files.js';
import { navigate } from './nav.js';
import { openSettings } from './settings.js';
import { SUBJECTS } from './data.js';

const ROOTS = {
  lectures: { base: '', titleKey: 'lectures.title', subKey: 'lectures.subtitle' },
  tools: { base: 'Tools', titleKey: 'nav.tools', subKey: 'home.workspaceToolsSub' }
};

const NON_LECTURE_ROOTS = new Set(['Tools', 'Student memories', 'password']);

function errorKey(error) {
  const code = error instanceof GithubError ? error.code : 'bad_response';
  switch (code) {
    case 'rate_limit': return 'repo.rateLimit';
    case 'not_found': return 'repo.notFound';
    case 'unauthorized': return 'repo.unauthorized';
    case 'forbidden': return 'repo.forbidden';
    case 'network': return 'repo.network';
    case 'offline': return 'repo.noCache';
    case 'not_configured': return 'lectures.repoNotConfigured';
    default: return 'repo.badResponse';
  }
}

function repoIsOffline(error) {
  return error?.code === 'offline';
}

function subjectForPath(path) {
  const first = normalizePath(path).split('/')[0];
  return SUBJECTS.find((subject) => subject.folder === first) || null;
}

function isLectureFile(item) {
  if (!item || item.type === 'dir' || item.type === 'tree') return false;
  const clean = normalizePath(item.path || '');
  if (!clean) return false;
  const parts = clean.split('/');
  const first = parts[0];
  if (!first || NON_LECTURE_ROOTS.has(first)) return false;
  if (parts.some((part) => part.startsWith('.'))) return false;
  return true;
}

function sortFiles(a, b) {
  return String(a.path || a.name || '').localeCompare(String(b.path || b.name || ''), undefined, {
    numeric: true,
    sensitivity: 'base'
  });
}

function buildLectureGroups(entries) {
  const groups = new Map(SUBJECTS.map((subject) => [subject.folder, { subject, files: [] }]));
  const other = { subject: null, files: [] };
  entries.filter(isLectureFile).forEach((item) => {
    const subject = subjectForPath(item.path);
    const group = subject ? groups.get(subject.folder) : other;
    if (group) group.files.push(item);
  });
  const ordered = SUBJECTS.map((subject) => groups.get(subject.folder)).filter((group) => group.files.length);
  if (other.files.length) ordered.push(other);
  ordered.forEach((group) => group.files.sort(sortFiles));
  return ordered;
}

export function renderLibrary(view, options = {}) {
  const root = options.root === 'tools' ? 'tools' : 'lectures';
  const meta = ROOTS[root];
  view.dataset.route = root;
  const route = root;
  const base = meta.base;

  let path = normalizePath(options.path || base);
  if (root === 'tools') {
    path = path && path !== 'Tools' && !path.startsWith('Tools/') ? joinPath('Tools', path) : path;
    if (!path) path = 'Tools';
  }

  const requestedSubject = root === 'lectures'
    ? normalizePath(options.subject || options.path || '')
    : '';
  const selectedSubject = root === 'lectures'
    ? SUBJECTS.find((subject) => (
      requestedSubject === subject.folder || requestedSubject.startsWith(`${subject.folder}/`)
    )) || null
    : null;
  const selectedPrefix = selectedSubject ? normalizePath(requestedSubject || selectedSubject.folder) : '';

  let lectureGroups = [];
  let folderItems = [];
  let searchEntries = null;
  let mode = 'folder';
  let query = '';
  let offline = false;
  let error = null;
  let repoSetup = false;
  let dragDepth = 0;

  const pageTitle = selectedSubject ? t(selectedSubject.nameKey) : t(meta.titleKey);
  const pageSubtitle = selectedSubject ? t('lectures.subjectSubtitle') : t(meta.subKey);
  const canGoBack = Boolean(selectedSubject) || (root === 'tools' && path !== base);
  const searchPlaceholder = root === 'lectures' ? t('lectures.searchLectures') : t('lectures.searchPlaceholder');

  view.innerHTML = `
    <section class="screen library-screen">
      <header class="page-head library-page-head">
        <div class="page-heading">
          <span class="eyebrow">${escapeHtml(t('lectures.library'))}</span>
          <h1 class="page-title">${escapeHtml(pageTitle)}</h1>
          <p class="page-subtitle">${escapeHtml(pageSubtitle)}</p>
        </div>
        <div class="page-actions">
          ${canGoBack ? `<button class="btn btn-secondary library-back" type="button">${icon('i-arrow-left', 'rtl-flip')}<span>${escapeHtml(selectedSubject ? t('lectures.allLectures') : t('common.back'))}</span></button>` : ''}
          <button class="btn btn-secondary library-open-local" type="button">${icon('i-upload')}<span>${escapeHtml(t('lectures.openLocalShort'))}</span></button>
          <button class="icon-btn library-refresh" type="button" aria-label="${escapeAttr(t('common.refresh'))}" title="${escapeAttr(t('common.refresh'))}">${icon('i-refresh')}</button>
        </div>
      </header>

      <div class="library-toolbar">
        <div class="search-box">
          ${icon('i-search', 'search-box-icon')}
          <input class="search-input library-search" type="search" placeholder="${escapeAttr(searchPlaceholder)}" autocomplete="off" spellcheck="false">
          <button class="search-clear hidden" type="button" aria-label="${escapeAttr(t('common.clear'))}">${icon('i-x')}</button>
          <button class="btn btn-secondary btn-sm library-search-all" type="button">${icon('i-search')}<span>${escapeHtml(t('lectures.searchAllShort'))}</span></button>
        </div>
      </div>

      <div class="library-notice hidden"></div>
      <div class="search-mode-bar hidden"></div>
      <div class="library-list" aria-live="polite"></div>
      <footer class="library-foot">
        <span>${icon('i-shield')}${escapeHtml(t('lectures.localNote'))}</span>
        <span>${escapeHtml(t('lectures.refreshNote'))}</span>
      </footer>
      <div class="drop-overlay">
        <div class="drop-card">${icon('i-upload')}<strong>${escapeHtml(t('lectures.dropActive'))}</strong><small>${escapeHtml(t('lectures.openLocalHint'))}</small></div>
      </div>
    </section>`;

  const listEl = view.querySelector('.library-list');
  const noticeEl = view.querySelector('.library-notice');
  const searchInput = view.querySelector('.library-search');
  const searchClear = view.querySelector('.search-clear');
  const searchAllBtn = view.querySelector('.library-search-all');
  const refreshBtn = view.querySelector('.library-refresh');
  const openLocalBtn = view.querySelector('.library-open-local');
  const backBtn = view.querySelector('.library-back');
  const searchModeBar = view.querySelector('.search-mode-bar');

  function setNotice(kind, text) {
    noticeEl.className = `library-notice ${kind || 'hidden'}`;
    if (!text) {
      noticeEl.innerHTML = '';
      noticeEl.classList.add('hidden');
      return;
    }
    noticeEl.innerHTML = `${icon(kind === 'offline' ? 'i-cloud-off' : kind === 'error' ? 'i-alert' : 'i-info')}<span>${escapeHtml(text)}</span>`;
  }

  function renderLoading() {
    setNotice('', '');
    searchModeBar.classList.add('hidden');
    const rows = Array.from({ length: 8 }, (_, i) => `
      <div class="skeleton-row" style="--delay:${i * 35}ms">
        <span class="skeleton skeleton-icon"></span>
        <span class="skeleton-lines"><span class="skeleton skeleton-line w60"></span><span class="skeleton skeleton-line w30"></span></span>
      </div>`).join('');
    listEl.innerHTML = `<div class="library-skeleton">${rows}</div>`;
  }

  function renderSetup() {
    repoSetup = true;
    listEl.innerHTML = `
      <div class="empty-state setup-state">
        <span class="empty-icon">${icon('i-book')}</span>
        <h2>${escapeHtml(t('lectures.repoSetupTitle'))}</h2>
        <p>${escapeHtml(t('lectures.repoSetupMessage'))}</p>
        <div class="empty-actions">
          <button class="btn btn-primary settings-link" type="button">${icon('i-settings')}<span>${escapeHtml(t('common.openSettings'))}</span></button>
          <button class="btn btn-secondary open-local-empty" type="button">${icon('i-upload')}<span>${escapeHtml(t('lectures.openLocal'))}</span></button>
        </div>
      </div>`;
    listEl.querySelector('.settings-link').addEventListener('click', openSettings);
    listEl.querySelector('.open-local-empty').addEventListener('click', openLocal);
  }

  function renderError(err) {
    const message = t(errorKey(err));
    const offlineNoCache = repoIsOffline(err);
    listEl.innerHTML = `
      <div class="empty-state error-state">
        <span class="empty-icon">${icon(offlineNoCache ? 'i-cloud-off' : 'i-alert')}</span>
        <h2>${escapeHtml(offlineNoCache ? t('repo.noCache') : t('lectures.errorTitle'))}</h2>
        <p>${escapeHtml(message)}</p>
        <div class="empty-actions">
          <button class="btn btn-primary retry-library" type="button">${icon('i-refresh')}<span>${escapeHtml(t('common.retry'))}</span></button>
          <button class="btn btn-secondary settings-link" type="button">${icon('i-settings')}<span>${escapeHtml(t('common.openSettings'))}</span></button>
        </div>
      </div>`;
    listEl.querySelector('.retry-library').addEventListener('click', () => load({ force: true }));
    listEl.querySelector('.settings-link').addEventListener('click', openSettings);
    if (err?.code === 'rate_limit' || err?.code === 'unauthorized' || err?.code === 'forbidden') {
      setNotice('offline', t('repo.apiNote'));
    } else {
      setNotice('', '');
    }
  }

  function fileMeta(item) {
    const kind = fileKind(item.name || item.path || '');
    const pieces = [labelForKind(kind)];
    if (item.size) pieces.push(formatBytes(item.size));
    return pieces.join(' · ');
  }

  function rowHtml(item, { search = false, showSubject = false } = {}) {
    const isDir = item.type === 'dir' || item.type === 'tree';
    if (isDir) {
      return `
        <div class="library-row is-folder" data-path="${escapeAttr(item.path)}" data-dir="1" role="button" tabindex="0">
          <span class="row-icon tone-folder">${icon('i-folder')}</span>
          <span class="row-copy">
            <strong>${escapeHtml(item.name)}</strong>
            <small>${escapeHtml(t('lectures.folder'))}</small>
          </span>
          ${icon('i-chevron-right', 'row-chevron')}
        </div>`;
    }
    const kind = fileKind(item.name || item.path || '');
    const info = kindInfo(kind);
    const subject = showSubject ? subjectForPath(item.path) : null;
    const tag = search && subject ? `<span class="row-tag">${escapeHtml(t(subject.nameKey))}</span>` : '';
    return `
      <div class="library-row is-file" data-path="${escapeAttr(item.path)}" data-file="1" role="button" tabindex="0">
        <span class="row-icon tone-${escapeAttr(info.tone)}">${icon(info.icon)}</span>
        <span class="row-copy">
          <strong>${escapeHtml(item.name)}</strong>
          <small>${escapeHtml(fileMeta(item))}${tag}</small>
        </span>
        <button class="icon-btn row-more" type="button" data-more="${escapeAttr(item.path)}" aria-label="${escapeAttr(t('file.actions'))}" title="${escapeAttr(t('common.more'))}">${icon('i-more')}</button>
      </div>`;
  }

  function bindRows(container, items) {
    container.querySelectorAll('.library-row').forEach((row) => {
      const item = items.find((x) => x.path === row.dataset.path);
      if (!item) return;
      const openRow = () => {
        if (item.type === 'dir' || item.type === 'tree') {
          searchInput.value = '';
          query = '';
          mode = 'folder';
          searchEntries = null;
          navigate(route, { path: item.path });
        } else {
          openItem(item);
        }
      };
      row.addEventListener('click', (event) => {
        if (event.target.closest('.row-more')) return;
        openRow();
      });
      row.addEventListener('keydown', (event) => {
        if (event.key === 'Enter' || event.key === ' ') {
          event.preventDefault();
          openRow();
        }
      });
      const more = row.querySelector('.row-more');
      more?.addEventListener('click', (event) => {
        event.stopPropagation();
        openFileActions(item);
      });
    });
  }

  function renderEmpty(kind = 'empty') {
    const title = kind === 'search' ? t('lectures.emptySearchTitle') : t('lectures.emptyTitle');
    const message = kind === 'search' ? t('lectures.emptySearchMessage') : t('lectures.emptyMessage');
    listEl.innerHTML = `
      <div class="empty-state">
        <span class="empty-icon">${icon(kind === 'search' ? 'i-search' : 'i-book')}</span>
        <h2>${escapeHtml(title)}</h2>
        <p>${escapeHtml(message)}</p>
        ${kind === 'search' ? `<div class="empty-actions"><button class="btn btn-primary search-all-empty" type="button">${icon('i-search')}<span>${escapeHtml(t('lectures.searchAllShort'))}</span></button></div>` : ''}
      </div>`;
    listEl.querySelector('.search-all-empty')?.addEventListener('click', runSearchAll);
  }

  function inLectureScope(item) {
    if (!selectedSubject) return true;
    const clean = normalizePath(item.path);
    return clean === selectedPrefix || clean.startsWith(`${selectedPrefix}/`);
  }

  function renderLectureSections() {
    const q = query.trim().toLowerCase();
    let groups = lectureGroups.filter((group) => !selectedSubject || group.subject?.folder === selectedSubject.folder);
    if (selectedSubject) {
      groups = groups
        .map((group) => ({ ...group, files: group.files.filter(inLectureScope) }))
        .filter((group) => group.files.length);
    }
    if (q) {
      groups = groups
        .map((group) => ({
          ...group,
          files: group.files.filter((item) => (
            item.name.toLowerCase().includes(q) || item.path.toLowerCase().includes(q)
          ))
        }))
        .filter((group) => group.files.length);
    }
    if (!groups.length) {
      renderEmpty(q ? 'search' : 'empty');
      return;
    }
    const allFiles = [];
    listEl.innerHTML = `<div class="lecture-sections">${groups.map((group) => {
      const subject = group.subject;
      const name = subject ? t(subject.nameKey) : t('lectures.otherLectures');
      const iconName = subject?.icon || 'i-book';
      const color = subject?.color || 'var(--primary)';
      allFiles.push(...group.files);
      return `
        <section class="lecture-section">
          <div class="lecture-section-head" style="--subject:${escapeAttr(color)}">
            <span class="lecture-section-icon">${icon(iconName)}</span>
            <span class="lecture-section-copy">
              <strong>${escapeHtml(name)}</strong>
              <small>${escapeHtml(t('lectures.lectureCount', { count: group.files.length }))}</small>
            </span>
          </div>
          <div class="library-rows">${group.files.map((item) => rowHtml(item)).join('')}</div>
        </section>`;
    }).join('')}</div>`;
    bindRows(listEl, allFiles);
  }

  function renderList() {
    if (repoSetup) return;
    if (error) return;
    if (mode === 'search') {
      const results = searchEntries || [];
      searchModeBar.classList.remove('hidden');
      searchModeBar.innerHTML = `
        <div>
          <span class="eyebrow">${escapeHtml(t('lectures.searchAllResults'))}</span>
          <strong>${escapeHtml(t('lectures.resultsFor', { query }))}</strong>
          <small>${escapeHtml(t('videos.searchResultsCount', { count: results.length }))}</small>
        </div>
        <button class="btn btn-secondary btn-sm leave-search" type="button">${icon('i-arrow-left')}<span>${escapeHtml(t('common.back'))}</span></button>`;
      searchModeBar.querySelector('.leave-search').addEventListener('click', () => {
        mode = 'folder';
        searchEntries = null;
        searchModeBar.classList.add('hidden');
        renderList();
      });
      if (!results.length) {
        listEl.innerHTML = `
          <div class="empty-state">
            <span class="empty-icon">${icon('i-search')}</span>
            <h2>${escapeHtml(t('lectures.noResults'))}</h2>
            <p>${escapeHtml(t('lectures.noResultsHint'))}</p>
            <div class="empty-actions">
              <button class="btn btn-secondary leave-empty-search" type="button">${icon('i-arrow-left')}<span>${escapeHtml(t('common.back'))}</span></button>
            </div>
          </div>`;
        listEl.querySelector('.leave-empty-search').addEventListener('click', () => {
          mode = 'folder';
          searchEntries = null;
          searchModeBar.classList.add('hidden');
          renderList();
        });
        return;
      }
      listEl.innerHTML = `<div class="library-rows">${results.map((item) => rowHtml(item, { search: true, showSubject: root === 'lectures' })).join('')}</div>`;
      bindRows(listEl, results);
      return;
    }
    searchModeBar.classList.add('hidden');
    if (root === 'lectures') {
      renderLectureSections();
      return;
    }
    const q = query.trim().toLowerCase();
    const visible = q ? folderItems.filter((item) => item.name.toLowerCase().includes(q) || item.path.toLowerCase().includes(q)) : folderItems;
    if (!visible.length) {
      renderEmpty(q ? 'search' : 'empty');
      return;
    }
    listEl.innerHTML = `
      <div class="library-list-head">
        <span>${escapeHtml(t('lectures.filesAndFolders'))}</span>
        <span class="chip chip-soft">${escapeHtml(t('lectures.itemsCount', { count: visible.length }))}</span>
      </div>
      <div class="library-rows">${visible.map((item) => rowHtml(item)).join('')}</div>`;
    bindRows(listEl, visible);
  }

  async function load({ force = false } = {}) {
    if (!repoIsConfigured()) {
      repoSetup = true;
      setNotice('', '');
      renderSetup();
      return;
    }
    repoSetup = false;
    error = null;
    renderLoading();
    refreshBtn.classList.add('is-spinning');
    refreshBtn.disabled = true;
    try {
      if (root === 'lectures') {
        const result = await fetchTree({ force });
        lectureGroups = buildLectureGroups(result.entries || []);
        folderItems = lectureGroups.flatMap((group) => group.files);
        offline = Boolean(result.offline || result.stale);
      } else {
        const result = await fetchContents(path, { force });
        folderItems = result.items;
        offline = Boolean(result.offline || result.stale);
      }
      if (offline) setNotice('offline', t('lectures.offlineCache'));
      else setNotice('', '');
      if (force) showToast(t('lectures.refreshSuccess'), 'success');
      renderList();
    } catch (err) {
      error = err;
      folderItems = [];
      lectureGroups = [];
      repoSetup = err?.code === 'not_configured';
      if (repoSetup) renderSetup();
      else renderError(err);
      if (force) showToast(t('toasts.githubError'), 'error');
    } finally {
      refreshBtn.classList.remove('is-spinning');
      refreshBtn.disabled = false;
    }
  }

  async function runSearchAll() {
    const searchQuery = searchInput.value.trim();
    if (!searchQuery) {
      searchInput.focus();
      showToast(t('lectures.searchPlaceholder'), 'info');
      return;
    }
    query = searchQuery;
    mode = 'search';
    error = null;
    setNotice('', '');
    searchModeBar.classList.remove('hidden');
    searchModeBar.innerHTML = `<div class="search-loading"><span class="spinner"></span><span>${escapeHtml(t('lectures.searching'))}</span></div>`;
    listEl.innerHTML = `<div class="library-skeleton">${Array.from({ length: 6 }, (_, i) => `<div class="skeleton-row" style="--delay:${i * 35}ms"><span class="skeleton skeleton-icon"></span><span class="skeleton-lines"><span class="skeleton skeleton-line w70"></span><span class="skeleton skeleton-line w40"></span></span></div>`).join('')}</div>`;
    searchAllBtn.disabled = true;
    try {
      const result = await searchAll(query);
      if (mode !== 'search' || query !== searchQuery) return;
      searchEntries = root === 'lectures'
        ? (result.entries || []).filter((entry) => isLectureFile(entry) && inLectureScope(entry))
        : (result.entries || []);
      if (result.offline) setNotice('offline', t('lectures.offlineCache'));
      renderList();
    } catch (err) {
      mode = 'folder';
      searchEntries = null;
      error = err;
      renderError(err);
    } finally {
      searchAllBtn.disabled = false;
    }
  }

  async function openLocal() {
    await openLocalFilePicker({
      accept: '.pdf,image/*,text/*,.md,.doc,.docx,.ppt,.pptx,.xls,.xlsx,.zip,.apk,video/*,audio/*'
    });
  }

  const debouncedFilter = debounce(() => {
    if (mode === 'search') return;
    renderList();
  }, 100);

  searchInput.addEventListener('input', () => {
    query = searchInput.value;
    searchClear.classList.toggle('hidden', !query);
    if (mode === 'folder') debouncedFilter();
  });
  searchInput.addEventListener('keydown', (event) => {
    if (event.key === 'Enter') {
      event.preventDefault();
      if (mode === 'folder' && folderItems.some((item) => item.name.toLowerCase().includes(query.trim().toLowerCase()))) {
        renderList();
      } else {
        runSearchAll();
      }
    }
  });
  searchClear.addEventListener('click', () => {
    query = '';
    searchInput.value = '';
    searchClear.classList.add('hidden');
    if (mode === 'search') {
      mode = 'folder';
      searchEntries = null;
    }
    renderList();
    searchInput.focus();
  });
  searchAllBtn.addEventListener('click', runSearchAll);
  refreshBtn.addEventListener('click', () => load({ force: true }));
  openLocalBtn.addEventListener('click', openLocal);
  backBtn?.addEventListener('click', () => {
    if (selectedSubject) {
      navigate('lectures');
      return;
    }
    const parent = parentPath(path);
    navigate('tools', parent && parent !== base ? { path: parent } : {});
  });

  view.addEventListener('dragenter', (event) => {
    if (!event.dataTransfer?.types?.includes('Files')) return;
    dragDepth += 1;
    view.classList.add('is-dragging');
    view.querySelector('.drop-overlay')?.classList.add('visible');
  });
  view.addEventListener('dragover', (event) => {
    if (event.dataTransfer?.types?.includes('Files')) {
      event.preventDefault();
      event.dataTransfer.dropEffect = 'copy';
    }
  });
  view.addEventListener('dragleave', () => {
    dragDepth = Math.max(0, dragDepth - 1);
    if (!dragDepth) {
      view.classList.remove('is-dragging');
      view.querySelector('.drop-overlay')?.classList.remove('visible');
    }
  });
  view.addEventListener('drop', async (event) => {
    if (!event.dataTransfer?.files?.length) return;
    event.preventDefault();
    dragDepth = 0;
    view.classList.remove('is-dragging');
    view.querySelector('.drop-overlay')?.classList.remove('visible');
    await handleLocalFile(event.dataTransfer.files[0]);
  });

  load();
}
