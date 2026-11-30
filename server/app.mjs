import fs from 'node:fs';
import path from 'node:path';
import { serveStatic } from './static.mjs';
import { OVERRIDES_PATH, envChanges, withEnvChanges } from './gate-demo.mjs';
import { normalizeQuote } from './rating/validate.mjs';
import { rateQuote } from './rating/rate.mjs';
import { loadSettings, saveSettings, resetSettings } from './settings.mjs';

export function sendJson(res, status, body) {
  const data = JSON.stringify(body);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
  });
  res.end(data);
}

const MAX_BODY = 1024 * 1024;

export function readJson(req) {
  return new Promise((resolve, reject) => {
    let raw = '';
    let size = 0;
    let done = false;
    req.on('data', (c) => {
      size += c.length;
      if (size > MAX_BODY && !done) { done = true; reject({ status: 413 }); req.resume(); return; }
      if (!done) raw += c;
    });
    req.on('end', () => {
      if (done) return;
      try { resolve(JSON.parse(raw)); } catch { reject({ status: 400 }); }
    });
    req.on('error', () => reject({ status: 400 }));
  });
}

// CSRF guard for state-changing settings routes: a cross-site Origin is refused.
function sameOrigin(req, res) {
  const origin = req.headers.origin;
  if (origin) {
    let host = null;
    try { host = new URL(origin).host; } catch { /* invalid origin */ }
    if (host !== req.headers.host) {
      sendJson(res, 403, { errors: [{ field: 'origin', message: 'Cross-origin request refused' }] });
      return false;
    }
  }
  return true;
}

// Like readJson, but an empty body is {} and a body that is not a JSON object is a 400.
function readQuoteBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    let over = false;
    req.on('data', (c) => {
      size += c.length;
      if (size > MAX_BODY) { over = true; chunks.length = 0; return; }
      if (!over) chunks.push(c);
    });
    req.on('end', () => {
      if (over) return reject({ status: 413 });
      const raw = Buffer.concat(chunks).toString('utf8');
      if (!raw.trim()) return resolve({});
      let v;
      try { v = JSON.parse(raw); } catch { return reject({ status: 400, message: 'Body is not valid JSON' }); }
      if (!v || typeof v !== 'object' || Array.isArray(v)) {
        return reject({ status: 400, message: 'Body must be a JSON object' });
      }
      resolve(v);
    });
    req.on('error', () => reject({ status: 400, message: 'Could not read body' }));
  });
}

export function createApp({ root, settingsFile }) {
  // Add routes here: key is "METHOD /api/path".
  const ctx = { root, settingsFile };
  const routes = {
    'GET /api/health': (req, res) => sendJson(res, 200, { ok: true }),
    'GET /api/settings': (req, res, c) => sendJson(res, 200, loadSettings(c.settingsFile)),
    'PUT /api/settings': async (req, res, c) => {
      if (!sameOrigin(req, res)) return;
      if (!/^application\/json\b/i.test(req.headers['content-type'] || '')) {
        return sendJson(res, 415, { errors: [{ field: 'content-type', message: 'Use application/json' }] });
      }
      const body = await readJson(req);
      try {
        sendJson(res, 200, saveSettings(c.settingsFile, body));
      } catch (e) {
        if (e && e.status === 400 && e.errors) return sendJson(res, 400, { errors: e.errors });
        throw e;
      }
    },
    // Open on purpose: no CSRF guard, any content type (Autonomous may send text/plain).
    'POST /api/quote': async (req, res, c) => {
      let body;
      try { body = await readQuoteBody(req); } catch (e) {
        if (e && e.status === 400) return sendJson(res, 400, { errors: [{ field: 'body', message: e.message || 'Invalid JSON' }] });
        throw e;
      }
      const { source, fixed, ...input } = body; // legacy fields, ignored
      const settings = loadSettings(c.settingsFile);
      const today = new Date();
      const n = normalizeQuote(input, settings, today);
      if (!n.quote) return sendJson(res, 400, { errors: n.errors });
      sendJson(res, 200, rateQuote(n.quote, settings, { today }));
    },
    'POST /api/settings/reset': (req, res, c) => {
      if (!sameOrigin(req, res)) return;
      sendJson(res, 200, { settings: resetSettings(c.settingsFile) });
    },
  };

  return async (req, res) => {
    const pathname = (req.url || '/').split('?')[0];
    if (pathname.startsWith('/api/')) {
      const handler = routes[`${req.method} ${pathname}`];
      if (!handler) {
        return sendJson(res, 404, { errors: [{ field: 'path', message: 'Not found' }] });
      }
      try {
        await handler(req, res, ctx);
      } catch (e) {
        if (res.headersSent) return res.end();
        if (e && e.status === 413) {
          return sendJson(res, 413, { errors: [{ field: 'body', message: 'Body too large' }] });
        }
        if (e && e.status === 400) {
          return sendJson(res, 400, { errors: [{ field: 'body', message: 'Invalid JSON' }] });
        }
        sendJson(res, 500, { errors: [{ field: 'server', message: 'Internal error' }] });
      }
      return;
    }
    // Visual-gate demo, fast local path: DEMO_VISUAL_BUG / DEMO_VISUAL_CHANGE append their CSS to
    // the overrides file as it is served (server/gate-demo.mjs). Off, the file is served as is.
    if (req.method === 'GET' && pathname === OVERRIDES_PATH && envChanges().length) {
      let css;
      try { css = fs.readFileSync(path.join(root, OVERRIDES_PATH), 'utf8'); } catch { css = ''; }
      res.writeHead(200, { 'Content-Type': 'text/css; charset=utf-8', 'Cache-Control': 'no-store' });
      return res.end(withEnvChanges(css));
    }
    serveStatic(root, req, res);
  };
}
