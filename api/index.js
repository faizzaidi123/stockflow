require('dotenv').config();
const app = require('../server/src/app');
const { ensureSeeded } = require('../server/src/config/db');

/**
 * Root Vercel Serverless Entrypoint for unified full-stack (Frontend + Backend) deployment on Vercel.
 * Routes all `/api/v1/*` and `/uploads/*` requests to the Express backend while serving the React SPA.
 */
module.exports = async (req, res) => {
  await ensureSeeded();
  return app(req, res);
};
