const { handleAdminJobs } = require('../lib/handlers');
const { createNodeHandler } = require('../lib/node-adapter');

module.exports = createNodeHandler(handleAdminJobs);
module.exports.fetch = handleAdminJobs;
