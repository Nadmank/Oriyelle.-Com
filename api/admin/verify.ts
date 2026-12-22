import crypto from 'crypto';
import type {IncomingMessage, ServerResponse} from 'http';

interface VercelRequest extends IncomingMessage {
  body?: unknown;
}

interface VercelResponse extends ServerResponse {
  status: (code: number) => VercelResponse;
  json: (data: unknown) => void;
}

function safeSecretEqual(provided: string, expected: string): boolean {
  const a = Buffer.from(provided, 'utf8');
  const b = Buffer.from(expected, 'utf8');
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

function extractPin(body: unknown): string {
  if (!body) return '';
  const parsed =
    typeof body === 'string'
      ? (JSON.parse(body) as Record<string, unknown>)
      : typeof body === 'object'
        ? (body as Record<string, unknown>)
        : {};
  if (typeof parsed.pin === 'string') return parsed.pin.trim();
  if (typeof parsed.password === 'string') return parsed.password.trim();
  return '';
}

export default function handler(req: VercelRequest, res: VercelResponse) {
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    res.status(405).json({error: 'Method Not Allowed'});
    return;
  }

  const expectedPin = (process.env.ADMIN_PIN || '').trim();
  if (!expectedPin) {
    res.status(503).json({
      error:
        'সার্ভারে ADMIN_PIN সেট করা হয়নি। Vercel → Settings → Environment Variables-এ ADMIN_PIN যোগ করুন।',
    });
    return;
  }

  let providedPin = '';
  try {
    providedPin = extractPin(req.body);
  } catch {
    res.status(400).json({error: 'অবৈধ অনুরোধ। আবার চেষ্টা করুন।'});
    return;
  }

  if (!providedPin || !safeSecretEqual(providedPin, expectedPin)) {
    res.status(401).json({error: 'অ্যাডমিন পিন সঠিক নয়! আবার চেষ্টা করুন।'});
    return;
  }

  res.status(200).json({authenticated: true});
}
