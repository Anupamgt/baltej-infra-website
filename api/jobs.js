const { handleJobs } = require('../lib/handlers');
const { createNodeHandler } = require('../lib/node-adapter');

module.exports = createNodeHandler(handleJobs, { protocol: 'http' });
module.exports.fetch = handleJobs;
