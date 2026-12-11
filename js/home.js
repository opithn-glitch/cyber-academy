/* الشاشة الرئيسية. */
import { t } from './i18n.js';
import { SUBJECTS, REPO_DEFAULTS } from './data.js';
import { state } from './store.js';
import { icon, escapeHtml, escapeAttr } from './utils.js';
import { navigate } from './nav.js';

export function renderHome(view) {
  view.dataset.route = 'home';
  const repo = `${state.settings.repoOwner || REPO_DEFAULTS.owner}/${state.settings.repoName || REPO_DEFAULTS.repo}`;
  const subjects = SUBJECTS.map((subject, index) => `
    <button class="subject-card" type="button" data-path="${escapeAttr(subject.folder)}" style="--subject:${subject.color};--delay:${index * 40}ms">
      <span class="subject-icon">${icon(subject.icon)}</span>
      <span class="subject-copy">
        <strong>${escapeHtml(t(subject.nameKey))}</strong>
        <small>${escapeHtml(t('lectures.folder'))}</small>
      </span>
      ${icon('i-chevron-right', 'card-arrow')}
    </button>`).join('');

  view.innerHTML = `
    <section class="home-page">
      <div class="home-intro">
        <div>
          <span class="eyebrow">${escapeHtml(t('home.hello'))}</span>
          <h1 class="page-title">${escapeHtml(t('home.subtitle'))}</h1>
        </div>
        <span class="source-pill" title="${escapeAttr(repo)}">${icon('i-github')}<span dir="ltr">${escapeHtml(repo)}</span></span>
      </div>

      <section class="hero-card">
        <div class="hero-grid" aria-hidden="true"></div>
        <div class="hero-orbit" aria-hidden="true"></div>
        <div class="hero-copy">
          <span class="hero-badge">${icon('i-sparkles')}${escapeHtml(t('home.heroBadge'))}</span>
          <h2>${escapeHtml(t('home.heroTitle'))}</h2>
          <p>${escapeHtml(t('home.heroSubtitle'))}</p>
          <div class="hero-actions">
            <button class="btn btn-primary btn-lg" type="button" data-go="lectures">${icon('i-book')}<span>${escapeHtml(t('home.exploreLectures'))}</span></button>
            <button class="btn btn-glass btn-lg" type="button" data-go="assistant">${icon('i-ai')}<span>${escapeHtml(t('home.askAssistant'))}</span></button>
          </div>
          <div class="hero-points">
            <span>${icon('i-check-circle')}${escapeHtml(t('nav.lectures'))}</span>
            <span>${icon('i-check-circle')}${escapeHtml(t('nav.assistant'))}</span>
            <span>${icon('i-check-circle')}${escapeHtml(t('nav.videos'))}</span>
          </div>
        </div>
        <div class="hero-visual" aria-hidden="true">
          <div class="hero-shield-ring">
            <div class="hero-shield">
              ${icon('i-shield')}
              <span class="hero-scan"></span>
            </div>
          </div>
          <div class="floating-chip chip-code">${icon('i-lock')}<span>SECURE</span></div>
          <div class="floating-chip chip-ai">${icon('i-ai')}<span>AI</span></div>
          <div class="floating-chip chip-learn">${icon('i-book')}<span>LEARN</span></div>
        </div>
      </section>

      <section class="section-block">
        <div class="section-head">
          <div>
            <h2>${escapeHtml(t('home.mySubjects'))}</h2>
            <p>${escapeHtml(t('home.subjectsSub'))}</p>
          </div>
          <span class="section-count">${subjects ? SUBJECTS.length : 0}</span>
        </div>
        <div class="subjects-grid">${subjects}</div>
      </section>

      <section class="section-block">
        <div class="section-head">
          <div>
            <h2>${escapeHtml(t('home.workspace'))}</h2>
            <p>${escapeHtml(t('home.heroSubtitle'))}</p>
          </div>
        </div>
        <div class="workspace-grid">
          <button class="workspace-card tone-green" type="button" data-go="assistant">
            <span class="workspace-icon">${icon('i-ai')}</span>
            <span class="workspace-copy"><strong>${escapeHtml(t('home.workspaceAiTitle'))}</strong><small>${escapeHtml(t('home.workspaceAiSub'))}</small></span>
            ${icon('i-arrow-right', 'workspace-arrow')}
          </button>
          <button class="workspace-card tone-blue" type="button" data-go="videos">
            <span class="workspace-icon">${icon('i-play')}</span>
            <span class="workspace-copy"><strong>${escapeHtml(t('home.workspaceVideosTitle'))}</strong><small>${escapeHtml(t('home.workspaceVideosSub'))}</small></span>
            ${icon('i-arrow-right', 'workspace-arrow')}
          </button>
          <button class="workspace-card tone-orange" type="button" data-go="tools">
            <span class="workspace-icon">${icon('i-tools')}</span>
            <span class="workspace-copy"><strong>${escapeHtml(t('home.workspaceToolsTitle'))}</strong><small>${escapeHtml(t('home.workspaceToolsSub'))}</small></span>
            ${icon('i-arrow-right', 'workspace-arrow')}
          </button>
          <button class="workspace-card tone-purple" type="button" data-go="memories">
            <span class="workspace-icon">${icon('i-gallery')}</span>
            <span class="workspace-copy"><strong>${escapeHtml(t('home.workspaceMemoriesTitle'))}</strong><small>${escapeHtml(t('home.workspaceMemoriesSub'))}</small></span>
            ${icon('i-arrow-right', 'workspace-arrow')}
          </button>
        </div>
      </section>

      <footer class="home-quote">
        <span class="quote-mark">“</span>
        <p>${escapeHtml(t('home.footer').replace(/"/g, ''))}</p>
        <span class="quote-line"></span>
      </footer>
    </section>`;

  view.querySelectorAll('[data-go]').forEach((button) => {
    button.addEventListener('click', () => navigate(button.dataset.go));
  });
  view.querySelectorAll('[data-path]').forEach((button) => {
    button.addEventListener('click', () => navigate('lectures', { path: button.dataset.path }));
  });
}
