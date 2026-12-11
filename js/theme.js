/* تطبيق المظهر واللغة على المستند. */
import { setI18nLang, applyTranslations } from './i18n.js';

const THEME_COLORS = {
  green: '#101318',
  blue: '#0b1220',
  purple: '#120e1a',
  amber: '#171109',
  rose: '#170d12'
};

export function applyAppearance(settings) {
  const root = document.documentElement;
  const palette = settings?.palette || 'green';
  root.dataset.palette = palette;
  const color = THEME_COLORS[palette] || THEME_COLORS.green;
  document.querySelectorAll('meta[name="theme-color"]').forEach((meta) => meta.setAttribute('content', color));
  setI18nLang(settings?.language === 'en' ? 'en' : 'ar');
  applyTranslations(document);
}

export function translateStatic(root = document) {
  applyTranslations(root);
}
