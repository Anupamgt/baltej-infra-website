const crypto = require('crypto');
const { MAX_REQUEST_BYTES } = require('./limits');
const { hit, peek } = require('./rate-limit');
const { adminRateLimit, adminRateWindowMs } = require('./limits');

const SECURITY_HEADERS = {
  'cache-control': 'no-store, private',
  pragma: 'no-cache',
  'x-content-type-options': 'nosniff',
};

function withSecurityHeaders(response) {
  const headers = new Headers(response.headers);
  for (const [key, value] of Object.entries(SECURITY_HEADERS)) {
    headers.set(key, value);
  }
  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers,
  });
}

function json(data, status = 200, headers = {}) {
  return withSecurityHeaders(
    new Response(JSON.stringify(data), {
      status,
      headers: {
        'content-type': 'application/json; charset=utf-8',
        ...headers,
      },
    })
  );
}

function error(message, status = 400, extra = {}) {
  const { headers, ...rest } = extra;
  return json({ error: message, ...rest }, status, headers || {});
}

function tooMany(retryAfterSec) {
  return error('Too many requests. Try again later.', 429, {
    headers: { 'retry-after': String(retryAfterSec) },
  });
}

function getBearerToken(request) {
  const header = request.headers.get('authorization') || '';
  if (header.toLowerCase().startsWith('bearer ')) {
    return header.slice(7).trim();
  }
  return '';
}

function tokensMatch(provided, expected) {
  const left = crypto.createHash('sha256').update(String(provided), 'utf8').digest();
  const right = crypto.createHash('sha256').update(String(expected), 'utf8').digest();
  return crypto.timingSafeEqual(left, right);
}

const LOCAL_CLIENT_IP_HEADER = 'x-baltej-client-ip';

function firstIp(value) {
  const first = String(value || '')
    .split(',')[0]
    .trim();
  return first ? first.slice(0, 128) : '';
}

function clientIp(request) {
  if (process.env.VERCEL) {
    const forwarded =
      request.headers.get('x-vercel-forwarded-for') ||
      request.headers.get('x-forwarded-for') ||
      request.headers.get('x-real-ip');
    return firstIp(forwarded) || 'unknown';
  }

  return firstIp(request.headers.get(LOCAL_CLIENT_IP_HEADER)) || 'unknown';
}

function looksInternal(message) {
  return /(?:\/|\\|\.\.|ENOENT|EACCES|EPERM|node_modules|stack|BLOB_|CAREERS_ADMIN_TOKEN)/i.test(
    String(message || '')
  );
}

function publicFailure(err, fallback) {
  const status = Number(err && err.status) || 500;
  const safeMessage =
    err && err.status && err.message && !looksInternal(err.message) ? err.message : fallback;
  if (status >= 500 && status !== 503) {
    console.error(fallback, err && err.message ? err.message : err);
    return error(fallback, status);
  }
  return error(safeMessage, status);
}

function declaredLength(request) {
  const raw = request.headers.get('content-length');
  if (raw == null || raw === '') return 0;
  const value = Number(raw);
  return Number.isFinite(value) ? value : 0;
}

function rejectIfDeclaredTooLarge(request, maxBytes = MAX_REQUEST_BYTES) {
  if (declaredLength(request) > maxBytes) {
    return error('Request body is too large.', 413);
  }
  return null;
}

async function readBodyBytes(request, maxBytes = MAX_REQUEST_BYTES) {
  const declared = rejectIfDeclaredTooLarge(request, maxBytes);
  if (declared) {
    const err = new Error('Request body is too large.');
    err.status = 413;
    throw err;
  }

  if (!request.body) return Buffer.alloc(0);

  const reader = request.body.getReader();
  const chunks = [];
  let size = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    const chunk = Buffer.from(value);
    size += chunk.length;
    if (size > maxBytes) {
      try {
        await reader.cancel();
      } catch (_) {
        /* ignore */
      }
      const err = new Error('Request body is too large.');
      err.status = 413;
      throw err;
    }
    chunks.push(chunk);
  }
  return Buffer.concat(chunks);
}

function contentType(request) {
  return String(request.headers.get('content-type') || '')
    .split(';')[0]
    .trim()
    .toLowerCase();
}

function requireAdmin(request) {
  const expected = process.env.CAREERS_ADMIN_TOKEN || '';
  if (!expected) {
    return error('Hiring inbox is not configured. Set CAREERS_ADMIN_TOKEN.', 503);
  }

  const ip = clientIp(request);
  const windowMs = adminRateWindowMs();
  const limit = adminRateLimit();
  const key = `admin-auth:${ip}`;
  const current = peek(key, windowMs);
  if (current.count >= limit) {
    return tooMany(current.retryAfterSec);
  }

  const provided = getBearerToken(request);
  if (!provided || !tokensMatch(provided, expected)) {
    const result = hit(key, limit, windowMs);
    if (!result.allowed) return tooMany(result.retryAfterSec);
    return error('Unauthorized', 401);
  }
  return null;
}

module.exports = {
  SECURITY_HEADERS,
  withSecurityHeaders,
  json,
  error,
  tooMany,
  getBearerToken,
  tokensMatch,
  LOCAL_CLIENT_IP_HEADER,
  clientIp,
  publicFailure,
  declaredLength,
  rejectIfDeclaredTooLarge,
  readBodyBytes,
  contentType,
  requireAdmin,
};
