/* التخزين المحلي: الإعدادات، المحادثات، قوائم الفيديوهات، وملاحظات PDF. */
import { DEFAULT_SETTINGS, PALETTES, VIDEO_ITEMS } from './data.js';

const NS = 'cyberAcademy.v1.';
const KEYS = {
  settings: `${NS}settings`,
  conversations: `${NS}conversations`,
  favorites: `${NS}video.favorites`,
  watchLater: `${NS}video.watchLater`,
  history: `${NS}video.history`,
  annotationsPrefix: `${NS}pdf.annotations.`,
  ghPrefix: `${NS}github.`,
  seenPrefix: `${NS}seen.`
};

function safeParse(raw, fallback) {
  if (!raw) return fallback;
  try {
    const value = JSON.parse(raw);
    return value === null || value === undefined ? fallback : value;
  } catch {
    return fallback;
  }
}

function read(key, fallback) {
  try {
    return safeParse(localStorage.getItem(key), fallback);
  } catch {
    return fallback;
  }
}

function write(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
    return true;
  } catch {
    return false;
  }
}

function remove(key) {
  try {
    localStorage.removeItem(key);
  } catch {
    /* ignore */
  }
}

export function uid(prefix = 'id') {
  try {
    if (crypto && typeof crypto.randomUUID === 'function') return `${prefix}_${crypto.randomUUID()}`;
  } catch {
    /* ignore */
  }
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 9)}`;
}

export function normalizeSettings(value = {}) {
  const settings = { ...DEFAULT_SETTINGS, ...(value && typeof value === 'object' ? value : {}) };
  if (settings.language !== 'en') settings.language = 'ar';
  if (!PALETTES.some((p) => p.id === settings.palette)) settings.palette = 'green';
  if (!['balanced', 'concise', 'stepbystep', 'friendly'].includes(settings.style)) settings.style = 'balanced';
  if (!['short', 'medium', 'detailed'].includes(settings.length)) settings.length = 'medium';
  if (!['arabic', 'english', 'auto'].includes(settings.answerLanguage)) settings.answerLanguage = 'arabic';
  if (!['study', 'cyber'].includes(settings.assistantMode)) settings.assistantMode = 'study';
  if (!['small', 'medium', 'large'].includes(settings.pdfTextSize)) settings.pdfTextSize = 'medium';
  if (!['thin', 'medium', 'thick'].includes(settings.pdfStrokeWidth)) settings.pdfStrokeWidth = 'medium';
  settings.apiKey = String(settings.apiKey || '').trim();
  settings.model = String(settings.model || DEFAULT_SETTINGS.model).trim() || DEFAULT_SETTINGS.model;
  settings.personality = String(settings.personality || '');
  settings.repoOwner = String(settings.repoOwner || '').trim();
  settings.repoName = String(settings.repoName || '').trim();
  settings.branch = String(settings.branch || '').trim() || 'main';
  settings.githubToken = String(settings.githubToken || '').trim();
  settings.pdfInkColor = String(settings.pdfInkColor || DEFAULT_SETTINGS.pdfInkColor);
  return settings;
}

export const state = {
  settings: normalizeSettings(read(KEYS.settings, DEFAULT_SETTINGS)),
  conversations: [],
  favorites: [],
  watchLater: [],
  history: []
};

export function loadSettings() {
  state.settings = normalizeSettings(read(KEYS.settings, DEFAULT_SETTINGS));
  return state.settings;
}

export function saveSettings(patch = {}) {
  state.settings = normalizeSettings({ ...state.settings, ...(patch || {}) });
  write(KEYS.settings, state.settings);
  return state.settings;
}

export function resetSettings() {
  state.settings = normalizeSettings(DEFAULT_SETTINGS);
  write(KEYS.settings, state.settings);
  return state.settings;
}

export function getSeen(name) {
  return Boolean(read(`${KEYS.seenPrefix}${name}`, false));
}

export function setSeen(name, value = true) {
  write(`${KEYS.seenPrefix}${name}`, Boolean(value));
}

/* ----------------------------- Conversations ----------------------------- */

export function loadConversations() {
  const items = read(KEYS.conversations, []);
  state.conversations = Array.isArray(items)
    ? items.filter((c) => c && c.id && Array.isArray(c.messages)).sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0))
    : [];
  return state.conversations;
}

function persistConversations() {
  state.conversations.sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
  if (state.conversations.length > 80) state.conversations.length = 80;
  write(KEYS.conversations, state.conversations);
}

export function getConversation(id) {
  return state.conversations.find((c) => c.id === id) || null;
}

export function createConversation(initial = {}) {
  const now = Date.now();
  const conversation = {
    id: uid('chat'),
    title: initial.title || '',
    createdAt: now,
    updatedAt: now,
    messages: []
  };
  state.conversations.unshift(conversation);
  persistConversations();
  return conversation;
}

export function saveConversation(conversation) {
  if (!conversation || !conversation.id) return null;
  const index = state.conversations.findIndex((c) => c.id === conversation.id);
  conversation.updatedAt = Date.now();
  if (index === -1) state.conversations.unshift(conversation);
  else state.conversations[index] = conversation;
  persistConversations();
  return conversation;
}

export function deleteConversation(id) {
  state.conversations = state.conversations.filter((c) => c.id !== id);
  persistConversations();
}

export function clearConversations() {
  state.conversations = [];
  remove(KEYS.conversations);
}

export function conversationTitleFrom(text, fallback = '') {
  const clean = String(text || '').replace(/\s+/g, ' ').trim();
  if (!clean) return fallback;
  return clean.length > 52 ? `${clean.slice(0, 52).trim()}…` : clean;
}

/* ------------------------------- Videos --------------------------------- */

function validVideoIds(list) {
  const ids = new Set(VIDEO_ITEMS.map((v) => v.id));
  return [...new Set((Array.isArray(list) ? list : []).filter((id) => ids.has(id)))];
}

export function loadVideoState() {
  state.favorites = validVideoIds(read(KEYS.favorites, []));
  state.watchLater = validVideoIds(read(KEYS.watchLater, []));
  const history = read(KEYS.history, []);
  state.history = Array.isArray(history)
    ? history.filter((h) => h && validVideoIds([h.id]).length).slice(0, 100)
    : [];
  return { favorites: state.favorites, watchLater: state.watchLater, history: state.history };
}

export function isFavorite(id) {
  return state.favorites.includes(id);
}

export function isWatchLater(id) {
  return state.watchLater.includes(id);
}

export function toggleFavorite(id) {
  if (!validVideoIds([id]).length) return { active: false, changed: false };
  const active = !state.favorites.includes(id);
  if (active) state.favorites.unshift(id);
  else state.favorites = state.favorites.filter((x) => x !== id);
  write(KEYS.favorites, state.favorites);
  return { active, changed: true };
}

export function toggleWatchLater(id) {
  if (!validVideoIds([id]).length) return { active: false, changed: false };
  const active = !state.watchLater.includes(id);
  if (active) state.watchLater.unshift(id);
  else state.watchLater = state.watchLater.filter((x) => x !== id);
  write(KEYS.watchLater, state.watchLater);
  return { active, changed: true };
}

export function addHistory(id) {
  if (!validVideoIds([id]).length) return;
  state.history = state.history.filter((h) => h.id !== id);
  state.history.unshift({ id, watchedAt: Date.now() });
  if (state.history.length > 100) state.history.length = 100;
  write(KEYS.history, state.history);
}

export function clearWatchHistory() {
  state.history = [];
  remove(KEYS.history);
}

/* ------------------------------- GitHub --------------------------------- */

export function ghCacheKey(path) {
  const s = state.settings;
  return `${KEYS.ghPrefix}${encodeURIComponent(`${s.repoOwner}/${s.repoName}/${s.branch}/${path || ''}`)}`;
}

export function getGithubCache(path) {
  const entry = read(ghCacheKey(path), null);
  if (!entry || !entry.data) return null;
  return { data: entry.data, ts: Number(entry.ts) || 0, stale: Date.now() - (Number(entry.ts) || 0) > 10 * 60 * 1000 };
}

export function setGithubCache(path, data) {
  write(ghCacheKey(path), { ts: Date.now(), data });
}

export function clearGithubCache() {
  try {
    const keys = [];
    for (let i = 0; i < localStorage.length; i += 1) {
      const key = localStorage.key(i);
      if (key && key.startsWith(KEYS.ghPrefix)) keys.push(key);
    }
    keys.forEach((key) => localStorage.removeItem(key));
  } catch {
    /* ignore */
  }
}

/* ----------------------------- PDF notes -------------------------------- */

export function annotationKey(docId) {
  return `${KEYS.annotationsPrefix}${docId}`;
}

export function loadAnnotations(docId) {
  if (!docId) return { pages: {}, updatedAt: 0 };
  const data = read(annotationKey(docId), null);
  if (!data || typeof data !== 'object') return { pages: {}, updatedAt: 0 };
  return {
    pages: data.pages && typeof data.pages === 'object' ? data.pages : {},
    updatedAt: Number(data.updatedAt) || 0,
    name: data.name || ''
  };
}

export function saveAnnotations(docId, data) {
  if (!docId) return false;
  return write(annotationKey(docId), {
    pages: data.pages || {},
    updatedAt: Date.now(),
    name: data.name || ''
  });
}

export function clearAllAnnotations() {
  try {
    const keys = [];
    for (let i = 0; i < localStorage.length; i += 1) {
      const key = localStorage.key(i);
      if (key && key.startsWith(KEYS.annotationsPrefix)) keys.push(key);
    }
    keys.forEach((key) => localStorage.removeItem(key));
    return keys.length;
  } catch {
    return 0;
  }
}

export function annotationDocumentCount() {
  try {
    let count = 0;
    for (let i = 0; i < localStorage.length; i += 1) {
      const key = localStorage.key(i);
      if (key && key.startsWith(KEYS.annotationsPrefix)) count += 1;
    }
    return count;
  } catch {
    return 0;
  }
}

/* ----------------------------- Reset data ------------------------------- */

export function clearAllLocalData() {
  clearConversations();
  clearGithubCache();
  clearAllAnnotations();
  clearWatchHistory();
  state.favorites = [];
  state.watchLater = [];
  remove(KEYS.favorites);
  remove(KEYS.watchLater);
  try {
    Object.keys(localStorage).forEach((key) => {
      if (key.startsWith(KEYS.seenPrefix)) localStorage.removeItem(key);
    });
  } catch {
    /* ignore */
  }
}

export function storageAvailable() {
  try {
    const probe = `${NS}probe`;
    localStorage.setItem(probe, '1');
    localStorage.removeItem(probe);
    return true;
  } catch {
    return false;
  }
}
