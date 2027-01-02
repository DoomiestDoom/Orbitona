// Verification works without running the ad library. Keep the guide slot
// empty until the site is approved and Privacy & messaging is configured.
export function adSense({ publisherId, guideSlot }) {
  if (typeof publisherId !== 'string' || !/^pub-\d{16}$/.test(publisherId)) {
    throw new Error('Expected an AdSense publisher ID in the form pub- followed by 16 digits.');
  }
  if (typeof guideSlot !== 'string' || !/^\d*$/.test(guideSlot)) {
    throw new Error('Use the numeric data-ad-slot string for the Field Guide, or leave it empty.');
  }
  const client = 'ca-' + publisherId;
  return {
    verification: `<meta name="google-adsense-account" content="${client}" />`,
    sellers: `google.com, ${publisherId}, DIRECT, f08c47fec0942fa0\n`,
    unit: !guideSlot ? '' : `<aside class="guide-unit" aria-label="Advertisements" hidden>
      <span>Advertisements</span>
      <ins class="adsbygoogle guide-banner" data-ad-client="${client}" data-ad-slot="${guideSlot}"></ins>
    </aside>
    <script>
      function loadGuideAd(unit) {
        if (location.origin !== 'https://orbitona.com' || self !== top || !navigator.onLine ||
            !matchMedia('screen and (min-width: 360px) and (display-mode: browser)').matches) return;
        unit.hidden = false;
        const width = unit.querySelector('ins').offsetWidth;
        if (!width || width > unit.clientWidth) return unit.remove();
        const tag = document.createElement('script');
        tag.async = true;
        tag.crossOrigin = 'anonymous';
        tag.src = 'https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=${client}';
        tag.onerror = () => unit.remove();
        document.head.append(tag);
        (window.adsbygoogle = window.adsbygoogle || []).push({});
      }
      loadGuideAd(document.currentScript.previousElementSibling);
    </script>`,
  };
}
