// @ts-check
import { defineConfig } from 'astro/config';
import handler from './api/boxly-lead.js';

// https://astro.build/config
export default defineConfig({
  vite: {
    plugins: [
      {
        name: 'boxly-api-dev-server',
        configureServer(server) {
          server.middlewares.use('/api/boxly-lead', async (req, res, next) => {
            if (req.method === 'POST') {
              let body = '';
              req.on('data', chunk => body += chunk);
              req.on('end', async () => {
                try {
                  // @ts-ignore
                  req.body = JSON.parse(body);
                } catch {
                  // @ts-ignore
                  req.body = {};
                }
                // @ts-ignore
                res.status = (code) => {
                  res.statusCode = code;
                  return res;
                };
                // @ts-ignore
                res.json = (data) => {
                  res.setHeader('Content-Type', 'application/json');
                  res.end(JSON.stringify(data));
                  return res;
                };
                await handler(req, res);
              });
            } else if (req.method === 'OPTIONS') {
              res.setHeader('Access-Control-Allow-Origin', '*');
              res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
              res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
              res.statusCode = 200;
              res.end();
            } else {
              next();
            }
          });
        }
      }
    ]
  }
});
