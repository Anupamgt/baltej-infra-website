const { handleJobs } = require('../lib/handlers');

module.exports = async function handler(req, res) {
  const request = await toWebRequest(req);
  const response = await handleJobs(request);
  await sendWebResponse(res, response);
};

module.exports.fetch = handleJobs;

async function toWebRequest(req) {
  const host = req.headers.host || 'localhost';
  const url = `http://${host}${req.url}`;
  const headers = new Headers();
  for (const [key, value] of Object.entries(req.headers)) {
    if (typeof value === 'string') headers.set(key, value);
  }
  return new Request(url, { method: req.method, headers });
}

async function sendWebResponse(res, response) {
  res.statusCode = response.status;
  response.headers.forEach((value, key) => res.setHeader(key, value));
  const buf = Buffer.from(await response.arrayBuffer());
  res.end(buf);
}
