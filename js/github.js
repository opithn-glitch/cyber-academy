/* طبقة GitHub REST API مع تخزين مؤقت ودعم العمل دون اتصال. */
import { state, getGithubCache, setGithubCache } from './store.js';
import {
  fetchTimeout, normalizePath, rawGithubUrl, githubHtmlUrl, encodePath, isOnline
} from './utils.js';

const CONTENTS_TTL = 10 * 60 * 1000;
const TREE_TTL = 25 * 60 * 1000;
const HIDDEN_ROOT = new Set(['password', '.git', '.github', 'node_modules']);

export class GithubError extends Error {
  constructor(code, detail = '') {
    super(detail || code);
    this.name = 'GithubError';
    this.code = code;
    this.detail = detail;
  }
}

function repoConfig() {
  const s = state.settings;
  return {
    owner: String(s.repoOwner || '').trim(),
    repo: String(s.repoName || '').trim(),
    branch: String(s.branch || 'main').trim() || 'main',
    token: String(s.githubToken || '').trim()
  };
}

export function repoIsConfigured() {
  const { owner, repo } = repoConfig();
  return Boolean(owner && repo);
}

export function repoLabel() {
  const { owner, repo, branch } = repoConfig();
  return { owner, repo, branch, label: `${owner}/${repo}`, full: `${owner}/${repo}@${branch}` };
}

export function repoWebUrl(path = '') {
  const { owner, repo, branch } = repoConfig();
  return githubHtmlUrl({ owner, repo, branch, path });
}

function isHidden(path) {
  const clean = normalizePath(path);
  if (!clean) return false;
  const first = clean.split('/')[0];
  if (HIDDEN_ROOT.has(first)) return true;
  return clean.split('/').some((part) => part.startsWith('.'));
}

function apiHeaders(extra = {}) {
  const { token } = repoConfig();
  return {
    Accept: 'application/vnd.github+json',
    'X-GitHub-Api-Version': '2022-11-28',
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
    ...extra
  };
}

function contentsUrl(path) {
  const { owner, repo, branch } = repoConfig();
  const base = `https://api.github.com/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/contents/${encodePath(path)}`;
  const url = new URL(base);
  if (branch) url.searchParams.set('ref', branch);
  return url.toString();
}

function treeUrl() {
  const { owner, repo, branch } = repoConfig();
  return `https://api.github.com/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/git/trees/${encodeURIComponent(branch)}?recursive=1`;
}

async function parseError(response, data) {
  let code = 'bad_response';
  if (response.status === 404) code = 'not_found';
  else if (response.status === 401) code = 'unauthorized';
  else if (response.status === 403) {
    const remaining = response.headers.get('x-ratelimit-remaining');
    const message = String(data?.message || '');
    code = remaining === '0' || /rate limit/i.test(message) ? 'rate_limit' : 'forbidden';
    if (/bad credentials/i.test(message)) code = 'unauthorized';
  } else if (response.status === 429) code = 'rate_limit';
  else if (response.status >= 500) code = 'bad_response';
  if (!isOnline()) code = 'offline';
  return new GithubError(code, data?.message || `HTTP ${response.status}`);
}

function normalizeItem(raw, basePath) {
  const path = normalizePath(raw.path || basePath);
  const isDir = raw.type === 'dir' || raw.type === 'tree';
  return {
    name: raw.name || path.split('/').pop() || path,
    path,
    type: isDir ? 'dir' : 'file',
    size: Number(raw.size) || 0,
    sha: raw.sha || '',
    downloadUrl: raw.download_url || '',
    htmlUrl: raw.html_url || '',
    source: 'github'
  };
}

function sortItems(items) {
  return items.sort((a, b) => {
    if (a.type !== b.type) return a.type === 'dir' ? -1 : 1;
    return a.name.localeCompare(b.name, undefined, { numeric: true, sensitivity: 'base' });
  });
}

function filterItems(items) {
  return items.filter((item) => !isHidden(item.path));
}

export async function fetchContents(path = '', { force = false } = {}) {
  if (!repoIsConfigured()) throw new GithubError('not_configured');
  const clean = normalizePath(path);
  const cacheKey = `contents:${clean}`;
  const cache = getGithubCache(cacheKey);
  if (!force && cache && !cache.stale) {
    return { items: filterItems(cache.data), stale: false, cached: true };
  }
  if (!isOnline()) {
    if (cache) return { items: filterItems(cache.data), stale: true, cached: true, offline: true };
    throw new GithubError('offline');
  }
  let response;
  try {
    response = await fetchTimeout(contentsUrl(clean), { headers: apiHeaders() }, 30000);
  } catch {
    if (cache) return { items: filterItems(cache.data), stale: true, cached: true, offline: true };
    throw new GithubError('network');
  }
  let data = null;
  try {
    const text = await response.text();
    data = text ? JSON.parse(text) : null;
  } catch {
    data = null;
  }
  if (!response.ok) {
    const error = await parseError(response, data);
    if (cache && response.status >= 500) return { items: filterItems(cache.data), stale: true, cached: true };
    throw error;
  }
  const list = Array.isArray(data) ? data : data ? [data] : [];
  const items = sortItems(filterItems(list.map((item) => normalizeItem(item, clean))));
  try { setGithubCache(cacheKey, items); } catch { /* quota */ }
  return { items, stale: false, cached: false };
}

export async function fetchTree({ force = false } = {}) {
  if (!repoIsConfigured()) throw new GithubError('not_configured');
  const cacheKey = 'tree:__all__';
  const cache = getGithubCache(cacheKey);
  if (!force && cache && !cache.stale) {
    return { entries: cache.data, stale: false, cached: true };
  }
  if (!isOnline()) {
    if (cache) return { entries: cache.data, stale: true, cached: true, offline: true };
    throw new GithubError('offline');
  }
  let response;
  try {
    response = await fetchTimeout(treeUrl(), { headers: apiHeaders() }, 35000);
  } catch {
    if (cache) return { entries: cache.data, stale: true, cached: true, offline: true };
    throw new GithubError('network');
  }
  let data = null;
  try {
    const text = await response.text();
    data = text ? JSON.parse(text) : null;
  } catch {
    data = null;
  }
  if (!response.ok) {
    const error = await parseError(response, data);
    if (cache && response.status >= 500) return { entries: cache.data, stale: true, cached: true };
    throw error;
  }
  const entries = (Array.isArray(data?.tree) ? data.tree : [])
    .filter((entry) => entry.type === 'blob')
    .map((entry) => ({
      name: String(entry.path || '').split('/').pop() || '',
      path: normalizePath(entry.path),
      type: 'file',
      size: Number(entry.size) || 0,
      sha: entry.sha || '',
      source: 'github'
    }))
    .filter((entry) => entry.path && !isHidden(entry.path));
  try { setGithubCache(cacheKey, entries); } catch { /* quota */ }
  return { entries, stale: false, cached: false, truncated: Boolean(data?.truncated) };
}

export async function searchAll(query, { force = false } = {}) {
  const q = String(query || '').trim().toLowerCase();
  if (!q) return { entries: [], stale: false, cached: false };
  const { entries, stale, cached, offline, truncated } = await fetchTree({ force });
  const results = entries
    .filter((entry) => entry.path.toLowerCase().includes(q) || entry.name.toLowerCase().includes(q))
    .slice(0, 300);
  return { entries: results, stale, cached, offline, truncated, total: results.length };
}

export function fileRawUrl(item) {
  if (!item) return '';
  if (item.downloadUrl) return item.downloadUrl;
  if (item.source === 'local') return item.objectUrl || '';
  const { owner, repo, branch } = repoConfig();
  return rawGithubUrl({ owner, repo, branch, path: item.path });
}

export function filePageUrl(item) {
  if (!item) return '';
  return item.htmlUrl || repoWebUrl(item.path || '');
}

export async function fetchFileBytes(item, { timeout = 60000 } = {}) {
  if (!item) throw new Error('missing item');
  if (item.source === 'local' && item.buffer) return item.buffer;
  const url = fileRawUrl(item);
  if (!url) throw new Error('missing url');
  let response;
  try {
    response = await fetchTimeout(url, { cache: 'no-cache' }, timeout);
  } catch {
    throw new GithubError('network');
  }
  if (!response.ok) throw new GithubError(response.status === 404 ? 'not_found' : 'bad_response');
  return response.arrayBuffer();
}

export async function fetchFileBlob(item) {
  if (!item) throw new Error('missing item');
  if (item.source === 'local' && item.file) return item.file;
  const url = fileRawUrl(item);
  const response = await fetchTimeout(url, { cache: 'no-cache' }, 90000);
  if (!response.ok) throw new GithubError('bad_response');
  return response.blob();
}

export const GITHUB_TTL = { contents: CONTENTS_TTL, tree: TREE_TTL };
