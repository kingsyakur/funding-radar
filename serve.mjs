import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';

const publicRoot = new URL('./public/', import.meta.url);
const redirects = new Map((await readFile(new URL('_redirects', publicRoot), 'utf8'))
  .trim().split('\n').map(line => line.split(/\s+/)));
const files = new Map([
  ['/', ['index.html', 'text/html']],
  ['/style.css', ['style.css', 'text/css']],
  ['/app.mjs', ['app.mjs', 'text/javascript']],
  ['/model.mjs', ['model.mjs', 'text/javascript']],
  ['/sw.js', ['sw.js', 'text/javascript']],
]);

createServer(async (request, response) => {
  const { pathname } = new URL(request.url, 'http://localhost');
  try {
    if (redirects.has(pathname)) {
      const upstream = await fetch(redirects.get(pathname), { signal: AbortSignal.timeout(8000) });
      response.writeHead(upstream.status, { 'Content-Type': 'application/json' }).end(await upstream.text());
    } else if (files.has(pathname)) {
      const [file, mime] = files.get(pathname);
      response.writeHead(200, { 'Content-Type': mime }).end(await readFile(new URL(file, publicRoot)));
    } else {
      response.writeHead(404).end('Not found');
    }
  } catch {
    response.writeHead(502).end('Unable to load resource');
  }
}).listen(process.env.PORT || 8080, '127.0.0.1', () => {
  console.log(`Funding Radar: http://localhost:${process.env.PORT || 8080}`);
});
