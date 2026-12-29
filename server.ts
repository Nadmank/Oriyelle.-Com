import express from 'express';
import type {NextFunction, Request, Response} from 'express';
import crypto from 'node:crypto';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import dotenv from 'dotenv';
import {GoogleGenAI} from '@google/genai';
import {
  BASE_CATEGORIES,
  archiveSellerProductServer,
  SellerAuthError,
  authenticateSeller,
  cancelOrderItemAdmin,
  checkRateLimit,
  clearAdminSessionCookie,
  clearSellerSessionCookie,
  createMarketplaceOrdersServer,
  createSellerProductServer,
  createSiteFeedbackServer,
  getMarketplaceSettings,
  getSellerDashboardSummary,
  getSellerPendingOrderCount,
  getSellerProductById,
  getSellerProfileById,
  listAllOrderItemsAdmin,
  listAllSellersAdmin,
  listPublicMerchants,
  listSellerOrderItems,
  listSellerProducts,
  listSellerTransactions,
  listSiteFeedbackAdmin,
  markOrderItemSettlementPaidAdmin,
  normalizeBdPhone,
  previewCouponCheckoutServer,
  readAdminSession,
  readSellerSession,
  registerSellerAccount,
  setAdminSessionCookie,
  setSellerSessionCookie,
  toEnglishDigits,
  updateMarketplaceSettings,
  updateSellerOrderItemStatus,
  updateSellerProductServer,
  updateSellerProfile,
  updateSellerStatusAdmin,
  verifyCsrfRequest,
  type FulfillmentStatus,
  type SellerPublicProfile,
} from './server/marketplaceStore.ts';
import {
  listCouponNotificationsAdmin,
  recordAndDispatchCouponNotification,
  resolvePartnerCoupon,
  retryCouponNotificationAdmin,
} from './server/couponService.ts';
import {
  CustomerAuthError,
  adminDisableReferral,
  adminResolveReferral,
  authenticateCustomer,
  changeCustomerPassword,
  clearCustomerSessionCookie,
  finalizeRewardOnOrderCreated,
  getAdminReferralsOverview,
  getCustomerProfileById,
  getCustomerReferralSummary,
  handleOrderCancelledForReferral,
  handleOrderDeliveredForReferral,
  listCustomerOrders,
  pickBestAvailableReward,
  previewDeliveryEligibility,
  readCustomerSession,
  registerCustomerAccount,
  setCustomerSessionCookie,
  updateCustomerProfileName,
  validateReferralCodePublic,
  withCustomerLock,
  type CustomerPublicProfile,
} from './server/referralStore.ts';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// =========================================================================
// অ্যাডমিন পিন — পরিবেশ ভেরিয়েবল ADMIN_PIN সেট করে পরিবর্তন করুন
// =========================================================================
const ADMIN_PIN = process.env.ADMIN_PIN || '9988';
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

function getClientIp(req: Request): string {
  const forwarded = String(req.headers['x-forwarded-for'] || '');
  if (forwarded) return forwarded.split(',')[0].trim();
  return req.socket.remoteAddress || 'unknown';
}

interface AuthedSellerRequest extends Request {
  sellerProfile?: SellerPublicProfile;
}

interface AuthedCustomerRequest extends Request {
  customerProfile?: CustomerPublicProfile;
}

function requireCsrf(req: Request, res: Response, next: NextFunction): void {
  if (!verifyCsrfRequest(req)) {
    res.status(403).json({error: 'অনুরোধটি নিরাপত্তা যাচাইয়ে ব্যর্থ হয়েছে।'});
    return;
  }
  next();
}

async function requireCustomerAuth(
  req: AuthedCustomerRequest,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const session = readCustomerSession(req);
    if (!session) {
      res.status(401).json({
        error: 'প্রথমে আপনার অ্যাকাউন্টে লগইন করুন।',
        code: 'UNAUTHORIZED',
      });
      return;
    }
    const profile = await getCustomerProfileById(session.customerId);
    if (!profile) {
      clearCustomerSessionCookie(req, res);
      res.status(401).json({
        error: 'অ্যাকাউন্ট পাওয়া যায়নি। আবার লগইন করুন।',
        code: 'UNAUTHORIZED',
      });
      return;
    }
    if (profile.accountStatus === 'suspended') {
      clearCustomerSessionCookie(req, res);
      res.status(403).json({
        error: 'আপনার অ্যাকাউন্টটি সাময়িকভাবে স্থগিত রয়েছে।',
        code: 'SUSPENDED',
      });
      return;
    }
    req.customerProfile = profile;
    next();
  } catch {
    res.status(500).json({error: 'অথেন্টিকেশন যাচাই করা যায়নি।'});
  }
}

async function requireSellerAuth(
  req: AuthedSellerRequest,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const session = readSellerSession(req);
    if (!session) {
      res.status(401).json({
        error: 'প্রথমে আপনার মার্চেন্ট অ্যাকাউন্টে লগইন করুন।',
        code: 'UNAUTHORIZED',
      });
      return;
    }
    const profile = await getSellerProfileById(session.sellerId);
    if (!profile) {
      clearSellerSessionCookie(req, res);
      res.status(401).json({
        error: 'মার্চেন্ট অ্যাকাউন্ট পাওয়া যায়নি। আবার লগইন করুন।',
        code: 'UNAUTHORIZED',
      });
      return;
    }
    if (profile.accountStatus === 'suspended') {
      clearSellerSessionCookie(req, res);
      res.status(403).json({
        error: 'আপনার মার্চেন্ট অ্যাকাউন্ট স্থগিত করা হয়েছে।',
        code: 'SUSPENDED',
      });
      return;
    }
    req.sellerProfile = profile;
    next();
  } catch (err) {
    console.error('Seller auth middleware error:', err);
    res.status(500).json({error: 'সেশন যাচাই করতে সমস্যা হয়েছে।'});
  }
}

function requireAdminAuth(
  req: Request,
  res: Response,
  next: NextFunction,
): void {
  const session = readAdminSession(req);
  if (!session) {
    res.status(401).json({
      error: 'অ্যাডমিন অনুমোদন প্রয়োজন।',
      code: 'ADMIN_UNAUTHORIZED',
    });
    return;
  }
  next();
}

async function startServer() {
  const app = express();
  app.set('trust proxy', 1);
  app.use(express.json({limit: '2mb'}));

  // Public read-only marketplace configuration (categories + active commission rate)
  app.get('/api/marketplace/settings', async (_req, res) => {
    try {
      const settings = await getMarketplaceSettings();
      res.json({
        commissionRate: settings.commissionRate,
        customCategories: settings.customCategories,
        categories: Array.from(
          new Set([...BASE_CATEGORIES, ...settings.customCategories]),
        ),
      });
    } catch (err) {
      console.error('Marketplace settings error:', err);
      res.status(500).json({error: 'সেটিংস লোড করা যায়নি।'});
    }
  });

  // Public storefront merchant directory (active sellers only, no private credentials)
  app.get('/api/merchants', async (req, res) => {
    try {
      const bestOnly =
        req.query.bestOnly === '1' || req.query.bestOnly === 'true';
      const rawLimit = Number(req.query.limit);
      const limitNum =
        Number.isFinite(rawLimit) && rawLimit > 0 ? rawLimit : undefined;
      const merchants = await listPublicMerchants({
        bestOnly,
        limit: limitNum,
      });
      res.json({merchants});
    } catch (err) {
      console.error('Public merchants list error:', err);
      res.status(500).json({error: 'মার্চেন্ট তালিকা লোড করা যায়নি।'});
    }
  });

  // =========================================================================
  // Storefront Checkout API (Multi-Seller Splitting + Commission Snapshot)
  // =========================================================================
  app.post('/api/orders', requireCsrf, async (req, res) => {
    try {
      const customerSession = readCustomerSession(req);
      const baseDeliveryCharge = Math.min(
        100,
        Math.max(0, Math.round(Number(req.body?.baseDeliveryCharge) || 0)),
      );
      const platformFreeDelivery = Boolean(req.body?.platformFreeDelivery);
      const rawPhone = String(req.body?.phoneNumber || '');
      const phoneNumber = normalizeBdPhone(rawPhone);

      const executeOrder = async (customerProfile: CustomerPublicProfile | null) => {
        // Server-side FIFO reward selection (1 per order, 0 minimum, never double-spent)
        let appliedReward = null;
        if (customerProfile && !platformFreeDelivery && baseDeliveryCharge > 0) {
          appliedReward = await pickBestAvailableReward(customerProfile.customerId);
        }

        const created = await createMarketplaceOrdersServer({
          items: Array.isArray(req.body?.items) ? req.body.items : [],
          deliveryAreaId: String(req.body?.deliveryAreaId || 'gps_distance'),
          deliveryAreaLabel: String(req.body?.deliveryAreaLabel || 'গাজীপুর'),
          baseDeliveryCharge,
          platformFreeDelivery,
          discountAmount: Number(req.body?.discountAmount) || 0,
          promoCode:
            typeof req.body?.promoCode === 'string'
              ? req.body.promoCode
              : undefined,
          couponCode:
            typeof req.body?.couponCode === 'string'
              ? req.body.couponCode
              : undefined,
          customerName: String(req.body?.customerName || ''),
          phoneNumber,
          fullAddress: String(req.body?.fullAddress || ''),
          notes:
            typeof req.body?.notes === 'string' ? req.body.notes : undefined,
          customerId: customerProfile?.customerId,
          ...(appliedReward
            ? {
                appliedRewardId: appliedReward.id,
                rewardSource: appliedReward.source,
                deliveryRewardDiscount: baseDeliveryCharge,
              }
            : {}),
        });

        // Finalize reward consumption ONLY if an order actually applied it (not already seller-free)
        if (customerProfile && created.length > 0) {
          const primaryOrder = created[0] as Record<string, unknown>;
          const primaryOrderId = String(primaryOrder.id || '');
          const actualWaived = Number(primaryOrder.deliveryRewardDiscount || 0);
          await finalizeRewardOnOrderCreated({
            customerId: customerProfile.customerId,
            orderId: primaryOrderId,
            appliedReward: actualWaived > 0 ? appliedReward : null,
            waivedAmount: actualWaived,
          });
        }
        return created;
      };

      const activeCustomer = customerSession
        ? await getCustomerProfileById(customerSession.customerId)
        : null;
      const validCustomer =
        activeCustomer && activeCustomer.accountStatus === 'active'
          ? activeCustomer
          : null;

      const created = validCustomer
        ? await withCustomerLock(validCustomer.customerId, () =>
            executeOrder(validCustomer),
          )
        : await executeOrder(null);

      // Post-order ONLY: trigger automated WhatsApp coupon notification once per order/batch
      if (created.length > 0) {
        const primaryOrder = created[0] as Record<string, unknown>;
        const appliedCode =
          typeof primaryOrder.couponCodeApplied === 'string'
            ? primaryOrder.couponCodeApplied
            : '';
        const resolvedPartner = appliedCode
          ? resolvePartnerCoupon(appliedCode)
          : null;
        if (
          resolvedPartner?.valid &&
          resolvedPartner.canonicalCode &&
          resolvedPartner.owner &&
          resolvedPartner.whatsappLocal &&
          resolvedPartner.whatsappE164
        ) {
          const totalEligiblePurchase = created.reduce(
            (sum, ord) =>
              sum +
              Math.max(
                0,
                Number(
                  (ord as Record<string, unknown>).originalProductTotal ??
                    (ord as Record<string, unknown>).subtotalAmount ??
                    0,
                ),
              ),
            0,
          );
          const totalCouponDiscount = created.reduce(
            (sum, ord) =>
              sum +
              Math.max(
                0,
                Number(
                  (ord as Record<string, unknown>).couponDiscountAmount ?? 0,
                ),
              ),
            0,
          );
          const commissionAmount = Math.round(totalEligiblePurchase * 0.02);
          const batchOrderNumbers = created
            .map((ord) => String((ord as Record<string, unknown>).orderNumber || ''))
            .filter(Boolean)
            .join(', ');
          const idempotencyKey =
            String(primaryOrder.orderGroupId || '') ||
            String(primaryOrder.id || '');

          try {
            await recordAndDispatchCouponNotification({
              idempotencyKey,
              orderId: String(primaryOrder.id || ''),
              orderNumber:
                batchOrderNumbers || String(primaryOrder.orderNumber || ''),
              ...(typeof primaryOrder.orderGroupId === 'string'
                ? {orderGroupId: primaryOrder.orderGroupId}
                : {}),
              couponCode: resolvedPartner.canonicalCode,
              couponInputRaw: String(primaryOrder.couponInputRaw || appliedCode),
              couponOwner: resolvedPartner.owner,
              recipientPhoneLocal: resolvedPartner.whatsappLocal,
              recipientPhoneE164: resolvedPartner.whatsappE164,
              customerName: String(primaryOrder.customerName || 'Customer'),
              eligiblePurchaseAmount: totalEligiblePurchase,
              couponDiscountAmount: totalCouponDiscount,
              commissionAmount,
            });
          } catch (notifErr) {
            console.error('Coupon notification enqueue error:', notifErr);
          }
        }
      }

      res.status(201).json({orders: created});
    } catch (err) {
      const message =
        err instanceof Error ? err.message : 'অর্ডার তৈরি করা যায়নি।';
      res.status(400).json({error: message});
    }
  });

  // Authoritative Server-Side Coupon Validation & 2% Discount Preview
  app.post('/api/coupons/validate', requireCsrf, async (req, res) => {
    const ip = getClientIp(req);
    if (!checkRateLimit(`coupon_val:${ip}`, 40, 60 * 1000)) {
      res.status(429).json({
        valid: false,
        error: 'অনেকবার চেষ্টা করা হয়েছে। অনুগ্রহ করে একটু পর আবার চেষ্টা করুন।',
      });
      return;
    }
    try {
      const result = await previewCouponCheckoutServer({
        couponCode: typeof req.body?.couponCode === 'string' ? req.body.couponCode : '',
        items: Array.isArray(req.body?.items) ? req.body.items : [],
        applyWinterOffer: Boolean(req.body?.applyWinterOffer),
      });
      if (!result.valid) {
        res.status(400).json(result);
        return;
      }
      res.json(result);
    } catch (err) {
      console.error('Coupon validation error:', err);
      res.status(500).json({
        valid: false,
        error: 'কুপন কোড যাচাই করা যায়নি। আবার চেষ্টা করুন।',
      });
    }
  });

  // =========================================================================
  // Customer Authentication, Account, Referral & Checkout Preview Routes
  // =========================================================================
  app.get('/api/referrals/validate', async (req, res) => {
    const ip = getClientIp(req);
    if (!checkRateLimit(`ref_val:${ip}`, 30, 60 * 1000)) {
      res.status(429).json({error: 'অনেকবার চেষ্টা করা হয়েছে। একটু পর চেষ্টা করুন।'});
      return;
    }
    try {
      const code = typeof req.query.code === 'string' ? req.query.code : '';
      const result = await validateReferralCodePublic(code);
      res.json(result);
    } catch {
      res.status(500).json({valid: false, code: ''});
    }
  });

  app.post('/api/customer/register', requireCsrf, async (req, res) => {
    const ip = getClientIp(req);
    if (!checkRateLimit(`cust_reg:${ip}`, 10, 15 * 60 * 1000)) {
      res.status(429).json({
        error: 'অনেকবার রেজিস্ট্রেশন চেষ্টা করা হয়েছে। ১৫ মিনিট পর আবার চেষ্টা করুন।',
      });
      return;
    }
    try {
      const {customer, referralApplied} = await registerCustomerAccount({
        name: String(req.body?.name || ''),
        phone: String(req.body?.phone || ''),
        password: String(req.body?.password || ''),
        referralCode:
          typeof req.body?.referralCode === 'string'
            ? req.body.referralCode
            : undefined,
      });
      setCustomerSessionCookie(req, res, customer.customerId);
      const summary = await getCustomerReferralSummary(customer.customerId);
      res.status(201).json({customer, referralApplied, summary});
    } catch (err) {
      if (err instanceof CustomerAuthError) {
        res.status(err.status).json({error: err.message, code: err.code});
        return;
      }
      console.error('Customer register error:', err);
      res.status(500).json({error: 'অ্যাকাউন্ট তৈরি করা যায়নি। আবার চেষ্টা করুন।'});
    }
  });

  app.post('/api/customer/login', requireCsrf, async (req, res) => {
    const ip = getClientIp(req);
    const phoneKey = normalizeBdPhone(String(req.body?.phone || ''));
    if (
      !checkRateLimit(`cust_login_ip:${ip}`, 20, 15 * 60 * 1000) ||
      (phoneKey && !checkRateLimit(`cust_login_phone:${phoneKey}`, 10, 15 * 60 * 1000))
    ) {
      res.status(429).json({
        error: 'অনেকবার ভুল চেষ্টা করা হয়েছে। ১৫ মিনিট পর আবার চেষ্টা করুন।',
      });
      return;
    }
    try {
      const customer = await authenticateCustomer({
        phone: String(req.body?.phone || ''),
        password: String(req.body?.password || ''),
      });
      setCustomerSessionCookie(req, res, customer.customerId);
      const summary = await getCustomerReferralSummary(customer.customerId);
      res.json({customer, summary});
    } catch (err) {
      if (err instanceof CustomerAuthError) {
        res.status(err.status).json({error: err.message, code: err.code});
        return;
      }
      console.error('Customer login error:', err);
      res.status(500).json({error: 'লগইন করা যায়নি। আবার চেষ্টা করুন।'});
    }
  });

  app.post('/api/customer/logout', requireCsrf, (req, res) => {
    clearCustomerSessionCookie(req, res);
    res.json({loggedOut: true});
  });

  app.get('/api/customer/me', async (req, res) => {
    try {
      const session = readCustomerSession(req);
      if (!session) {
        res.json({authenticated: false, customer: null, summary: null});
        return;
      }
      const customer = await getCustomerProfileById(session.customerId);
      if (!customer || customer.accountStatus === 'suspended') {
        clearCustomerSessionCookie(req, res);
        res.json({authenticated: false, customer: null, summary: null});
        return;
      }
      const summary = await getCustomerReferralSummary(customer.customerId);
      res.json({authenticated: true, customer, summary});
    } catch {
      res.status(500).json({error: 'অ্যাকাউন্ট তথ্য লোড করা যায়নি।'});
    }
  });

  app.patch(
    '/api/customer/profile',
    requireCsrf,
    requireCustomerAuth,
    async (req: AuthedCustomerRequest, res) => {
      try {
        const customer = await updateCustomerProfileName(
          req.customerProfile!.customerId,
          String(req.body?.name || ''),
        );
        res.json({customer});
      } catch (err) {
        if (err instanceof CustomerAuthError) {
          res.status(err.status).json({error: err.message, code: err.code});
          return;
        }
        res.status(500).json({error: 'প্রোফাইল আপডেট করা যায়নি।'});
      }
    },
  );

  app.post(
    '/api/customer/password',
    requireCsrf,
    requireCustomerAuth,
    async (req: AuthedCustomerRequest, res) => {
      try {
        await changeCustomerPassword(
          req.customerProfile!.customerId,
          String(req.body?.currentPassword || ''),
          String(req.body?.newPassword || ''),
        );
        res.json({updated: true});
      } catch (err) {
        if (err instanceof CustomerAuthError) {
          res.status(err.status).json({error: err.message, code: err.code});
          return;
        }
        res.status(500).json({error: 'পাসওয়ার্ড পরিবর্তন করা যায়নি।'});
      }
    },
  );

  app.get(
    '/api/customer/orders',
    requireCustomerAuth,
    async (req: AuthedCustomerRequest, res) => {
      try {
        const orders = await listCustomerOrders(
          req.customerProfile!.customerId,
          req.customerProfile!.phone,
        );
        res.json({orders});
      } catch (err) {
        console.error('Customer orders error:', err);
        res.status(500).json({error: 'অর্ডার তালিকা লোড করা যায়নি।'});
      }
    },
  );

  app.get(
    '/api/customer/referrals',
    requireCustomerAuth,
    async (req: AuthedCustomerRequest, res) => {
      try {
        const summary = await getCustomerReferralSummary(
          req.customerProfile!.customerId,
        );
        res.json(summary);
      } catch (err) {
        console.error('Customer referrals error:', err);
        res.status(500).json({error: 'রেফারেল তথ্য লোড করা যায়নি।'});
      }
    },
  );

  app.post('/api/checkout/delivery-preview', requireCsrf, async (req, res) => {
    try {
      const session = readCustomerSession(req);
      const preview = await previewDeliveryEligibility({
        customerId: session?.customerId,
        phoneNumber:
          typeof req.body?.phoneNumber === 'string'
            ? req.body.phoneNumber
            : undefined,
        baseDeliveryCharge: Number(req.body?.baseDeliveryCharge) || 0,
        alreadyFree: Boolean(req.body?.alreadyFree),
      });
      res.json(preview);
    } catch (err) {
      console.error('Delivery preview error:', err);
      res.status(500).json({error: 'ডেলিভারি সুবিধা যাচাই করা যায়নি।'});
    }
  });

  // =========================================================================
  // Seller Authentication Routes (Strict Isolation, No Public Quick Upload)
  // =========================================================================
  app.post('/api/seller/verify', (_req, res) => {
    res.status(410).json({
      error:
        'মার্চেন্ট পিন লগইন বন্ধ করা হয়েছে। দয়া করে WhatsApp নম্বর ও পাসওয়ার্ড দিয়ে /seller/login-এ লগইন করুন।',
    });
  });

  app.post('/api/seller/register', requireCsrf, async (req, res) => {
    const ip = getClientIp(req);
    if (!checkRateLimit(`reg:${ip}`, 10, 15 * 60 * 1000)) {
      res.status(429).json({
        error: 'অনেকবার চেষ্টা করা হয়েছে। কিছুক্ষণ পর আবার চেষ্টা করুন।',
      });
      return;
    }

    try {
      const profile = await registerSellerAccount({
        shopName: String(req.body?.shopName || ''),
        ownerName: String(req.body?.ownerName || ''),
        phone: String(req.body?.phone || ''),
        pickupLocationLabel: String(req.body?.pickupLocationLabel || ''),
        pickupCoords:
          req.body?.pickupCoords &&
          typeof req.body.pickupCoords.lat === 'number' &&
          typeof req.body.pickupCoords.lng === 'number'
            ? {
                lat: req.body.pickupCoords.lat,
                lng: req.body.pickupCoords.lng,
              }
            : undefined,
        pickupLocationSelection: req.body?.pickupLocationSelection,
        password: String(req.body?.password || ''),
        confirmPassword:
          typeof req.body?.confirmPassword === 'string' &&
          req.body.confirmPassword.length > 0
            ? String(req.body.confirmPassword)
            : undefined,
      });
      setSellerSessionCookie(req, res, profile.sellerId);
      res.status(201).json({seller: profile});
    } catch (err) {
      const message =
        err instanceof Error ? err.message : 'রেজিস্ট্রেশন সম্পন্ন করা যায়নি।';
      res.status(400).json({error: message});
    }
  });

  app.post('/api/seller/login', requireCsrf, async (req, res) => {
    const ip = getClientIp(req);
    const phoneKey = normalizeBdPhone(String(req.body?.phone || ''));
    if (!checkRateLimit(`login:${ip}:${phoneKey}`, 12, 10 * 60 * 1000)) {
      res.status(429).json({
        error: 'অনেকবার ভুল চেষ্টা হয়েছে। ১০ মিনিট পর আবার চেষ্টা করুন।',
        code: 'RATE_LIMITED',
      });
      return;
    }

    try {
      const profile = await authenticateSeller({
        phone: String(req.body?.phone || ''),
        password: String(req.body?.password || ''),
      });
      setSellerSessionCookie(req, res, profile.sellerId);
      res.json({seller: profile});
    } catch (err) {
      if (err instanceof SellerAuthError) {
        res.status(err.status).json({error: err.message, code: err.code});
        return;
      }
      const message =
        err instanceof Error ? err.message : 'লগইন করা যায়নি।';
      const status = message.includes('স্থগিত') ? 403 : 401;
      res.status(status).json({error: message});
    }
  });

  app.post('/api/seller/logout', requireCsrf, (req, res) => {
    clearSellerSessionCookie(req, res);
    res.json({loggedOut: true});
  });

  app.get('/api/seller/me', requireSellerAuth, async (req: AuthedSellerRequest, res) => {
    const settings = await getMarketplaceSettings();
    res.json({
      seller: req.sellerProfile,
      commissionRate: settings.commissionRate,
      categories: Array.from(
        new Set([...BASE_CATEGORIES, ...settings.customCategories]),
      ),
    });
  });

  app.patch(
    '/api/seller/profile',
    requireCsrf,
    requireSellerAuth,
    async (req: AuthedSellerRequest, res) => {
      try {
        const updated = await updateSellerProfile(req.sellerProfile!.sellerId, {
          shopName:
            typeof req.body?.shopName === 'string'
              ? req.body.shopName
              : undefined,
          ownerName:
            typeof req.body?.ownerName === 'string'
              ? req.body.ownerName
              : undefined,
          phone:
            typeof req.body?.phone === 'string' ? req.body.phone : undefined,
          currentPin:
            typeof req.body?.currentPin === 'string'
              ? req.body.currentPin
              : typeof req.body?.currentPassword === 'string'
                ? req.body.currentPassword
                : undefined,
          pickupLocationLabel:
            typeof req.body?.pickupLocationLabel === 'string'
              ? req.body.pickupLocationLabel
              : undefined,
          pickupCoords: req.body?.pickupCoords,
          pickupLocationSelection: req.body?.pickupLocationSelection,
        });
        res.json({seller: updated});
      } catch (err) {
        const message =
          err instanceof Error ? err.message : 'প্রোফাইল আপডেট করা যায়নি।';
        res.status(400).json({error: message});
      }
    },
  );

  // Seller Dashboard & Financial Summary
  app.get(
    '/api/seller/dashboard',
    requireSellerAuth,
    async (req: AuthedSellerRequest, res) => {
      try {
        const summary = await getSellerDashboardSummary(
          req.sellerProfile!.sellerId,
        );
        res.json({seller: req.sellerProfile, summary});
      } catch (err) {
        console.error('Seller dashboard error:', err);
        res.status(500).json({error: 'ড্যাশবোর্ড তথ্য লোড করা যায়নি।'});
      }
    },
  );

  // Seller Products (Strict ownership enforced via req.sellerProfile.sellerId)
  app.get(
    '/api/seller/products',
    requireSellerAuth,
    async (req: AuthedSellerRequest, res) => {
      try {
        const products = await listSellerProducts(req.sellerProfile!.sellerId);
        res.json({products});
      } catch (err) {
        console.error('Seller list products error:', err);
        res.status(500).json({error: 'পণ্য তালিকা লোড করা যায়নি।'});
      }
    },
  );

  app.get(
    '/api/seller/products/:id',
    requireSellerAuth,
    async (req: AuthedSellerRequest, res) => {
      try {
        const product = await getSellerProductById(
          req.sellerProfile!.sellerId,
          req.params.id,
        );
        if (!product) {
          res.status(404).json({error: 'পণ্যটি পাওয়া যায়নি।'});
          return;
        }
        res.json({product});
      } catch (err) {
        if (err instanceof Error && err.message === 'FORBIDDEN') {
          res.status(403).json({error: 'এই পণ্যটি দেখার অনুমতি নেই।'});
          return;
        }
        console.error('Seller get product error:', err);
        res.status(500).json({error: 'পণ্যের তথ্য লোড করা যায়নি।'});
      }
    },
  );

  app.post(
    '/api/seller/products',
    requireCsrf,
    requireSellerAuth,
    async (req: AuthedSellerRequest, res) => {
      try {
        const product = await createSellerProductServer(req.sellerProfile!, {
          name: String(req.body?.name || ''),
          price: Number(req.body?.price),
          originalPrice:
            req.body?.originalPrice !== undefined &&
            req.body?.originalPrice !== ''
              ? Number(req.body.originalPrice)
              : undefined,
          category: String(req.body?.category || ''),
          description:
            typeof req.body?.description === 'string'
              ? req.body.description
              : '',
          images: Array.isArray(req.body?.images) ? req.body.images : [],
          sizes: Array.isArray(req.body?.sizes) ? req.body.sizes : undefined,
          colors: Array.isArray(req.body?.colors) ? req.body.colors : undefined,
          specNote:
            typeof req.body?.specNote === 'string'
              ? req.body.specNote
              : undefined,
          inStock: req.body?.inStock !== false,
          limitedStock: Boolean(req.body?.limitedStock),
          videoUrl:
            typeof req.body?.videoUrl === 'string'
              ? req.body.videoUrl
              : undefined,
          videoDurationSec:
            req.body?.videoDurationSec !== undefined
              ? Number(req.body.videoDurationSec)
              : undefined,
          customSizeNote:
            typeof req.body?.customSizeNote === 'string'
              ? req.body.customSizeNote
              : undefined,
          sellerSponsoredFreeDelivery: Boolean(
            req.body?.sellerSponsoredFreeDelivery,
          ),
          nameBn:
            typeof req.body?.nameBn === 'string' ? req.body.nameBn : undefined,
          nameEn:
            typeof req.body?.nameEn === 'string' ? req.body.nameEn : undefined,
          descriptionBn:
            typeof req.body?.descriptionBn === 'string'
              ? req.body.descriptionBn
              : undefined,
          descriptionEn:
            typeof req.body?.descriptionEn === 'string'
              ? req.body.descriptionEn
              : undefined,
          specNoteBn:
            typeof req.body?.specNoteBn === 'string'
              ? req.body.specNoteBn
              : undefined,
          specNoteEn:
            typeof req.body?.specNoteEn === 'string'
              ? req.body.specNoteEn
              : undefined,
        });
        res.status(201).json({product});
      } catch (err) {
        const message =
          err instanceof Error ? err.message : 'পণ্য পাবলিশ করা যায়নি।';
        res.status(400).json({error: message});
      }
    },
  );

  app.patch(
    '/api/seller/products/:id',
    requireCsrf,
    requireSellerAuth,
    async (req: AuthedSellerRequest, res) => {
      try {
        const updated = await updateSellerProductServer(
          req.sellerProfile!,
          req.params.id,
          {
            name:
              typeof req.body?.name === 'string' ? req.body.name : undefined,
            price:
              req.body?.price !== undefined ? Number(req.body.price) : undefined,
            originalPrice:
              req.body?.originalPrice !== undefined
                ? Number(req.body.originalPrice) || 0
                : undefined,
            category:
              typeof req.body?.category === 'string'
                ? req.body.category
                : undefined,
            description:
              typeof req.body?.description === 'string'
                ? req.body.description
                : undefined,
            images: Array.isArray(req.body?.images)
              ? req.body.images
              : undefined,
            sizes: Array.isArray(req.body?.sizes) ? req.body.sizes : undefined,
            colors: Array.isArray(req.body?.colors)
              ? req.body.colors
              : undefined,
            specNote:
              typeof req.body?.specNote === 'string'
                ? req.body.specNote
                : undefined,
            inStock:
              typeof req.body?.inStock === 'boolean'
                ? req.body.inStock
                : undefined,
            limitedStock:
              typeof req.body?.limitedStock === 'boolean'
                ? req.body.limitedStock
                : undefined,
            videoUrl:
              typeof req.body?.videoUrl === 'string'
                ? req.body.videoUrl
                : undefined,
            videoDurationSec:
              req.body?.videoDurationSec !== undefined
                ? Number(req.body.videoDurationSec)
                : undefined,
            customSizeNote:
              typeof req.body?.customSizeNote === 'string'
                ? req.body.customSizeNote
                : undefined,
            sellerSponsoredFreeDelivery:
              typeof req.body?.sellerSponsoredFreeDelivery === 'boolean'
                ? req.body.sellerSponsoredFreeDelivery
                : undefined,
            publicationStatus:
              req.body?.publicationStatus === 'active' ||
              req.body?.publicationStatus === 'archived'
                ? req.body.publicationStatus
                : undefined,
            nameBn:
              typeof req.body?.nameBn === 'string'
                ? req.body.nameBn
                : undefined,
            nameEn:
              typeof req.body?.nameEn === 'string'
                ? req.body.nameEn
                : undefined,
            descriptionBn:
              typeof req.body?.descriptionBn === 'string'
                ? req.body.descriptionBn
                : undefined,
            descriptionEn:
              typeof req.body?.descriptionEn === 'string'
                ? req.body.descriptionEn
                : undefined,
            specNoteBn:
              typeof req.body?.specNoteBn === 'string'
                ? req.body.specNoteBn
                : undefined,
            specNoteEn:
              typeof req.body?.specNoteEn === 'string'
                ? req.body.specNoteEn
                : undefined,
          },
        );
        res.json({product: updated});
      } catch (err) {
        if (err instanceof Error && err.message === 'FORBIDDEN') {
          res.status(403).json({error: 'এই পণ্যটি পরিবর্তন করার অনুমতি নেই।'});
          return;
        }
        if (err instanceof Error && err.message === 'NOT_FOUND') {
          res.status(404).json({error: 'পণ্যটি পাওয়া যায়নি।'});
          return;
        }
        const message =
          err instanceof Error ? err.message : 'পণ্য আপডেট করা যায়নি।';
        res.status(400).json({error: message});
      }
    },
  );

  app.delete(
    '/api/seller/products/:id',
    requireCsrf,
    requireSellerAuth,
    async (req: AuthedSellerRequest, res) => {
      try {
        await archiveSellerProductServer(
          req.sellerProfile!.sellerId,
          req.params.id,
        );
        res.json({archived: true});
      } catch (err) {
        if (err instanceof Error && err.message === 'FORBIDDEN') {
          res.status(403).json({error: 'এই পণ্যটি আর্কাইভ করার অনুমতি নেই।'});
          return;
        }
        if (err instanceof Error && err.message === 'NOT_FOUND') {
          res.status(404).json({error: 'পণ্যটি পাওয়া যায়নি।'});
          return;
        }
        console.error('Seller archive product error:', err);
        res.status(500).json({error: 'পণ্য আর্কাইভ করা যায়নি।'});
      }
    },
  );

  // Seller Orders & Fulfillment Status Workflow
  app.get(
    '/api/seller/orders/pending-count',
    requireSellerAuth,
    async (req: AuthedSellerRequest, res) => {
      try {
        const pendingCount = await getSellerPendingOrderCount(
          req.sellerProfile!.sellerId,
        );
        res.json({pendingCount});
      } catch (err) {
        console.error('Seller pending count error:', err);
        res.status(500).json({error: 'পেন্ডিং অর্ডার সংখ্যা লোড করা যায়নি।'});
      }
    },
  );

  app.get(
    '/api/seller/orders',
    requireSellerAuth,
    async (req: AuthedSellerRequest, res) => {
      try {
        const orderItems = await listSellerOrderItems(
          req.sellerProfile!.sellerId,
        );
        res.json({orderItems});
      } catch (err) {
        console.error('Seller orders error:', err);
        res.status(500).json({error: 'অর্ডার লোড করা যায়নি।'});
      }
    },
  );

  app.patch(
    '/api/seller/order-items/:id/status',
    requireCsrf,
    requireSellerAuth,
    async (req: AuthedSellerRequest, res) => {
      try {
        const rawStatus = String(req.body?.status || '') as FulfillmentStatus;
        const allowedStatuses = new Set<FulfillmentStatus>([
          'Pending',
          'Packed',
          'Handed to Rider',
          'Delivered',
        ]);
        if (!allowedStatuses.has(rawStatus)) {
          res.status(400).json({error: 'অবৈধ অর্ডার স্ট্যাটাস।'});
          return;
        }
        const updated = await updateSellerOrderItemStatus(
          req.sellerProfile!.sellerId,
          req.params.id,
          rawStatus,
        );
        if (rawStatus === 'Delivered' && updated.orderId) {
          try {
            await handleOrderDeliveredForReferral({
              orderId: updated.orderId,
              customerPhone: updated.customerPhone,
            });
          } catch (refErr) {
            console.error('Referral delivery trigger error:', refErr);
          }
        }
        res.json({orderItem: updated});
      } catch (err) {
        if (err instanceof Error && err.message === 'FORBIDDEN') {
          res.status(403).json({error: 'এই অর্ডারটি পরিবর্তন করার অনুমতি নেই।'});
          return;
        }
        if (err instanceof Error && err.message === 'NOT_FOUND') {
          res.status(404).json({error: 'অর্ডার আইটেম পাওয়া যায়নি।'});
          return;
        }
        const message =
          err instanceof Error ? err.message : 'অর্ডার স্ট্যাটাস আপডেট করা যায়নি।';
        res.status(400).json({error: message});
      }
    },
  );

  // Seller Transactions Ledger
  app.get(
    '/api/seller/transactions',
    requireSellerAuth,
    async (req: AuthedSellerRequest, res) => {
      try {
        const transactions = await listSellerTransactions(
          req.sellerProfile!.sellerId,
        );
        res.json({transactions});
      } catch (err) {
        console.error('Seller transactions error:', err);
        res.status(500).json({error: 'লেনদেন তালিকা লোড করা যায়নি।'});
      }
    },
  );

  // =========================================================================
  // Admin Routes (Strictly Isolated from Seller Permissions)
  // =========================================================================
  app.post('/api/admin/verify', requireCsrf, (req, res) => {
    const ip = getClientIp(req);
    if (!checkRateLimit(`admin-login:${ip}`, 10, 10 * 60 * 1000)) {
      res.status(429).json({
        error: 'অনেকবার চেষ্টা হয়েছে। কিছুক্ষণ পর আবার চেষ্টা করুন।',
      });
      return;
    }

    const raw =
      typeof req.body?.pin === 'string'
        ? req.body.pin
        : typeof req.body?.password === 'string'
          ? req.body.password
          : '';
    if (!safeSecretEqual(toEnglishDigits(raw.trim()), toEnglishDigits(ADMIN_PIN))) {
      res.status(401).json({error: 'অ্যাডমিন পিন সঠিক নয়! আবার চেষ্টা করুন।'});
      return;
    }
    setAdminSessionCookie(req, res);
    res.json({authenticated: true});
  });

  app.post('/api/admin/logout', requireCsrf, (req, res) => {
    clearAdminSessionCookie(req, res);
    res.json({loggedOut: true});
  });

  app.get('/api/admin/me', (req, res) => {
    res.json({authenticated: Boolean(readAdminSession(req))});
  });

  app.get('/api/admin/settings', requireAdminAuth, async (_req, res) => {
    try {
      const settings = await getMarketplaceSettings();
      res.json({
        ...settings,
        categories: Array.from(
          new Set([...BASE_CATEGORIES, ...settings.customCategories]),
        ),
      });
    } catch (err) {
      console.error('Admin settings error:', err);
      res.status(500).json({error: 'সেটিংস লোড করা যায়নি।'});
    }
  });

  app.patch(
    '/api/admin/settings',
    requireCsrf,
    requireAdminAuth,
    async (req, res) => {
      try {
        const updated = await updateMarketplaceSettings({
          commissionRate:
            req.body?.commissionRate !== undefined
              ? Number(req.body.commissionRate)
              : undefined,
          addCategory:
            typeof req.body?.addCategory === 'string'
              ? req.body.addCategory
              : undefined,
          removeCategory:
            typeof req.body?.removeCategory === 'string'
              ? req.body.removeCategory
              : undefined,
        });
        res.json({
          ...updated,
          categories: Array.from(
            new Set([...BASE_CATEGORIES, ...updated.customCategories]),
          ),
        });
      } catch (err) {
        const message =
          err instanceof Error ? err.message : 'সেটিংস আপডেট করা যায়নি।';
        res.status(400).json({error: message});
      }
    },
  );

  app.get('/api/admin/sellers', requireAdminAuth, async (_req, res) => {
    try {
      const sellers = await listAllSellersAdmin();
      res.json({sellers});
    } catch (err) {
      console.error('Admin list sellers error:', err);
      res.status(500).json({error: 'মার্চেন্ট তালিকা লোড করা যায়নি।'});
    }
  });

  app.patch(
    '/api/admin/sellers/:id/status',
    requireCsrf,
    requireAdminAuth,
    async (req, res) => {
      try {
        const nextStatus =
          req.body?.accountStatus === 'suspended' ? 'suspended' : 'active';
        const seller = await updateSellerStatusAdmin(req.params.id, nextStatus);
        res.json({seller});
      } catch (err) {
        if (err instanceof Error && err.message === 'NOT_FOUND') {
          res.status(404).json({error: 'মার্চেন্ট পাওয়া যায়নি।'});
          return;
        }
        res.status(400).json({error: 'মার্চেন্ট স্ট্যাটাস আপডেট করা যায়নি।'});
      }
    },
  );

  app.get('/api/admin/order-items', requireAdminAuth, async (_req, res) => {
    try {
      const orderItems = await listAllOrderItemsAdmin();
      res.json({orderItems});
    } catch (err) {
      console.error('Admin order items error:', err);
      res.status(500).json({error: 'অর্ডার আইটেম লোড করা যায়নি।'});
    }
  });

  app.post(
    '/api/admin/order-items/:id/settle',
    requireCsrf,
    requireAdminAuth,
    async (req, res) => {
      try {
        const orderItem = await markOrderItemSettlementPaidAdmin(req.params.id);
        res.json({orderItem});
      } catch (err) {
        if (err instanceof Error && err.message === 'NOT_FOUND') {
          res.status(404).json({error: 'অর্ডার আইটেম পাওয়া যায়নি।'});
          return;
        }
        res.status(400).json({error: 'সেটেলমেন্ট আপডেট করা যায়নি।'});
      }
    },
  );

  app.post(
    '/api/admin/order-items/:id/cancel',
    requireCsrf,
    requireAdminAuth,
    async (req, res) => {
      try {
        const orderItem = await cancelOrderItemAdmin(req.params.id);
        if (orderItem.orderId) {
          try {
            await handleOrderCancelledForReferral({orderId: orderItem.orderId});
          } catch (refErr) {
            console.error('Referral cancellation hook error:', refErr);
          }
        }
        res.json({orderItem});
      } catch (err) {
        if (err instanceof Error && err.message === 'NOT_FOUND') {
          res.status(404).json({error: 'অর্ডার আইটেম পাওয়া যায়নি।'});
          return;
        }
        res.status(400).json({error: 'অর্ডার বাতিল করা যায়নি।'});
      }
    },
  );

  // Admin Referral Management Routes
  app.get('/api/admin/referrals', requireAdminAuth, async (_req, res) => {
    try {
      const overview = await getAdminReferralsOverview();
      res.json(overview);
    } catch (err) {
      console.error('Admin referrals error:', err);
      res.status(500).json({error: 'রেফারেল তথ্য লোড করা যায়নি।'});
    }
  });

  app.post(
    '/api/admin/referrals/:id/resolve',
    requireCsrf,
    requireAdminAuth,
    async (req, res) => {
      try {
        const note = typeof req.body?.note === 'string' ? req.body.note : '';
        const referral = await adminResolveReferral(req.params.id, note);
        res.json({referral});
      } catch (err) {
        if (err instanceof CustomerAuthError) {
          res.status(err.status).json({error: err.message, code: err.code});
          return;
        }
        res.status(400).json({error: 'রেফারেল অনুমোদন করা যায়নি।'});
      }
    },
  );

  app.post(
    '/api/admin/referrals/:id/disable',
    requireCsrf,
    requireAdminAuth,
    async (req, res) => {
      try {
        const note = typeof req.body?.note === 'string' ? req.body.note : '';
        const referral = await adminDisableReferral(req.params.id, note);
        res.json({referral});
      } catch (err) {
        if (err instanceof CustomerAuthError) {
          res.status(err.status).json({error: err.message, code: err.code});
          return;
        }
        res.status(400).json({error: 'রেফারেল বন্ধ করা যায়নি।'});
      }
    },
  );

  // Admin Coupon Usage & WhatsApp Notification Monitoring Routes
  app.get('/api/admin/coupons', requireAdminAuth, async (_req, res) => {
    try {
      const overview = await listCouponNotificationsAdmin();
      res.json(overview);
    } catch (err) {
      console.error('Admin coupons error:', err);
      res.status(500).json({error: 'কুপন ও WhatsApp লগ লোড করা যায়নি।'});
    }
  });

  app.post(
    '/api/admin/coupons/:id/retry',
    requireCsrf,
    requireAdminAuth,
    async (req, res) => {
      try {
        const record = await retryCouponNotificationAdmin(req.params.id);
        res.json({record});
      } catch (err) {
        if (err instanceof Error && err.message === 'NOT_FOUND') {
          res.status(404).json({error: 'নোটিফিকেশন রেকর্ডটি পাওয়া যায়নি।'});
          return;
        }
        res.status(500).json({
          error:
            err instanceof Error
              ? err.message
              : 'WhatsApp নোটিফিকেশন পুনরায় পাঠানো যায়নি।',
        });
      }
    },
  );

  // Automatic Bangla <-> English product translation on seller upload
  app.post('/api/translate-product', requireCsrf, async (req, res) => {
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
        nameBn:
          typeof parsed.nameBn === 'string' && parsed.nameBn.trim()
            ? parsed.nameBn.trim()
            : name,
        nameEn:
          typeof parsed.nameEn === 'string' && parsed.nameEn.trim()
            ? parsed.nameEn.trim()
            : name,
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

  // =========================================================================
  // Homepage Visitor Feedback Routes
  // =========================================================================
  app.post('/api/feedback', requireCsrf, async (req, res) => {
    const ip = getClientIp(req);
    if (!checkRateLimit(`feedback:${ip}`, 15, 10 * 60 * 1000)) {
      res.status(429).json({
        error: 'অনেকবার মতামত পাঠানো হয়েছে। কিছুক্ষণ পর আবার চেষ্টা করুন।',
      });
      return;
    }
    try {
      const feedback = await createSiteFeedbackServer({
        topics: req.body?.topics,
        note: req.body?.note,
        name: req.body?.name,
      });
      res.status(201).json({feedback});
    } catch (err) {
      const message =
        err instanceof Error ? err.message : 'মতামত সংরক্ষণ করা যায়নি।';
      res.status(400).json({error: message});
    }
  });

  app.get('/api/admin/feedback', requireAdminAuth, async (_req, res) => {
    try {
      const feedback = await listSiteFeedbackAdmin();
      res.json({feedback});
    } catch (err) {
      console.error('Admin feedback list error:', err);
      res.status(500).json({error: 'মতামত লোড করা যায়নি।'});
    }
  });

  // Explicit JSON 404 for unknown API endpoints
  app.all('/api/*', (_req, res) => {
    res.status(404).json({error: 'API route not found.'});
  });

  // Dev vs Prod SPA serving (handles /, /catalog, /product/:id, /checkout, /seller, /seller/*, /nadman-control)
  const isProd = process.env.NODE_ENV === 'production';
  if (!isProd) {
    const {createServer: createViteServer} = await import('vite');
    const vite = await createViteServer({
      server: {middlewareMode: true, hmr: false, ws: false},
      appType: 'spa',
    });
    // Vite 8 still injects /@vite/client and unconditionally connects to port 24678
    // even when hmr: false and ws: false in middleware mode.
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
