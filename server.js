'use strict';
const mongoose = require('mongoose');
const { load, assertProduction } = require('./src/config');
const { build } = require('./src/models');
const { createApp } = require('./src/app');

async function main() {
  const config = load();
  if (config.isProd) assertProduction(config);
  if (!config.mongoUri) throw new Error('MONGODB_URI is not set. Copy .env.example to .env and fill it in.');
  if (!config.adminPassword) console.warn('ADMIN_PASSWORD is not set. The admin panel login is disabled.');

  await mongoose.connect(config.mongoUri, { serverSelectionTimeoutMS: 10000 });
  const models = build(mongoose);
  await Promise.all(Object.values(models).map((m) => m.init())); // make sure indexes exist

  const app = createApp({ config, models });
  const server = app.listen(config.port, () => console.log(`Nutrix Prime store running on port ${config.port}`));

  const stop = (signal) => {
    console.log(`${signal} received, shutting down`);
    server.close(() => mongoose.disconnect().then(() => process.exit(0)));
    setTimeout(() => process.exit(1), 10000).unref();
  };
  process.on('SIGTERM', () => stop('SIGTERM'));
  process.on('SIGINT', () => stop('SIGINT'));
}

main().catch((e) => {
  console.error(e.message);
  process.exit(1);
});
