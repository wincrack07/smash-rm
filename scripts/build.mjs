import { build } from 'esbuild';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, '..');
const srcDir = path.join(root, 'src');
const distDir = path.join(root, 'dist');

const fonts = [
  {
    family: 'Anton',
    weight: 400,
    file: 'node_modules/@fontsource/anton/files/anton-latin-400-normal.woff2',
  },
  {
    family: 'Instrument Sans',
    weight: 400,
    file: 'node_modules/@fontsource/instrument-sans/files/instrument-sans-latin-400-normal.woff2',
  },
  {
    family: 'Instrument Sans',
    weight: 600,
    file: 'node_modules/@fontsource/instrument-sans/files/instrument-sans-latin-600-normal.woff2',
  },
  {
    family: 'Instrument Sans',
    weight: 700,
    file: 'node_modules/@fontsource/instrument-sans/files/instrument-sans-latin-700-normal.woff2',
  },
  {
    family: 'IBM Plex Mono',
    weight: 400,
    file: 'node_modules/@fontsource/ibm-plex-mono/files/ibm-plex-mono-latin-400-normal.woff2',
  },
  {
    family: 'IBM Plex Mono',
    weight: 600,
    file: 'node_modules/@fontsource/ibm-plex-mono/files/ibm-plex-mono-latin-600-normal.woff2',
  },
];

function buildFontCss() {
  return fonts
    .map(({ family, weight, file }) => {
      const abs = path.join(root, file);
      const b64 = fs.readFileSync(abs).toString('base64');
      return `@font-face{font-family:'${family}';font-style:normal;font-weight:${weight};font-display:swap;src:url(data:font/woff2;base64,${b64}) format('woff2');}`;
    })
    .join('\n');
}

async function run() {
  fs.mkdirSync(distDir, { recursive: true });

  const result = await build({
    entryPoints: [path.join(srcDir, 'main.js')],
    bundle: true,
    format: 'iife',
    minify: true,
    target: 'es2022',
    write: false,
    logLevel: 'warning',
  });

  if (result.errors.length > 0) {
    console.error('esbuild failed:', result.errors);
    process.exit(1);
  }

  let js = result.outputFiles[0].text;
  // Normalize trailing spaces in embedded WebGL preprocessor directives.
  js = js.replace(/^(#define \w+)[ \t]+$/gm, '$1').replace(/<\/script/gi, '<\\/script');

  const fontCss = buildFontCss();
  const portraits = fs.readFileSync(path.join(root, 'assets/operators.webp')).toString('base64');
  const appCss = fs.readFileSync(path.join(srcDir, 'styles.css'), 'utf8')
    .replace('__OPERATOR_SHEET__', () => portraits);
  const combinedCss = `${fontCss}\n${appCss}`;

  const template = fs.readFileSync(path.join(srcDir, 'template.html'), 'utf8');
  const license = fs.readFileSync(path.join(root, 'LICENSE'), 'utf8').trimEnd()
    .replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;')
    .split(/\r?\n\r?\n/).map(paragraph => `<p>${paragraph}</p>`).join('\n\n');
  const html = template
    .replace('<!--__LICENSE__-->', () => license)
    .replace('/*__INLINE_CSS__*/', () => combinedCss)
    .replace('/*__INLINE_JS__*/', () => js);

  const outPath = path.join(distDir, 'index.html');
  fs.writeFileSync(outPath, html, 'utf8');

  // Outbound links are user navigation. Game resources must still work offline.
  const resources = html.replace(/<a\s[^>]*>/gi, '');
  const externalMatches = [
    ...resources.matchAll(/(?:src|href)=["'](https?:\/\/[^"']+)["']/gi),
    ...html.matchAll(/url\(\s*["']?(https?:\/\/[^"')]+)["']?\s*\)/gi),
  ];
  if (externalMatches.length > 0) {
    console.error('External resources detected in bundle:', externalMatches.map((m) => m[1]));
    process.exit(1);
  }

  const stats = fs.statSync(outPath);
  const mb = (stats.size / (1024 * 1024)).toFixed(2);
  console.log(`Built ${outPath} (${stats.size} bytes / ${mb} MiB) — 0 external resources`);
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
