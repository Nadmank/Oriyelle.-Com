export {ORDER_PHONE, BKASH_NAGAD_NUMBER} from './config/storeConfig';

export type ProductCategory = 'clothing';
export type ClothingAvailability = 'Available' | 'Out of Stock';

export type OrderStatus =
  | 'Pending'
  | 'Confirmed'
  | 'Preparing'
  | 'Out for Delivery'
  | 'Delivered'
  | 'Cancelled';

export type DeliveryAreaId =
  | 'joydebpur_0_3'
  | 'chowrasta_3_8'
  | 'tongi_8_15'
  | 'sreepur_15_plus'
  | 'outside_gazipur'
  | 'gps_distance'
  | 'inside_gazipur'
  | 'custom_address';

export interface DeliveryAreaOption {
  id: Exclude<DeliveryAreaId, 'gps_distance' | 'inside_gazipur' | 'custom_address'>;
  labelEn: string;
  labelBn: string;
  shortEn: string;
  shortBn: string;
  charge: number;
}

export const DELIVERY_AREAS: DeliveryAreaOption[] = [
  {
    id: 'joydebpur_0_3',
    labelEn: 'Joydebpur / Shib Bari / Rajbari (0–3 km) — ৳40',
    labelBn: 'জয়দেবপুর / শিববাড়ী / রাজবাড়ী (০–৩ কিমি) — ৳৪০',
    shortEn: 'Joydebpur / Shib Bari (0–3 km)',
    shortBn: 'জয়দেবপুর / শিববাড়ী / রাজবাড়ী (০–৩ কিমি)',
    charge: 40,
  },
  {
    id: 'chowrasta_3_8',
    labelEn: 'Gazipur Chowrasta / Boardbazar / Salna (3–8 km) — ৳60',
    labelBn: 'গাজীপুর চৌরাস্তা / বোর্ডবাজার / সালনা (৩–৮ কিমি) — ৳৬০',
    shortEn: 'Chowrasta / Boardbazar (3–8 km)',
    shortBn: 'গাজীপুর চৌরাস্তা / বোর্ডবাজার / সালনা (৩–৮ কিমি)',
    charge: 60,
  },
  {
    id: 'tongi_8_15',
    labelEn: 'Tongi / Konabari / Kashimpur (8–15 km) — ৳80',
    labelBn: 'টঙ্গী / কোনাবাড়ী / কাশিমপুর (৮–১৫ কিমি) — ৳৮০',
    shortEn: 'Tongi / Konabari (8–15 km)',
    shortBn: 'টঙ্গী / কোনাবাড়ী / কাশিমপুর (৮–১৫ কিমি)',
    charge: 80,
  },
  {
    id: 'sreepur_15_plus',
    labelEn: 'Sreepur / Kaliakoir / Kapasia / Kaliganj (15+ km) — ৳100',
    labelBn: 'শ্রীপুর / কালিয়াকৈর / কাপাসিয়া / কালীগঞ্জ (১৫+ কিমি) — ৳১০০',
    shortEn: 'Sreepur / Kaliakoir (15+ km)',
    shortBn: 'শ্রীপুর / কালিয়াকৈর / কাপাসিয়া / কালীগঞ্জ (১৫+ কিমি)',
    charge: 100,
  },
];

export const DEFAULT_DELIVERY_AREA_ID: DeliveryAreaId = 'chowrasta_3_8';

export const CLOTHING_CATEGORY_FILTERS = [
  'সব',
  'শীতের পোশাক',
  'মেয়েদের শীতের গেঞ্জি',
  'ছেলেদের পোশাক',
  'মেয়েদের ওড়না',
  'থান/গজ কাপড়',
  'মেয়েদের পোশাক',
  'রেডিমেড (থ্রি-পিস, ওড়না, বোরকা)',
  'বাচ্চাদের পোশাক',
  'Combo Pack',
] as const;

export const CLOTHING_CATEGORIES = [
  'শীতের পোশাক',
  'মেয়েদের শীতের গেঞ্জি',
  'ছেলেদের পোশাক',
  'মেয়েদের ওড়না',
  'থান/গজ কাপড়',
  'মেয়েদের পোশাক',
  'রেডিমেড (থ্রি-পিস, ওড়না, বোরকা)',
  'বাচ্চাদের পোশাক',
  'Combo Pack',
] as const;

export type ClothingCategoryName = (typeof CLOTHING_CATEGORIES)[number];

export interface TopNavCategoryItem {
  value: (typeof CLOTHING_CATEGORY_FILTERS)[number];
  labelBn: string;
  labelEn: string;
}

export const TOP_NAV_CATEGORIES: TopNavCategoryItem[] = [
  {value: 'সব', labelBn: 'সব', labelEn: 'All'},
  {value: 'শীতের পোশাক', labelBn: 'শীতের পোশাক', labelEn: 'Winter'},
  {value: 'ছেলেদের পোশাক', labelBn: 'ছেলেদের', labelEn: 'Men'},
  {value: 'মেয়েদের ওড়না', labelBn: 'ওড়না', labelEn: 'Orna'},
  {value: 'থান/গজ কাপড়', labelBn: 'গজ কাপড়', labelEn: 'Fabrics'},
];

export interface YardOption {
  yards: number;
  labelBn: string;
  labelEn: string;
  shortBn: string;
}

export const YARD_OPTIONS: YardOption[] = [
  {
    yards: 1,
    labelBn: '১ গজ (হাতা/বর্ডার/ব্লাউজ)',
    labelEn: '1 yd (Sleeve/Blouse)',
    shortBn: '১ গজ',
  },
  {
    yards: 2,
    labelBn: '২ গজ (কুর্তি/ছোট জামা)',
    labelEn: '2 yds (Kurti/Short)',
    shortBn: '২ গজ',
  },
  {
    yards: 2.5,
    labelBn: '২.৫ গজ (১টা সাধারণ জামা)',
    labelEn: '2.5 yds (Standard Dress)',
    shortBn: '২.৫ গজ',
  },
  {
    yards: 3,
    labelBn: '৩ গজ (লম্বা/ঘেরওয়ালা জামা)',
    labelEn: '3 yds (Long/Flared)',
    shortBn: '৩ গজ',
  },
  {
    yards: 3.5,
    labelBn: '৩.৫ গজ (জামা + বাড়তি কাপড়)',
    labelEn: '3.5 yds (Dress + Extra)',
    shortBn: '৩.৫ গজ',
  },
];

export const KIDS_AGE_FILTERS = [
  'সব বয়স',
  '০–১ বছর',
  '২–৪ বছর',
  '৫–৮ বছর',
  '৯–১২ বছর',
] as const;

export const KIDS_AGE_RANGES = [
  '০–১ বছর',
  '২–৪ বছর',
  '৫–৮ বছর',
  '৯–১২ বছর',
] as const;

export const CLOTHING_SIZES = [
  'S',
  'M',
  'L',
  'XL',
  'XXL',
  '30',
  '32',
  '34',
  '36',
  '৫২',
  '৫৪',
  '৫৬',
  '২.৫ গজ দৈর্ঘ্য',
  'ওড়না কম্বো',
] as const;

export type ClothingCollectionTag = 'new' | 'best' | 'limited';

export type OfferMode = 'manual' | 'fixed' | 'percent';

export interface OfferSettings {
  enabled: boolean;
  minItems: number;
  mode: OfferMode;
  value: number;
  noteBn?: string;
}

export const DEFAULT_OFFER_SETTINGS: OfferSettings = {
  enabled: true,
  minItems: 2,
  mode: 'manual',
  value: 0,
  noteBn: '২টি বা তার বেশি পণ্য অর্ডার করলে ডেলিভারি চার্জ সম্পূর্ণ ফ্রি!',
};

export interface ClothingItem {
  id: string;
  name: string;
  nameBn?: string;
  nameEn?: string;
  sellerName: string;
  sellerId?: string;
  shopName?: string;
  category: string;
  sizes: string[];
  colors: string[];
  price: number;
  originalPrice?: number;
  description: string;
  descriptionBn?: string;
  descriptionEn?: string;
  imageUrl: string;
  images?: string[];
  videoUrl?: string;
  videoDurationSec?: number;
  availability: ClothingAvailability;
  stockStatus?: 'Available' | 'Sold Out';
  publicationStatus?: 'active' | 'archived';
  approvalStatus?: ProductApprovalStatus;
  stockQuantity?: number | null;
  soldCount?: number;
  reviewNote?: string;
  reviewedAt?: string;
  sellerSponsoredFreeDelivery?: boolean;
  limitedStock?: boolean;
  customSizeNote?: string;
  createdAt: string;
  updatedAt?: string;
  collectionTag?: ClothingCollectionTag;
  specNote?: string;
  specNoteBn?: string;
  specNoteEn?: string;
  // থান/গজ কাপড়ের তথ্য
  widthInfo?: string;
  fabricType?: string;
  shrinkageNote?: string;
  // বাচ্চাদের পোশাকের বয়স রেঞ্জ
  ageRange?: string;
}

export interface SellerSession {
  sellerId: string;
  sellerName: string;
  shopName: string;
  phone: string;
}

export interface PublicMerchant {
  sellerId: string;
  shopName: string;
  ownerName: string;
  locationLabel: string;
  productCount: number;
  createdAt: string;
}

export type SellerAccountStatus = 'active' | 'suspended';
export type SellerApprovalStatus = 'pending' | 'approved' | 'rejected';
export type ProductApprovalStatus = 'pending' | 'approved' | 'rejected';

export interface DeliveryZoneConfig {
  id: string;
  labelBn: string;
  labelEn: string;
  keywords?: string;
  charge: number;
  etaBn: string;
  etaEn: string;
  active: boolean;
}

export type FulfillmentStatus =
  | 'Pending'
  | 'Packed'
  | 'Handed to Rider'
  | 'Delivered'
  | 'Cancelled';

export interface StatusHistoryEntry {
  status: FulfillmentStatus;
  at: string;
  by: 'seller' | 'admin' | 'system';
}

export interface SellerProfile {
  sellerId: string;
  shopName: string;
  ownerName: string;
  phone: string;
  pickupLocationLabel: string;
  pickupCoords?: {lat: number; lng: number};
  pickupLocationSelection?: {
    districtId: string;
    thanaId: string;
    unionId: string;
  };
  accountStatus: SellerAccountStatus;
  approvalStatus?: SellerApprovalStatus;
  reviewNote?: string;
  reviewedAt?: string;
  createdAt: string;
  updatedAt?: string;
}

export interface SellerOrderItem {
  id: string;
  orderId: string;
  orderNumber: string;
  orderGroupId?: string;
  productId: string;
  productName: string;
  productImageUrl: string;
  sellerId: string;
  shopName: string;
  quantity: number;
  unitPrice: number;
  selectedSize?: string;
  selectedColor?: string;
  selectedYards?: number;
  grossAmount: number;
  commissionRateSnapshot: number;
  commissionAmount: number;
  netPayable: number;
  sellerSponsoredFreeDelivery: boolean;
  customerDeliveryCharge: number;
  sellerDeliverySubsidy: number;
  platformDeliverySubsidy: number;
  customerName: string;
  customerPhone: string;
  customerAddress: string;
  deliveryArea: string;
  notes?: string;
  fulfillmentStatus: FulfillmentStatus;
  paymentStatus: 'cod_pending' | 'cod_confirmed';
  settlementStatus: 'pending' | 'paid' | 'adjusted';
  statusHistory: StatusHistoryEntry[];
  createdAt: string;
  updatedAt: string;
}

export interface SellerTransaction {
  id: string;
  type:
    | 'sale'
    | 'commission'
    | 'delivery_subsidy'
    | 'settlement_paid'
    | 'cancellation_adjustment';
  sellerId: string;
  orderId: string;
  orderItemId?: string;
  orderNumber: string;
  amount: number;
  direction: 'credit' | 'debit';
  commissionRateSnapshot?: number;
  settlementStatus: 'pending' | 'paid' | 'adjusted';
  note: string;
  createdAt: string;
}

export interface SellerDashboardSummary {
  commissionRate: number;
  customCategories: string[];
  categories: string[];
  productCounts: {
    total: number;
    inStock: number;
    soldOut: number;
    archived: number;
  };
  orders: {
    total: number;
    pending: number;
    packed: number;
    handedToRider: number;
    delivered: number;
    cancelled: number;
  };
  grossSales: number;
  totalCommission: number;
  netPayable: number;
  pendingSettlement: number;
  paidSettlement: number;
  totalDeliverySubsidy: number;
  cancelledAmount: number;
  recentTransactions: SellerTransaction[];
}

export interface AdminSellerSummary extends SellerProfile {
  stats: {
    ordersCount: number;
    grossSales: number;
    totalCommission: number;
    netPayable: number;
    pendingSettlement: number;
    paidSettlement: number;
  };
}

export interface MarketplaceSettings {
  commissionRate: number;
  customCategories: string[];
  categories: string[];
  deliveryZones?: DeliveryZoneConfig[];
  defaultDeliveryCharge?: number;
  freeDeliveryThreshold?: number;
  updatedAt?: string;
}

export type AdminDateRange = 'today' | '7d' | '30d' | 'all';

export interface CustomCouponRecord {
  id: string;
  code: string;
  type: 'fixed' | 'percent';
  value: number;
  minOrderAmount: number;
  maxDiscountAmount?: number;
  usageLimit?: number;
  perCustomerLimit?: number;
  usedCount: number;
  startsAt?: string;
  expiresAt?: string;
  active: boolean;
  note?: string;
  createdAt: string;
  updatedAt?: string;
}

export interface InventoryLogRecord {
  id: string;
  productId: string;
  productName: string;
  delta: number;
  previousQty: number | null;
  nextQty: number | null;
  reason: 'order_placed' | 'order_cancelled' | 'manual_adjust' | 'restock';
  orderId?: string;
  orderNumber?: string;
  note?: string;
  actor: 'admin' | 'seller' | 'system';
  createdAt: string;
}

export interface AdminAuditLogRecord {
  id: string;
  action: string;
  targetType:
    | 'merchant'
    | 'product'
    | 'order'
    | 'inventory'
    | 'coupon'
    | 'customer'
    | 'settings';
  targetId: string;
  summary: string;
  createdAt: string;
}

export interface AdminCustomerSummary {
  customerId?: string;
  key: string;
  name: string;
  phone: string;
  isRegistered: boolean;
  accountStatus: 'active' | 'suspended';
  ordersCount: number;
  deliveredCount: number;
  cancelledCount: number;
  totalSpent: number;
  lastOrderAt?: string;
  createdAt?: string;
}

export interface AdminOverviewData {
  range: AdminDateRange;
  kpis: {
    totalOrders: number;
    pendingOrders: number;
    confirmedOrders: number;
    deliveredOrders: number;
    cancelledOrders: number;
    gmvOrderValue: number;
    grossSales: number;
    totalDiscounts: number;
    deliveryChargesCollected: number;
    platformRevenue: number;
    partnerCommissionTotal: number;
    merchantNetPayable: number;
    pendingSettlements: number;
    paidSettlements: number;
    totalRefunds: number;
    totalProducts: number;
    activeProducts: number;
    pendingProductApprovals: number;
    lowStockCount: number;
    outOfStockCount: number;
    totalMerchants: number;
    activeMerchants: number;
    pendingMerchants: number;
    suspendedMerchants: number;
    totalCustomers: number;
    failedWhatsappAlerts: number;
  };
  salesSeries: Array<{
    date: string;
    orders: number;
    sales: number;
    revenue: number;
  }>;
  recentOrders: StoreOrder[];
}

export interface AdminMerchantDetail {
  seller: AdminSellerSummary;
  products: ClothingItem[];
  orderItems: SellerOrderItem[];
}

export interface ProductRankingResult {
  newArrivals: string[];
  bestSelling: string[];
  trending: string[];
  soldCountById: Record<string, number>;
}

export interface ClothingOrderSelection {
  item: ClothingItem;
  selectedYards?: number;
  selectedYardLabel?: string;
  selectedSize?: string;
  selectedColor?: string;
  selectedAgeRange?: string;
  quantity?: number;
  calculatedSubtotal: number;
}

export interface CartLineItem {
  key: string;
  item: ClothingItem;
  quantity: number;
  selectedSize: string;
  selectedColor: string;
  selectedYards?: number;
  unitPrice: number;
}

export interface OrderLineItem {
  productId: string;
  name: string;
  sellerName: string;
  sellerId?: string;
  shopName?: string;
  imageUrl: string;
  quantity: number;
  unitPrice: number;
  selectedSize?: string;
  selectedColor?: string;
  selectedYards?: number;
}

export interface StoreOrder {
  id: string;
  orderNumber: string;
  orderGroupId?: string;
  productCategory: ProductCategory;
  itemId: string;
  itemName: string;
  itemImageUrl: string;
  sellerName: string;
  sellerId?: string;
  shopName?: string;
  unitPrice: number;
  quantity: number;
  selectedYards?: number;
  selectedAgeRange?: string;
  selectedSize?: string;
  selectedColor?: string;
  items?: OrderLineItem[];
  deliveryAreaId: DeliveryAreaId;
  deliveryArea: string;
  deliveryCharge: number;
  subtotalAmount: number;
  discountAmount?: number;
  promoCode?: string;
  totalAmount: number;
  paymentMethod: 'advance_25_trx' | 'cod';
  advanceAmount: number;
  remainingAmount: number;
  trxId?: string;
  customerName: string;
  phoneNumber: string;
  fullAddress: string;
  notes?: string;
  status: OrderStatus;
  createdAt: string;
  feedbackTopics?: string[];
  feedbackNote?: string;
  feedbackSubmittedAt?: string;
  customerId?: string;
  appliedRewardId?: string;
  rewardSource?: 'first_order' | 'referral_earned';
  originalDeliveryCharge?: number;
  deliveryRewardDiscount?: number;
  finalDeliveryCharge?: number;
  originalProductTotal?: number;
  couponCodeApplied?: string;
  couponInputRaw?: string;
  couponOwner?: string;
  couponDiscountPercent?: number;
  couponDiscountAmount?: number;
  existingDiscountAmount?: number;
  existingDiscountPercent?: number;
  totalDiscountAmount?: number;
  totalDiscountPercent?: number;
}

export interface CouponPricingSummary {
  originalProductTotal: number;
  sellingProductTotal: number;
  productDiscountAmount: number;
  existingOfferDiscountAmount: number;
  existingDiscountAmount: number;
  existingDiscountPercent: number;
  couponDiscountPercent: number;
  couponDiscountAmount: number;
  totalDiscountAmount: number;
  totalDiscountPercent: number;
  finalProductPayable: number;
  eligiblePurchaseAmount: number;
  partnerCommissionAmount: number;
}

export interface CouponNotificationLog {
  id: string;
  idempotencyKey: string;
  orderId: string;
  orderNumber: string;
  orderGroupId?: string;
  couponCode: 'NADMAN' | 'MISTER' | 'RONI' | 'RIDOY';
  couponInputRaw: string;
  couponOwner: 'Nadman' | 'Mister' | 'Roni' | 'Ridoy';
  recipientPhoneLocal: string;
  recipientPhoneE164: string;
  customerName: string;
  eligiblePurchaseAmount: number;
  couponDiscountAmount: number;
  commissionAmount: number;
  status: 'pending' | 'sending' | 'sent' | 'failed';
  deliveryMode?: 'text' | 'template';
  attempts: number;
  metaMessageId?: string;
  lastError?: string;
  createdAt: string;
  updatedAt: string;
  sentAt?: string;
}

export interface AdminCouponsOverview {
  whatsappConfigured: boolean;
  hasTemplateFallback: boolean;
  kpis: {
    totalCouponOrders: number;
    totalEligiblePurchaseAmount: number;
    totalCustomerSavings: number;
    totalPartnerCommission: number;
    sentCount: number;
    failedCount: number;
    pendingCount: number;
  };
  ownerSummary: Array<{
    owner: 'Nadman' | 'Mister' | 'Roni' | 'Ridoy';
    canonicalCode: 'NADMAN' | 'MISTER' | 'RONI' | 'RIDOY';
    whatsappLocal: string;
    usesCount: number;
    eligiblePurchaseAmount: number;
    commissionAmount: number;
  }>;
  notifications: CouponNotificationLog[];
}

export const ORDER_STATUSES: OrderStatus[] = [
  'Pending',
  'Confirmed',
  'Preparing',
  'Out for Delivery',
  'Delivered',
  'Cancelled',
];

export interface CustomerFeedbackOption {
  id: string;
  labelBn: string;
  labelEn: string;
}

export const CUSTOMER_FEEDBACK_OPTIONS: CustomerFeedbackOption[] = [
  {id: 'shoes', labelBn: 'জুতা ও স্যান্ডেল', labelEn: 'Shoes'},
  {id: 'cosmetics', labelBn: 'কসমেটিক্স ও স্কিনকেয়ার', labelEn: 'Cosmetics'},
  {id: 'bags_accessories', labelBn: 'ব্যাগ ও অ্যাক্সেসরিজ', labelEn: 'Bags & Accessories'},
  {id: 'home_living', labelBn: 'ঘরের প্রয়োজনীয় পণ্য', labelEn: 'Home & Living'},
  {id: 'gadgets', labelBn: 'ইলেকট্রনিক্স ও গ্যাজেট', labelEn: 'Gadgets'},
  {id: 'tailoring', labelBn: 'টেইলারিং', labelEn: 'Tailoring'},
  {id: 'groceries', labelBn: 'নিত্যপ্রয়োজনীয় বাজার', labelEn: 'Groceries'},
  {
    id: 'home_repair',
    labelBn: 'প্লাম্বার ও ইলেকট্রিশিয়ান',
    labelEn: 'Home Repair',
  },
];

export type CustomOrderRequestStatus =
  | 'Pending Review'
  | 'Price Quoted'
  | 'Confirmed'
  | 'Sourcing'
  | 'Delivered'
  | 'Cancelled';

export const CUSTOM_ORDER_REQUEST_STATUSES: CustomOrderRequestStatus[] = [
  'Pending Review',
  'Price Quoted',
  'Confirmed',
  'Sourcing',
  'Delivered',
  'Cancelled',
];

export interface CustomOrderRequest {
  id: string;
  requestNumber: string;
  imageUrl: string;
  customerName: string;
  phoneNumber: string;
  fullAddress: string;
  deliveryArea: string;
  estimatedDeliveryCharge: number;
  note?: string;
  quotedPrice?: number | null;
  adminNote?: string;
  status: CustomOrderRequestStatus;
  createdAt: string;
  updatedAt: string;
}

export interface SiteFeedback {
  id: string;
  topics: string[];
  note?: string;
  name?: string;
  source: 'homepage';
  submittedAt: string;
}
