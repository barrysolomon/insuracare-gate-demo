import fs from 'node:fs';
import path from 'node:path';

export const MIME = {
  html: 'text/html; charset=utf-8', css: 'text/css; charset=utf-8',
  js: 'text/javascript; charset=utf-8', mjs: 'text/javascript; charset=utf-8',
  json: 'application/json; charset=utf-8', svg: 'image/svg+xml',
  png: 'image/png', jpg: 'image/jpeg', ico: 'image/x-icon',
  woff: 'font/woff', woff2: 'font/woff2', ttf: 'font/ttf',
  pdf: 'application/pdf',
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  txt: 'text/plain; charset=utf-8', xml: 'application/xml', map: 'application/json',
};

function notFound(res) {
  res.writeHead(404, { 'Content-Type': 'text/plain', 'Cache-Control': 'no-store' });
  res.end('Not Found');
}

export const DENY = ['server', 'logs', 'ai-notes', 'scripts', 'tests', 'node_modules', 'test-results',
  'playwright-report', '_pre-insuracare-backup', 'scratchpad.md'];

const DENY_LC = new Set(DENY.map((d) => d.toLowerCase()));

export function serveStatic(root, req, res) {
  if (req.method !== 'GET' && req.method !== 'HEAD') return notFound(res);
  const rawUrl = (req.url || '/').replace(/^\/{2,}/, '/');
  const rawPath = rawUrl.split('?')[0];
  const query = rawUrl.includes('?') ? rawUrl.slice(rawUrl.indexOf('?')) : '';
  if (rawPath.split('/').some((s) => s === '..' || /^(%2e){2}$/i.test(s))) return notFound(res);
  let pathname;
  try {
    pathname = decodeURIComponent(new URL(rawUrl, 'http://x').pathname);
  } catch { return notFound(res); }
  if (pathname.includes('\0')) return notFound(res);
  if (pathname.split('/').some((s) => s.startsWith('.'))) return notFound(res);
  const rootAbs = path.resolve(root);
  let file = path.resolve(rootAbs, '.' + pathname);
  {
    const segs = path.relative(rootAbs, file).split(path.sep);
    if (segs.some((x) => x.startsWith('.'))) return notFound(res);
    if (DENY_LC.has(segs[0].toLowerCase())) return notFound(res);
  }
  if (file !== rootAbs && !file.startsWith(rootAbs + path.sep)) return notFound(res);
  let st;
  try { st = fs.statSync(file); } catch { return notFound(res); }
  if (st.isDirectory()) {
    if (!pathname.endsWith('/')) {
      res.writeHead(302, { Location: pathname + '/' + query, 'Cache-Control': 'no-store' });
      return res.end();
    }
    file = path.join(file, 'index.html');
    try { st = fs.statSync(file); } catch { return notFound(res); }
  }
  const type = MIME[path.extname(file).slice(1).toLowerCase()] || 'application/octet-stream';
  res.writeHead(200, { 'Content-Type': type, 'Content-Length': st.size, 'Cache-Control': 'no-store' });
  if (req.method === 'HEAD') return res.end();
  const stream = fs.createReadStream(file);
  stream.on('error', () => res.destroy());
  stream.pipe(res);
}
