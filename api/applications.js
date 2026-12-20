const { handleApplications } = require('../lib/handlers');

module.exports = async function handler(req, res) {
  const request = await toWebRequest(req);
  const response = await handleApplications(request);
  await sendWebResponse(res, response);
};

module.exports.fetch = handleApplications;

async function toWebRequest(req) {
  const host = req.headers.host || 'localhost';
  const url = `https://${host}${req.url}`;
  const headers = new Headers();
  for (const [key, value] of Object.entries(req.headers)) {
    if (typeof value === 'string') headers.set(key, value);
  }
  const init = { method: req.method, headers };
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    const chunks = [];
    for await (const chunk of req) chunks.push(chunk);
    init.body = Buffer.concat(chunks);
  }
  return new Request(url, init);
}

async function sendWebResponse(res, response) {
  res.statusCode = response.status;
  response.headers.forEach((value, key) => res.setHeader(key, value));
  const buf = Buffer.from(await response.arrayBuffer());
  res.end(buf);
}
