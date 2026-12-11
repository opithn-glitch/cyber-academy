/* مكتبة الفيديوهات المنتقاة وقوائم المفضلة والمشاهدة لاحقاً. */
import { t } from './i18n.js';
import { VIDEO_ITEMS, VIDEO_CATEGORIES, videoThumb } from './data.js';
import {
  state, loadVideoState, toggleFavorite, toggleWatchLater, addHistory,
  isFavorite, isWatchLater, clearWatchHistory
} from './store.js';
import {
  icon, escapeHtml, escapeAttr, showToast, formatViews, openExternal, relTime
} from './utils.js';
import { openVideoModal, confirmDialog } from './ui.js';
import { openLocalFilePicker } from './files.js';
import { navigate } from './nav.js';

const SAVED_TABS = [
  { id: 'all', labelKey: 'videos.all', icon: 'i-play' },
  { id: 'favorites', labelKey: 'videos.favorites', icon: 'i-bookmark' },
  { id: 'watchLater', labelKey: 'videos.watchLater', icon: 'i-clock' },
  { id: 'history', labelKey: 'videos.history', icon: 'i-history' }
];

function categoryLabel(categoryId) {
  const category = VIDEO_CATEGORIES.find((item) => item.id === categoryId);
  return category ? t(category.labelKey) : categoryId;
}

function baseVideos(savedView) {
  if (savedView === 'favorites') {
    return state.favorites.map((id) => VIDEO_ITEMS.find((v) => v.id === id)).filter(Boolean);
  }
  if (savedView === 'watchLater') {
    return state.watchLater.map((id) => VIDEO_ITEMS.find((v) => v.id === id)).filter(Boolean);
  }
  if (savedView === 'history') {
    return state.history.map((entry) => {
      const video = VIDEO_ITEMS.find((v) => v.id === entry.id);
      return video ? { ...video, watchedAt: entry.watchedAt } : null;
    }).filter(Boolean);
  }
  return [...VIDEO_ITEMS];
}

export function renderVideos(view) {
  view.dataset.route = 'videos';
  loadVideoState();
  let category = 'all';
  let savedView = 'all';
  let query = '';
  let lastList = [];

  const tabsHtml = SAVED_TABS.map((tab) => `
    <button class="saved-tab ${tab.id === savedView ? 'active' : ''}" type="button" data-saved="${tab.id}">
      ${icon(tab.icon)}
      <span>${escapeHtml(t(tab.labelKey))}</span>
      <small class="saved-count" data-count="${tab.id}"></small>
    </button>`).join('');

  const categoriesHtml = VIDEO_CATEGORIES.map((cat) => `
    <button class="category-chip ${cat.id === category ? 'active' : ''}" type="button" data-category="${cat.id}">
      ${icon(cat.icon)}<span>${escapeHtml(t(cat.labelKey))}</span>
    </button>`).join('');

  view.innerHTML = `
    <section class="screen videos-screen">
      <header class="page-head videos-page-head">
        <div class="page-heading">
          <span class="eyebrow">${escapeHtml(t('videos.categories'))}</span>
          <h1 class="page-title">${escapeHtml(t('videos.title'))}</h1>
          <p class="page-subtitle">${escapeHtml(t('videos.subtitle'))}</p>
        </div>
        <div class="page-actions">
          <button class="btn btn-secondary videos-open-local" type="button">${icon('i-upload')}<span>${escapeHtml(t('videos.importLocal'))}</span></button>
        </div>
      </header>

      <div class="videos-toolbar">
        <div class="search-box">
          ${icon('i-search', 'search-box-icon')}
          <input class="search-input videos-search" type="search" placeholder="${escapeAttr(t('videos.searchPlaceholder'))}" autocomplete="off" spellcheck="false">
          <button class="search-clear hidden" type="button" aria-label="${escapeAttr(t('common.clear'))}">${icon('i-x')}</button>
        </div>
        <button class="btn btn-ghost youtube-search-btn" type="button">${icon('i-youtube')}<span>${escapeHtml(t('videos.searchOnYouTube'))}</span></button>
      </div>

      <div class="saved-tabs">${tabsHtml}</div>
      <div class="category-scroll">${categoriesHtml}</div>

      <div class="videos-summary">
        <span class="videos-count"></span>
        <span class="videos-curated">${icon('i-shield')}${escapeHtml(t('videos.curatedNote'))}</span>
      </div>

      <div class="videos-grid" aria-live="polite"></div>
      <footer class="videos-foot">
        <span>${icon('i-info')}${escapeHtml(t('videos.qualityNote'))}</span>
        <span>${escapeHtml(t('videos.historyNote'))}</span>
      </footer>
    </section>`;

  const grid = view.querySelector('.videos-grid');
  const countEl = view.querySelector('.videos-count');
  const searchInput = view.querySelector('.videos-search');
  const searchClear = view.querySelector('.search-clear');
  const openLocal = view.querySelector('.videos-open-local');
  const externalSearch = view.querySelector('.youtube-search-btn');

  function cardHtml(video) {
    const cat = categoryLabel(video.category);
    const fav = isFavorite(video.id);
    const later = isWatchLater(video.id);
    return `
      <article class="video-card" data-video="${escapeAttr(video.id)}" tabindex="0" role="button" aria-label="${escapeAttr(video.title)}">
        <div class="video-thumb">
          <img src="${escapeAttr(videoThumb(video.id))}" alt="" loading="lazy" decoding="async">
          <span class="video-duration">${escapeHtml(video.duration || '')}</span>
          <span class="video-play">${icon('i-play')}</span>
          ${video.featured ? `<span class="video-featured">${icon('i-star')}${escapeHtml(t('videos.featured'))}</span>` : ''}
        </div>
        <div class="video-body">
          <div class="video-topline"><span class="video-cat">${escapeHtml(cat)}</span>${video.watchedAt ? `<span class="video-watched">${escapeHtml(relTime(video.watchedAt))}</span>` : ''}</div>
          <h3>${escapeHtml(video.title)}</h3>
          <div class="video-meta"><span>${escapeHtml(video.channel)}</span>${video.views ? `<span>${escapeHtml(t('videos.views', { views: formatViews(video.views) }))}</span>` : ''}</div>
          <div class="video-actions">
            <button class="icon-btn video-save ${fav ? 'active' : ''}" type="button" data-fav="${escapeAttr(video.id)}" aria-pressed="${fav}" aria-label="${escapeAttr(fav ? t('videos.removeFromFavorites') : t('videos.favorite'))}" title="${escapeAttr(fav ? t('videos.removeFromFavorites') : t('videos.favorite'))}">${icon('i-bookmark')}</button>
            <button class="icon-btn video-save ${later ? 'active' : ''}" type="button" data-later="${escapeAttr(video.id)}" aria-pressed="${later}" aria-label="${escapeAttr(later ? t('videos.removeWatchLater') : t('videos.saveWatchLater'))}" title="${escapeAttr(later ? t('videos.removeWatchLater') : t('videos.saveWatchLater'))}">${icon('i-clock')}</button>
            <span class="video-open-hint">${escapeHtml(t('videos.play'))}${icon('i-arrow-left')}</span>
          </div>
        </div>
      </article>`;
  }

  function emptyHtml() {
    let title = t('videos.noResults');
    let message = t('videos.noResultsHint');
    let action = '';
    if (savedView === 'favorites') {
      title = t('videos.noFavorites');
      message = t('videos.watchLaterHint');
      action = `<button class="btn btn-secondary" type="button" data-go-all>${icon('i-play')}<span>${escapeHtml(t('videos.all'))}</span></button>`;
    } else if (savedView === 'watchLater') {
      title = t('videos.noWatchLater');
      message = t('videos.watchLaterHint');
      action = `<button class="btn btn-secondary" type="button" data-go-all>${icon('i-play')}<span>${escapeHtml(t('videos.all'))}</span></button>`;
    } else if (savedView === 'history') {
      title = t('videos.noHistory');
      message = t('videos.historyNote');
      action = `<button class="btn btn-secondary" type="button" data-go-all>${icon('i-play')}<span>${escapeHtml(t('videos.all'))}</span></button>`;
    } else if (query) {
      action = `<button class="btn btn-primary" type="button" data-youtube-search>${icon('i-youtube')}<span>${escapeHtml(t('videos.searchOnYouTube'))}</span></button>
        <button class="btn btn-secondary" type="button" data-clear-search>${escapeHtml(t('common.clear'))}</button>`;
    }
    return `
      <div class="empty-state videos-empty">
        <span class="empty-icon">${icon(savedView === 'history' ? 'i-history' : savedView === 'favorites' ? 'i-bookmark' : 'i-play')}</span>
        <h2>${escapeHtml(title)}</h2>
        <p>${escapeHtml(message)}</p>
        ${action ? `<div class="empty-actions">${action}</div>` : ''}
      </div>`;
  }

  function updateCounts() {
    const counts = {
      all: VIDEO_ITEMS.length,
      favorites: state.favorites.length,
      watchLater: state.watchLater.length,
      history: state.history.length
    };
    view.querySelectorAll('[data-count]').forEach((el) => {
      const num = counts[el.dataset.count] || 0;
      el.textContent = num ? String(num) : '';
      el.classList.toggle('hidden', !num);
    });
    view.querySelectorAll('[data-saved]').forEach((tab) => {
      tab.classList.toggle('active', tab.dataset.saved === savedView);
    });
  }

  function renderList() {
    const q = query.trim().toLowerCase();
    let list = baseVideos(savedView);
    if (category !== 'all') list = list.filter((video) => video.category === category);
    if (q) {
      list = list.filter((video) => `${video.title} ${video.channel} ${categoryLabel(video.category)}`.toLowerCase().includes(q));
    }
    lastList = list;
    updateCounts();
    countEl.textContent = q ? t('videos.searchResultsCount', { count: list.length }) : t('videos.countVideos', { count: list.length });
    if (!list.length) {
      grid.innerHTML = emptyHtml();
      grid.querySelector('[data-go-all]')?.addEventListener('click', () => {
        savedView = 'all';
        category = 'all';
        query = '';
        searchInput.value = '';
        searchClear.classList.add('hidden');
        updateCategories();
        renderList();
      });
      grid.querySelector('[data-youtube-search]')?.addEventListener('click', searchYouTube);
      grid.querySelector('[data-clear-search]')?.addEventListener('click', clearSearch);
      return;
    }
    const extra = savedView === 'history' && state.history.length
      ? `<button class="btn btn-ghost btn-sm clear-history" type="button">${icon('i-trash')}<span>${escapeHtml(t('videos.clearHistory'))}</span></button>`
      : '';
    grid.innerHTML = `<div class="videos-grid-inner">${list.map(cardHtml).join('')}</div>${extra}`;
    grid.querySelector('.clear-history')?.addEventListener('click', async () => {
      const ok = await confirmDialog({
        title: t('videos.clearHistory'),
        message: t('videos.historyNote'),
        confirmLabel: t('common.clear'),
        danger: true
      });
      if (!ok) return;
      clearWatchHistory();
      renderList();
      showToast(t('videos.historyCleared'), 'success');
    });
    grid.querySelectorAll('img').forEach((img) => {
      img.addEventListener('error', () => {
        img.classList.add('broken');
        img.removeAttribute('src');
      });
    });
  }

  function updateCategories() {
    view.querySelectorAll('[data-category]').forEach((button) => {
      button.classList.toggle('active', button.dataset.category === category);
    });
  }

  function searchYouTube() {
    const q = query.trim() || (category !== 'all' ? categoryLabel(category) : 'cybersecurity course');
    openExternal(`https://www.youtube.com/results?search_query=${encodeURIComponent(q)}`);
  }

  function clearSearch() {
    query = '';
    searchInput.value = '';
    searchClear.classList.add('hidden');
    renderList();
  }

  function openVideoById(id) {
    const video = VIDEO_ITEMS.find((item) => item.id === id);
    if (!video) return;
    addHistory(id);
    updateCounts();
    openVideoModal({
      title: video.title,
      embedUrl: `https://www.youtube-nocookie.com/embed/${encodeURIComponent(video.id)}?autoplay=1&rel=0&modestbranding=1&playsinline=1`,
      youtubeUrl: `https://www.youtube.com/watch?v=${encodeURIComponent(video.id)}`,
      description: `${video.channel} · ${categoryLabel(video.category)}`
    });
  }

  grid.addEventListener('click', (event) => {
    const fav = event.target.closest('[data-fav]');
    if (fav) {
      event.stopPropagation();
      const result = toggleFavorite(fav.dataset.fav);
      if (result.changed) {
        showToast(result.active ? t('videos.addedFavorite') : t('videos.removedFavorite'), 'success', 1800);
        renderList();
      }
      return;
    }
    const later = event.target.closest('[data-later]');
    if (later) {
      event.stopPropagation();
      const result = toggleWatchLater(later.dataset.later);
      if (result.changed) {
        showToast(result.active ? t('videos.addedWatchLater') : t('videos.removedWatchLater'), 'success', 1800);
        renderList();
      }
      return;
    }
    const card = event.target.closest('[data-video]');
    if (card) openVideoById(card.dataset.video);
  });
  grid.addEventListener('keydown', (event) => {
    if (event.key !== 'Enter' && event.key !== ' ') return;
    if (event.target.closest('button')) return;
    const card = event.target.closest('[data-video]');
    if (card) {
      event.preventDefault();
      openVideoById(card.dataset.video);
    }
  });
  grid.addEventListener('error', (event) => {
    const img = event.target;
    if (img instanceof HTMLImageElement) {
      img.classList.add('broken');
      img.removeAttribute('src');
    }
  }, true);

  view.querySelectorAll('[data-saved]').forEach((tab) => {
    tab.addEventListener('click', () => {
      savedView = tab.dataset.saved;
      category = 'all';
      updateCategories();
      renderList();
    });
  });
  view.querySelectorAll('[data-category]').forEach((button) => {
    button.addEventListener('click', () => {
      category = button.dataset.category;
      savedView = 'all';
      updateCategories();
      renderList();
    });
  });
  searchInput.addEventListener('input', () => {
    query = searchInput.value;
    searchClear.classList.toggle('hidden', !query);
    renderList();
  });
  searchClear.addEventListener('click', clearSearch);
  externalSearch.addEventListener('click', searchYouTube);
  openLocal.addEventListener('click', async () => {
    await openLocalFilePicker({ accept: 'video/*' });
  });

  renderList();
}
