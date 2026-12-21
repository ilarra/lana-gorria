import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { update } from './update.js';

const files = {
  '/': ['index.html', 'text/html; charset=utf-8'],
  '/app.js': ['app.js', 'text/javascript; charset=utf-8'],
  '/style.css': ['style.css', 'text/css; charset=utf-8'],
  '/alona-mendi.png': ['alona-mendi.png', 'image/png'],
  '/apple-touch-icon.png': ['apple-touch-icon.png', 'image/png'],
  '/data.json': ['data.json', 'application/json; charset=utf-8'],
};
const host = process.env.HOST ?? '127.0.0.1';
const port = Number(process.env.PORT ?? 4173);

const refresh = () =>
  update().then(
    () => console.log(`${new Date().toLocaleTimeString()} results updated`),
    (e) => console.error(`Update failed, showing the last saved results: ${e.message}`),
  );

createServer(async (req, res) => {
  const file = files[new URL(req.url, 'http://x').pathname];
  if (!file) return res.writeHead(404).end('Not found');
  try {
    const body = await readFile(fileURLToPath(new URL(`../public/${file[0]}`, import.meta.url)));
    res.writeHead(200, { 'content-type': file[1], 'cache-control': 'no-cache' }).end(body);
  } catch {
    res.writeHead(500).end('Could not read that file');
  }
}).listen(port, host, () => console.log(`Open http://${host}:${port}`));

refresh();
setInterval(refresh, 30 * 60 * 1000);
