// Builds native/www, the only web files that go into the iOS app.
// Run: node build-web.mjs
//
// The app takes exactly what index.html loads, minus the website-only parts, so
// a new script or font needs no change here. Everything is checked before
// anything is written: a problem stops the build instead of shipping.
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, posix } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const NATIVE = dirname(fileURLToPath(import.meta.url));

const ALLOWED = /^(?:(?:index|privacy)\.html|(?:styles|studio)\.css|js\/(?:[\w-]+\/)*[\w-]+\.js|fonts\/[\w.-]+\.(?:woff2|txt))$/;
const FORBIDDEN = /^js\/(?:cloud|pwa|templates-extra)\.js$/;

// Styles are inline in places, and pictures live in data: and blob: URLs.
// Nothing else may come from anywhere but the app itself.
const POLICY = [
  "default-src 'self'",
  "script-src 'self'",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob:",
  "media-src 'self' data: blob:",
  "connect-src 'self'",
  "worker-src 'none'",
  "object-src 'none'",
  "base-uri 'none'",
  "form-action 'none'",
].join('; ');

// Website-only tags of index.html
const WEBSITE_TAGS = [
  /<script\b[^>]*\bsrc="js\/(?:cloud|pwa)\.js[^"]*"[^>]*><\/script>/g,
  /<link\b[^>]*\brel="(?:manifest|apple-touch-icon|preconnect|dns-prefetch)"[^>]*>/g,
  /<link\b[^>]*\bhref="https:\/\/fonts\.googleapis\.com\/[^"]*"[^>]*>/g,
  /<meta\b[^>]*\bname="(?:mobile-web-app-capable|apple-mobile-web-app-[\w-]+)"[^>]*>/g,
];

// XML namespaces are names, not addresses
const NAMESPACES = /http:\/\/www\.w3\.org\/(?:2000\/svg|1999\/xlink|1999\/xhtml)(?![\w./-])/g;
// Our public pages may be shown as text on a page
const PUBLIC_PAGES = /https:\/\/magic-art-studio\.web\.app(?:\/(?:privacy|support))?(?![\w/-]|\.\w)/g;

function nativeHTML(file, html) {
  if (file === 'index.html') for (const tag of WEBSITE_TAGS) html = html.replace(tag, '');
  if (/<script\b(?![^>]*\bsrc=)/i.test(html)) throw new Error(`${file}: inline scripts are blocked by the app's policy`);
  if (/<[^>]+\son[a-z]+\s*=/i.test(html)) throw new Error(`${file}: inline event handlers are blocked by the app's policy`);
  const charset = /<meta charset="[^"]*">/i;
  if (!charset.test(html)) throw new Error(`${file}: no <meta charset> to put the policy after`);
  return html
    .replace(charset, tag => `${tag}\n  <meta http-equiv="Content-Security-Policy" content="${POLICY}">`)
    .replace(/^[ \t]+\n(?:[ \t]*\n)*/gm, '');
}

/** Every address of another host left in a file. */
function remoteHosts(file, text) {
  let rest = text.replace(NAMESPACES, '');
  if (file.endsWith('.html')) {
    // Only between tags: in an attribute the address would be used, not shown
    rest = rest.replace(/>[^<]*/g, shown => shown.replace(PUBLIC_PAGES, ''));
  }
  const found = rest.match(/\b(?:https?|wss?|ftp):\/\/[^\s"'`<>)]*/gi) || [];
  // Addresses without a scheme only count where they would be loaded
  const relative = rest.match(/(?:\b(?:src|href|srcset|action|poster)\s*=\s*["']?|url\(\s*["']?|["'`])\/\/[\w-]+\.[^\s"'`<>)]*/gi) || [];
  return [...found, ...relative];
}

/** Files one file loads, as paths from the web root. */
function references(file, text) {
  const urls = file.endsWith('.html')
    ? [...text.matchAll(/<(?:script|link|img|iframe|source|audio)\b[^>]*?\b(?:src|href)="([^"]+)"/g)]
    : file.endsWith('.css') ? [...text.replace(/\/\*[\s\S]*?\*\//g, '').matchAll(/url\(\s*["']?([^"')]+)|@import\s+["']([^"']+)/g)] : [];
  return urls.map(match => match[1] || match[2])
    .filter(url => !/^(?:[a-z]+:|\/\/|#)/i.test(url))
    .map(url => posix.join(posix.dirname(file), url.replace(/[?#].*$/, '')));
}

export function buildWeb({ root = join(NATIVE, '..'), out = join(NATIVE, 'www') } = {}) {
  rmSync(out, { recursive: true, force: true });
  const files = new Map();
  const queue = ['index.html', 'privacy.html'];
  if (existsSync(join(root, 'fonts/OFL.txt'))) queue.push('fonts/OFL.txt');
  while (queue.length) {
    const file = queue.shift();
    if (files.has(file)) continue;
    if (!ALLOWED.test(file) || FORBIDDEN.test(file)) throw new Error('Not allowed in the app: ' + file);
    if (!existsSync(join(root, file))) throw new Error('Missing file: ' + file);
    let content = readFileSync(join(root, file));
    if (!file.endsWith('.woff2')) {
      let text = content.toString('utf8');
      if (file.endsWith('.html')) text = nativeHTML(file, text);
      // A font licence is a document about addresses, and nothing loads it
      const remote = file.endsWith('.txt') ? [] : remoteHosts(file, text);
      if (remote.length) throw new Error(`${file} reaches another host: ${[...new Set(remote)].join(', ')}`);
      if (/navigator\s*\.\s*serviceWorker/.test(text)) throw new Error(`${file} uses a service worker`);
      queue.push(...references(file, text));
      content = text;
    }
    files.set(file, content);
  }
  for (const [file, content] of files) {
    mkdirSync(dirname(join(out, file)), { recursive: true });
    writeFileSync(join(out, file), content);
  }
  return [...files.keys()];
}

if (import.meta.url === pathToFileURL(process.argv[1] || '').href) {
  console.log('Built', buildWeb().length, 'web files in native/www');
}
