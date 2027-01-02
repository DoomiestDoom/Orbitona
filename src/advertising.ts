export const supportUrl = 'https://ko-fi.com/doomiestdoom';

const meta = (name: string) => document.querySelector<HTMLMetaElement>('meta[name="' + name + '"]')?.content;
const adFree = meta('orbitona-access') === 'ad-free';

// Both surfaces make this decision before they allocate space or load any
// third-party code. A future purchase flow can supply a verified entitlement
// here. A tip is independent of that entitlement.
export function canShowBanners() {
  return !adFree && self === top && navigator.onLine && location.protocol !== 'file:';
}

export function watchConnection(update: () => void) {
  window.addEventListener('online', update);
  window.addEventListener('offline', update);
  return () => {
    window.removeEventListener('online', update);
    window.removeEventListener('offline', update);
  };
}

let requested = false;

// The local creative uses no cookies, images, trackers or payment scripts.
// The visitor only goes to Ko-fi when they explicitly follow the link.
function offerSupport(container: HTMLElement) {
  const link = document.createElement('a');
  link.className = 'orbitona-support';
  link.href = supportUrl;
  link.rel = 'noopener noreferrer';
  link.target = '_blank';
  link.setAttribute('aria-label', 'Support Orbitona on Ko-fi (opens in a new tab)');
  link.innerHTML = '<strong>Support Orbitona</strong><span><span>Leave a tip </span>on Ko-fi ↗</span>';
  container.setAttribute('aria-label', 'Support Orbitona');
  container.replaceChildren(link);
}

type Surface = 'simulator' | 'guide';

// Never refresh a paid impression on a timer, a scene change or wake-up.
// Removing an ineligible unit falls back to the local creative until reload.
export function mountBanner(container: HTMLElement, surface: Surface, allowGoogle = true) {
  if (!canShowBanners()) return;
  const client = meta('google-adsense-account');
  const slot = meta('orbitona-ad-slot');
  const simulator = surface === 'simulator';
  const screen = matchMedia(simulator
    ? 'screen and (min-width: 1366px) and (min-height: 740px) and (hover: hover) and (pointer: fine) and (display-mode: browser)'
    : 'screen and (min-width: 360px) and (display-mode: browser)');
  const publicPage = () => location.origin === 'https://orbitona.com' && !location.search &&
    (simulator ? /^\/(index\.html)?$/.test(location.pathname) && (!location.hash || location.hash === '#experiments')
      : /^\/guide\/(index\.html)?$/.test(location.pathname));
  const eligible = () => screen.matches && publicPage() && canShowBanners() &&
    (!simulator || (!navigator.maxTouchPoints && !document.fullscreenElement && !document.querySelector('dialog[open]')));

  if (requested || !allowGoogle || !client || !/^ca-pub-\d{16}$/.test(client) || !slot || !/^\d+$/.test(slot) || !eligible()) {
    offerSupport(container);
    return () => container.replaceChildren();
  }

  const label = document.createElement('span');
  label.textContent = 'Advertisements';
  const unit = document.createElement('ins');
  unit.className = 'adsbygoogle ' + (simulator ? 'simulator-banner' : 'guide-banner');
  unit.dataset.adClient = client;
  unit.dataset.adSlot = slot;
  container.setAttribute('aria-label', label.textContent);
  container.replaceChildren(label, unit);
  const width = unit.offsetWidth;
  if (!width || width > container.clientWidth || (simulator && width !== 300)) {
    offerSupport(container);
    return () => container.replaceChildren();
  }

  const tag = document.createElement('script');
  const controller = new AbortController();
  const observer = new MutationObserver(() => {
    if (unit.dataset.adStatus === 'unfilled') fallback();
  });
  const remove = () => {
    controller.abort();
    observer.disconnect();
    tag.remove();
    container.replaceChildren();
  };
  const fallback = () => {
    remove();
    if (container.isConnected && canShowBanners()) offerSupport(container);
  };
  const check = () => {
    if (!eligible()) fallback();
  };
  const options = { signal: controller.signal };
  screen.addEventListener('change', check, options);
  window.addEventListener('hashchange', check, options);
  document.addEventListener('fullscreenchange', check, options);
  observer.observe(unit, { attributes: true, attributeFilter: ['data-ad-status'] });
  tag.addEventListener('error', fallback, options);
  tag.async = true;
  tag.crossOrigin = 'anonymous';
  tag.src = 'https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=' + client;
  requested = true;
  document.head.append(tag);
  const host = window as Window & { adsbygoogle?: object[] };
  try {
    (host.adsbygoogle ??= []).push({});
  } catch {
    fallback();
  }
  return remove;
}
