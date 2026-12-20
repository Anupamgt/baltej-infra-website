const http = require('http');
const fs = require('fs');
const path = require('path');
const { handleJobs, handleApplications, handleAdmin, handleAdminJobs } = require('./lib/handlers');
const { toWebRequest, sendWebResponse } = require('./lib/node-adapter');
const { error } = require('./lib/http');

const PORT = Number(process.env.PORT || 8765);
const ROOT = process.cwd();

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.gif': 'image/gif',
  '.webp': 'image/webp',
  '.glb': 'model/gltf-binary',
  '.wasm': 'application/wasm',
  '.woff2': 'font/woff2',
  '.ico': 'image/x-icon',
  '.pdf': 'application/pdf',
  '.pptx': 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
};

const PUBLIC_EXTENSIONS = new Set(Object.keys(MIME));
const BLOCKED_TOP_LEVEL = new Set(['data', 'node_modules', 'lib', 'api', 'tests']);
const BLOCKED_FILES = new Set(['server.js', 'package.json', 'package-lock.json']);

function loadEnvFile(file) {
  if (!fs.existsSync(file)) return;
  for (const line of fs.readFileSync(file, 'utf8').split('\n')) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const eq = trimmed.indexOf('=');
    if (eq === -1) continue;
    const key = trimmed.slice(0, eq).trim();
    const value = trimmed.slice(eq + 1).trim();
    if (!(key in process.env)) process.env[key] = value;
  }
}

loadEnvFile(path.join(ROOT, '.env.local'));
loadEnvFile(path.join(ROOT, '.env'));

function isBlockedRelative(relPath) {
  const parts = String(relPath || '')
    .split(path.sep)
    .filter(Boolean);
  if (parts.some((part) => part.startsWith('.'))) return true;
  if (parts.length && BLOCKED_TOP_LEVEL.has(parts[0])) return true;
  if (parts.length === 1 && BLOCKED_FILES.has(parts[0])) return true;
  return false;
}

function safePath(urlPath) {
  let decoded;
  try {
    decoded = decodeURIComponent(String(urlPath || '').split('?')[0]);
  } catch (_) {
    return null;
  }
  if (!decoded || decoded.includes('\0')) return null;

  const relative = decoded.replace(/^\/+/, '');
  const rootResolved = path.resolve(ROOT);
  const resolved = path.resolve(rootResolved, relative);
  if (resolved !== rootResolved && !resolved.startsWith(rootResolved + path.sep)) {
    return null;
  }

  const rel = path.relative(rootResolved, resolved);
  if (isBlockedRelative(rel)) return null;
  return resolved;
}

function isPublicFile(filePath) {
  const ext = path.extname(filePath).toLowerCase();
  return PUBLIC_EXTENSIONS.has(ext);
}

async function sendApi(req, res, handler) {
  const request = await toWebRequest(req, { protocol: 'http', defaultHost: `localhost:${PORT}` });
  await sendWebResponse(res, await handler(request));
}

const server = http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url, `http://${req.headers.host || 'localhost'}`);

    if (url.pathname === '/api/jobs') {
      return await sendApi(req, res, handleJobs);
    }
    if (url.pathname === '/api/applications') {
      return await sendApi(req, res, handleApplications);
    }
    if (url.pathname === '/api/admin') {
      return await sendApi(req, res, handleAdmin);
    }
    if (url.pathname === '/api/admin-jobs') {
      return await sendApi(req, res, handleAdminJobs);
    }

    if (url.pathname === '/jobs' || url.pathname === '/jobs/') {
      res.writeHead(302, { Location: '/careers.html' });
      res.end();
      return;
    }

    let filePath = safePath(url.pathname === '/' ? '/index.html' : url.pathname);
    if (!filePath) {
      res.writeHead(404, { 'content-type': 'text/plain; charset=utf-8' });
      res.end('Not found');
      return;
    }
    if (fs.existsSync(filePath) && fs.statSync(filePath).isDirectory()) {
      filePath = path.join(filePath, 'index.html');
      const directoryIndex = safePath('/' + path.relative(path.resolve(ROOT), filePath));
      if (!directoryIndex) {
        res.writeHead(404, { 'content-type': 'text/plain; charset=utf-8' });
        res.end('Not found');
        return;
      }
      filePath = directoryIndex;
    }
    if (!fs.existsSync(filePath) || !fs.statSync(filePath).isFile() || !isPublicFile(filePath)) {
      res.writeHead(404, { 'content-type': 'text/plain; charset=utf-8' });
      res.end('Not found');
      return;
    }

    const ext = path.extname(filePath).toLowerCase();
    res.writeHead(200, { 'content-type': MIME[ext] });
    fs.createReadStream(filePath).pipe(res);
  } catch (err) {
    const status = err && err.status === 413 ? 413 : 500;
    const message = status === 413 ? 'Request body is too large.' : 'Server error';
    if (status !== 413) console.error(err && err.message ? err.message : err);
    const response = error(message, status);
    res.statusCode = response.status;
    if (status === 413) res.setHeader('connection', 'close');
    response.headers.forEach((value, key) => res.setHeader(key, value));
    res.end(Buffer.from(await response.arrayBuffer()));
  }
});

server.listen(PORT, () => {
  console.log(`Baltej Infra site running at http://127.0.0.1:${PORT}`);
});
