import express from 'express';
import crypto from 'crypto';
import path from 'path';
import {fileURLToPath} from 'url';
import dotenv from 'dotenv';
import {GoogleGenAI} from '@google/genai';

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

const geminiAi = process.env.GEMINI_API_KEY
  ? new GoogleGenAI({
      apiKey: process.env.GEMINI_API_KEY,
      httpOptions: {headers: {'User-Agent': 'aistudio-build'}},
    })
  : null;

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

  // Automatic Bangla <-> English product translation on seller upload
  app.post('/api/translate-product', async (req, res) => {
    const name = typeof req.body?.name === 'string' ? req.body.name.trim() : '';
    const description =
      typeof req.body?.description === 'string'
        ? req.body.description.trim()
        : '';
    const specNote =
      typeof req.body?.specNote === 'string' ? req.body.specNote.trim() : '';
    const category =
      typeof req.body?.category === 'string' ? req.body.category.trim() : '';

    if (!name) {
      res.status(400).json({error: 'Product name is required.'});
      return;
    }

    if (!geminiAi) {
      res.status(503).json({
        error: 'Translation service is not configured on this server.',
      });
      return;
    }

    try {
      const prompt = [
        'Translate this fashion e-commerce product listing into BOTH natural Bangla (Bengali script) and natural English.',
        'The input may be written in Bangla, English, Banglish (Bengali written in Latin letters), or mixed.',
        'Rules:',
        '- Preserve brand names, sizes (S, M, L, XL, XXL, 30, 32, Free Size), and numeric measurements accurately.',
        '- Keep tone crisp, natural, and faithful to the original meaning without exaggerating or inventing claims.',
        '- If description or specNote is empty, return an empty string for both language versions of that field.',
        '',
        `Category: ${category || 'Clothing'}`,
        `Name: ${name}`,
        `Description: ${description}`,
        `SpecNote: ${specNote}`,
      ].join('\n');

      const interaction = await geminiAi.interactions.create({
        model: 'gemini-helium',
        input: prompt,
        system_instruction:
          'You are a bilingual Bangla-English e-commerce catalog translator for a Bangladesh clothing storefront. Output strictly valid JSON matching the requested schema.',
        generation_config: {thinking_level: 'low'},
        store: false,
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              nameBn: {type: 'string'},
              nameEn: {type: 'string'},
              descriptionBn: {type: 'string'},
              descriptionEn: {type: 'string'},
              specNoteBn: {type: 'string'},
              specNoteEn: {type: 'string'},
            },
            required: [
              'nameBn',
              'nameEn',
              'descriptionBn',
              'descriptionEn',
              'specNoteBn',
              'specNoteEn',
            ],
          },
        },
      });

      const rawJson = interaction.output_text?.trim();
      if (!rawJson) {
        res.status(502).json({error: 'Empty translation response.'});
        return;
      }

      const parsed = JSON.parse(rawJson) as Record<string, unknown>;
      res.json({
        nameBn: typeof parsed.nameBn === 'string' && parsed.nameBn.trim() ? parsed.nameBn.trim() : name,
        nameEn: typeof parsed.nameEn === 'string' && parsed.nameEn.trim() ? parsed.nameEn.trim() : name,
        descriptionBn:
          typeof parsed.descriptionBn === 'string'
            ? parsed.descriptionBn.trim()
            : description,
        descriptionEn:
          typeof parsed.descriptionEn === 'string'
            ? parsed.descriptionEn.trim()
            : description,
        specNoteBn:
          typeof parsed.specNoteBn === 'string'
            ? parsed.specNoteBn.trim()
            : specNote,
        specNoteEn:
          typeof parsed.specNoteEn === 'string'
            ? parsed.specNoteEn.trim()
            : specNote,
      });
    } catch (error) {
      console.error('Product translation error:', error);
      res.status(502).json({
        error: 'Could not translate product text automatically.',
      });
    }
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
