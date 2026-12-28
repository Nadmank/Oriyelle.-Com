import {
  BASE_CATEGORIES,
  ConfigError,
  SellerAuthError,
  archiveSellerProductServer,
  authenticateSeller,
  cancelOrderItemAdmin,
  checkRateLimit,
  clearAdminSessionCookieHeader,
  clearSellerSessionCookieHeader,
  createAdminSessionCookie,
  createMarketplaceOrdersServer,
  createSellerProductServer,
  createSellerSessionCookie,
  getMarketplaceSettings,
  getSellerDashboardSummary,
  getSellerPendingOrderCount,
  getSellerProductById,
  getSellerProfileById,
  listAllOrderItemsAdmin,
  listAllSellersAdmin,
  listSellerOrderItems,
  listSellerProducts,
  listSellerTransactions,
  markOrderItemSettlementPaidAdmin,
  normalizeBdPhone,
  readAdminSession,
  readSellerSession,
  registerSellerAccount,
  safeSecretEqual,
  toEnglishDigits,
  updateMarketplaceSettings,
  updateSellerOrderItemStatus,
  updateSellerProductServer,
  updateSellerProfile,
  updateSellerStatusAdmin,
  verifyCsrfRequest,
  type FulfillmentStatus,
  type PagesEnv,
  type SellerPublicProfile,
} from './_lib/marketplace';
import {fsAddDoc, fsListCollection} from './_lib/firestoreRest';

interface PagesContext {
  request: Request;
  env: PagesEnv;
  params: {path?: string | string[]};
}

function jsonResponse(
  data: unknown,
  status = 200,
  extraHeaders?: Record<string, string>,
): Response {
  const headers = new Headers({'Content-Type': 'application/json; charset=utf-8'});
  headers.set('Cache-Control', 'no-store');
  if (extraHeaders) {
    for (const [k, v] of Object.entries(extraHeaders)) {
      headers.set(k, v);
    }
  }
  return new Response(JSON.stringify(data), {status, headers});
}

function getClientIp(request: Request): string {
  const cfIp = request.headers.get('cf-connecting-ip');
  if (cfIp) return cfIp.trim();
  const forwarded = request.headers.get('x-forwarded-for');
  if (forwarded) return forwarded.split(',')[0].trim();
  return 'unknown';
}

async function readJsonBody(request: Request): Promise<Record<string, unknown>> {
  try {
    const parsed = await request.json();
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
      return parsed as Record<string, unknown>;
    }
    return {};
  } catch {
    return {};
  }
}

function normalizePath(params: {path?: string | string[]}, url: URL): string {
  if (Array.isArray(params.path)) {
    return params.path.join('/').replace(/^\/+|\/+$/g, '');
  }
  if (typeof params.path === 'string' && params.path.length > 0) {
    return params.path.replace(/^\/+|\/+$/g, '');
  }
  return url.pathname.replace(/^\/api\/?/, '').replace(/^\/+|\/+$/g, '');
}

async function requireSeller(
  request: Request,
  env: PagesEnv,
): Promise<
  | {ok: true; seller: SellerPublicProfile}
  | {ok: false; response: Response}
> {
  const session = readSellerSession(request, env);
  if (!session) {
    return {
      ok: false,
      response: jsonResponse(
        {
          error: 'প্রথমে আপনার সেলার অ্যাকাউন্টে লগইন করুন।',
          code: 'UNAUTHORIZED',
        },
        401,
      ),
    };
  }
  const profile = await getSellerProfileById(env, session.sellerId);
  if (!profile) {
    return {
      ok: false,
      response: jsonResponse(
        {
          error: 'সেলার অ্যাকাউন্ট পাওয়া যায়নি। আবার লগইন করুন।',
          code: 'UNAUTHORIZED',
        },
        401,
        {'Set-Cookie': clearSellerSessionCookieHeader(request)},
      ),
    };
  }
  if (profile.accountStatus === 'suspended') {
    return {
      ok: false,
      response: jsonResponse(
        {
          error: 'আপনার সেলার অ্যাকাউন্ট স্থগিত করা হয়েছে।',
          code: 'SUSPENDED',
        },
        403,
        {'Set-Cookie': clearSellerSessionCookieHeader(request)},
      ),
    };
  }
  return {ok: true, seller: profile};
}

function requireAdmin(
  request: Request,
  env: PagesEnv,
): Response | null {
  if (!readAdminSession(request, env)) {
    return jsonResponse(
      {error: 'অ্যাডমিন অনুমোদন প্রয়োজন।', code: 'ADMIN_UNAUTHORIZED'},
      401,
    );
  }
  return null;
}

export async function onRequest(context: PagesContext): Promise<Response> {
  const {request, env} = context;
  const method = request.method.toUpperCase();
  const url = new URL(request.url);
  const route = normalizePath(context.params, url);
  const isMutation =
    method === 'POST' || method === 'PATCH' || method === 'PUT' || method === 'DELETE';

  try {
    // ── Public Marketplace Settings ──────────────────────────────────────
    if (route === 'marketplace/settings' && method === 'GET') {
      const settings = await getMarketplaceSettings(env);
      return jsonResponse({
        commissionRate: settings.commissionRate,
        customCategories: settings.customCategories,
        categories: Array.from(
          new Set([...BASE_CATEGORIES, ...settings.customCategories]),
        ),
      });
    }

    // CSRF verification on all state-changing API routes
    if (isMutation && route !== 'seller/verify' && !verifyCsrfRequest(request)) {
      return jsonResponse(
        {error: 'অনুরোধটি নিরাপত্তা যাচাইয়ে ব্যর্থ হয়েছে।'},
        403,
      );
    }

    // ── Storefront Checkout (Multi-Seller Order Splitting) ───────────────
    if (route === 'orders' && method === 'POST') {
      const body = await readJsonBody(request);
      try {
        const created = await createMarketplaceOrdersServer(env, {
          items: Array.isArray(body.items)
            ? (body.items as Array<{
                productId: string;
                quantity: number;
                selectedSize?: string;
                selectedColor?: string;
                selectedYards?: number;
              }>)
            : [],
          deliveryAreaId: String(body.deliveryAreaId || 'gps_distance'),
          deliveryAreaLabel: String(body.deliveryAreaLabel || 'গাজীপুর'),
          baseDeliveryCharge: Number(body.baseDeliveryCharge) || 0,
          platformFreeDelivery: Boolean(body.platformFreeDelivery),
          discountAmount: Number(body.discountAmount) || 0,
          promoCode:
            typeof body.promoCode === 'string' ? body.promoCode : undefined,
          customerName: String(body.customerName || ''),
          phoneNumber: String(body.phoneNumber || ''),
          fullAddress: String(body.fullAddress || ''),
          notes: typeof body.notes === 'string' ? body.notes : undefined,
        });
        return jsonResponse({orders: created}, 201);
      } catch (err) {
        const message =
          err instanceof Error ? err.message : 'অর্ডার তৈরি করা যায়নি।';
        return jsonResponse({error: message}, 400);
      }
    }

    // ── Legacy Public Seller Verify — Permanently Disabled ───────────────
    if (route === 'seller/verify' && method === 'POST') {
      return jsonResponse(
        {
          error:
            'সেলার পিন লগইন বন্ধ করা হয়েছে। দয়া করে WhatsApp নম্বর ও PIN দিয়ে /seller/login-এ লগইন করুন।',
        },
        410,
      );
    }

    // ── Seller Auth Routes ───────────────────────────────────────────────
    if (route === 'seller/register' && method === 'POST') {
      const ip = getClientIp(request);
      if (!checkRateLimit(`reg:${ip}`, 10, 15 * 60 * 1000)) {
        return jsonResponse(
          {error: 'অনেকবার চেষ্টা করা হয়েছে। কিছুক্ষণ পর আবার চেষ্টা করুন।'},
          429,
        );
      }
      const body = await readJsonBody(request);
      const coords = body.pickupCoords as Record<string, unknown> | undefined;
      try {
        const profile = await registerSellerAccount(env, {
          shopName: String(body.shopName || ''),
          ownerName: String(body.ownerName || ''),
          phone: String(body.phone || ''),
          pickupLocationLabel: String(body.pickupLocationLabel || ''),
          pickupCoords:
            coords &&
            typeof coords.lat === 'number' &&
            typeof coords.lng === 'number'
              ? {lat: coords.lat, lng: coords.lng}
              : undefined,
          pickupLocationSelection:
            body.pickupLocationSelection &&
            typeof body.pickupLocationSelection === 'object'
              ? (body.pickupLocationSelection as {
                  districtId: string;
                  thanaId: string;
                  unionId: string;
                })
              : undefined,
          password: String(body.password || ''),
          confirmPassword:
            typeof body.confirmPassword === 'string' &&
            body.confirmPassword.length > 0
              ? body.confirmPassword
              : undefined,
        });
        return jsonResponse(
          {seller: profile},
          201,
          {'Set-Cookie': createSellerSessionCookie(request, env, profile.sellerId)},
        );
      } catch (err) {
        if (err instanceof ConfigError) {
          return jsonResponse({error: err.message}, err.status);
        }
        const message =
          err instanceof Error ? err.message : 'রেজিস্ট্রেশন সম্পন্ন করা যায়নি।';
        return jsonResponse({error: message}, 400);
      }
    }

    if (route === 'seller/login' && method === 'POST') {
      const body = await readJsonBody(request);
      const ip = getClientIp(request);
      const phoneKey = normalizeBdPhone(String(body.phone || ''));
      if (!checkRateLimit(`login:${ip}:${phoneKey}`, 12, 10 * 60 * 1000)) {
        return jsonResponse(
          {
            error: 'অনেকবার ভুল চেষ্টা হয়েছে। ১০ মিনিট পর আবার চেষ্টা করুন।',
            code: 'RATE_LIMITED',
          },
          429,
        );
      }
      try {
        const profile = await authenticateSeller(env, {
          phone: String(body.phone || ''),
          password: String(body.password || ''),
        });
        return jsonResponse(
          {seller: profile},
          200,
          {'Set-Cookie': createSellerSessionCookie(request, env, profile.sellerId)},
        );
      } catch (err) {
        if (err instanceof ConfigError) {
          return jsonResponse({error: err.message}, err.status);
        }
        if (err instanceof SellerAuthError) {
          return jsonResponse({error: err.message, code: err.code}, err.status);
        }
        const message =
          err instanceof Error ? err.message : 'লগইন করা যায়নি।';
        return jsonResponse({error: message}, 401);
      }
    }

    if (route === 'seller/logout' && method === 'POST') {
      return jsonResponse(
        {loggedOut: true},
        200,
        {'Set-Cookie': clearSellerSessionCookieHeader(request)},
      );
    }

    if (route === 'seller/me' && method === 'GET') {
      const auth = await requireSeller(request, env);
      if (!auth.ok) return auth.response;
      const settings = await getMarketplaceSettings(env);
      return jsonResponse({
        seller: auth.seller,
        commissionRate: settings.commissionRate,
        categories: Array.from(
          new Set([...BASE_CATEGORIES, ...settings.customCategories]),
        ),
      });
    }

    if (route === 'seller/profile' && method === 'PATCH') {
      const auth = await requireSeller(request, env);
      if (!auth.ok) return auth.response;
      const body = await readJsonBody(request);
      try {
        const updated = await updateSellerProfile(env, auth.seller.sellerId, {
          shopName:
            typeof body.shopName === 'string' ? body.shopName : undefined,
          ownerName:
            typeof body.ownerName === 'string' ? body.ownerName : undefined,
          phone: typeof body.phone === 'string' ? body.phone : undefined,
          currentPin:
            typeof body.currentPin === 'string'
              ? body.currentPin
              : typeof body.currentPassword === 'string'
                ? body.currentPassword
                : undefined,
          pickupLocationLabel:
            typeof body.pickupLocationLabel === 'string'
              ? body.pickupLocationLabel
              : undefined,
          pickupCoords: body.pickupCoords as {lat: number; lng: number} | undefined,
          pickupLocationSelection: body.pickupLocationSelection as
            | {districtId: string; thanaId: string; unionId: string}
            | undefined,
        });
        return jsonResponse({seller: updated});
      } catch (err) {
        const message =
          err instanceof Error ? err.message : 'প্রোফাইল আপডেট করা যায়নি।';
        return jsonResponse({error: message}, 400);
      }
    }

    // ── Seller Dashboard ─────────────────────────────────────────────────
    if (route === 'seller/dashboard' && method === 'GET') {
      const auth = await requireSeller(request, env);
      if (!auth.ok) return auth.response;
      const summary = await getSellerDashboardSummary(env, auth.seller.sellerId);
      return jsonResponse({seller: auth.seller, summary});
    }

    // ── Seller Products ──────────────────────────────────────────────────
    if (route === 'seller/products' && method === 'GET') {
      const auth = await requireSeller(request, env);
      if (!auth.ok) return auth.response;
      const products = await listSellerProducts(env, auth.seller.sellerId);
      return jsonResponse({products});
    }

    if (route === 'seller/products' && method === 'POST') {
      const auth = await requireSeller(request, env);
      if (!auth.ok) return auth.response;
      const body = await readJsonBody(request);
      try {
        const product = await createSellerProductServer(env, auth.seller, {
          name: String(body.name || ''),
          price: Number(body.price),
          originalPrice:
            body.originalPrice !== undefined && body.originalPrice !== ''
              ? Number(body.originalPrice)
              : undefined,
          category: String(body.category || ''),
          description:
            typeof body.description === 'string' ? body.description : '',
          images: Array.isArray(body.images) ? (body.images as string[]) : [],
          sizes: Array.isArray(body.sizes) ? (body.sizes as string[]) : undefined,
          colors: Array.isArray(body.colors)
            ? (body.colors as string[])
            : undefined,
          specNote:
            typeof body.specNote === 'string' ? body.specNote : undefined,
          inStock: body.inStock !== false,
          limitedStock: Boolean(body.limitedStock),
          videoUrl: typeof body.videoUrl === 'string' ? body.videoUrl : undefined,
          videoDurationSec:
            body.videoDurationSec !== undefined
              ? Number(body.videoDurationSec)
              : undefined,
          customSizeNote:
            typeof body.customSizeNote === 'string'
              ? body.customSizeNote
              : undefined,
          sellerSponsoredFreeDelivery: Boolean(body.sellerSponsoredFreeDelivery),
          nameBn: typeof body.nameBn === 'string' ? body.nameBn : undefined,
          nameEn: typeof body.nameEn === 'string' ? body.nameEn : undefined,
          descriptionBn:
            typeof body.descriptionBn === 'string'
              ? body.descriptionBn
              : undefined,
          descriptionEn:
            typeof body.descriptionEn === 'string'
              ? body.descriptionEn
              : undefined,
          specNoteBn:
            typeof body.specNoteBn === 'string' ? body.specNoteBn : undefined,
          specNoteEn:
            typeof body.specNoteEn === 'string' ? body.specNoteEn : undefined,
        });
        return jsonResponse({product}, 201);
      } catch (err) {
        const message =
          err instanceof Error ? err.message : 'পণ্য পাবলিশ করা যায়নি।';
        return jsonResponse({error: message}, 400);
      }
    }

    const sellerProductMatch = route.match(/^seller\/products\/([^/]+)$/);
    if (sellerProductMatch) {
      const productId = decodeURIComponent(sellerProductMatch[1]);
      const auth = await requireSeller(request, env);
      if (!auth.ok) return auth.response;

      if (method === 'GET') {
        try {
          const product = await getSellerProductById(
            env,
            auth.seller.sellerId,
            productId,
          );
          if (!product) {
            return jsonResponse({error: 'পণ্যটি পাওয়া যায়নি।'}, 404);
          }
          return jsonResponse({product});
        } catch (err) {
          if (err instanceof Error && err.message === 'FORBIDDEN') {
            return jsonResponse({error: 'এই পণ্যটি দেখার অনুমতি নেই।'}, 403);
          }
          return jsonResponse({error: 'পণ্যের তথ্য লোড করা যায়নি।'}, 500);
        }
      }

      if (method === 'PATCH') {
        const body = await readJsonBody(request);
        try {
          const updated = await updateSellerProductServer(
            env,
            auth.seller,
            productId,
            {
              name: typeof body.name === 'string' ? body.name : undefined,
              price: body.price !== undefined ? Number(body.price) : undefined,
              originalPrice:
                body.originalPrice !== undefined
                  ? Number(body.originalPrice) || 0
                  : undefined,
              category:
                typeof body.category === 'string' ? body.category : undefined,
              description:
                typeof body.description === 'string'
                  ? body.description
                  : undefined,
              images: Array.isArray(body.images)
                ? (body.images as string[])
                : undefined,
              sizes: Array.isArray(body.sizes)
                ? (body.sizes as string[])
                : undefined,
              colors: Array.isArray(body.colors)
                ? (body.colors as string[])
                : undefined,
              specNote:
                typeof body.specNote === 'string' ? body.specNote : undefined,
              inStock:
                typeof body.inStock === 'boolean' ? body.inStock : undefined,
              limitedStock:
                typeof body.limitedStock === 'boolean'
                  ? body.limitedStock
                  : undefined,
              videoUrl:
                typeof body.videoUrl === 'string' ? body.videoUrl : undefined,
              videoDurationSec:
                body.videoDurationSec !== undefined
                  ? Number(body.videoDurationSec)
                  : undefined,
              customSizeNote:
                typeof body.customSizeNote === 'string'
                  ? body.customSizeNote
                  : undefined,
              sellerSponsoredFreeDelivery:
                typeof body.sellerSponsoredFreeDelivery === 'boolean'
                  ? body.sellerSponsoredFreeDelivery
                  : undefined,
              publicationStatus:
                body.publicationStatus === 'active' ||
                body.publicationStatus === 'archived'
                  ? body.publicationStatus
                  : undefined,
              nameBn: typeof body.nameBn === 'string' ? body.nameBn : undefined,
              nameEn: typeof body.nameEn === 'string' ? body.nameEn : undefined,
              descriptionBn:
                typeof body.descriptionBn === 'string'
                  ? body.descriptionBn
                  : undefined,
              descriptionEn:
                typeof body.descriptionEn === 'string'
                  ? body.descriptionEn
                  : undefined,
              specNoteBn:
                typeof body.specNoteBn === 'string'
                  ? body.specNoteBn
                  : undefined,
              specNoteEn:
                typeof body.specNoteEn === 'string'
                  ? body.specNoteEn
                  : undefined,
            },
          );
          return jsonResponse({product: updated});
        } catch (err) {
          if (err instanceof Error && err.message === 'FORBIDDEN') {
            return jsonResponse(
              {error: 'এই পণ্যটি পরিবর্তন করার অনুমতি নেই।'},
              403,
            );
          }
          if (err instanceof Error && err.message === 'NOT_FOUND') {
            return jsonResponse({error: 'পণ্যটি পাওয়া যায়নি।'}, 404);
          }
          const message =
            err instanceof Error ? err.message : 'পণ্য আপডেট করা যায়নি।';
          return jsonResponse({error: message}, 400);
        }
      }

      if (method === 'DELETE') {
        try {
          await archiveSellerProductServer(env, auth.seller.sellerId, productId);
          return jsonResponse({archived: true});
        } catch (err) {
          if (err instanceof Error && err.message === 'FORBIDDEN') {
            return jsonResponse(
              {error: 'এই পণ্যটি আর্কাইভ করার অনুমতি নেই।'},
              403,
            );
          }
          if (err instanceof Error && err.message === 'NOT_FOUND') {
            return jsonResponse({error: 'পণ্যটি পাওয়া যায়নি।'}, 404);
          }
          return jsonResponse({error: 'পণ্য আর্কাইভ করা যায়নি।'}, 500);
        }
      }
    }

    // ── Seller Orders & Pending Badge ────────────────────────────────────
    if (route === 'seller/orders/pending-count' && method === 'GET') {
      const auth = await requireSeller(request, env);
      if (!auth.ok) return auth.response;
      const pendingCount = await getSellerPendingOrderCount(
        env,
        auth.seller.sellerId,
      );
      return jsonResponse({pendingCount});
    }

    if (route === 'seller/orders' && method === 'GET') {
      const auth = await requireSeller(request, env);
      if (!auth.ok) return auth.response;
      const orderItems = await listSellerOrderItems(env, auth.seller.sellerId);
      return jsonResponse({orderItems});
    }

    const sellerOrderStatusMatch = route.match(
      /^seller\/order-items\/([^/]+)\/status$/,
    );
    if (sellerOrderStatusMatch && method === 'PATCH') {
      const auth = await requireSeller(request, env);
      if (!auth.ok) return auth.response;
      const orderItemId = decodeURIComponent(sellerOrderStatusMatch[1]);
      const body = await readJsonBody(request);
      const rawStatus = String(body.status || '') as FulfillmentStatus;
      const allowedStatuses = new Set<FulfillmentStatus>([
        'Pending',
        'Packed',
        'Handed to Rider',
        'Delivered',
      ]);
      if (!allowedStatuses.has(rawStatus)) {
        return jsonResponse({error: 'অবৈধ অর্ডার স্ট্যাটাস।'}, 400);
      }
      try {
        const updated = await updateSellerOrderItemStatus(
          env,
          auth.seller.sellerId,
          orderItemId,
          rawStatus,
        );
        return jsonResponse({orderItem: updated});
      } catch (err) {
        if (err instanceof Error && err.message === 'FORBIDDEN') {
          return jsonResponse(
            {error: 'এই অর্ডারটি পরিবর্তন করার অনুমতি নেই।'},
            403,
          );
        }
        if (err instanceof Error && err.message === 'NOT_FOUND') {
          return jsonResponse({error: 'অর্ডার আইটেম পাওয়া যায়নি।'}, 404);
        }
        const message =
          err instanceof Error
            ? err.message
            : 'অর্ডার স্ট্যাটাস আপডেট করা যায়নি।';
        return jsonResponse({error: message}, 400);
      }
    }

    if (route === 'seller/transactions' && method === 'GET') {
      const auth = await requireSeller(request, env);
      if (!auth.ok) return auth.response;
      const transactions = await listSellerTransactions(
        env,
        auth.seller.sellerId,
      );
      return jsonResponse({transactions});
    }

    // ── Admin Routes (/nadman-control) ───────────────────────────────────
    if (route === 'admin/verify' && method === 'POST') {
      const ip = getClientIp(request);
      if (!checkRateLimit(`admin-login:${ip}`, 10, 10 * 60 * 1000)) {
        return jsonResponse(
          {error: 'অনেকবার চেষ্টা হয়েছে। কিছুক্ষণ পর আবার চেষ্টা করুন।'},
          429,
        );
      }
      const expectedAdminPin = (env.ADMIN_PIN || '').trim();
      if (!expectedAdminPin) {
        return jsonResponse(
          {
            error:
              'Cloudflare Pages-এ ADMIN_PIN সেট করা হয়নি। Settings → Variables and Secrets-এ ADMIN_PIN যোগ করুন।',
          },
          503,
        );
      }
      const body = await readJsonBody(request);
      const raw =
        typeof body.pin === 'string'
          ? body.pin
          : typeof body.password === 'string'
            ? body.password
            : '';
      if (
        !safeSecretEqual(
          toEnglishDigits(raw.trim()),
          toEnglishDigits(expectedAdminPin),
        )
      ) {
        return jsonResponse(
          {error: 'অ্যাডমিন পিন সঠিক নয়! আবার চেষ্টা করুন।'},
          401,
        );
      }
      return jsonResponse(
        {authenticated: true},
        200,
        {'Set-Cookie': createAdminSessionCookie(request, env)},
      );
    }

    if (route === 'admin/logout' && method === 'POST') {
      return jsonResponse(
        {loggedOut: true},
        200,
        {'Set-Cookie': clearAdminSessionCookieHeader(request)},
      );
    }

    if (route === 'admin/me' && method === 'GET') {
      return jsonResponse({authenticated: Boolean(readAdminSession(request, env))});
    }

    if (route === 'admin/settings' && method === 'GET') {
      const denied = requireAdmin(request, env);
      if (denied) return denied;
      const settings = await getMarketplaceSettings(env);
      return jsonResponse({
        ...settings,
        categories: Array.from(
          new Set([...BASE_CATEGORIES, ...settings.customCategories]),
        ),
      });
    }

    if (route === 'admin/settings' && method === 'PATCH') {
      const denied = requireAdmin(request, env);
      if (denied) return denied;
      const body = await readJsonBody(request);
      try {
        const updated = await updateMarketplaceSettings(env, {
          commissionRate:
            body.commissionRate !== undefined
              ? Number(body.commissionRate)
              : undefined,
          addCategory:
            typeof body.addCategory === 'string' ? body.addCategory : undefined,
          removeCategory:
            typeof body.removeCategory === 'string'
              ? body.removeCategory
              : undefined,
        });
        return jsonResponse({
          ...updated,
          categories: Array.from(
            new Set([...BASE_CATEGORIES, ...updated.customCategories]),
          ),
        });
      } catch (err) {
        const message =
          err instanceof Error ? err.message : 'সেটিংস আপডেট করা যায়নি।';
        return jsonResponse({error: message}, 400);
      }
    }

    if (route === 'admin/sellers' && method === 'GET') {
      const denied = requireAdmin(request, env);
      if (denied) return denied;
      const sellers = await listAllSellersAdmin(env);
      return jsonResponse({sellers});
    }

    const adminSellerStatusMatch = route.match(
      /^admin\/sellers\/([^/]+)\/status$/,
    );
    if (adminSellerStatusMatch && method === 'PATCH') {
      const denied = requireAdmin(request, env);
      if (denied) return denied;
      const sellerId = decodeURIComponent(adminSellerStatusMatch[1]);
      const body = await readJsonBody(request);
      const nextStatus =
        body.accountStatus === 'suspended' ? 'suspended' : 'active';
      try {
        const seller = await updateSellerStatusAdmin(env, sellerId, nextStatus);
        return jsonResponse({seller});
      } catch (err) {
        if (err instanceof Error && err.message === 'NOT_FOUND') {
          return jsonResponse({error: 'সেলার পাওয়া যায়নি।'}, 404);
        }
        return jsonResponse({error: 'সেলার স্ট্যাটাস আপডেট করা যায়নি।'}, 400);
      }
    }

    if (route === 'admin/order-items' && method === 'GET') {
      const denied = requireAdmin(request, env);
      if (denied) return denied;
      const orderItems = await listAllOrderItemsAdmin(env);
      return jsonResponse({orderItems});
    }

    const adminSettleMatch = route.match(
      /^admin\/order-items\/([^/]+)\/settle$/,
    );
    if (adminSettleMatch && method === 'POST') {
      const denied = requireAdmin(request, env);
      if (denied) return denied;
      const orderItemId = decodeURIComponent(adminSettleMatch[1]);
      try {
        const orderItem = await markOrderItemSettlementPaidAdmin(
          env,
          orderItemId,
        );
        return jsonResponse({orderItem});
      } catch (err) {
        if (err instanceof Error && err.message === 'NOT_FOUND') {
          return jsonResponse({error: 'অর্ডার আইটেম পাওয়া যায়নি।'}, 404);
        }
        return jsonResponse({error: 'সেটেলমেন্ট আপডেট করা যায়নি।'}, 400);
      }
    }

    const adminCancelMatch = route.match(
      /^admin\/order-items\/([^/]+)\/cancel$/,
    );
    if (adminCancelMatch && method === 'POST') {
      const denied = requireAdmin(request, env);
      if (denied) return denied;
      const orderItemId = decodeURIComponent(adminCancelMatch[1]);
      try {
        const orderItem = await cancelOrderItemAdmin(env, orderItemId);
        return jsonResponse({orderItem});
      } catch (err) {
        if (err instanceof Error && err.message === 'NOT_FOUND') {
          return jsonResponse({error: 'অর্ডার আইটেম পাওয়া যায়নি।'}, 404);
        }
        return jsonResponse({error: 'অর্ডার বাতিল করা যায়নি।'}, 400);
      }
    }

    // ── Optional Product Translation Endpoint ────────────────────────────
    if (route === 'translate-product' && method === 'POST') {
      const body = await readJsonBody(request);
      const name = typeof body.name === 'string' ? body.name.trim() : '';
      if (!name) {
        return jsonResponse({error: 'Product name is required.'}, 400);
      }
      if (!env.GEMINI_API_KEY) {
        return jsonResponse(
          {error: 'Translation service is not configured on this server.'},
          503,
        );
      }
      return jsonResponse(
        {error: 'Translation service unavailable on this edge route.'},
        503,
      );
    }

    // ── Homepage Visitor Feedback Endpoints ──────────────────────────────
    if (route === 'feedback' && method === 'POST') {
      const ip = getClientIp(request);
      if (!checkRateLimit(`feedback:${ip}`, 15, 10 * 60 * 1000)) {
        return jsonResponse(
          {error: 'অনেকবার মতামত পাঠানো হয়েছে। কিছুক্ষণ পর আবার চেষ্টা করুন।'},
          429,
        );
      }
      const body = await readJsonBody(request);
      const allowedTopics = new Set([
        'tailoring',
        'salon',
        'groceries',
        'home_repair',
        'shoe_laundry',
      ]);
      const rawTopics = Array.isArray(body.topics) ? body.topics : [];
      const topics = Array.from(
        new Set(
          rawTopics
            .filter((t): t is string => typeof t === 'string')
            .map((t) => t.trim())
            .filter((t) => allowedTopics.has(t)),
        ),
      ).slice(0, 10);
      const note =
        typeof body.note === 'string' ? body.note.trim().slice(0, 500) : '';
      const name =
        typeof body.name === 'string' ? body.name.trim().slice(0, 80) : '';
      if (topics.length === 0 && !note) {
        return jsonResponse(
          {error: 'অন্তত একটি বিষয় বেছে নিন অথবা আপনার পরামর্শ লিখুন।'},
          400,
        );
      }
      const submittedAt = new Date().toISOString();
      const created = await fsAddDoc(env, 'customer_feedback', {
        topics,
        ...(note ? {note} : {}),
        ...(name ? {name} : {}),
        source: 'homepage',
        submittedAt,
      });
      return jsonResponse(
        {
          feedback: {
            id: created.id,
            topics,
            ...(note ? {note} : {}),
            ...(name ? {name} : {}),
            source: 'homepage',
            submittedAt,
          },
        },
        201,
      );
    }

    if (route === 'admin/feedback' && method === 'GET') {
      const denied = requireAdmin(request, env);
      if (denied) return denied;
      const docs = await fsListCollection(env, 'customer_feedback', 200);
      const feedback = docs
        .map((d) => ({
          id: d.id,
          topics: Array.isArray(d.data.topics)
            ? d.data.topics.filter((t): t is string => typeof t === 'string')
            : [],
          ...(typeof d.data.note === 'string' && d.data.note.trim()
            ? {note: d.data.note.trim()}
            : {}),
          ...(typeof d.data.name === 'string' && d.data.name.trim()
            ? {name: d.data.name.trim()}
            : {}),
          source: 'homepage' as const,
          submittedAt:
            typeof d.data.submittedAt === 'string'
              ? d.data.submittedAt
              : new Date(0).toISOString(),
        }))
        .sort(
          (a, b) =>
            (Date.parse(b.submittedAt) || 0) - (Date.parse(a.submittedAt) || 0),
        );
      return jsonResponse({feedback});
    }

    return jsonResponse({error: 'API route not found.'}, 404);
  } catch (err) {
    if (err instanceof ConfigError) {
      return jsonResponse({error: err.message}, err.status);
    }
    console.error('Cloudflare API error:', route, err);
    return jsonResponse(
      {error: 'সার্ভারে সাময়িক সমস্যা হয়েছে। একটু পর আবার চেষ্টা করুন।'},
      500,
    );
  }
}
