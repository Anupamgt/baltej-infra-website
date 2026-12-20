const { handleAdmin } = require('../lib/handlers');
const { createNodeHandler } = require('../lib/node-adapter');

module.exports = createNodeHandler(handleAdmin);
module.exports.fetch = handleAdmin;
