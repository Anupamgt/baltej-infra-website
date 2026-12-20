function json(data, status = 200, headers = {}) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      'content-type': 'application/json; charset=utf-8',
      'cache-control': 'no-store',
      ...headers,
    },
  });
}

function error(message, status = 400, extra = {}) {
  return json({ error: message, ...extra }, status);
}

function getBearerToken(request) {
  const header = request.headers.get('authorization') || '';
  if (header.toLowerCase().startsWith('bearer ')) {
    return header.slice(7).trim();
  }
  return '';
}

function timingSafeEqual(a, b) {
  const left = Buffer.from(String(a));
  const right = Buffer.from(String(b));
  if (left.length !== right.length) {
    return false;
  }
  return require('crypto').timingSafeEqual(left, right);
}

function requireAdmin(request) {
  const expected = process.env.CAREERS_ADMIN_TOKEN || '';
  if (!expected) {
    return error('Hiring inbox is not configured. Set CAREERS_ADMIN_TOKEN.', 503);
  }
  const provided = getBearerToken(request);
  if (!provided || !timingSafeEqual(provided, expected)) {
    return error('Unauthorized', 401);
  }
  return null;
}

module.exports = {
  json,
  error,
  getBearerToken,
  requireAdmin,
};
