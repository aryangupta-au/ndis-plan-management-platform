'use strict';

/**
 * Runtime configuration from environment variables, with demo-safe
 * defaults. The default auth secret is for local portfolio use only;
 * a real deployment must inject a long random secret.
 */
function loadConfig(env = process.env) {
  return {
    port: Number(env.PORT || 3000),
    authSecret: env.AUTH_SECRET || 'local-demo-secret-change-me',
    tokenTtlSeconds: Number(env.TOKEN_TTL_SECONDS || 3600),
    databaseUrl: env.DATABASE_URL || null,
  };
}

module.exports = { loadConfig };
