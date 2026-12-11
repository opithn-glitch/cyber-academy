/* استخراج النصوص ومعاينة الملفات: PDF، Office، النصوص والصور. */
import { ensurePdfRuntime, pdfDocumentOptions } from './pdf-runtime.js';
import { fetchFileBytes } from './github.js';
import {
  fileKind, fileExtension, isTextLike, readFileAsText, readFileAsArrayBuffer,
  arrayBufferToBase64
} from './utils.js';

const MAX_TEXT_CHARS = 120000;
const MAX_PDF_PAGES = 60;
const MAX_TEXT_FILE_BYTES = 2.5 * 1024 * 1024;

export class FileExtractError extends Error {
  constructor(code, message = '') {
    super(message || code);
    this.name = 'FileExtractError';
    this.code = code;
  }
}

async function itemArrayBuffer(item) {
  if (item?.file instanceof Blob) return readFileAsArrayBuffer(item.file);
  if (item?.buffer instanceof ArrayBuffer) return item.buffer;
  return fetchFileBytes(item);
}

function xmlText(xmlString) {
  try {
    const doc = new DOMParser().parseFromString(xmlString, 'application/xml');
    return doc;
  } catch {
    return null;
  }
}

async function extractDocx(zip) {
  const file = zip.file('word/document.xml');
  if (!file) throw new FileExtractError('docx_invalid');
  const xml = await file.async('string');
  const doc = xmlText(xml);
  if (!doc) throw new FileExtractError('docx_invalid');
  const paragraphs = [...doc.getElementsByTagNameNS('*', 'p')];
  const lines = paragraphs.map((p) => {
    const texts = [...p.getElementsByTagNameNS('*', 't')].map((node) => node.textContent || '');
    return texts.join('');
  });
  return lines.filter((line, idx, arr) => line.trim() || (idx > 0 && arr[idx - 1]?.trim())).join('\n');
}

async function extractPptx(zip) {
  const slides = Object.keys(zip.files)
    .filter((name) => /^ppt\/slides\/slide\d+\.xml$/i.test(name))
    .sort((a, b) => {
      const na = Number(a.match(/slide(\d+)/i)?.[1] || 0);
      const nb = Number(b.match(/slide(\d+)/i)?.[1] || 0);
      return na - nb;
    });
  const blocks = [];
  for (let i = 0; i < slides.length; i += 1) {
    const xml = await zip.file(slides[i]).async('string');
    const doc = xmlText(xml);
    if (!doc) continue;
    const texts = [...doc.getElementsByTagNameNS('*', 't')].map((node) => node.textContent || '').filter(Boolean);
    if (texts.length) blocks.push(`--- Slide ${i + 1} ---\n${texts.join(' ')}`);
  }
  return blocks.join('\n\n');
}

async function extractXlsx(zip) {
  let shared = [];
  const sharedFile = zip.file('xl/sharedStrings.xml');
  if (sharedFile) {
    const doc = xmlText(await sharedFile.async('string'));
    if (doc) {
      shared = [...doc.getElementsByTagNameNS('*', 'si')].map((si) =>
        [...si.getElementsByTagNameNS('*', 't')].map((node) => node.textContent || '').join('')
      );
    }
  }
  const sheets = Object.keys(zip.files)
    .filter((name) => /^xl\/worksheets\/sheet\d+\.xml$/i.test(name))
    .sort((a, b) => {
      const na = Number(a.match(/sheet(\d+)/i)?.[1] || 0);
      const nb = Number(b.match(/sheet(\d+)/i)?.[1] || 0);
      return na - nb;
    });
  const blocks = [];
  for (let i = 0; i < sheets.length; i += 1) {
    const xml = await zip.file(sheets[i]).async('string');
    const doc = xmlText(xml);
    if (!doc) continue;
    const rows = [...doc.getElementsByTagNameNS('*', 'row')];
    const lines = [];
    for (const row of rows) {
      const cells = [...row.getElementsByTagNameNS('*', 'c')];
      const values = cells.map((cell) => {
        const type = cell.getAttribute('t') || '';
        if (type === 'inlineStr') {
          return [...cell.getElementsByTagNameNS('*', 't')].map((n) => n.textContent || '').join('');
        }
        const v = cell.getElementsByTagNameNS('*', 'v')[0]?.textContent || '';
        if (type === 's') return shared[Number(v)] || '';
        return v;
      });
      if (values.some((v) => String(v).trim())) lines.push(values.join('\t'));
    }
    if (lines.length) blocks.push(`--- Sheet ${i + 1} ---\n${lines.join('\n')}`);
  }
  return blocks.join('\n\n');
}

const PDF_ARABIC_RE = /[\u0590-\u08FF\uFB50-\uFDFF\uFE70-\uFEFF]/;
const PDF_LATIN_RE = /[A-Za-z\u00C0-\u024F]/;
const PDF_CONTROL_RE = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F\u200B-\u200F\u202A-\u202E\u2066-\u2069]/g;
const PDF_ARABIC_MARK_RE = /[\u0610-\u061A\u064B-\u065F\u0670\u06D6-\u06DC\u06DF-\u06E8\u06EA-\u06ED\u0640]/g;

function normalizePdfText(value) {
  return String(value || '')
    .normalize('NFKC')
    .replace(/\u00A0/g, ' ')
    .replace(PDF_CONTROL_RE, '')
    .replace(PDF_ARABIC_MARK_RE, '');
}

function pdfItemHeight(item) {
  const height = Number(item?.height);
  if (Number.isFinite(height) && height > 0) return height;
  const t = item?.transform;
  const measured = Array.isArray(t) ? Math.hypot(t[2] || 0, t[3] || 0) : 0;
  return measured > 0 ? measured : 10;
}

function pdfItemWidth(item) {
  const width = Number(item?.width);
  if (Number.isFinite(width) && width > 0) return width;
  return Math.max(1, pdfItemHeight(item) * 0.5);
}

function pdfLineDirection(items) {
  let arabic = 0;
  let latin = 0;
  for (const item of items) {
    const text = normalizePdfText(item.str);
    arabic += (text.match(PDF_ARABIC_RE) || []).length;
    latin += (text.match(PDF_LATIN_RE) || []).length;
  }
  if (arabic || latin) return arabic >= latin ? 'rtl' : 'ltr';
  for (const item of items) {
    if (item.dir === 'rtl' || item.dir === 'ltr') return item.dir;
  }
  return 'ltr';
}

function pdfDedupeItems(items) {
  const kept = [];
  for (const item of items) {
    const x = item.transform[4];
    const y = item.transform[5];
    const text = normalizePdfText(item.str);
    const width = pdfItemWidth(item);
    const duplicate = kept.some((prev) => Math.abs(prev.transform[4] - x) <= 0.55
      && Math.abs(prev.transform[5] - y) <= 0.55
      && normalizePdfText(prev.str) === text
      && Math.abs(pdfItemWidth(prev) - width) <= 0.55);
    if (!duplicate) kept.push(item);
  }
  return kept;
}

function pdfJoinRun(items, dir) {
  const fontSize = Math.max(...items.map(pdfItemHeight), 1);
  const sorted = [...items].sort((a, b) => {
    const ax = a.transform[4];
    const bx = b.transform[4];
    if (Math.abs(ax - bx) > 0.01) return dir === 'rtl' ? bx - ax : ax - bx;
    return pdfItemWidth(b) - pdfItemWidth(a);
  });
  let out = '';
  let prev = null;
  for (const item of sorted) {
    const text = normalizePdfText(item.str);
    if (!text) continue;
    // Narrow spaces are PDF.js artefacts inside Arabic words; real word
    // boundaries carry a wider space item (or a wider gap below).
    if (dir === 'rtl' && !text.trim() && pdfItemWidth(item) <= fontSize * 0.2) continue;
    if (prev) {
      const gap = dir === 'rtl'
        ? prev.transform[4] - (item.transform[4] + pdfItemWidth(item))
        : item.transform[4] - (prev.transform[4] + pdfItemWidth(prev));
      if (gap > Math.max(3, fontSize * 0.8) && !/\s$/.test(out) && !/^\s/.test(text)) out += ' ';
    }
    out += text;
    prev = item;
  }
  return out.replace(/\s+/g, ' ').trim();
}

function pdfBuildLine(items, dir) {
  const visual = [...items].sort((a, b) => a.transform[4] - b.transform[4]);
  const runs = [];
  let current = null;
  for (const item of visual) {
    const text = normalizePdfText(item.str);
    if (!text) continue;
    if (!text.trim()) {
      if (current) current.items.push(item);
      else if (runs.length) runs[runs.length - 1].items.push(item);
      continue;
    }
    const itemDir = item.dir === 'rtl' || PDF_ARABIC_RE.test(text) ? 'rtl' : 'ltr';
    if (!current || current.dir !== itemDir) {
      current = { dir: itemDir, items: [item] };
      runs.push(current);
    } else {
      current.items.push(item);
    }
  }
  for (const run of runs) {
    run.text = pdfJoinRun(run.items, run.dir);
    const xs = run.items.map((item) => item.transform[4]);
    run.minX = Math.min(...xs);
    run.maxX = Math.max(...run.items.map((item) => item.transform[4] + pdfItemWidth(item)));
  }
  const ordered = runs.filter((run) => run.text).sort((a, b) => dir === 'rtl'
    ? b.minX - a.minX
    : a.minX - b.minX);
  const fontSize = Math.max(...items.map(pdfItemHeight), 1);
  let out = '';
  let prev = null;
  for (const run of ordered) {
    if (prev) {
      const gap = dir === 'rtl' ? prev.minX - run.maxX : run.minX - prev.maxX;
      if (gap > Math.max(3, fontSize * 0.8) && !/\s$/.test(out) && !/^\s/.test(run.text)) out += ' ';
    }
    out += run.text;
    prev = run;
  }
  return out.replace(/\s+/g, ' ').trim();
}

function pdfPageText(content) {
  const items = (content?.items || []).filter((item) => item
    && typeof item.str === 'string'
    && item.str.length > 0
    && Array.isArray(item.transform));
  if (!items.length) return '';
  const heights = items.map(pdfItemHeight).filter((height) => height > 0).sort((a, b) => a - b);
  const medianHeight = heights[Math.floor(heights.length / 2)] || 10;
  const tolerance = Math.max(1.5, medianHeight * 0.35);
  const sorted = [...items].sort((a, b) => b.transform[5] - a.transform[5]);
  const lines = [];
  for (const item of sorted) {
    const y = item.transform[5];
    let line = lines[lines.length - 1];
    if (!line || Math.abs(line.y - y) > tolerance) {
      line = { y, items: [] };
      lines.push(line);
    }
    line.items.push(item);
    line.y = (line.y * (line.items.length - 1) + y) / line.items.length;
  }
  const out = [];
  let prevY = null;
  let prevHeight = medianHeight;
  for (const line of lines) {
    const lineItems = pdfDedupeItems(line.items);
    const dir = pdfLineDirection(lineItems);
    const text = pdfBuildLine(lineItems, dir);
    if (!text) continue;
    if (prevY !== null && prevY - line.y > Math.max(prevHeight, medianHeight) * 1.75) out.push('');
    out.push(text);
    prevY = line.y;
    prevHeight = Math.max(...lineItems.map(pdfItemHeight));
  }
  return out.join('\n').replace(/\n{3,}/g, '\n\n').trim();
}

export async function extractPdfText(arrayBuffer, { maxPages = MAX_PDF_PAGES, onPage = null } = {}) {
  const pdfjs = ensurePdfRuntime();
  let pdf;
  try {
    pdf = await pdfjs.getDocument(pdfDocumentOptions(arrayBuffer)).promise;
  } catch (error) {
    if (error?.name === 'PasswordException') throw new FileExtractError('pdf_password');
    throw new FileExtractError('pdf_error', error?.message || '');
  }
  const pages = Math.min(pdf.numPages, maxPages);
  const blocks = [];
  let chars = 0;
  let truncated = pdf.numPages > maxPages;
  for (let pageNumber = 1; pageNumber <= pages; pageNumber += 1) {
    if (chars >= MAX_TEXT_CHARS) { truncated = true; break; }
    try {
      const page = await pdf.getPage(pageNumber);
      const content = await page.getTextContent();
      const pageText = pdfPageText(content);
      if (pageText) blocks.push(`--- Page ${pageNumber} ---\n${pageText}`);
      chars += pageText.length;
      if (onPage) onPage(pageNumber, pdf.numPages);
      page.cleanup?.();
    } catch {
      /* skip unreadable page */
    }
  }
  try { pdf.destroy(); } catch { /* ignore */ }
  let text = blocks.join('\n\n').trim();
  if (text.length > MAX_TEXT_CHARS) {
    text = `${text.slice(0, MAX_TEXT_CHARS)}\n\n[Text truncated]`;
    truncated = true;
  }
  return { text, pages: pdf.numPages, analyzedPages: pages, truncated, kind: 'pdf' };
}

async function extractZipOffice(arrayBuffer, kind) {
  if (!window.JSZip) throw new FileExtractError('jszip_missing');
  let zip;
  try {
    zip = await window.JSZip.loadAsync(arrayBuffer);
  } catch {
    throw new FileExtractError('office_invalid');
  }
  let text = '';
  if (kind === 'docx') text = await extractDocx(zip);
  else if (kind === 'pptx') text = await extractPptx(zip);
  else if (kind === 'xlsx') text = await extractXlsx(zip);
  if (!text.trim()) throw new FileExtractError('empty_text');
  if (text.length > MAX_TEXT_CHARS) {
    return { text: `${text.slice(0, MAX_TEXT_CHARS)}\n\n[Text truncated]`, pages: 0, truncated: true, kind };
  }
  return { text, pages: 0, truncated: false, kind };
}

export async function extractTextFromItem(item, options = {}) {
  const kind = fileKind(item?.name || item?.path || '');
  if (kind === 'image') {
    const blob = item?.file || new Blob([await itemArrayBuffer(item)], { type: 'image/jpeg' });
    const buffer = await readFileAsArrayBuffer(blob);
    return {
      text: '',
      kind: 'image',
      image: { data: arrayBufferToBase64(buffer), mimeType: blob.type || 'image/jpeg' },
      truncated: false
    };
  }
  if (kind === 'pdf') {
    const buffer = await itemArrayBuffer(item);
    return extractPdfText(buffer, options);
  }
  if (kind === 'docx' || kind === 'pptx' || kind === 'xlsx') {
    const buffer = await itemArrayBuffer(item);
    return extractZipOffice(buffer, kind);
  }
  if (isTextLike(kind, fileExtension(item?.name || item?.path || ''))) {
    let text = '';
    if (item?.file) {
      if (item.file.size > MAX_TEXT_FILE_BYTES) {
        text = await item.file.slice(0, MAX_TEXT_FILE_BYTES).text();
        return { text: `${text}\n\n[Text truncated]`, kind, truncated: true };
      }
      text = await readFileAsText(item.file);
    } else {
      const buffer = await itemArrayBuffer(item);
      if (buffer.byteLength > MAX_TEXT_FILE_BYTES) {
        text = new TextDecoder().decode(buffer.slice(0, MAX_TEXT_FILE_BYTES));
        return { text: `${text}\n\n[Text truncated]`, kind, truncated: true };
      }
      text = new TextDecoder().decode(buffer);
    }
    if (!text.trim()) throw new FileExtractError('empty_text');
    if (text.length > MAX_TEXT_CHARS) {
      return { text: `${text.slice(0, MAX_TEXT_CHARS)}\n\n[Text truncated]`, kind, truncated: true };
    }
    return { text, kind, truncated: false };
  }
  if (kind === 'docx' && /\.doc$/i.test(item?.name || '')) throw new FileExtractError('office_legacy');
  throw new FileExtractError('unsupported', kind);
}

export async function readTextPreview(item, { maxBytes = 1500000 } = {}) {
  const kind = fileKind(item?.name || item?.path || '');
  if (kind === 'pdf' || kind === 'docx' || kind === 'pptx' || kind === 'xlsx') {
    const result = await extractTextFromItem(item);
    return result.text;
  }
  const buffer = await itemArrayBuffer(item);
  const slice = buffer.byteLength > maxBytes ? buffer.slice(0, maxBytes) : buffer;
  const text = new TextDecoder().decode(slice);
  return buffer.byteLength > maxBytes ? `${text}\n\n[Text truncated]` : text;
}

export async function localItemFromFile(file) {
  const buffer = await readFileAsArrayBuffer(file);
  const url = URL.createObjectURL(file);
  return {
    name: file.name,
    path: file.name,
    type: 'file',
    size: file.size,
    source: 'local',
    file,
    buffer,
    objectUrl: url,
    downloadUrl: url,
    mime: file.type
  };
}

export async function revokeLocalItem(item) {
  if (item?.objectUrl && item.source === 'local') {
    try { URL.revokeObjectURL(item.objectUrl); } catch { /* ignore */ }
  }
}

export const FILE_LIMITS = {
  maxTextChars: MAX_TEXT_CHARS,
  maxPdfPages: MAX_PDF_PAGES,
  maxTextFileBytes: MAX_TEXT_FILE_BYTES
};
