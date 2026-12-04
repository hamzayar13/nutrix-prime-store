'use strict';

function load(env = process.env) {
  const isProd = env.NODE_ENV === 'production';
  const cfg = {
    isProd,
    port: Number(env.PORT) || 3000,
    mongoUri: env.MONGODB_URI || '',
    jwtSecret: env.JWT_SECRET || '',
    adminPassword: env.ADMIN_PASSWORD || '',
    trustProxy: env.TRUST_PROXY === '1' || isProd,
    disableRateLimit: env.DISABLE_RATE_LIMIT === '1',
    siteUrl: env.SITE_URL || ''
  };
  return cfg;
}

// Fail early in production if secrets are missing or weak.
function assertProduction(cfg) {
  const problems = [];
  if (!cfg.mongoUri) problems.push('MONGODB_URI is not set');
  if (cfg.jwtSecret.length < 32) problems.push('JWT_SECRET must be at least 32 characters');
  if (cfg.adminPassword.length < 10) problems.push('ADMIN_PASSWORD must be at least 10 characters');
  if (problems.length) throw new Error('Configuration problems: ' + problems.join('; '));
}

module.exports = { load, assertProduction };
