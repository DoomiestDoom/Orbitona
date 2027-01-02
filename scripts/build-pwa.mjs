// Add installation support only to the production web page. The development
// server and self-contained file:// edition must never register this worker.
import { createHash } from 'node:crypto';
import { mkdir, readFile, readdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import settings from '../adsense.json' with { type: 'json' };
import { adSense } from './adsense.mjs';
import { appLink, postcardPath } from '../src/engine/postcardShare.ts';
import { destinationLabel, getTourCatalog } from '../src/engine/tourCatalog.ts';

const web = new URL('../dist/', import.meta.url);
const index = new URL('index.html', web);
// A rerun must not duplicate the verification tag or copy it into postcards.
const clean = (page) => page.replace(/    <meta name="google-adsense-account"[^>]+>\n/, '');
const html = clean(await readFile(index, 'utf8'));
const install = `<link rel="manifest" href="./manifest.webmanifest" />
    <link rel="apple-touch-icon" sizes="180x180" href="./icons/apple-touch-icon.png" />
    <meta name="mobile-web-app-capable" content="yes" />
    <meta name="apple-mobile-web-app-capable" content="yes" />
    <meta name="apple-mobile-web-app-status-bar-style" content="black-translucent" />
    <script>
      if (window.isSecureContext && location.protocol !== 'file:' && 'serviceWorker' in navigator) {
        navigator.serviceWorker.register('./sw.js', { scope: './', updateViaCache: 'none' })
          .catch(error => console.warn('Offline installation failed', error));
      }
    </script>`;
const shell = html.includes(install) ? html : html.replace('</head>', install + '\n  </head>');
const { verification, sellers, unit } = adSense(settings);
const verify = (page) => page.replace('  </head>', '    ' + verification + '\n  </head>');
await writeFile(index, verify(shell));
await writeFile(new URL('ads.txt', web), sellers);
const guide = new URL('guide/index.html', web);
const article = clean(await readFile(guide, 'utf8'));
const placement = /<!-- guide-ad -->[\s\S]*?<!-- end guide-ad -->/;
if (!placement.test(article)) throw new Error('Missing Field Guide ad placement.');
await writeFile(guide, verify(article).replace(placement, `<!-- guide-ad -->${unit}<!-- end guide-ad -->`));

// Chat crawlers fetch only the path. Give each destination its own HTML,
// with the same application assets and offline scope as the home page.
// Personal captions and framing remain in the browser's URL fragment.
const escape = (s) => s.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('"', '&quot;');
for (const stop of getTourCatalog().filter((d) => d.featured)) {
  const path = postcardPath(stop.id);
  const directory = new URL(path.slice(1), web);
  const title = 'Postcard from ' + stop.title + ' · Orbitona';
  const image = new URL('postcards/' + path.split('/')[2] + '.jpg', appLink).href;
  const alt = stop.title + ' · ' + destinationLabel(stop);
  const tags = {
    description: stop.fact,
    'og:url': new URL(path, appLink).href,
    'og:title': title,
    'og:description': stop.fact,
    'og:image': image,
    'og:image:alt': alt,
    'twitter:title': title,
    'twitter:description': stop.fact,
    'twitter:image': image,
    'twitter:image:alt': alt,
  };
  const page = shell
    .replace('<head>', '<head>\n    <base href="../../" />')
    .replace(/<title>.*?<\/title>/, () => '<title>' + escape(title) + '</title>')
    .replace(/(<meta (?:name|property)="([^"]+)" content=")[^"]*"/g,
      (tag, before, key) => Object.hasOwn(tags, key) ? before + escape(tags[key]) + '"' : tag);
  await mkdir(directory, { recursive: true });
  await writeFile(new URL('index.html', directory), page);
}

// Preserve bookmarks to the previous download, including shared simulations.
await writeFile(
  new URL('Orbita.html', web),
  `<!doctype html>
<html lang="en">
<meta charset="utf-8">
<title>Orbitona</title>
<script>location.replace('./Orbitona.html' + location.search + location.hash)</script>
<a href="./Orbitona.html">Open Orbitona</a>
</html>`,
);

// Pin the shell, Vite bundles, fonts, icons and standalone edition to one
// build. A stale CDN response or interrupted download must fail installation
// before replacing the active worker or its offline copy.
const files = {};
const entries = await readdir(web, { recursive: true, withFileTypes: true });
for (const entry of entries) {
  if (!entry.isFile() || entry.name.startsWith('.') || entry.name === 'sw.js') continue;
  const file = pathToFileURL(join(entry.parentPath, entry.name));
  const path = file.href.slice(web.href.length);
  // Offline postcards render locally. Seller declarations are for crawlers.
  if (path.startsWith('postcards/') || path === 'ads.txt') continue;
  const digest = createHash('sha256').update(await readFile(file)).digest('base64');
  files[path] = 'sha256-' + digest;
}
const manifest = JSON.stringify(files, Object.keys(files).sort(), 2);
const version = createHash('sha256').update(manifest).digest('hex').slice(0, 20);

const worker = `const scope = self.registration.scope;
const prefix = 'orbitona:' + scope + ':';
const oldPrefix = 'orbita:' + scope + ':';
const version = prefix + '${version}';
const files = ${manifest};
const assets = new Map(Object.entries(files).map(([path, hash]) => [new URL(path, scope).href, hash]));

self.addEventListener('install', event => {
  const requests = [...assets].map(([url, integrity]) => new Request(url, { cache: 'reload', integrity }));
  event.waitUntil(caches.open(version).then(cache => cache.addAll(requests)));
});

// Wait for older tabs to close before retiring their assets. Other projects
// hosted on the same github.io origin have independent cache namespaces.
self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    const names = await caches.keys();
    const stale = names.filter(key => key !== version && (key.startsWith(prefix) || key.startsWith(oldPrefix)));
    await Promise.all(stale.map(key => caches.delete(key)));
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', event => {
  const request = event.request;
  if (request.method !== 'GET' || request.headers.has('range')) return;
  const url = new URL(request.url);
  url.search = url.hash = '';
  if (url.pathname.endsWith('/')) url.pathname += 'index.html';
  if (!assets.has(url.href)) return;

  event.respondWith((async () => {
    // Check for a new release on launch. Content-hashed assets are immutable.
    if (!url.href.startsWith(scope + 'assets/')) {
      try {
        const response = await fetch(request, { cache: 'no-cache' });
        if (response.ok) return response;
      } catch { /* The precached response also works without a network. */ }
    }
    const cache = await caches.open(version);
    return (await cache.match(url.href)) || fetch(request);
  })());
});
`;
await writeFile(new URL('sw.js', web), worker);
console.log('Offline cache', version, 'covers', Object.keys(files).length, 'files');
