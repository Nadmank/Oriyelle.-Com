import type {ClothingItem, FulfillmentStatus, SellerOrderItem, SellerTransaction} from '../../types';

export type SellerViewId =
  | 'login'
  | 'register'
  | 'dashboard'
  | 'products'
  | 'orders'
  | 'inventory'
  | 'analytics'
  | 'earnings'
  | 'profile'
  | 'notifications'
  | 'support'
  | 'settings'
  | 'product-new'
  | 'product-edit';

export type SellerRoute =
  | {view: Exclude<SellerViewId, 'product-edit'>}
  | {view: 'product-edit'; productId: string};

export interface SellerNotificationItem {
  id: string;
  kind: 'order' | 'stock' | 'payment' | 'update';
  titleBn: string;
  titleEn: string;
  bodyBn: string;
  bodyEn: string;
  createdAt: string;
  targetView: Exclude<SellerViewId, 'login' | 'register' | 'product-new' | 'product-edit'>;
  severity: 'info' | 'warning' | 'success' | 'danger';
}

export function parseSellerRoute(pathname: string): SellerRoute {
  const clean = pathname.replace(/\/+$/, '') || '/seller';
  if (clean === '/seller/login') return {view: 'login'};
  if (clean === '/seller/register') return {view: 'register'};
  if (clean === '/seller/dashboard') return {view: 'dashboard'};
  if (clean === '/seller/orders') return {view: 'orders'};
  if (clean === '/seller/shop' || clean === '/seller/products') {
    return {view: 'products'};
  }
  if (clean === '/seller/products/new') return {view: 'product-new'};
  if (clean.startsWith('/seller/products/edit/')) {
    const productId = decodeURIComponent(
      clean.slice('/seller/products/edit/'.length),
    );
    if (productId) return {view: 'product-edit', productId};
  }
  if (clean === '/seller/inventory') return {view: 'inventory'};
  if (clean === '/seller/analytics') return {view: 'analytics'};
  if (clean === '/seller/earnings' || clean === '/seller/ledger') {
    return {view: 'earnings'};
  }
  if (clean === '/seller/profile' || clean === '/seller/account') {
    return {view: 'profile'};
  }
  if (clean === '/seller/notifications') return {view: 'notifications'};
  if (clean === '/seller/support') return {view: 'support'};
  if (clean === '/seller/settings') return {view: 'settings'};
  return {view: 'dashboard'};
}

export function buildSellerPath(route: SellerRoute): string {
  switch (route.view) {
    case 'login':
      return '/seller/login';
    case 'register':
      return '/seller/register';
    case 'dashboard':
      return '/seller/dashboard';
    case 'orders':
      return '/seller/orders';
    case 'products':
      return '/seller/products';
    case 'product-new':
      return '/seller/products/new';
    case 'product-edit':
      return `/seller/products/edit/${encodeURIComponent(route.productId)}`;
    case 'inventory':
      return '/seller/inventory';
    case 'analytics':
      return '/seller/analytics';
    case 'earnings':
      return '/seller/earnings';
    case 'profile':
      return '/seller/profile';
    case 'notifications':
      return '/seller/notifications';
    case 'support':
      return '/seller/support';
    case 'settings':
      return '/seller/settings';
  }
}

export const NEXT_STATUS_MAP: Record<
  FulfillmentStatus,
  Exclude<FulfillmentStatus, 'Cancelled'> | null
> = {
  Pending: 'Packed',
  Packed: 'Handed to Rider',
  'Handed to Rider': 'Delivered',
  Delivered: null,
  Cancelled: null,
};

export function getStatusLabel(
  status: FulfillmentStatus,
  isBn: boolean,
): string {
  if (!isBn) return status;
  switch (status) {
    case 'Pending':
      return 'নতুন (Pending)';
    case 'Packed':
      return 'প্যাক করা (Packed)';
    case 'Handed to Rider':
      return 'রাইডারের কাছে';
    case 'Delivered':
      return 'ডেলিভারড';
    case 'Cancelled':
      return 'বাতিল';
  }
}

export function getStatusBadgeStyles(status: FulfillmentStatus): {
  bg: string;
  text: string;
  border: string;
} {
  switch (status) {
    case 'Pending':
      return {
        bg: 'bg-[#FFFBEB]',
        text: 'text-[#B45309]',
        border: 'border-[#FDE68A]',
      };
    case 'Packed':
      return {
        bg: 'bg-[#EFF6FF]',
        text: 'text-[#1D4ED8]',
        border: 'border-[#BFDBFE]',
      };
    case 'Handed to Rider':
      return {
        bg: 'bg-[#F5F3FF]',
        text: 'text-[#6D28D9]',
        border: 'border-[#DDD6FE]',
      };
    case 'Delivered':
      return {
        bg: 'bg-[#F0FDF4]',
        text: 'text-[#15803D]',
        border: 'border-[#BBF7D0]',
      };
    case 'Cancelled':
      return {
        bg: 'bg-[#FEF2F2]',
        text: 'text-[#DC2626]',
        border: 'border-[#FECACA]',
      };
  }
}

export function formatMerchantDateTime(iso: string, isBn = false): string {
  try {
    return new Date(iso).toLocaleString(isBn ? 'bn-BD' : 'en-BD', {
      day: '2-digit',
      month: 'short',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return iso;
  }
}

export function formatMerchantDateShort(iso: string, isBn = false): string {
  try {
    return new Date(iso).toLocaleDateString(isBn ? 'bn-BD' : 'en-BD', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    });
  } catch {
    return iso;
  }
}

export interface DailySeriesBucket {
  dateKey: string;
  label: string;
  revenue: number;
  orders: number;
}

/**
 * Aggregates real SellerOrderItem records into continuous daily buckets
 * over the past N days (excluding Cancelled orders from revenue).
 */
export function buildDailyTrendSeries(
  orderItems: SellerOrderItem[],
  days = 7,
): DailySeriesBucket[] {
  const now = new Date();
  const buckets = new Map<string, DailySeriesBucket>();

  for (let i = days - 1; i >= 0; i -= 1) {
    const d = new Date(now);
    d.setHours(0, 0, 0, 0);
    d.setDate(d.getDate() - i);
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    const label = d.toLocaleDateString('en-US', {
      month: 'short',
      day: 'numeric',
    });
    buckets.set(key, {dateKey: key, label, revenue: 0, orders: 0});
  }

  for (const item of orderItems) {
    const parsed = new Date(item.createdAt);
    if (Number.isNaN(parsed.getTime())) continue;
    const key = `${parsed.getFullYear()}-${String(parsed.getMonth() + 1).padStart(2, '0')}-${String(parsed.getDate()).padStart(2, '0')}`;
    const bucket = buckets.get(key);
    if (!bucket) continue;
    bucket.orders += 1;
    if (item.fulfillmentStatus !== 'Cancelled') {
      bucket.revenue += Number(item.grossAmount) || 0;
    }
  }

  return Array.from(buckets.values());
}

/**
 * Computes real 7-day percentage delta only when the previous 7-day window
 * has real historical data (> 0), never fabricating comparisons.
 */
export function computeRealPeriodComparison(
  orderItems: SellerOrderItem[],
): {
  salesDeltaPct: number | null;
  ordersDeltaPct: number | null;
} {
  const now = Date.now();
  const dayMs = 86_400_000;
  const currentStart = now - 7 * dayMs;
  const prevStart = now - 14 * dayMs;

  let curSales = 0;
  let prevSales = 0;
  let curOrders = 0;
  let prevOrders = 0;

  for (const oi of orderItems) {
    const t = Date.parse(oi.createdAt);
    if (Number.isNaN(t)) continue;
    const gross = oi.fulfillmentStatus !== 'Cancelled' ? Number(oi.grossAmount) || 0 : 0;
    if (t >= currentStart && t <= now) {
      curOrders += 1;
      curSales += gross;
    } else if (t >= prevStart && t < currentStart) {
      prevOrders += 1;
      prevSales += gross;
    }
  }

  return {
    salesDeltaPct:
      prevSales > 0 ? Math.round(((curSales - prevSales) / prevSales) * 100) : null,
    ordersDeltaPct:
      prevOrders > 0 ? Math.round(((curOrders - prevOrders) / prevOrders) * 100) : null,
  };
}

/**
 * Builds authentic notifications strictly from real orders, product stock state,
 * and settlement transactions.
 */
export function deriveRealMerchantNotifications(
  orderItems: SellerOrderItem[],
  products: ClothingItem[],
  transactions: SellerTransaction[],
): SellerNotificationItem[] {
  const list: SellerNotificationItem[] = [];

  for (const oi of orderItems) {
    if (oi.fulfillmentStatus === 'Pending') {
      list.push({
        id: `ord-pending-${oi.id}`,
        kind: 'order',
        titleBn: `নতুন অর্ডার ${oi.orderNumber}`,
        titleEn: `New Order ${oi.orderNumber}`,
        bodyBn: `${oi.customerName} · ${oi.productName} (×${oi.quantity}) প্যাক করার অপেক্ষায় আছে।`,
        bodyEn: `${oi.customerName} ordered ${oi.productName} (×${oi.quantity}). Ready to pack.`,
        createdAt: oi.createdAt,
        targetView: 'orders',
        severity: 'warning',
      });
    } else if (oi.fulfillmentStatus === 'Delivered' || oi.fulfillmentStatus === 'Cancelled') {
      list.push({
        id: `ord-status-${oi.id}-${oi.fulfillmentStatus}`,
        kind: 'update',
        titleBn:
          oi.fulfillmentStatus === 'Delivered'
            ? `অর্ডার ডেলিভারি সম্পন্ন (${oi.orderNumber})`
            : `অর্ডার বাতিল হয়েছে (${oi.orderNumber})`,
        titleEn:
          oi.fulfillmentStatus === 'Delivered'
            ? `Order Delivered (${oi.orderNumber})`
            : `Order Cancelled (${oi.orderNumber})`,
        bodyBn: `${oi.productName} · ৳${oi.grossAmount}`,
        bodyEn: `${oi.productName} · ৳${oi.grossAmount}`,
        createdAt: oi.updatedAt || oi.createdAt,
        targetView: 'orders',
        severity: oi.fulfillmentStatus === 'Delivered' ? 'success' : 'danger',
      });
    }
  }

  for (const p of products) {
    if (p.publicationStatus === 'archived') continue;
    if (p.availability !== 'Available') {
      list.push({
        id: `stock-out-${p.id}`,
        kind: 'stock',
        titleBn: `স্টক শেষ: ${p.name}`,
        titleEn: `Out of Stock: ${p.name}`,
        bodyBn: 'কাস্টমাররা এখন এটি অর্ডার করতে পারছেন না। স্টক থাকলে চালু করুন।',
        bodyEn: 'This item is currently Sold Out on Oriyelle.com. Restock to resume orders.',
        createdAt: p.updatedAt || p.createdAt,
        targetView: 'inventory',
        severity: 'danger',
      });
    } else if (p.limitedStock) {
      list.push({
        id: `stock-low-${p.id}`,
        kind: 'stock',
        titleBn: `সীমিত স্টক সতর্কতা: ${p.name}`,
        titleEn: `Low Stock Indicator: ${p.name}`,
        bodyBn: 'পণ্যটি লিমিটেড স্টক হিসেবে চিহ্নিত আছে।',
        bodyEn: 'Marked as Limited Stock. Review availability if needed.',
        createdAt: p.updatedAt || p.createdAt,
        targetView: 'inventory',
        severity: 'warning',
      });
    }
  }

  for (const tx of transactions) {
    if (tx.type === 'settlement_paid') {
      list.push({
        id: `pay-paid-${tx.id}`,
        kind: 'payment',
        titleBn: `পেমেন্ট পরিশোধিত (${tx.orderNumber})`,
        titleEn: `Payout Settled (${tx.orderNumber})`,
        bodyBn: `৳${tx.amount} সফলভাবে সেটেলমেন্ট হয়েছে।`,
        bodyEn: `৳${tx.amount} marked settled for order ${tx.orderNumber}.`,
        createdAt: tx.createdAt,
        targetView: 'earnings',
        severity: 'success',
      });
    }
  }

  return list.sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
}
