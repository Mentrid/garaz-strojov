import fs from 'node:fs';
import path from 'node:path';
import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

const CARDS_MANIFEST_VIRTUAL_ID = 'virtual:cards-manifest';
const CARDS_MANIFEST_RESOLVED_ID = `\0${CARDS_MANIFEST_VIRTUAL_ID}`;
const CARDS_MANIFEST_FOLDERS = ['art', 'trophies', 'buildings', 'frames', 'medallions'];

function scanCardsDirectoryManifest(rootDir = process.cwd()) {
  const cardsRoot = path.resolve(rootDir, 'public', 'cards');
  const files = [];

  for (const folder of CARDS_MANIFEST_FOLDERS) {
    const folderAbs = path.join(cardsRoot, folder);
    if (!fs.existsSync(folderAbs)) continue;

    let entries = [];
    try {
      entries = fs.readdirSync(folderAbs, { withFileTypes: true });
    } catch {
      continue;
    }

    for (const entry of entries) {
      if (!entry.isFile() || entry.name.startsWith('.')) continue;
      const absFile = path.join(folderAbs, entry.name);
      let sizeBytes = 0;
      try {
        sizeBytes = fs.statSync(absFile).size;
      } catch {
        sizeBytes = 0;
      }
      files.push({
        path: `/cards/${folder}/${entry.name}`,
        name: entry.name,
        folder,
        sizeBytes,
        ext: path.extname(entry.name).toLowerCase(),
      });
    }
  }

  files.sort((a, b) => {
    const folderDiff = a.folder.localeCompare(b.folder);
    return folderDiff !== 0 ? folderDiff : a.name.localeCompare(b.name);
  });

  return {
    generatedAt: new Date().toISOString(),
    folders: [...CARDS_MANIFEST_FOLDERS],
    files,
  };
}

function cardsManifestPlugin() {
  let rootDir = process.cwd();

  return {
    name: 'garaz-cards-manifest-plugin',
    configResolved(config) {
      rootDir = config.root || process.cwd();
    },
    resolveId(id) {
      if (id === CARDS_MANIFEST_VIRTUAL_ID) {
        return CARDS_MANIFEST_RESOLVED_ID;
      }
      return null;
    },
    load(id) {
      if (id !== CARDS_MANIFEST_RESOLVED_ID) return null;
      const manifest = scanCardsDirectoryManifest(rootDir);
      const serialized = JSON.stringify(manifest);
      return `export const cardsManifest = ${serialized};\nexport default cardsManifest;\n`;
    },
    configureServer(server) {
      const cardsRoot = path.resolve(rootDir, 'public', 'cards');
      server.watcher.add(cardsRoot);
      const handleFsEvent = (changedPath) => {
        if (!changedPath) return;
        const normalizedChanged = path.resolve(changedPath);
        if (
          normalizedChanged === cardsRoot ||
          normalizedChanged.startsWith(`${cardsRoot}${path.sep}`)
        ) {
          const mod = server.moduleGraph.getModuleById(CARDS_MANIFEST_RESOLVED_ID);
          if (mod) {
            server.moduleGraph.invalidateModule(mod);
          }
          server.ws.send({ type: 'full-reload' });
        }
      };
      server.watcher.on('add', handleFsEvent);
      server.watcher.on('unlink', handleFsEvent);
      server.watcher.on('change', handleFsEvent);
    },
  };
}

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
    plugins: [react(), tailwindcss(), cardsManifestPlugin(), vercelApiDevPlugin()],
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
            ],
          },
        },
      },
    },
  };
});
