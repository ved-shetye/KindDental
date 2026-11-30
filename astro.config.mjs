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
            // Add CORS headers for dev server
            res.setHeader('Access-Control-Allow-Origin', '*');
            res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
            res.setHeader('Access-Control-Allow-Headers', 'Content-Type');

            if (req.method === 'OPTIONS') {
              res.statusCode = 200;
              return res.end();
            }

            if (req.method === 'POST') {
              let bodyStr = '';
              req.setEncoding('utf8');
              req.on('data', chunk => {
                bodyStr += chunk;
              });
              req.on('end', async () => {
                try {
                  // @ts-ignore
                  req.body = bodyStr ? JSON.parse(bodyStr) : {};
                } catch (e) {
                  // @ts-ignore
                  req.body = {};
                }

                // Polyfill express/vercel helper functions for handler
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

              req.on('error', (err) => {
                console.error('[Boxly dev server error]:', err);
                res.statusCode = 500;
                res.end(JSON.stringify({ error: err.message }));
              });
            } else {
              next();
            }
          });
        }
      }
    ]
  }
});
