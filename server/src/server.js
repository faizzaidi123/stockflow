require('dotenv').config();
const app = require('./app');
const { ensureSeeded } = require('./config/db');

const PORT = process.env.PORT || 5000;

const startServer = async () => {
  await ensureSeeded();

  app.listen(PORT, () => {
    console.log(`[Server] StockFlow Enterprise API running on http://localhost:${PORT}/api/v1`);
  });
};

if (require.main === module) {
  startServer().catch((err) => {
    console.error('[Server] Startup failed:', err);
    process.exit(1);
  });
}

module.exports = { startServer };
