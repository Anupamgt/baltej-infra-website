const { MAX_REQUEST_BYTES } = require('./limits');
const { error, withSecurityHeaders, LOCAL_CLIENT_IP_HEADER } = require('./http');

function applyClientIp(req, headers) {
  const remote = req.socket && req.socket.remoteAddress;
  if (process.env.VERCEL) {
    if (
      headers.get('x-forwarded-for') ||
      headers.get('x-real-ip') ||
      headers.get('x-vercel-forwarded-for')
    ) {
      return;
    }
    if (remote) headers.set('x-real-ip', remote);
    return;
  }

  headers.delete('x-forwarded-for');
  headers.delete('x-real-ip');
  headers.delete('x-vercel-forwarded-for');
  headers.delete(LOCAL_CLIENT_IP_HEADER);
  if (remote) headers.set(LOCAL_CLIENT_IP_HEADER, remote);
}

function payloadTooLarge() {
  const err = new Error('Request body is too large.');
  err.status = 413;
  return err;
}

async function readNodeBody(req, maxBytes = MAX_REQUEST_BYTES) {
  const declared = Number(req.headers['content-length'] || 0);
  if (Number.isFinite(declared) && declared > maxBytes) {
    req.resume();
    throw payloadTooLarge();
  }

  const chunks = [];
  let size = 0;
  for await (const chunk of req) {
    const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
    size += buf.length;
    if (size > maxBytes) {
      req.resume();
      throw payloadTooLarge();
    }
    chunks.push(buf);
  }
  return Buffer.concat(chunks);
}

async function toWebRequest(req, options = {}) {
  const host = req.headers.host || options.defaultHost || 'localhost';
  const protocol = options.protocol || 'https';
  const url = `${protocol}://${host}${req.url}`;
  const headers = new Headers();
  for (const [key, value] of Object.entries(req.headers)) {
    if (typeof value === 'string') headers.set(key, value);
    else if (Array.isArray(value)) headers.set(key, value.join(', '));
  }
  applyClientIp(req, headers);

  const init = { method: req.method, headers };
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    init.body = await readNodeBody(req, options.maxBytes || MAX_REQUEST_BYTES);
  }
  return new Request(url, init);
}

async function sendWebResponse(res, response) {
  const secured = withSecurityHeaders(response);
  res.statusCode = secured.status;
  secured.headers.forEach((value, key) => res.setHeader(key, value));
  res.end(Buffer.from(await secured.arrayBuffer()));
}

function sendAdapterError(res, err) {
  const status = err && err.status === 413 ? 413 : 500;
  const message = status === 413 ? 'Request body is too large.' : 'Server error';
  if (status !== 413) console.error('API adapter failed:', err && err.message ? err.message : err);
  const response = error(message, status);
  res.statusCode = response.status;
  if (status === 413) res.setHeader('connection', 'close');
  response.headers.forEach((value, key) => res.setHeader(key, value));
  response.arrayBuffer().then((buf) => res.end(Buffer.from(buf)));
}

function createNodeHandler(handler, options = {}) {
  return async function nodeHandler(req, res) {
    try {
      const request = await toWebRequest(req, options);
      const response = await handler(request);
      await sendWebResponse(res, response);
    } catch (err) {
      sendAdapterError(res, err);
    }
  };
}

module.exports = {
  toWebRequest,
  sendWebResponse,
  createNodeHandler,
  readNodeBody,
};
