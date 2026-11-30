import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createApp } from './app.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const defaultRoot = path.resolve(here, '..', 'apps', 'web');

export function startServer({ port, root, settingsFile, host = '127.0.0.1', quiet = false }) {
  const server = http.createServer(createApp({ root, settingsFile }));
  return new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(port, host, () => {
      if (host === '127.0.0.1') {
        // Also answer on IPv6 loopback (localhost may resolve to ::1); optional.
        const v6 = http.createServer(server.listeners('request')[0]);
        v6.on('error', () => {});
        v6.listen(server.address().port, '::1');
        const origClose = server.close.bind(server);
        server.close = (cb) => { v6.closeAllConnections(); v6.close(); return origClose(cb); };
      }
      if (!quiet) console.log(`listening on http://localhost:${server.address().port}`);
      resolve(server);
    });
  });
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  startServer({
    host: process.env.HOST || '127.0.0.1',
    port: Number(process.env.PORT) || 8181,
    root: defaultRoot,
    settingsFile: process.env.SETTINGS_FILE || path.join(here, 'data', 'settings.json'),
  }).catch((e) => { console.error(e.message); process.exit(1); });
}
