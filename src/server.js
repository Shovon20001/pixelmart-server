require('dns').setServers(['8.8.8.8', '1.1.1.1']);
const env = require('./config/env');
const { connectDb } = require('./config/db');
const { createIndexes } = require('./utils/indexes');
const app = require('./app');

(async () => {
  await connectDb();
  await createIndexes();
  app.listen(env.port, () => console.log(`PixelMart API on port ${env.port}`));
})().catch((err) => {
  console.error('Failed to start server', err);
  process.exit(1);
});
