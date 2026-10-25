// 의존성 없는 로컬 개발 서버.
// public/ 의 정적 파일을 서빙하고, /api/* 요청은 api/*.js 의 핸들러(Vercel 방식)로 연결합니다.
// .env.local 이 있으면 환경변수로 읽어옵니다.
import { createServer } from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { extname, join, normalize, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const ROOT = resolve(import.meta.dirname, '..');
const PUBLIC_DIR = join(ROOT, 'public');
const API_DIR = join(ROOT, 'api');
const PORT = Number(process.env.PORT) || 3000;

const envFile = join(ROOT, '.env.local');
if (existsSync(envFile)) process.loadEnvFile(envFile);

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.pdf': 'application/pdf',
};

async function handleApi(req, res, pathname) {
  const name = pathname.slice('/api/'.length).replace(/\/$/, '');
  const file = join(API_DIR, `${name}.js`);
  if (!/^[\w-]+$/.test(name) || !existsSync(file)) {
    res.writeHead(404).end('Not Found');
    return;
  }

  // 수정 사항이 바로 반영되도록 매 요청마다 새로 import
  const mod = await import(`${pathToFileURL(file).href}?t=${Date.now()}`);
  const handler = mod[req.method];
  if (typeof handler !== 'function') {
    res.writeHead(405).end('Method Not Allowed');
    return;
  }

  const chunks = [];
  for await (const chunk of req) chunks.push(chunk);
  const hasBody = !['GET', 'HEAD'].includes(req.method);
  const request = new Request(`http://localhost:${PORT}${req.url}`, {
    method: req.method,
    headers: req.headers,
    body: hasBody ? Buffer.concat(chunks) : undefined,
  });

  const response = await handler(request);
  res.writeHead(response.status, Object.fromEntries(response.headers));
  res.end(Buffer.from(await response.arrayBuffer()));
}

async function handleStatic(res, pathname) {
  let filePath = normalize(join(PUBLIC_DIR, decodeURIComponent(pathname)));
  if (!filePath.startsWith(PUBLIC_DIR)) {
    res.writeHead(403).end('Forbidden');
    return;
  }
  try {
    if ((await stat(filePath)).isDirectory()) filePath = join(filePath, 'index.html');
    const data = await readFile(filePath);
    res.writeHead(200, { 'Content-Type': MIME[extname(filePath)] ?? 'application/octet-stream' });
    res.end(data);
  } catch {
    res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' }).end('Not Found');
  }
}

createServer(async (req, res) => {
  const { pathname } = new URL(req.url, `http://localhost:${PORT}`);
  try {
    if (pathname.startsWith('/api/')) await handleApi(req, res, pathname);
    else await handleStatic(res, pathname);
  } catch (err) {
    console.error(err);
    if (!res.headersSent) res.writeHead(500);
    res.end('Internal Server Error');
  }
}).listen(PORT, () => {
  console.log(`▶ http://localhost:${PORT}`);
});
