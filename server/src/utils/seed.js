require('dotenv').config();
const { connectDB, disconnectDB } = require('../config/db');
const { seedDatabase } = require('./seedData');

const runSeed = async () => {
  try {
    await connectDB();
    console.log('[Seed] Seeding StockFlow Enterprise database...');
    const stats = await seedDatabase();
    console.log('[Seed] Successfully seeded:', stats);
    await disconnectDB();
    process.exit(0);
  } catch (err) {
    console.error('[Seed] Failed:', err);
    process.exit(1);
  }
};

runSeed();
