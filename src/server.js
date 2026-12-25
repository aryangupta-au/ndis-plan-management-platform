'use strict';

/** node:http adapter for the app router. Demo server: synthetic data only. */
const http = require('node:http');
const { createStore } = require('./store');
const { createApp } = require('./app');
const { loadConfig } = require('./config');
const { seedDemoData } = require('./seed');

function startServer(port = loadConfig().port) {
  const store = createStore();
  seedDemoData(store);
  const app = createApp(store);
  const server = http.createServer((req, res) => {
    const chunks = [];
    req.on('data', (chunk) => chunks.push(chunk));
    req.on('end', () => {
      let body = {};
      const raw = Buffer.concat(chunks).toString('utf8');
      if (raw) {
        try {
          body = JSON.parse(raw);
        } catch {
          res.writeHead(400, { 'content-type': 'application/json' });
          res.end(JSON.stringify({ error: { code: 'BAD_JSON', message: 'Request body must be JSON' } }));
          return;
        }
      }
      const result = app.handle(req.method, req.url, body, req.headers);
      res.writeHead(result.status, { 'content-type': 'application/json' });
      res.end(JSON.stringify(result.body));
    });
  });
  server.listen(port, () => {
    console.log(`NDIS plan management demo API listening on http://localhost:${port}`);
    console.log('Synthetic data only — not for real NDIS claims.');
  });
  return server;
}

if (require.main === module) startServer();

module.exports = { startServer };
