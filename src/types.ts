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

export type DeliveryAreaId = 'inside_gazipur' | 'outside_gazipur';

export interface DeliveryAreaOption {
  id: DeliveryAreaId;
  labelEn: string;
  labelBn: string;
  shortEn: string;
  shortBn: string;
  charge: number;
}

export const DELIVERY_AREAS: DeliveryAreaOption[] = [
  {
    id: 'inside_gazipur',
    labelEn: 'Inside Gazipur (৳60)',
    labelBn: 'গাজীপুরের ভেতরে (৬০ টাকা)',
    shortEn: 'Inside Gazipur',
    shortBn: 'গাজীপুরের ভেতরে',
    charge: 60,
  },
  {
    id: 'outside_gazipur',
    labelEn: 'Outside Gazipur (৳100)',
    labelBn: 'গাজীপুরের বাইরে (১০০ টাকা)',
    shortEn: 'Outside Gazipur',
    shortBn: 'গাজীপুরের বাইরে',
    charge: 100,
  },
];

// ৬টি নির্দিষ্ট ক্যাটাগরি ফিল্টার (ইংরেজি Womenswear / Menswear নেই)
export const CLOTHING_CATEGORY_FILTERS = [
  'সব',
  'থান/গজ কাপড়',
  'রেডিমেড (থ্রি-পিস, ওড়না, বোরকা)',
  'মেয়েদের পোশাক',
  'ছেলেদের পোশাক',
  'বাচ্চাদের পোশাক',
] as const;

export const CLOTHING_CATEGORIES = [
  'থান/গজ কাপড়',
  'রেডিমেড (থ্রি-পিস, ওড়না, বোরকা)',
  'মেয়েদের পোশাক',
  'ছেলেদের পোশাক',
  'বাচ্চাদের পোশাক',
] as const;

export type ClothingCategoryName = (typeof CLOTHING_CATEGORIES)[number];

export interface TopNavCategoryItem {
  value: (typeof CLOTHING_CATEGORY_FILTERS)[number];
  labelBn: string;
  labelEn: string;
}

export const TOP_NAV_CATEGORIES: TopNavCategoryItem[] = [
  {value: 'সব', labelBn: 'সব', labelEn: 'All'},
  {value: 'থান/গজ কাপড়', labelBn: 'থান/গজ কাপড়', labelEn: 'Fabric'},
  {
    value: 'রেডিমেড (থ্রি-পিস, ওড়না, বোরকা)',
    labelBn: 'রেডিমেড',
    labelEn: 'Readymade',
  },
  {value: 'মেয়েদের পোশাক', labelBn: 'মেয়েদের', labelEn: 'Women'},
  {value: 'ছেলেদের পোশাক', labelBn: 'ছেলেদের', labelEn: 'Men'},
  {value: 'বাচ্চাদের পোশাক', labelBn: 'বাচ্চাদের', labelEn: 'Kids'},
];

export interface YardOption {
  yards: number;
  labelBn: string;
  labelEn: string;
  shortBn: string;
}

export const YARD_OPTIONS: YardOption[] = [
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
  '৫২',
  '৫৪',
  '৫৬',
  '২.৫ গজ দৈর্ঘ্য',
  'ওড়না কম্বো',
] as const;

export interface ClothingItem {
  id: string;
  name: string;
  sellerName: string;
  category: string;
  sizes: string[];
  colors: string[];
  price: number;
  description: string;
  imageUrl: string;
  availability: ClothingAvailability;
  createdAt: string;
  // থান/গজ কাপড়ের তথ্য
  widthInfo?: string;
  fabricType?: string;
  shrinkageNote?: string;
  // বাচ্চাদের পোশাকের বয়স রেঞ্জ
  ageRange?: string;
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

export interface StoreOrder {
  id: string;
  orderNumber: string;
  productCategory: ProductCategory;
  itemId: string;
  itemName: string;
  itemImageUrl: string;
  sellerName: string;
  unitPrice: number;
  quantity: number;
  selectedYards?: number;
  selectedAgeRange?: string;
  selectedSize?: string;
  selectedColor?: string;
  deliveryAreaId: DeliveryAreaId;
  deliveryArea: string;
  deliveryCharge: number;
  subtotalAmount: number;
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
  {id: 'tailoring', labelBn: 'টেইলারিং', labelEn: 'Tailoring'},
  {id: 'salon', labelBn: 'সেলুন বুকিং', labelEn: 'Salon'},
  {id: 'groceries', labelBn: 'নিত্যপ্রয়োজনীয় বাজার', labelEn: 'Groceries'},
  {
    id: 'home_repair',
    labelBn: 'প্লাম্বার ও ইলেকট্রিশিয়ান',
    labelEn: 'Home Repair',
  },
  {
    id: 'shoe_laundry',
    labelBn: 'জুতা পালিশ ও লন্ড্রি',
    labelEn: 'Shoe & Laundry',
  },
];
