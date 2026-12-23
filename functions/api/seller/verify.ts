interface Env {
  SELLER_PIN?: string;
}

interface PagesContext {
  request: Request;
  env: Env;
}

function timingSafeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let result = 0;
  for (let i = 0; i < a.length; i += 1) {
    result |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return result === 0;
}

export async function onRequestPost(context: PagesContext): Promise<Response> {
  const expectedPin = context.env.SELLER_PIN?.trim();
  if (!expectedPin) {
    return new Response(
      JSON.stringify({
        error:
          'Cloudflare Pages-এ SELLER_PIN এনভায়রনমেন্ট ভেরিয়েবল সেট করা হয়নি।',
      }),
      {status: 503, headers: {'Content-Type': 'application/json'}},
    );
  }

  let body: {pin?: unknown; password?: unknown} = {};
  try {
    body = (await context.request.json()) as {pin?: unknown; password?: unknown};
  } catch {
    return new Response(JSON.stringify({error: 'Invalid request body'}), {
      status: 400,
      headers: {'Content-Type': 'application/json'},
    });
  }

  const raw =
    typeof body.pin === 'string'
      ? body.pin
      : typeof body.password === 'string'
        ? body.password
        : '';

  if (!timingSafeEqual(raw.trim(), expectedPin)) {
    return new Response(
      JSON.stringify({error: 'সেলার পিন সঠিক নয়! আবার চেষ্টা করুন।'}),
      {status: 401, headers: {'Content-Type': 'application/json'}},
    );
  }

  return new Response(JSON.stringify({authenticated: true}), {
    status: 200,
    headers: {'Content-Type': 'application/json'},
  });
}
