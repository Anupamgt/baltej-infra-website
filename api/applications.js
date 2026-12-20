const { handleApplications } = require('../lib/handlers');
const { createNodeHandler } = require('../lib/node-adapter');

module.exports = createNodeHandler(handleApplications);
module.exports.fetch = handleApplications;
