/* إعداد PDF.js المشترك بين العارض واستخراج النصوص. */
let configured = false;

export function ensurePdfRuntime() {
  if (!window.pdfjsLib) throw new Error('PDF.js is unavailable');
  if (!configured) {
    window.pdfjsLib.GlobalWorkerOptions.workerSrc = new URL('vendor/pdf.worker.min.js', document.baseURI).href;
    configured = true;
  }
  return window.pdfjsLib;
}

export function pdfDocumentOptions(data) {
  return {
    data,
    cMapUrl: new URL('vendor/cmaps/', document.baseURI).href,
    cMapPacked: true,
    standardFontDataUrl: new URL('vendor/standard_fonts/', document.baseURI).href,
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
