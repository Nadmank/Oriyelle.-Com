// অর্ডার ও যোগাযোগ নম্বর — প্রয়োজন অনুযায়ী এখানে বদলে নিন
export const ORDER_PHONE = '8801974526899';

// সব পণ্যে ১০০% ক্যাশ অন ডেলিভারি (COD) প্রযোজ্য — কোনো অগ্রিম পেমেন্ট নেই
export const BKASH_NAGAD_NUMBER = '01974526899';

// Oriyelle.com অফিশিয়াল ব্র্যান্ড লোগো, ইমেইল (Zoho Mail) ও ফেসবুক পেজ
export const OFFICIAL_LOGO_URL = '/assets/aistudio/image_c8c9f7ce_e064d4d3.jpg';
export const SUPPORT_EMAIL = 'support@oriyelle.com';
export const OFFICIAL_FACEBOOK_URL = 'https://www.facebook.com/share/1EKFyoVNM1/';

export interface GeoCoordinates {
  lat: number;
  lng: number;
}

// ডিফল্ট সেলার শপের লোকেশন (জয়দেবপুর / গাজীপুর চৌরাস্তা)
// ভবিষ্যতে প্রতিটি সেলারের জন্য আলাদা লোকেশন বসাতে নিচের SELLER_COORDINATES ম্যাপটি আপডেট করুন
export const DEFAULT_SELLER_COORDS: GeoCoordinates = {
  lat: 23.9999,
  lng: 90.4203,
};

// ঐচ্ছিক: প্রতিটি সেলার শপের আলাদা GPS কোঅর্ডিনেট (শপের নাম অনুযায়ী)
export const SELLER_COORDINATES: Record<string, GeoCoordinates> = {
  // উদাহরণ:
  // 'Oriyelle.com স্টুডিও': {lat: 23.9999, lng: 90.4203},
  // 'নূর বুটিকস': {lat: 23.9922, lng: 90.4150},
};

// দূরত্বভিত্তিক অটো ডেলিভারি চার্জ সেটিংস (কোনো পেইড API ছাড়াই)
export const DELIVERY_PRICING = {
  roadDistanceFactor: 1.3, // সোজা দূরত্ব × ১.৩ = আনুমানিক সড়ক দূরত্ব
  baseKm: 3, // প্রথম ৩ কিমি
  baseCharge: 40, // প্রথম ৩ কিমির বেস চার্জ ৳৪০
  extraPerKm: 8, // ৩ কিমির পর প্রতি অতিরিক্ত কিমি ৳৮
  roundToNearest: 10, // নিকটস্থ ১০ টাকায় রাউন্ডিং
  maxGazipurCap: 100, // সর্বোচ্চ ৳১০০ (শুধুমাত্র গাজীপুর)
} as const;

export interface TailorListing {
  id: string;
  name: string;
  location: string;
  specialty: string;
  wageRange: string;
  // দর্জির মোবাইল নম্বর (যেমন: '017XXXXXXXX') — ফাঁকা রাখলে "শীঘ্রই যুক্ত হবে" দেখাবে
  phone?: string;
}

// শুধুমাত্র থান/গজ কাপড় সেকশনের নিচে দেখানোর জন্য কাছাকাছি দর্জির ঠিকানা
export const TAILOR_DIRECTORY: TailorListing[] = [
  {
    id: 'tailor-1',
    name: 'মাস্টার করিম টেইলার্স',
    location: 'জয়দেবপুর বাজার, গলি নং ২ (বড় মসজিদ সংলগ্ন), গাজীপুর',
    specialty: 'থ্রি-পিস, কুর্তি, সাধারণ জামা ও ব্লাউজ ফিটিং',
    wageRange: '৳৩৫০ – ৳৫৫০',
    phone: '', // এখানে দর্জির আসল মোবাইল নম্বর বসান
  },
  {
    id: 'tailor-2',
    name: 'সোনারগাঁও ফ্যাশন টেইলার্স',
    location: 'চৌরাস্তা সিটি মার্কেট, ২য় তলা (দোকান ১৪), গাজীপুর',
    specialty: 'লম্বা/ঘেরওয়ালা জামা, বোরকা ও পাঞ্জাবি সেলাই',
    wageRange: '৳৪০০ – ৳৭০০',
    phone: '', // এখানে দর্জির আসল মোবাইল নম্বর বসান
  },
];

export const TAILOR_DISCLAIMER_BN =
  'দর্জির কাজ, সময় ও মজুরি সরাসরি দর্জির সাথে—আমরা শুধু ঠিকানা দিই।';
