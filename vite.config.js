import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

function vercelApiDevPlugin() {
  return {
    name: 'vercel-api-dev-middleware',
    configureServer(server) {
      server.middlewares.use('/api/identify', async (req, res) => {
        try {
          // Read JSON body for POST requests
          let rawBody = '';
          if (req.method === 'POST') {
            rawBody = await new Promise((resolve, reject) => {
              let data = '';
              req.on('data', (chunk) => {
                data += chunk;
              });
              req.on('end', () => resolve(data));
              req.on('error', reject);
            });
          }

          req.body = rawBody ? JSON.parse(rawBody) : {};

          // Add Express/Vercel-compatible res.status().json() helpers
          res.status = (code) => {
            res.statusCode = code;
            return res;
          };
          res.json = (payload) => {
            if (!res.getHeader('Content-Type')) {
              res.setHeader('Content-Type', 'application/json; charset=utf-8');
            }
            res.end(JSON.stringify(payload));
            return res;
          };

          const mod = await import('./api/identify.js');
          await mod.default(req, res);
        } catch (err) {
          res.statusCode = 500;
          res.setHeader('Content-Type', 'application/json; charset=utf-8');
          res.end(
            JSON.stringify({
              error: err?.message || 'Interná chyba lokálneho /api/identify endpointu.',
            })
          );
        }
      });
    },
  };
}

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '');
  for (const [k, v] of Object.entries(env)) {
    if (process.env[k] === undefined) {
      process.env[k] = v;
    }
  }

  return {
    plugins: [react(), tailwindcss(), vercelApiDevPlugin()],
    server: {
      host: '0.0.0.0',
      port: 5173,
      strictPort: true,
      allowedHosts: true,
    },
    preview: {
      host: '0.0.0.0',
      port: 4173,
      allowedHosts: true,
    },
    build: {
      chunkSizeWarningLimit: 600,
      rolldownOptions: {
        output: {
          codeSplitting: {
            groups: [
              {
                name: 'vendor-react',
                test: /node_modules\/(react|react-dom|scheduler)\//,
              },
              {
                name: 'vendor-firebase',
                test: /node_modules\/(@firebase|firebase)\//,
              },
              {
                name: 'vendor-leaflet',
                test: /node_modules\/leaflet\//,
              },
              {
                name: 'vendor-exifr',
                test: /node_modules\/exifr\//,
              },
              {
                name: 'vendor-lottie',
                test: /node_modules\/(lottie-react|lottie-web)\//,
              },
            ],
          },
        },
      },
    },
  };
});
