/* تثبيت الموقع كتطبيق على المتصفحات الداعمة. */
let deferredPrompt = null;
let installed = false;

window.addEventListener('beforeinstallprompt', (event) => {
  event.preventDefault();
  deferredPrompt = event;
});

window.addEventListener('appinstalled', () => {
  installed = true;
  deferredPrompt = null;
});

export function isStandalone() {
  return window.matchMedia?.('(display-mode: standalone)').matches || window.navigator.standalone === true;
}

export function canInstall() {
  return Boolean(deferredPrompt) && !isStandalone();
}

export async function promptInstall() {
  if (isStandalone()) return 'installed';
  if (!deferredPrompt) return 'unavailable';
  try {
    deferredPrompt.prompt();
    const choice = await deferredPrompt.userChoice;
    const outcome = choice?.outcome || 'dismissed';
    if (outcome === 'accepted') installed = true;
    deferredPrompt = null;
    return outcome;
  } catch {
    return 'unavailable';
  }
}

export function installState() {
  return { installed, canInstall: canInstall(), standalone: isStandalone() };
}
