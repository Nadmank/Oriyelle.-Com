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
import {
  DEFAULT_FALLBACK_DELIVERY_CHARGE,
  resolveDeliveryChargeByAddress,
} from '../../src/utils/deliveryRuleMatcher';
import {
  fsAddDoc,
  fsGetDoc,
  fsListCollection,
  fsUpdateDoc,
} from './_lib/firestoreRest';
import {
  dispatchWebPushEdge,
  getOrCreateVapidKeysEdge,
  getPushSubscriptionStatsEdge,
  removePushSubscriptionEdge,
  savePushSubscriptionEdge,
  validatePushSubscriptionEdge,
  type EdgePushRole,
} from './_lib/webPushService';
import {
  CustomerAuthErrorEdge,
  authenticateCustomerEdge,
  changeCustomerPasswordEdge,
  clearCustomerSessionCookieHeader,
  createCustomerSessionCookie,
  getCustomerProfileByIdEdge,
  getCustomerReferralSummaryEdge,
  listCustomerOrdersEdge,
  previewCouponCheckoutEdge,
  previewDeliveryEligibilityEdge,
  readCustomerSession,
  registerCustomerAccountEdge,
  updateCustomerProfileNameEdge,
  validateReferralCodePublicEdge,
  type CustomerPublicProfile,
} from './_lib/customerAndCoupon';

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

async function requireCustomer(
  request: Request,
  env: PagesEnv,
): Promise<
  | {ok: true; customer: CustomerPublicProfile}
  | {ok: false; response: Response}
> {
  const session = readCustomerSession(request, env);
  if (!session) {
    return {
      ok: false,
      response: jsonResponse(
        {error: 'প্রথমে আপনার অ্যাকাউন্টে লগইন করুন।', code: 'UNAUTHORIZED'},
        401,
      ),
    };
  }
  const customer = await getCustomerProfileByIdEdge(env, session.customerId);
  if (!customer || customer.accountStatus === 'suspended') {
    return {
      ok: false,
      response: jsonResponse(
        {error: 'অ্যাকাউন্ট পাওয়া যায়নি বা স্থগিত আছে।', code: 'UNAUTHORIZED'},
        401,
        {'Set-Cookie': clearCustomerSessionCookieHeader(request)},
      ),
    };
  }
  return {ok: true, customer};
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

    // ── Public Storefront Merchants List ─────────────────────────────────
    if (route === 'merchants' && method === 'GET') {
      const bestOnly =
        url.searchParams.get('bestOnly') === '1' ||
        url.searchParams.get('bestOnly') === 'true';
      const rawLimit = Number(url.searchParams.get('limit'));
      const [sellersList, clothingList] = await Promise.all([
        fsListCollection(env, 'sellers', 300),
        fsListCollection(env, 'clothing', 500),
      ]);
      const countBySellerId = new Map<string, number>();
      const countByShopName = new Map<string, number>();
      for (const item of clothingList) {
        if (String(item.id || '').startsWith('__')) continue;
        const d = item.data;
        if (d.publicationStatus === 'archived') continue;
        if (d.approvalStatus === 'pending' || d.approvalStatus === 'rejected') {
          continue;
        }
        const sid = typeof d.sellerId === 'string' ? d.sellerId.trim() : '';
        const shop =
          typeof d.shopName === 'string' && d.shopName.trim()
            ? d.shopName.trim().toLowerCase()
            : typeof d.sellerName === 'string' && d.sellerName.trim()
              ? d.sellerName.trim().toLowerCase()
              : '';
        if (sid) countBySellerId.set(sid, (countBySellerId.get(sid) ?? 0) + 1);
        if (shop) countByShopName.set(shop, (countByShopName.get(shop) ?? 0) + 1);
      }
      const merchants = sellersList
        .filter((s) => {
          if (String(s.id || '').startsWith('__')) return false;
          const d = s.data;
          if (d.accountStatus === 'suspended') return false;
          if (d.approvalStatus === 'pending' || d.approvalStatus === 'rejected') {
            return false;
          }
          return true;
        })
        .map((s) => {
          const d = s.data;
          const shopName =
            typeof d.shopName === 'string' && d.shopName.trim()
              ? d.shopName.trim()
              : 'Oriyelle Merchant';
          const ownerName =
            typeof d.ownerName === 'string' ? d.ownerName.trim() : '';
          const locationLabel =
            typeof d.pickupLocationLabel === 'string' &&
            d.pickupLocationLabel.trim()
              ? d.pickupLocationLabel.trim()
              : 'Gazipur';
          const createdAt =
            typeof d.createdAt === 'string'
              ? d.createdAt
              : new Date().toISOString();
          const productCount = Math.max(
            countBySellerId.get(String(s.id)) ?? 0,
            countByShopName.get(shopName.toLowerCase()) ?? 0,
          );
          return {
            sellerId: String(s.id),
            shopName,
            ownerName,
            locationLabel,
            productCount,
            createdAt,
          };
        })
        .sort((a, b) => {
          if (b.productCount !== a.productCount) {
            return b.productCount - a.productCount;
          }
          return (
            (Date.parse(b.createdAt) || 0) - (Date.parse(a.createdAt) || 0)
          );
        });
      const maxCount =
        Number.isFinite(rawLimit) && rawLimit > 0
          ? Math.min(100, Math.floor(rawLimit))
          : bestOnly
            ? 5
            : undefined;
      return jsonResponse({
        merchants: maxCount ? merchants.slice(0, maxCount) : merchants,
      });
    }

    // ── Public Referral Code Validation ──────────────────────────────────
    if (route === 'referrals/validate' && method === 'GET') {
      const ip = getClientIp(request);
      if (!checkRateLimit(`ref_val:${ip}`, 30, 60 * 1000)) {
        return jsonResponse(
          {error: 'অনেকবার চেষ্টা করা হয়েছে। একটু পর চেষ্টা করুন।'},
          429,
        );
      }
      const code = url.searchParams.get('code') || '';
      const result = await validateReferralCodePublicEdge(env, code);
      return jsonResponse(result);
    }

    // CSRF verification on all state-changing API routes
    if (isMutation && route !== 'seller/verify' && !verifyCsrfRequest(request)) {
      return jsonResponse(
        {error: 'অনুরোধটি নিরাপত্তা যাচাইয়ে ব্যর্থ হয়েছে।'},
        403,
      );
    }

    // ── Authoritative Coupon Validation & 2% Discount Preview ────────────
    if (route === 'coupons/validate' && method === 'POST') {
      const ip = getClientIp(request);
      if (!checkRateLimit(`coupon_val:${ip}`, 40, 60 * 1000)) {
        return jsonResponse(
          {
            valid: false,
            error: 'অনেকবার চেষ্টা করা হয়েছে। অনুগ্রহ করে একটু পর আবার চেষ্টা করুন।',
          },
          429,
        );
      }
      const body = await readJsonBody(request);
      const result = await previewCouponCheckoutEdge(env, {
        couponCode: typeof body.couponCode === 'string' ? body.couponCode : '',
        items: Array.isArray(body.items)
          ? (body.items as Array<{
              productId?: string;
              quantity?: number;
              selectedYards?: number;
            }>)
          : [],
        applyWinterOffer: Boolean(body.applyWinterOffer),
      });
      return jsonResponse(result, result.valid ? 200 : 400);
    }

    // ── Customer Authentication, Account & Referral Routes ───────────────
    if (route === 'customer/register' && method === 'POST') {
      const ip = getClientIp(request);
      if (!checkRateLimit(`cust_reg:${ip}`, 10, 15 * 60 * 1000)) {
        return jsonResponse(
          {
            error:
              'অনেকবার রেজিস্ট্রেশন চেষ্টা করা হয়েছে। ১৫ মিনিট পর আবার চেষ্টা করুন।',
          },
          429,
        );
      }
      const body = await readJsonBody(request);
      try {
        const {customer, referralApplied} = await registerCustomerAccountEdge(
          env,
          {
            name: String(body.name || ''),
            phone: String(body.phone || ''),
            password: String(body.password || ''),
            referralCode:
              typeof body.referralCode === 'string'
                ? body.referralCode
                : undefined,
          },
        );
        const cookie = createCustomerSessionCookie(
          request,
          env,
          customer.customerId,
        );
        const summary = await getCustomerReferralSummaryEdge(
          env,
          customer.customerId,
        );
        return jsonResponse(
          {customer, referralApplied, summary},
          201,
          {'Set-Cookie': cookie},
        );
      } catch (err) {
        if (err instanceof CustomerAuthErrorEdge) {
          return jsonResponse({error: err.message, code: err.code}, err.status);
        }
        throw err;
      }
    }

    if (route === 'customer/login' && method === 'POST') {
      const ip = getClientIp(request);
      const body = await readJsonBody(request);
      const phoneKey = normalizeBdPhone(String(body.phone || ''));
      if (
        !checkRateLimit(`cust_login_ip:${ip}`, 20, 15 * 60 * 1000) ||
        (phoneKey &&
          !checkRateLimit(`cust_login_phone:${phoneKey}`, 10, 15 * 60 * 1000))
      ) {
        return jsonResponse(
          {
            error:
              'অনেকবার ভুল চেষ্টা করা হয়েছে। ১৫ মিনিট পর আবার চেষ্টা করুন।',
          },
          429,
        );
      }
      try {
        const customer = await authenticateCustomerEdge(env, {
          phone: String(body.phone || ''),
          password: String(body.password || ''),
        });
        const cookie = createCustomerSessionCookie(
          request,
          env,
          customer.customerId,
        );
        const summary = await getCustomerReferralSummaryEdge(
          env,
          customer.customerId,
        );
        return jsonResponse({customer, summary}, 200, {'Set-Cookie': cookie});
      } catch (err) {
        if (err instanceof CustomerAuthErrorEdge) {
          return jsonResponse({error: err.message, code: err.code}, err.status);
        }
        throw err;
      }
    }

    if (route === 'customer/logout' && method === 'POST') {
      return jsonResponse({loggedOut: true}, 200, {
        'Set-Cookie': clearCustomerSessionCookieHeader(request),
      });
    }

    if (route === 'customer/me' && method === 'GET') {
      const session = readCustomerSession(request, env);
      if (!session) {
        return jsonResponse({authenticated: false, customer: null, summary: null});
      }
      const customer = await getCustomerProfileByIdEdge(env, session.customerId);
      if (!customer || customer.accountStatus === 'suspended') {
        return jsonResponse(
          {authenticated: false, customer: null, summary: null},
          200,
          {'Set-Cookie': clearCustomerSessionCookieHeader(request)},
        );
      }
      const summary = await getCustomerReferralSummaryEdge(
        env,
        customer.customerId,
      );
      return jsonResponse({authenticated: true, customer, summary});
    }

    if (route === 'customer/profile' && method === 'PATCH') {
      const auth = await requireCustomer(request, env);
      if (!auth.ok) return auth.response;
      const body = await readJsonBody(request);
      try {
        const customer = await updateCustomerProfileNameEdge(
          env,
          auth.customer.customerId,
          String(body.name || ''),
        );
        return jsonResponse({customer});
      } catch (err) {
        if (err instanceof CustomerAuthErrorEdge) {
          return jsonResponse({error: err.message, code: err.code}, err.status);
        }
        throw err;
      }
    }

    if (route === 'customer/password' && method === 'POST') {
      const auth = await requireCustomer(request, env);
      if (!auth.ok) return auth.response;
      const body = await readJsonBody(request);
      try {
        await changeCustomerPasswordEdge(
          env,
          auth.customer.customerId,
          String(body.currentPassword || ''),
          String(body.newPassword || ''),
        );
        return jsonResponse({updated: true});
      } catch (err) {
        if (err instanceof CustomerAuthErrorEdge) {
          return jsonResponse({error: err.message, code: err.code}, err.status);
        }
        throw err;
      }
    }

    if (route === 'customer/orders' && method === 'GET') {
      const auth = await requireCustomer(request, env);
      if (!auth.ok) return auth.response;
      const orders = await listCustomerOrdersEdge(
        env,
        auth.customer.customerId,
        auth.customer.phone,
      );
      return jsonResponse({orders});
    }

    if (route === 'customer/referrals' && method === 'GET') {
      const auth = await requireCustomer(request, env);
      if (!auth.ok) return auth.response;
      const summary = await getCustomerReferralSummaryEdge(
        env,
        auth.customer.customerId,
      );
      return jsonResponse(summary);
    }

    if (route === 'checkout/delivery-preview' && method === 'POST') {
      const session = readCustomerSession(request, env);
      const body = await readJsonBody(request);
      const preview = await previewDeliveryEligibilityEdge(env, {
        customerId: session?.customerId,
        phoneNumber:
          typeof body.phoneNumber === 'string' ? body.phoneNumber : undefined,
        baseDeliveryCharge: Number(body.baseDeliveryCharge) || 0,
        alreadyFree: Boolean(body.alreadyFree),
      });
      return jsonResponse(preview);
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
        if (created.length > 0) {
          const totalVal = created.reduce(
            (sum, o) => sum + Math.max(0, Number((o as Record<string, unknown>).totalAmount || 0)),
            0,
          );
          const orderNums = created
            .map((o) => String((o as Record<string, unknown>).orderNumber || ''))
            .filter(Boolean)
            .join(', ');
          const custName = String(
            (created[0] as Record<string, unknown>).customerName || 'Customer',
          );
          await dispatchWebPushEdge(env, {
            role: 'admin',
            payload: {
              title: 'নতুন অর্ডার এসেছে!',
              body: `অর্ডার ${orderNums} · ৳${totalVal} · গ্রাহক: ${custName}`,
              url: '/admin',
              tag: `admin-order-${Date.now()}`,
            },
          }).catch(() => {});

          const sellerMap = new Map<string, string>();
          for (const ord of created) {
            const items = Array.isArray((ord as Record<string, unknown>).items)
              ? ((ord as Record<string, unknown>).items as Array<Record<string, unknown>>)
              : [];
            const ordNum = String((ord as Record<string, unknown>).orderNumber || '');
            for (const it of items) {
              const sId = typeof it.sellerId === 'string' ? it.sellerId.trim() : '';
              if (sId && sId !== 'admin' && !sellerMap.has(sId)) {
                sellerMap.set(sId, ordNum);
              }
            }
          }
          for (const [sId, ordNum] of sellerMap.entries()) {
            await dispatchWebPushEdge(env, {
              role: 'seller',
              sellerId: sId,
              payload: {
                title: 'আপনার শপে নতুন অর্ডার!',
                body: `অর্ডার ${ordNum} · দ্রুত প্যাকিংয়ের জন্য সেলার অ্যাপ খুলুন।`,
                url: '/seller',
                tag: `seller-order-${sId}-${ordNum}`,
              },
            }).catch(() => {});
          }
        }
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
        await dispatchWebPushEdge(env, {
          role: 'admin',
          payload: {
            title: 'নতুন মার্চেন্ট আবেদন!',
            body: `${profile.shopName} (${profile.ownerName}) অনুমোদনের জন্য আবেদন করেছে।`,
            url: '/admin',
            tag: `admin-seller-${profile.sellerId}`,
          },
        }).catch(() => {});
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
        await dispatchWebPushEdge(env, {
          role: 'admin',
          payload: {
            title: 'মার্চেন্ট নতুন পণ্য যোগ করেছে',
            body: `${product.name} (${auth.seller.shopName}) · ৳${product.price}`,
            url: '/admin',
            tag: `admin-product-${product.id}`,
          },
        }).catch(() => {});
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
        'shoes',
        'cosmetics',
        'bags_accessories',
        'home_living',
        'gadgets',
        'tailoring',
        'groceries',
        'home_repair',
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
      await dispatchWebPushEdge(env, {
        role: 'admin',
        payload: {
          title: 'নতুন কাস্টমার মতামত এসেছে',
          body: note ? note.slice(0, 100) : `${topics.length} টি বিষয়ে ভোট এসেছে।`,
          url: '/admin',
          tag: `admin-feedback-${created.id}`,
        },
      }).catch(() => {});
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

    // ── Custom Photo Order Requests ("Request for an order") ─────────────
    if (route === 'order-requests' && method === 'POST') {
      const ip = getClientIp(request);
      if (!checkRateLimit(`order-request:${ip}`, 15, 10 * 60 * 1000)) {
        return jsonResponse(
          {error: 'অনেকবার রিকোয়েস্ট পাঠানো হয়েছে। কিছুক্ষণ পর আবার চেষ্টা করুন।'},
          429,
        );
      }
      const body = await readJsonBody(request);
      const rawUrl = typeof body.imageUrl === 'string' ? body.imageUrl.trim() : '';
      let imageUrl = '';
      try {
        const parsed = new URL(rawUrl);
        if (
          parsed.protocol === 'https:' &&
          (parsed.hostname === 'res.cloudinary.com' ||
            parsed.hostname.endsWith('.cloudinary.com'))
        ) {
          imageUrl = parsed.toString();
        }
      } catch {
        imageUrl = '';
      }
      if (!imageUrl) {
        return jsonResponse(
          {error: 'পণ্যের একটি স্পষ্ট ছবি আপলোড করুন।'},
          400,
        );
      }
      const customerName =
        typeof body.customerName === 'string'
          ? body.customerName.trim().slice(0, 80)
          : '';
      if (customerName.length < 2) {
        return jsonResponse({error: 'আপনার নাম লিখুন।'}, 400);
      }
      const phoneNumber = normalizeBdPhone(
        typeof body.phoneNumber === 'string' ? body.phoneNumber.trim() : '',
      );
      if (!/^01[3-9]\d{8}$/.test(phoneNumber)) {
        return jsonResponse(
          {error: 'সঠিক ১১ সংখ্যার বাংলাদেশি মোবাইল নম্বর দিন (01XXXXXXXXX)।'},
          400,
        );
      }
      const fullAddress =
        typeof body.fullAddress === 'string'
          ? body.fullAddress.trim().slice(0, 300)
          : '';
      if (fullAddress.length < 5) {
        return jsonResponse(
          {error: 'ডেলিভারির সম্পূর্ণ ঠিকানা লিখুন।'},
          400,
        );
      }
      const note =
        typeof body.note === 'string' ? body.note.trim().slice(0, 500) : '';
      const settings = (await getMarketplaceSettings(env)) as unknown as {
        deliveryZones?: Array<Record<string, unknown>>;
        defaultDeliveryCharge?: number;
      };
      const matched = resolveDeliveryChargeByAddress({
        address: fullAddress,
        rules: Array.isArray(settings.deliveryZones)
          ? (settings.deliveryZones as never)
          : [],
        defaultCharge:
          typeof settings.defaultDeliveryCharge === 'number'
            ? settings.defaultDeliveryCharge
            : DEFAULT_FALLBACK_DELIVERY_CHARGE,
      });
      const now = new Date().toISOString();
      const requestNumber = `REQ-${Date.now().toString().slice(-6)}${Math.floor(
        10 + Math.random() * 90,
      )}`;
      const deliveryArea = matched.matchedRule
        ? matched.labelBn
        : 'ডেলিভারি ঠিকানা অনুযায়ী';
      const estimatedDeliveryCharge = matched.charge;
      const payload: Record<string, unknown> = {
        requestNumber,
        imageUrl,
        customerName,
        phoneNumber,
        fullAddress,
        deliveryArea,
        estimatedDeliveryCharge,
        status: 'Pending Review',
        quotedPrice: null,
        createdAt: now,
        updatedAt: now,
        ...(note ? {note} : {}),
      };
      const created = await fsAddDoc(env, 'order_requests', payload);
      await dispatchWebPushEdge(env, {
        role: 'admin',
        payload: {
          title: 'নতুন ছবিসহ রিকোয়েস্ট অর্ডার!',
          body: `${requestNumber} · গ্রাহক: ${customerName} (${phoneNumber})`,
          url: '/admin',
          tag: `admin-req-${created.id}`,
        },
      }).catch(() => {});
      return jsonResponse(
        {
          request: {
            id: created.id,
            ...payload,
          },
        },
        201,
      );
    }

    if (route === 'admin/order-requests' && method === 'GET') {
      const denied = requireAdmin(request, env);
      if (denied) return denied;
      const docs = await fsListCollection(env, 'order_requests', 250);
      const requests = docs
        .map((d) => ({
          id: d.id,
          requestNumber:
            typeof d.data.requestNumber === 'string'
              ? d.data.requestNumber
              : `REQ-${d.id.slice(0, 6).toUpperCase()}`,
          imageUrl: typeof d.data.imageUrl === 'string' ? d.data.imageUrl : '',
          customerName:
            typeof d.data.customerName === 'string' ? d.data.customerName : '',
          phoneNumber:
            typeof d.data.phoneNumber === 'string' ? d.data.phoneNumber : '',
          fullAddress:
            typeof d.data.fullAddress === 'string' ? d.data.fullAddress : '',
          deliveryArea:
            typeof d.data.deliveryArea === 'string' ? d.data.deliveryArea : '',
          estimatedDeliveryCharge:
            typeof d.data.estimatedDeliveryCharge === 'number'
              ? d.data.estimatedDeliveryCharge
              : DEFAULT_FALLBACK_DELIVERY_CHARGE,
          ...(typeof d.data.note === 'string' && d.data.note.trim()
            ? {note: d.data.note.trim()}
            : {}),
          quotedPrice:
            typeof d.data.quotedPrice === 'number' ? d.data.quotedPrice : null,
          ...(typeof d.data.adminNote === 'string' && d.data.adminNote.trim()
            ? {adminNote: d.data.adminNote.trim()}
            : {}),
          status:
            typeof d.data.status === 'string'
              ? d.data.status
              : 'Pending Review',
          createdAt:
            typeof d.data.createdAt === 'string'
              ? d.data.createdAt
              : new Date(0).toISOString(),
          updatedAt:
            typeof d.data.updatedAt === 'string'
              ? d.data.updatedAt
              : new Date(0).toISOString(),
        }))
        .sort(
          (a, b) =>
            (Date.parse(b.createdAt) || 0) - (Date.parse(a.createdAt) || 0),
        );
      return jsonResponse({requests});
    }

    if (
      route.startsWith('admin/order-requests/') &&
      method === 'PATCH'
    ) {
      const denied = requireAdmin(request, env);
      if (denied) return denied;
      const reqId = decodeURIComponent(
        route.slice('admin/order-requests/'.length),
      ).trim();
      if (!reqId) {
        return jsonResponse({error: 'Request ID পাওয়া যায়নি।'}, 400);
      }
      const existingDoc = await fsGetDoc(env, 'order_requests', reqId);
      if (!existingDoc) {
        return jsonResponse({error: 'অর্ডার রিকোয়েস্টটি পাওয়া যায়নি।'}, 404);
      }
      const body = await readJsonBody(request);
      const validStatuses = new Set([
        'Pending Review',
        'Price Quoted',
        'Confirmed',
        'Sourcing',
        'Delivered',
        'Cancelled',
      ]);
      const patch: Record<string, unknown> = {
        updatedAt: new Date().toISOString(),
      };
      if (typeof body.status === 'string' && validStatuses.has(body.status.trim())) {
        patch.status = body.status.trim();
      }
      if (body.quotedPrice !== undefined) {
        if (body.quotedPrice === null || body.quotedPrice === '') {
          patch.quotedPrice = null;
        } else {
          const num = Number(body.quotedPrice);
          if (Number.isFinite(num) && num >= 0) {
            patch.quotedPrice = Math.round(num);
          }
        }
      }
      if (typeof body.adminNote === 'string') {
        patch.adminNote = body.adminNote.trim().slice(0, 400);
      }
      await fsUpdateDoc(env, 'order_requests', reqId, patch);
      return jsonResponse({
        request: {
          id: existingDoc.id,
          ...existingDoc.data,
          ...patch,
        },
      });
    }

    // ── Web Push Subscription & Dispatch Endpoints ───────────────────────
    if (route === 'push/public-key' && method === 'GET') {
      const keys = await getOrCreateVapidKeysEdge(env);
      return jsonResponse({publicKey: keys.publicKey});
    }

    if (route === 'push/subscribe' && method === 'POST') {
      const body = await readJsonBody(request);
      const rawRole = String(body.role || 'customer').trim();
      const role: EdgePushRole =
        rawRole === 'admin' || rawRole === 'seller' ? rawRole : 'customer';

      let sellerId: string | undefined;
      if (role === 'admin') {
        const denied = requireAdmin(request, env);
        if (denied) return denied;
      } else if (role === 'seller') {
        const auth = await requireSeller(request, env);
        if (!auth.ok) return auth.response;
        sellerId = auth.seller.sellerId;
      }

      const sub = validatePushSubscriptionEdge(body.subscription);
      const saved = await savePushSubscriptionEdge(env, {
        role,
        subscription: sub,
        sellerId,
        userAgent: request.headers.get('user-agent') || '',
      });
      return jsonResponse({subscribed: true, id: saved.id, role: saved.role}, 201);
    }

    if (route === 'push/unsubscribe' && method === 'POST') {
      const body = await readJsonBody(request);
      const rawRole = String(body.role || 'customer').trim();
      const role: EdgePushRole =
        rawRole === 'admin' || rawRole === 'seller' ? rawRole : 'customer';
      const endpoint = String(body.endpoint || '').trim();
      if (role === 'admin') {
        const denied = requireAdmin(request, env);
        if (denied) return denied;
      } else if (role === 'seller') {
        const auth = await requireSeller(request, env);
        if (!auth.ok) return auth.response;
      }
      await removePushSubscriptionEdge(env, role, endpoint);
      return jsonResponse({unsubscribed: true});
    }

    if (route === 'push/test' && method === 'POST') {
      const body = await readJsonBody(request);
      const rawRole = String(body.role || 'customer').trim();
      const role: EdgePushRole =
        rawRole === 'admin' || rawRole === 'seller' ? rawRole : 'customer';

      if (role === 'admin') {
        const denied = requireAdmin(request, env);
        if (denied) return denied;
        const stats = await dispatchWebPushEdge(env, {
          role: 'admin',
          payload: {
            title: 'Oriyelle Admin টেস্ট অ্যালার্ট',
            body: 'অভিনন্দন! নতুন অর্ডার বা রিকোয়েস্ট এলে ঠিক এভাবেই ফোনে নোটিফিকেশন আসবে।',
            url: '/admin',
            tag: `test-admin-${Date.now()}`,
          },
        });
        return jsonResponse(stats);
      }

      if (role === 'seller') {
        const auth = await requireSeller(request, env);
        if (!auth.ok) return auth.response;
        const stats = await dispatchWebPushEdge(env, {
          role: 'seller',
          sellerId: auth.seller.sellerId,
          payload: {
            title: 'Oriyelle Merchant টেস্ট অ্যালার্ট',
            body: 'দারুণ! আপনার শপে নতুন অর্ডার এলে ঠিক এভাবেই ফোনে নোটিফিকেশন আসবে।',
            url: '/seller',
            tag: `test-seller-${Date.now()}`,
          },
        });
        return jsonResponse(stats);
      }

      const stats = await dispatchWebPushEdge(env, {
        role: 'customer',
        payload: {
          title: 'Oriyelle.com নোটিফিকেশন চালু আছে',
          body: 'নতুন কালেকশন, অফার ও অর্ডার আপডেট সাথে সাথেই ফোনে পাবেন।',
          url: '/',
          tag: `test-customer-${Date.now()}`,
        },
      });
      return jsonResponse(stats);
    }

    if (route === 'admin/push/stats' && method === 'GET') {
      const denied = requireAdmin(request, env);
      if (denied) return denied;
      const stats = await getPushSubscriptionStatsEdge(env);
      return jsonResponse(stats);
    }

    if (route === 'admin/push/broadcast' && method === 'POST') {
      const denied = requireAdmin(request, env);
      if (denied) return denied;
      const body = await readJsonBody(request);
      const title =
        typeof body.title === 'string' ? body.title.trim().slice(0, 80) : '';
      const msg =
        typeof body.body === 'string' ? body.body.trim().slice(0, 240) : '';
      const url =
        typeof body.url === 'string' && body.url.trim().startsWith('/')
          ? body.url.trim().slice(0, 120)
          : '/';
      const target =
        body.target === 'seller' || body.target === 'all'
          ? body.target
          : 'customer';
      if (!title || !msg) {
        return jsonResponse({error: 'শিরোনাম এবং বার্তা লিখুন।'}, 400);
      }
      const results = {sent: 0, failed: 0, total: 0};
      if (target === 'customer' || target === 'all') {
        const cRes = await dispatchWebPushEdge(env, {
          role: 'customer',
          payload: {title, body: msg, url, tag: `broadcast-c-${Date.now()}`},
        });
        results.sent += cRes.sent;
        results.failed += cRes.failed;
        results.total += cRes.total;
      }
      if (target === 'seller' || target === 'all') {
        const sRes = await dispatchWebPushEdge(env, {
          role: 'seller',
          payload: {
            title,
            body: msg,
            url: target === 'seller' ? '/seller' : url,
            tag: `broadcast-s-${Date.now()}`,
          },
        });
        results.sent += sRes.sent;
        results.failed += sRes.failed;
        results.total += sRes.total;
      }
      return jsonResponse(results);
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
