require('dotenv').config();

const required = ['MONGODB_URI', 'AUTH_URL', 'CLIENT_URL'];
for (const key of required) {
  if (!process.env[key]) throw new Error(`Missing env variable: ${key}`);
}

const port = process.env.PORT || 5000;

module.exports = {
  port,
  mongoUri: process.env.MONGODB_URI,
  dbName: process.env.DB_NAME || 'pixelmart',
  clientUrl: process.env.CLIENT_URL,
  authUrl: process.env.AUTH_URL.replace(/\/$/, ''),
  // Public URL of THIS server (SSLCommerz redirects/IPN come back here)
  serverUrl: (process.env.SERVER_URL || `http://localhost:${port}`).replace(/\/$/, ''),
  sslc: {
    storeId: process.env.SSLC_STORE_ID,
    storePassword: process.env.SSLC_STORE_PASSWORD,
    isLive: process.env.SSLC_IS_LIVE === 'true',
  },
  openai: {
    apiKey: process.env.OPENAI_API_KEY,
    model: process.env.OPENAI_MODEL || 'gpt-4o-mini',
  },
};
