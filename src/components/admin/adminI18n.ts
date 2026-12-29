export type AdminLang = 'bn' | 'en';

export type AdminSectionId =
  | 'overview'
  | 'orders'
  | 'requestOrders'
  | 'products'
  | 'merchants'
  | 'inventory'
  | 'customers'
  | 'promotions'
  | 'finance'
  | 'reports'
  | 'settings';

const STORAGE_KEY = 'oriyelle_admin_lang';

export function readStoredAdminLang(): AdminLang {
  try {
    const val = window.localStorage.getItem(STORAGE_KEY);
    return val === 'en' ? 'en' : 'bn';
  } catch {
    return 'bn';
  }
}

export function saveStoredAdminLang(lang: AdminLang): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, lang);
  } catch {
    // ignore storage errors
  }
}

export interface NavItemDef {
  id: AdminSectionId;
  bn: string;
  en: string;
  shortBn: string;
  shortEn: string;
}

export const ADMIN_NAV_ITEMS: NavItemDef[] = [
  {id: 'overview', bn: 'ওভারভিউ', en: 'Overview', shortBn: 'হোম', shortEn: 'Home'},
  {id: 'orders', bn: 'অর্ডারসমূহ', en: 'Orders', shortBn: 'অর্ডার', shortEn: 'Orders'},
  {id: 'requestOrders', bn: 'রিকোয়েস্ট অর্ডার', en: 'Request Orders', shortBn: 'রিকোয়েস্ট', shortEn: 'Requests'},
  {id: 'products', bn: 'পণ্যসমূহ', en: 'Products', shortBn: 'পণ্য', shortEn: 'Products'},
  {id: 'merchants', bn: 'মার্চেন্ট', en: 'Merchants', shortBn: 'মার্চেন্ট', shortEn: 'Merchants'},
  {id: 'inventory', bn: 'ইনভেন্টরি', en: 'Inventory', shortBn: 'স্টক', shortEn: 'Stock'},
  {id: 'customers', bn: 'কাস্টমার', en: 'Customers', shortBn: 'কাস্টমার', shortEn: 'Customers'},
  {id: 'promotions', bn: 'কুপন ও রেফারেল', en: 'Coupons & Referrals', shortBn: 'কুপন', shortEn: 'Promos'},
  {id: 'finance', bn: 'আর্থিক ও পেমেন্ট', en: 'Finance', shortBn: 'হিসাব', shortEn: 'Finance'},
  {id: 'reports', bn: 'রিপোর্ট ও ফিডব্যাক', en: 'Reports', shortBn: 'রিপোর্ট', shortEn: 'Reports'},
  {id: 'settings', bn: 'সেটিংস ও অডিট', en: 'Settings & Audit', shortBn: 'সেটিংস', shortEn: 'Settings'},
];

export const ADMIN_RANGE_LABELS = {
  today: {bn: 'আজ', en: 'Today'},
  '7d': {bn: '৭ দিন', en: '7 Days'},
  '30d': {bn: '৩০ দিন', en: '30 Days'},
  all: {bn: 'সব সময়', en: 'All Time'},
} as const;

export function t(lang: AdminLang, bn: string, en: string): string {
  return lang === 'bn' ? bn : en;
}
