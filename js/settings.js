/* نافذة الإعدادات: المظهر، الذكاء الاصطناعي، المستودع، البيانات والمطور. */
import { t } from './i18n.js';
import {
  PALETTES, AI_STYLES, AI_LENGTHS, AI_LANGUAGES,
  SOCIAL_LINKS, GITHUB_PROFILE, APP_VERSION
} from './data.js';
import {
  state, saveSettings
} from './store.js';
import {
  icon, escapeHtml, escapeAttr, showToast, openExternal
} from './utils.js';
import { openModal } from './ui.js';
import { applyAppearance } from './theme.js';
import { promptInstall, isStandalone } from './pwa.js';

let settingsModal = null;

function paletteOptions(selected) {
  return PALETTES.map((palette) => `
    <button class="palette-option ${palette.id === selected ? 'active' : ''}" type="button" data-palette-choice="${palette.id}" style="--swatch:${palette.swatch}">
      <span class="palette-swatch"></span>
      <span>${escapeHtml(t(palette.labelKey))}</span>
      <span class="palette-check">${icon('i-check')}</span>
    </button>`).join('');
}

function selectOptions(entries, selected, labelKey = 'labelKey') {
  return entries.map((entry) => `<option value="${escapeAttr(entry.id)}" ${entry.id === selected ? 'selected' : ''}>${escapeHtml(t(entry[labelKey]))}</option>`).join('');
}

export function openSettings() {
  if (settingsModal) return settingsModal;
  const originalPalette = state.settings.palette;
  let saved = false;

  const body = `
    <div class="settings-body">
      <section class="settings-section">
        <div class="settings-section-head">
          <span class="settings-icon">${icon('i-palette')}</span>
          <div><h3>${escapeHtml(t('settings.appearance'))}</h3><p>${escapeHtml(t('settings.appearanceHint'))}</p></div>
        </div>
        <div class="settings-field">
          <label class="field-label">${escapeHtml(t('settings.palette'))}</label>
          <p class="field-hint">${escapeHtml(t('settings.paletteHint'))}</p>
          <div class="palette-grid">${paletteOptions(state.settings.palette)}</div>
        </div>
        <div class="settings-field">
          <label class="field-label">${escapeHtml(t('settings.language'))}</label>
          <p class="field-hint">${escapeHtml(t('settings.languageHint'))}</p>
          <div class="segmented language-switch">
            <button class="segment ${state.settings.language !== 'en' ? 'active' : ''}" type="button" data-language="ar">${escapeHtml(t('settings.arabic'))}</button>
            <button class="segment ${state.settings.language === 'en' ? 'active' : ''}" type="button" data-language="en">${escapeHtml(t('settings.english'))}</button>
          </div>
        </div>
      </section>

      <section class="settings-section">
        <div class="settings-section-head">
          <span class="settings-icon">${icon('i-ai')}</span>
          <div><h3>${escapeHtml(t('settings.ai'))}</h3><p>${escapeHtml(t('settings.aiHint'))}</p></div>
        </div>
        <div class="settings-field">
          <label class="field-label" for="settingsPersonality">${escapeHtml(t('settings.personality'))}</label>
          <textarea class="field-input" id="settingsPersonality" rows="3" placeholder="${escapeAttr(t('settings.personalityPlaceholder'))}">${escapeHtml(state.settings.personality || '')}</textarea>
          <p class="field-hint">${escapeHtml(t('settings.personalityHint'))}</p>
        </div>
        <div class="settings-grid three">
          <div class="settings-field">
            <label class="field-label" for="settingsStyle">${escapeHtml(t('settings.style'))}</label>
            <select class="field-input" id="settingsStyle">${selectOptions(AI_STYLES, state.settings.style)}</select>
          </div>
          <div class="settings-field">
            <label class="field-label" for="settingsLength">${escapeHtml(t('settings.length'))}</label>
            <select class="field-input" id="settingsLength">${selectOptions(AI_LENGTHS, state.settings.length)}</select>
          </div>
          <div class="settings-field">
            <label class="field-label" for="settingsAnswerLanguage">${escapeHtml(t('settings.answerLanguage'))}</label>
            <select class="field-input" id="settingsAnswerLanguage">${selectOptions(AI_LANGUAGES, state.settings.answerLanguage)}</select>
          </div>
        </div>
      </section>

      <section class="settings-section install-section">
        <div class="settings-section-head">
          <span class="settings-icon">${icon('i-phone')}</span>
          <div><h3>${escapeHtml(t('settings.install'))}</h3><p>${escapeHtml(t('settings.installHint'))}</p></div>
        </div>
        <button class="btn btn-secondary install-app" type="button" ${isStandalone() ? 'disabled' : ''}>${icon('i-download')}<span>${escapeHtml(isStandalone() ? t('settings.installed') : t('settings.install'))}</span></button>
      </section>

      <section class="settings-section">
        <div class="settings-section-head">
          <span class="settings-icon">${icon('i-instagram')}</span>
          <div><h3>${escapeHtml(t('settings.contact'))}</h3><p>${escapeHtml(t('settings.contactHint'))}</p></div>
        </div>
        <div class="social-grid">
          ${SOCIAL_LINKS.map((link) => `
            <button class="social-card" type="button" data-social="${escapeAttr(link.url)}" data-social-id="${link.id}">
              <span>${icon(link.icon)}</span><strong>${escapeHtml(t(link.labelKey))}</strong>${icon('i-external', 'social-external')}
            </button>`).join('')}
          <button class="social-card" type="button" data-social="${escapeAttr(GITHUB_PROFILE)}" data-social-id="github">
            <span>${icon('i-github')}</span><strong>${escapeHtml(t('settings.socialGithub'))}</strong>${icon('i-external', 'social-external')}
          </button>
        </div>
      </section>

      <section class="settings-section about-section">
        <div class="settings-section-head">
          <span class="settings-icon">${icon('i-info')}</span>
          <div><h3>${escapeHtml(t('settings.about'))}</h3><p>${escapeHtml(t('settings.developerCredit'))}</p></div>
        </div>
        <p class="about-text">${escapeHtml(t('settings.aboutText'))}</p>
        <div class="settings-about-foot">
          <span class="chip chip-soft">${escapeHtml(t('settings.version'))} ${escapeHtml(APP_VERSION)}</span>
          <span class="chip chip-soft">${icon('i-shield')}${escapeHtml(t('app.name'))}</span>
        </div>
      </section>
    </div>`;

  const modal = openModal({
    title: t('settings.title'),
    subtitle: t('settings.subtitle'),
    body,
    size: 'large',
    className: 'settings-modal',
    bodyClass: 'settings-modal-body',
    actions: [
      { label: t('common.cancel'), kind: 'secondary' },
      { label: t('settings.save'), kind: 'primary', icon: 'i-check', close: false }
    ],
    onClose: () => {
      if (!saved) {
        document.documentElement.dataset.palette = originalPalette;
      }
      settingsModal = null;
    }
  });
  settingsModal = modal;

  let draft = { ...state.settings };
  const languageButtons = modal.body.querySelectorAll('[data-language]');
  const paletteButtons = modal.body.querySelectorAll('[data-palette-choice]');

  paletteButtons.forEach((button) => {
    button.addEventListener('click', () => {
      draft.palette = button.dataset.paletteChoice;
      document.documentElement.dataset.palette = draft.palette;
      paletteButtons.forEach((el) => el.classList.toggle('active', el === button));
    });
  });

  languageButtons.forEach((button) => {
    button.addEventListener('click', () => {
      draft.language = button.dataset.language === 'en' ? 'en' : 'ar';
      languageButtons.forEach((el) => el.classList.toggle('active', el === button));
    });
  });

  modal.body.querySelectorAll('[data-social]').forEach((button) => {
    button.addEventListener('click', () => openExternal(button.dataset.social));
  });

  modal.body.querySelector('.install-app').addEventListener('click', async () => {
    if (isStandalone()) {
      showToast(t('settings.installed'), 'info');
      return;
    }
    const result = await promptInstall();
    if (result === 'accepted') showToast(t('toasts.appInstalled'), 'success');
    else if (result === 'installed') showToast(t('settings.installed'), 'info');
    else showToast(t('settings.installUnavailable'), 'info');
  });

  const saveButton = modal.footer.querySelector('.btn-primary');
  saveButton.addEventListener('click', () => {
    draft = {
      ...draft,
      personality: modal.body.querySelector('#settingsPersonality').value,
      style: modal.body.querySelector('#settingsStyle').value,
      length: modal.body.querySelector('#settingsLength').value,
      answerLanguage: modal.body.querySelector('#settingsAnswerLanguage').value
    };
    saveSettings(draft);
    saved = true;
    applyAppearance(state.settings);
    window.dispatchEvent(new CustomEvent('app:settings-changed'));
    showToast(t('settings.saved'), 'success');
    modal.close('save');
  });

  return modal;
}

export function settingsIsOpen() {
  return Boolean(settingsModal);
}
