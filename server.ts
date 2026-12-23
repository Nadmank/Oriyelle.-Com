import express from 'express';
import crypto from 'crypto';
import path from 'path';
import {fileURLToPath} from 'url';
import dotenv from 'dotenv';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// =========================================================================
// গোপন অ্যাডমিন ও সেলার পিন — পরবর্তীতে এখান থেকে সহজেই পিন বদলাতে পারবেন
// (অথবা এনভায়রনমেন্ট ভেরিয়েবল ADMIN_PIN ও SELLER_PIN সেট করুন)
// =========================================================================
const ADMIN_PIN = process.env.ADMIN_PIN || '9988';
const SELLER_PIN = process.env.SELLER_PIN || '1122';

const PORT = Number(process.env.PORT) || 3000;

function safeSecretEqual(provided: string, expected: string): boolean {
  const a = Buffer.from(provided, 'utf8');
  const b = Buffer.from(expected, 'utf8');
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

async function startServer() {
  const app = express();
  app.use(express.json({limit: '2mb'}));

  // Seller PIN verification (#seller / /seller-hub)
  app.post('/api/seller/verify', (req, res) => {
    const raw =
      typeof req.body?.pin === 'string'
        ? req.body.pin
        : typeof req.body?.password === 'string'
          ? req.body.password
          : '';
    if (!safeSecretEqual(raw.trim(), SELLER_PIN)) {
      res.status(401).json({error: 'সেলার পিন সঠিক নয়! আবার চেষ্টা করুন।'});
      return;
    }
    res.json({authenticated: true});
  });

  // Admin PIN verification (5x logo tap / #admin / /nadman-control)
  app.post('/api/admin/verify', (req, res) => {
    const raw =
      typeof req.body?.pin === 'string'
        ? req.body.pin
        : typeof req.body?.password === 'string'
          ? req.body.password
          : '';
    if (!safeSecretEqual(raw.trim(), ADMIN_PIN)) {
      res.status(401).json({error: 'অ্যাডমিন পিন সঠিক নয়! আবার চেষ্টা করুন।'});
      return;
    }
    res.json({authenticated: true});
  });

  // Dev vs Prod SPA serving (handles /, /cakes, /custom-cake, /seller-hub, /nadman-control)
  const isProd = process.env.NODE_ENV === 'production';
  if (!isProd) {
    const {createServer: createViteServer} = await import('vite');
    const vite = await createViteServer({
      server: {middlewareMode: true, hmr: false, ws: false},
      appType: 'spa',
    });
    // Vite 8 still injects /@vite/client and unconditionally connects to port 24678
    // even when hmr: false and ws: false in middleware mode, causing unhandled
    // "WebSocket closed without opened." errors in the browser.
    app.get('/@vite/client', async (_req, res, next) => {
      try {
        const result = await vite.transformRequest('/@vite/client');
        if (!result?.code) {
          next();
          return;
        }
        const patchedCode = result.code
          .replace(
            'transport.connect(createHMRHandler(handleMessage));',
            '/* WebSocket disabled in middleware mode (hmr: false, ws: false) */',
          )
          .replace(
            'else throw new SendBeforeConnectError("send was called before connect");',
            'else return;',
          )
          .replace(
            'else throw new SendBeforeConnectError("invoke was called before connect");',
            'else return;',
          );
        res
          .status(200)
          .set({
            'Content-Type': 'application/javascript; charset=utf-8',
            'Cache-Control': 'no-cache',
          })
          .end(patchedCode);
      } catch (err) {
        next(err);
      }
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Oriyelle.com server listening on http://localhost:${PORT}`);
  });
}

startServer();
