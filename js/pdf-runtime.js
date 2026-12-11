/* إعداد PDF.js المشترك بين العارض واستخراج النصوص. */
let configured = false;

function pdfAssetUrl(path) {
  // Relative to this module, so PDF.js assets keep working under any site
  // subpath (local preview, GitHub Pages, or a custom domain).
  return new URL(`../vendor/${path}`, import.meta.url).href;
}

export function ensurePdfRuntime() {
  if (!window.pdfjsLib) throw new Error('PDF.js is unavailable');
  if (!configured) {
    window.pdfjsLib.GlobalWorkerOptions.workerSrc = pdfAssetUrl('pdf.worker.min.js');
    configured = true;
  }
  return window.pdfjsLib;
}

export function pdfDocumentOptions(data) {
  return {
    data,
    cMapUrl: pdfAssetUrl('cmaps/'),
    cMapPacked: true,
    standardFontDataUrl: pdfAssetUrl('standard_fonts/'),
    isEvalSupported: false,
    useSystemFonts: true
  };
}

export async function loadPdfDocument(data, password, onPassword) {
  const pdfjs = ensurePdfRuntime();
  const task = pdfjs.getDocument(pdfDocumentOptions(data));
  if (onPassword) {
    task.onPassword = (updatePassword, reason) => {
      const isIncorrect = reason === pdfjs.PasswordResponses.INCORRECT_PASSWORD;
      onPassword(updatePassword, isIncorrect);
    };
  }
  if (password) {
    // PDF.js will request the password through onPassword; sending it here would
    // require a second getDocument call. The callback path is handled by the caller.
  }
  return task.promise;
}
