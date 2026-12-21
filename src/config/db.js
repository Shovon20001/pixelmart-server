const { MongoClient } = require('mongodb');
const env = require('./env');

let db;

async function connectDb() {
  if (db) return db;
  const client = new MongoClient(env.mongoUri);
  await client.connect();
  db = client.db(env.dbName);
  return db;
}

const getDb = () => {
  if (!db) throw new Error('Database not connected');
  return db;
};

// Collections: user (Better Auth), products, orders, payments, reviews, sellerApplications
const col = (name) => getDb().collection(name);

module.exports = { connectDb, getDb, col };
