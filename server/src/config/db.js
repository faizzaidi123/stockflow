const mongoose = require('mongoose');
const path = require('path');
const fs = require('fs');
const os = require('os');

let memoryReplSet = null;

// Global connection cache for Vercel Serverless Functions (prevents connection exhaustion on hot invocations)
let cached = global.__STOCKFLOW_MONGO_CACHE__;
if (!cached) {
  cached = { conn: null, promise: null, seeded: false };
  global.__STOCKFLOW_MONGO_CACHE__ = cached;
}

const connectDB = async () => {
  if (cached.conn && mongoose.connection.readyState === 1) {
    return cached.conn;
  }

  if (!cached.promise) {
    cached.promise = (async () => {
      let uri = process.env.MONGODB_URI && process.env.MONGODB_URI.trim();

      if (!uri) {
        const { MongoMemoryReplSet } = require('mongodb-memory-server');
        const isServerless = Boolean(process.env.VERCEL || process.env.AWS_LAMBDA_FUNCTION_NAME);
        const dbPath = isServerless
          ? path.join(os.tmpdir(), 'stockflow-mongodb-repl')
          : path.join(__dirname, '../../.data/mongodb-repl');

        if (!fs.existsSync(dbPath)) {
          fs.mkdirSync(dbPath, { recursive: true });
        }

        console.log('[DB] Starting embedded MongoDB Replica Set (ACID transactions enabled)...');
        memoryReplSet = await MongoMemoryReplSet.create({
          replSet: {
            name: 'rs0',
            count: 1,
            storageEngine: 'wiredTiger',
          },
        });
        uri = memoryReplSet.getUri('stockflow');
        process.env.MONGODB_URI = uri;
        console.log(`[DB] Embedded MongoDB Replica Set running at ${uri}`);
      }

      const conn = await mongoose.connect(uri, {
        maxPoolSize: 10,
        serverSelectionTimeoutMS: 8000,
        socketTimeoutMS: 45000,
      });

      console.log(`[DB] Connected to MongoDB host: ${conn.connection.host}`);
      return conn;
    })();
  }

  try {
    cached.conn = await cached.promise;
    return cached.conn;
  } catch (error) {
    cached.promise = null;
    console.error('[DB] MongoDB Connection Error:', error.message);
    throw error;
  }
};

const ensureSeeded = async () => {
  await connectDB();
  if (cached.seeded) return;

  const User = require('../models/User');
  const existingUsers = await User.countDocuments();
  if (existingUsers === 0) {
    const { seedDatabase } = require('../utils/seedData');
    console.log('[Seed] Empty database detected. Seeding realistic enterprise dataset...');
    await seedDatabase();
    console.log('[Seed] Enterprise demo dataset seeded successfully.');
  }
  cached.seeded = true;
};

const disconnectDB = async () => {
  await mongoose.disconnect();
  cached.conn = null;
  cached.promise = null;
  cached.seeded = false;
  if (memoryReplSet) {
    await memoryReplSet.stop();
    memoryReplSet = null;
  }
};

module.exports = { connectDB, ensureSeeded, disconnectDB };
