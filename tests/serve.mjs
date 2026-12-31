import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.svg': 'image/svg+xml', '.webmanifest': 'application/manifest+json' };

/** edit(path, body) can change what is served, to stand in for a newly published version. */
export const serve = (port, edit) => new Promise(resolve => {
  const s = createServer(async (req, res) => {
    const path = normalize(decodeURIComponent(new URL(req.url, 'http://x').pathname));
    try {
      const file = join(ROOT, path.endsWith('/') ? path + 'index.html' : path);
      let body = await readFile(file);
      if (edit) body = edit(path, body) ?? body;
      res.writeHead(200, { 'content-type': TYPES[extname(file)] ?? 'application/octet-stream', 'cache-control': 'no-store' }).end(body);
    } catch { res.writeHead(404).end('Not found'); }
  }).listen(port, () => resolve(s));
});

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  await serve(8080);
  console.log('Gym tracker: http://localhost:8080');
}
