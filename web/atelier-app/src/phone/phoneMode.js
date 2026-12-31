// Phone mode helpers: detection, remembered choice, fullscreen and wake lock.
// A phone is a touch device that is narrow (portrait) or very short (landscape):
// tablets and small desktop windows keep the regular Atelier.
const QUERY = '(pointer:coarse) and (max-width:600px), (pointer:coarse) and (max-height:500px)';
const KEY = 'cardenveil-atelier-phone-mode';
const VIEWPORT = 'width=device-width, initial-scale=1';

export function watchPhone(callback) {
  const media = window.matchMedia(QUERY), update = () => callback(media.matches);
  media.addEventListener('change', update); update();
  return () => media.removeEventListener('change', update);
}
// Opened from the installed icon: no need to ask again.
export const installed = () => navigator.standalone === true || ['standalone', 'fullscreen'].some(mode => window.matchMedia(`(display-mode: ${mode})`).matches);
export function rememberedChoice() { if (new URLSearchParams(location.search).has('phone')) return true; try { return localStorage.getItem(KEY) === 'on'; } catch { return false; } }
export function rememberChoice(on) { try { localStorage.setItem(KEY, on ? 'on' : 'off'); } catch { /* private browsing */ } }

// iPhone Safari has no Fullscreen API for pages: the fixed shell still fills the viewport.
export const canFullscreen = () => !!(document.fullscreenEnabled && document.documentElement.requestFullscreen);
export async function openFullscreen() {
  if (!canFullscreen() || document.fullscreenElement) return;
  try { await document.documentElement.requestFullscreen({ navigationUI: 'hide' }); } catch { /* refused: the shell still fills the page */ }
}
export async function closeFullscreen() {
  if (document.fullscreenElement) try { await document.exitFullscreen(); } catch { /* already closed */ }
}

/** Page-level settings that only apply while the phone shell is on screen. */
export function occupyPage() {
  const viewport = document.querySelector('meta[name=viewport]');
  document.documentElement.classList.add('atelier-phone');
  viewport?.setAttribute('content', `${VIEWPORT}, viewport-fit=cover`);
  let lock = null, disposed = false;
  // Keep the screen awake at the table; the browser drops the lock when hidden.
  const wake = async () => {
    if (disposed || document.visibilityState !== 'visible' || !navigator.wakeLock) return;
    try { const next = await navigator.wakeLock.request('screen'); if (disposed) next.release(); else lock = next; } catch { /* low battery or refused */ }
  };
  document.addEventListener('visibilitychange', wake); wake();
  return () => {
    disposed = true; document.removeEventListener('visibilitychange', wake); lock?.release().catch(() => {});
    document.documentElement.classList.remove('atelier-phone'); viewport?.setAttribute('content', VIEWPORT);
  };
}

// Back button or gesture: closes what is on top before leaving the page. One spare
// history entry catches it; when nothing is left to close, Back goes through.
const layers = [];
let guarded = !!history.state?.phoneGuard;
export function guardBack() { if (guarded) return; guarded = true; history.pushState({ phoneGuard: true }, ''); }
export function openLayer(close) {
  layers.push(close); guardBack();
  return () => { const i = layers.indexOf(close); if (i >= 0) layers.splice(i, 1); };
}
/** onBack handles Back when no panel is open; it returns false when there is nothing to undo. */
export function watchBack(onBack) {
  const back = () => {
    guarded = false;
    const close = layers.at(-1);
    if (close) { close(); guardBack(); } else if (onBack()) guardBack(); else history.back();
  };
  window.addEventListener('popstate', back);
  return () => window.removeEventListener('popstate', back);
}

/** Short pulse on Android; iPhones have no vibration API for web pages. */
export function pulse(duration = 12) {
  if (!window.matchMedia('(prefers-reduced-motion:reduce)').matches) navigator.vibrate?.(duration);
}

// Installation: tags are added on phones only, so computers never offer it.
let installEvent = null;
const installListeners = new Set();
export function prepareInstall() {
  if (document.querySelector('link[rel=manifest]')) return;
  for (const [rel, href] of [['manifest', '/atelier/phone/manifest.webmanifest'], ['apple-touch-icon', '/atelier/phone/apple-touch-icon.png']]) document.head.append(Object.assign(document.createElement('link'), { rel, href }));
  const set = event => { installEvent = event; installListeners.forEach(fn => fn(!!event)); };
  window.addEventListener('beforeinstallprompt', event => { event.preventDefault(); set(event); });
  window.addEventListener('appinstalled', () => set(null));
}
export function watchInstall(callback) { installListeners.add(callback); callback(!!installEvent); return () => installListeners.delete(callback); }
export async function install() { const event = installEvent; installEvent = null; installListeners.forEach(fn => fn(false)); await event?.prompt(); }
export const isIos = () => /iPhone|iPod/.test(navigator.userAgent);

/** Offline copy, and a request not to evict the save when storage runs low. */
export function goOffline() {
  navigator.serviceWorker?.register('/atelier/sw.js', { scope: '/atelier/' }).catch(e => console.warn('Mode hors connexion indisponible', e));
  navigator.storage?.persist?.().catch(() => {});
}
export async function keepPictures(sheet) {
  const urls = [sheet?.portrait, sheet?.totem?.image, ...(sheet?.capacities ?? []).map(c => c?.image)].filter(u => typeof u === 'string' && u.startsWith('/assets/'));
  const worker = (await navigator.serviceWorker?.ready)?.active;
  worker?.postMessage({ type: 'keep-pictures', urls });
}

/** Backup file, readable by both imports. Uses the share panel when it accepts JSON. */
export async function exportSheet(sheet) {
  const slug = (sheet.identity?.nom || 'personnage').normalize('NFD').replace(/\p{M}/gu, '').replace(/[^a-z0-9]+/gi, '-').replace(/^-|-$/g, '') || 'personnage';
  const file = new File([JSON.stringify(sheet, null, 2)], `${slug}.rpsheet.json`, { type: 'application/json' });
  if (navigator.canShare?.({ files: [file] })) try { return await navigator.share({ files: [file] }); } catch (e) { if (e.name === 'AbortError') return; }
  const url = URL.createObjectURL(file);
  Object.assign(document.createElement('a'), { href: url, download: file.name }).click();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
}
