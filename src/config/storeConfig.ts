// অর্ডার ও যোগাযোগ নম্বর — প্রয়োজন অনুযায়ী এখানে বদলে নিন
export const ORDER_PHONE = '8801974526899';

// ২৫% অগ্রিম পেমেন্টের বিকাশ/নগদ নম্বর (শুধুমাত্র থান/গজ কাপড়ের জন্য)
export const BKASH_NAGAD_NUMBER = '01974526899';

export interface TailorListing {
  id: string;
  name: string;
  location: string;
  specialty: string;
  wageRange: string;
}

// শুধুমাত্র থান/গজ কাপড় সেকশনের নিচে দেখানোর জন্য কাছাকাছি দর্জির ঠিকানা
export const TAILOR_DIRECTORY: TailorListing[] = [
  {
    id: 'tailor-1',
    name: 'মাস্টার করিম টেইলার্স',
    location: 'জয়দেবপুর বাজার, গলি নং ২ (বড় মসজিদ সংলগ্ন), গাজীপুর',
    specialty: 'থ্রি-পিস, কুর্তি, সাধারণ জামা ও ব্লাউজ ফিটিং',
    wageRange: '৳৩৫০ – ৳৫৫০',
  },
  {
    id: 'tailor-2',
    name: 'সোনারগাঁও ফ্যাশন টেইলার্স',
    location: 'চৌরাস্তা সিটি মার্কেট, ২য় তলা (দোকান ১৪), গাজীপুর',
    specialty: 'লম্বা/ঘেরওয়ালা জামা, বোরকা ও পাঞ্জাবি সেলাই',
    wageRange: '৳৪০০ – ৳৭০০',
  },
];

export const TAILOR_DISCLAIMER_BN =
  'দর্জির কাজ, সময় ও মজুরি সরাসরি দর্জির সাথে—আমরা শুধু ঠিকানা দিই।';
