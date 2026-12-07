require('dotenv').config();
const app = require('../src/app');
const { ensureSeeded } = require('../src/config/db');

/**
 * Vercel Serverless Entrypoint when deploying the `server/` directory as a standalone Vercel Project.
 */
module.exports = async (req, res) => {
  await ensureSeeded();
  return app(req, res);
};
