// Reuse the production entry point, but remove network and module imports so
// this copy also works directly from a local file, including fonts and icon.
import { readFile, mkdir, writeFile } from 'node:fs/promises';
import { build } from 'vite';
import react from '@vitejs/plugin-react';

const result = await build({
  configFile: false,
  mode: 'standalone',
  plugins: [react()],
  base: './',
  build: {
    write: false,
    assetsInlineLimit: Number.MAX_SAFE_INTEGER,
    cssCodeSplit: false,
    modulePreload: false,
    rollupOptions: { output: { inlineDynamicImports: true } },
  },
});
const code = result.output.find((asset) => asset.type === 'chunk').code;
const style = result.output.find((asset) => asset.fileName.endsWith('.css')).source;
const icon = 'data:image/svg+xml;base64,' + (await readFile('public/orbitona.svg')).toString('base64');
const html = (await readFile('index.html', 'utf8'))
  .replace('</head>', () => '<style>' + style + '</style></head>')
  .replace(
    /<script type="module".*?<\/script>/,
    () => '<script type="module">' + code.replace(/<\/script/gi, '<\\/script') + '</script>',
  )
  .replaceAll('./orbitona.svg', icon);

const notices = await Promise.all(
  [
    'three',
    'react',
    'react-dom',
    'scheduler',
    'lucide-react',
    '@fontsource-variable/jetbrains-mono',
    '@fontsource-variable/plus-jakarta-sans',
    '@fontsource-variable/space-grotesk',
  ].map(async (pkg) => pkg + '\n' + (await readFile('node_modules/' + pkg + '/LICENSE', 'utf8'))),
);
notices.push(await readFile('docs/map-credits.md', 'utf8'));
notices.push(await readFile('docs/sky.md', 'utf8'));
notices.push(await readFile('docs/stars.md', 'utf8'));
notices.push(await readFile('docs/exoplanets.md', 'utf8'));
notices.push(await readFile('docs/exoDynamics.md', 'utf8'));
notices.push(await readFile('docs/exoGravity.md', 'utf8'));
notices.push(await readFile('docs/solarFuture.md', 'utf8'));
notices.push(await readFile('docs/circumbinaries.md', 'utf8'));
notices.push(await readFile('docs/visualPairs.md', 'utf8'));
notices.push(await readFile('docs/planetPairs.md', 'utf8'));
notices.push(await readFile('docs/stellar-parameters.md', 'utf8'));
notices.push(await readFile('docs/stellar-tracks.md', 'utf8'));
notices.push(await readFile('docs/stellar-orbits.md', 'utf8'));
notices.push(await readFile('docs/galaxy-map.md', 'utf8'));
await mkdir('dist', { recursive: true });
await writeFile('dist/THIRD-PARTY-NOTICES.txt', notices.join('\n\n'));
await writeFile(
  'dist/Orbitona.html',
  html + '\n<!--\n' + notices.join('\n\n').replaceAll('--', '—') + '\n-->\n',
);
console.log('Standalone build saved to dist/Orbitona.html');
