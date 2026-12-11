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
      let pageText = '';
      let lastY = null;
      for (const item of content.items) {
        if (!item || typeof item.str !== 'string') continue;
        const y = item.transform?.[5];
        if (lastY !== null && y !== undefined && Math.abs(y - lastY) > 2) pageText += '\n';
        pageText += item.str;
        if (item.hasEOL) pageText += '\n';
        else if (!item.str.endsWith(' ')) pageText += ' ';
        lastY = y;
      }
      pageText = pageText.replace(/[ \t]+\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim();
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
