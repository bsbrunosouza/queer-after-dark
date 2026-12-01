import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, resolve, sep } from 'node:path';
import { pathToFileURL } from 'node:url';
import { dist } from './project.mjs';

const mime = {
  '.html': 'text/html; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.webp': 'image/webp'
};

export function createPreview(directory = dist) {
  const base = resolve(directory);
  return createServer(async (request, response) => {
    const cors = { 'Access-Control-Allow-Origin': '*' };
    try {
      if (request.method === 'OPTIONS') {
        response.writeHead(204, { ...cors, 'Access-Control-Allow-Methods': 'GET, HEAD, OPTIONS' });
        return response.end();
      }
      if (!['GET', 'HEAD'].includes(request.method)) {
        response.writeHead(405, { ...cors, Allow: 'GET, HEAD, OPTIONS' });
        return response.end();
      }
      const pathname = decodeURIComponent(new URL(request.url, 'http://localhost').pathname);
      const file = resolve(base, '.' + (pathname.endsWith('/') ? pathname + 'index.html' : pathname));
      if (!file.startsWith(base + sep)) {
        response.writeHead(404, cors);
        return response.end();
      }
      const body = await readFile(file);
      response.writeHead(200, { ...cors, 'Content-Type': mime[extname(file)] || 'application/octet-stream' });
      return response.end(request.method === 'HEAD' ? undefined : body);
    } catch (error) {
      const missing = ['ENOENT', 'EISDIR', 'ENOTDIR'].includes(error.code);
      response.writeHead(missing ? 404 : error instanceof URIError ? 400 : 500, cors);
      return response.end();
    }
  });
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const port = Number(process.env.PORT || 4173);
  createPreview().listen(port, '127.0.0.1', () => console.log('Local: http://127.0.0.1:' + port + '/'));
}
