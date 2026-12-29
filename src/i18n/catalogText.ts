import type {TailorListing} from '../config/storeConfig';
import type {ClothingItem} from '../types';
import type {Language} from './translations';

const BN_TO_EN_DIGITS: Record<string, string> = {
  '০': '0',
  '১': '1',
  '২': '2',
  '৩': '3',
  '৪': '4',
  '৫': '5',
  '৬': '6',
  '৭': '7',
  '৮': '8',
  '৯': '9',
};

export function toEnglishDigits(text: string): string {
  return text.replace(/[০-৯]/g, (ch) => BN_TO_EN_DIGITS[ch] ?? ch);
}

const CATEGORY_EN_MAP: Record<string, string> = {
  সব: 'All',
  'শীতের পোশাক': 'Winter Wear',
  'মেয়েদের শীতের গেঞ্জি': "Women's Winter Sweater",
  'ছেলেদের পোশাক': "Men's Wear",
  'মেয়েদের ওড়না': "Women's Orna",
  'থান/গজ কাপড়': 'Yardage Fabrics',
  'মেয়েদের পোশাক': "Women's Wear",
  'রেডিমেড (থ্রি-পিস, ওড়না, বোরকা)': 'Readymade (3-Piece, Orna, Borka)',
  'বাচ্চাদের পোশাক': "Kids' Wear",
  'Combo Pack': 'Combo Pack',
};

const KIDS_AGE_EN_MAP: Record<string, string> = {
  'সব বয়স': 'All Ages',
  '০–১ বছর': '0–1 Year',
  '২–৪ বছর': '2–4 Years',
  '৫–৮ বছর': '5–8 Years',
  '৯–১২ বছর': '9–12 Years',
};

const SHOP_NAME_EN_MAP: Record<string, string> = {
  'Oriyelle.com স্টুডিও': 'Oriyelle.com Studio',
  'Oriyelle.com শপ': 'Oriyelle.com Shop',
  'ঢাকা লুম স্টুডিও': 'Dhaka Loom Studio',
  'নূর বুটিকস': 'Noor Boutiques',
  'গাজীপুর ফেব্রিক্স হাউস': 'Gazipur Fabrics House',
  'বিসমিল্লাহ স্টোর': 'Bismillah Store',
  'Export Fabrics': 'Export Fabrics',
};

const PRODUCT_NAME_EN_MAP: Record<string, string> = {
  'প্রিমিয়াম শীতের জিপ-আপ ফ্লিস হুডি': 'Premium Winter Zip-Up Fleece Hoodie',
  'ছেলেদের ফুল হাতা কটন টি-শার্ট': "Men's Full-Sleeve Cotton T-Shirt",
  'মেয়েদের ডিজাইনার সুতি ব্লক-প্রিন্ট ওড়না':
    "Women's Designer Cotton Block-Print Orna",
  'ছেলেদের ক্যাজুয়াল ফরমাল লিনেন শার্ট': "Men's Casual Formal Linen Shirt",
  'ছেলেদের স্টাইলিশ গ্যাবার্ডিন প্যান্ট': "Men's Stylish Gabardine Pants",
  'প্রিমিয়াম প্রিন্টেড গজ কাপড় (প্রতি গজ)':
    'Premium Printed Yardage Fabric (Per Yard)',
  'ছেলেদের প্রিমিয়াম এমেরাল্ড কটন পাঞ্জাবি':
    "Men's Premium Emerald Cotton Panjabi",
  'মেয়েদের এক্সক্লুসিভ পার্টি জরি ওড়না':
    "Women's Exclusive Party Zari Orna",
  'মেয়েদের ফ্লোরাল নিটেড শীতের গেঞ্জি (Esmara)':
    "Women's Floral Knitted Winter Sweater (Esmara)",
  'ছেলেদের প্রিমিয়াম ভেলভেট ফ্লিস হুডি (গোল্ডেন বেজ)':
    "Men's Premium Velvet Fleece Hoodie (Golden Beige)",
};

const PRODUCT_DESC_EN_MAP: Record<string, string> = {
  'শীতের আরামদায়ক ও উষ্ণ হেভি কটন ফ্লিস জিপ-আপ হুডি জ্যাকেট। নিখুঁত সেলাই, মজবুত জিপার ও সাইড পকেটসহ দৈনন্দিন ব্যবহারের উপযোগী।':
    'Warm and comfortable heavyweight cotton fleece zip-up hoodie for winter. Crafted with neat stitching, a durable zipper, and side pockets for everyday wear.',
  'হালকা শীত ও সারাদিনের ব্যবহারের জন্য ১০০% ব্রিদেবল রিবড কটন ফুল হাতা টি-শার্ট। ধোয়ার পর রঙ পাকা ও আরামদায়ক ফিটিং।':
    'Breathable 100% ribbed cotton full-sleeve t-shirt designed for mild winters and all-day comfort. Colorfast finish with a clean regular fit.',
  'নরম খাঁটি সুতি কাপড়ে গাঢ় সবুজ ব্লক-প্রিন্ট ও নিখুঁত ট্যাসেল পাড়সহ ডিজাইনার ওড়না। নিত্য ব্যবহারের ও যেকোনো জামার সাথে মানানসই।':
    'Soft pure cotton designer orna featuring deep green block prints and neatly finished tassel borders. Versatile for daily wear and festive pairings.',
  'অফিস ও ক্যাজুয়াল আউটিংয়ের জন্য প্রি-ওয়াশড লিনেন-কটন ছেলেদের শার্ট—সারাদিন আরামদায়ক ও স্মার্ট ফিট।':
    "Pre-washed linen-cotton men's shirt tailored for office and casual outings—breathable, comfortable, and smartly fitted all day.",
  'প্রিমিয়াম স্ট্রেচ কটন গ্যাবার্ডিন স্লিম-ফিট প্যান্ট। নিখুঁত ফিটিং, মজবুত জিপার ও দীর্ঘস্থায়ী রঙ।':
    'Premium stretch cotton gabardine slim-fit pants with tailored fit, sturdy zipper, and long-lasting color.',
  'নরম ও রঙ-পাকা খাঁটি সুতি লন প্রিন্টেড গজ কাপড়। ১ থেকে ৩.৫ গজ পর্যন্ত প্রয়োজনমতো অর্ডার করুন।':
    'Soft, colorfast pure cotton lawn printed yardage fabric. Order custom cuts from 1 to 3.5 yards as needed.',
  '১০০% কমবড কটন কাপড়ে কলার ও প্ল্যাকেটে নিখুঁত টোনাল এমব্রয়ডারিসহ ছেলেদের স্টাইলিশ পাঞ্জাবি।':
    "Stylish men's panjabi made from 100% combed cotton with subtle tonal embroidery on the collar and placket.",
  'উৎসব ও অনুষ্ঠানের জন্য সিল্ক-জর্জেট কাপড়ে সূক্ষ্ম শ্যাম্পেইন গোল্ড জরি বর্ডার দেওয়া প্রিমিয়াম পার্টি ওড়না।':
    'Premium silk-georgette party orna finished with delicate champagne-gold zari borders for occasions and celebrations.',
  'আকর্ষণীয় টিল ও গোলাপি ফ্লোরাল ডিজাইনের নরম ও আরামদায়ক মেয়েদের নিটেড শীতের গেঞ্জি (Esmara)। হালকা ও মাঝারি শীতের জন্য উপযোগী।':
    "Soft and comfortable women's knitted winter sweater (Esmara) in a teal and pink floral pattern. Ideal for mild to cool winter days.",
  'নরম ও আরামদায়ক গোল্ডেন বেজ ভেলভেট ফ্লিস কাপড়ের স্টাইলিশ শীতের হুডি। ভেতরে উষ্ণ ব্ল্যাক ফ্লিস লাইনিং, মজবুত ড্রস্ট্রিং ও ক্যাঙ্গারু পকেট থাকায় প্রতিদিনের শীতের ফ্যাশনে দারুণ মানানসই।':
    'Soft and comfortable golden beige velvet fleece winter hoodie featuring a warm black fleece-lined hood, contrast drawstrings, and a front kangaroo pocket for everyday winter style.',
};

const SPEC_NOTE_EN_MAP: Record<string, string> = {
  'সাইজ: M, L, XL, XXL · হেভি ফ্লিস': 'Sizes: M, L, XL, XXL · Heavy Fleece',
  'সাইজ: M, L, XL · ১০০% রিবড সুতি': 'Sizes: M, L, XL · 100% Ribbed Cotton',
  'কাপড়: ১০০% সুতি · দৈর্ঘ্য ২.৫ গজ': 'Fabric: 100% Cotton · 2.5 yds length',
  'সাইজ: M, L, XL · প্রি-ওয়াশড লিনেন': 'Sizes: M, L, XL · Pre-washed Linen',
  'ওয়েস্ট: 30, 32, 34, 36 · স্ট্রেচ টুইল':
    'Waist: 30, 32, 34, 36 · Stretch Twill',
  'বহর: ৪৪ ইঞ্চি · ১০০% সুতি লন': 'Width: 44 in · 100% Cotton Lawn',
  'সাইজ: M, L, XL, XXL · কমবড কটন': 'Sizes: M, L, XL, XXL · Combed Cotton',
  'কাপড়: সিল্ক-জর্জেট · জরি বর্ডার': 'Fabric: Silk-Georgette · Zari Border',
  'সাইজ: M, L, XL · নরম নিটেড কটন ব্লেন্ড':
    'Sizes: M, L, XL · Soft Knitted Cotton Blend',
  'সাইজ: M, L, XL, XXL · সফট ভেলভেট ফ্লিস':
    'Sizes: M, L, XL, XXL · Soft Velvet Fleece',
};

const COLOR_EN_MAP: Record<string, string> = {
  'গাঢ় এমেরাল্ড': 'Deep Emerald',
  চারকোল: 'Charcoal',
  'চারকোল স্লেট': 'Charcoal Slate',
  কালো: 'Black',
  'আইভরি এমেরাল্ড': 'Ivory Emerald',
  'হালকা ক্রিম': 'Soft Cream',
  ওটমিল: 'Oatmeal',
  'অলিভ সেজ': 'Olive Sage',
  'স্যান্ড খাকি': 'Sand Khaki',
  'টিল সবুজ': 'Teal Green',
  আইভরি: 'Ivory',
  'গাঢ় এমেরাল্ড সবুজ': 'Deep Emerald Green',
  'ফরেস্ট এমেরাল্ড গোল্ড': 'Forest Emerald Gold',
  শ্যাম্পেইন: 'Champagne',
  স্ট্যান্ডার্ড: 'Standard',
  সাদা: 'White',
  লাল: 'Red',
  নীল: 'Blue',
  সবুজ: 'Green',
  হলুদ: 'Yellow',
  গোলাপি: 'Pink',
  বেগুনি: 'Purple',
  বাদামি: 'Brown',
  'নেভি ব্লু': 'Navy Blue',
  'টিল ও গোলাপি': 'Teal & Pink',
  'গোল্ডেন বেজ': 'Golden Beige',
};

const SIZE_EN_MAP: Record<string, string> = {
  '১ গজ': '1 yd',
  '২ গজ': '2 yds',
  '২.৫ গজ': '2.5 yds',
  '৩ গজ': '3 yds',
  '৩.৫ গজ': '3.5 yds',
  '২.৫ গজ দৈর্ঘ্য': '2.5 yd length',
  'ওড়না কম্বো': 'Orna Combo',
};

const PHRASE_REPLACEMENTS: Array<[string, string]> = [
  ['প্রিমিয়াম', 'Premium'],
  ['এক্সক্লুসিভ', 'Exclusive'],
  ['ডিজাইনার', 'Designer'],
  ['স্টাইলিশ', 'Stylish'],
  ['ক্যাজুয়াল', 'Casual'],
  ['ফরমাল', 'Formal'],
  ['প্রিন্টেড', 'Printed'],
  ['ব্লক-প্রিন্ট', 'Block-Print'],
  ['ব্লক প্রিন্ট', 'Block Print'],
  ['জিপ-আপ', 'Zip-Up'],
  ['ফুল হাতা', 'Full-Sleeve'],
  ['হাফ হাতা', 'Half-Sleeve'],
  ['টি-শার্ট', 'T-Shirt'],
  ['গ্যাবার্ডিন', 'Gabardine'],
  ['পাঞ্জাবি', 'Panjabi'],
  ['থ্রি-পিস', 'Three-Piece'],
  ['রেডিমেড', 'Readymade'],
  ['বোরকা', 'Borka'],
  ['কুর্তি', 'Kurti'],
  ['শাড়ি', 'Sharee'],
  ['ওড়না', 'Orna'],
  ['গজ কাপড়', 'Yardage Fabric'],
  ['থান কাপড়', 'Yardage Fabric'],
  ['কাপড়', 'Fabric'],
  ['পোশাক', 'Wear'],
  ['জ্যাকেট', 'Jacket'],
  ['হুডি', 'Hoodie'],
  ['সোয়েটার', 'Sweater'],
  ['গেঞ্জি', 'Sweater'],
  ['নিটেড', 'Knitted'],
  ['ফ্লোরাল', 'Floral'],
  ['ভেলভেট', 'Velvet'],
  ['গোল্ডেন বেজ', 'Golden Beige'],
  ['ফ্লিস', 'Fleece'],
  ['শার্ট', 'Shirt'],
  ['প্যান্ট', 'Pant'],
  ['লিনেন', 'Linen'],
  ['সিল্ক-জর্জেট', 'Silk-Georgette'],
  ['জর্জেট', 'Georgette'],
  ['সিল্ক', 'Silk'],
  ['সুতি লন', 'Cotton Lawn'],
  ['সুতি', 'Cotton'],
  ['কটন', 'Cotton'],
  ['জরি বর্ডার', 'Zari Border'],
  ['জরি', 'Zari'],
  ['পার্টি', 'Party'],
  ['শীতের', 'Winter'],
  ['ছেলেদের', "Men's"],
  ['মেয়েদের', "Women's"],
  ['বাচ্চাদের', "Kids'"],
  ['এমেরাল্ড', 'Emerald'],
  ['প্রতি গজ', 'Per Yard'],
  ['সাইজ:', 'Sizes:'],
  ['ওয়েস্ট:', 'Waist:'],
  ['বহর:', 'Width:'],
  ['দৈর্ঘ্য', 'Length'],
  ['ইঞ্চি', 'in'],
  ['হেভি', 'Heavy'],
  ['রিবড', 'Ribbed'],
  ['প্রি-ওয়াশড', 'Pre-washed'],
  ['কমবড', 'Combed'],
  ['স্ট্রেচ টুইল', 'Stretch Twill'],
  ['গজ', 'yd'],
  ['স্টুডিও', 'Studio'],
  ['বুটিকস', 'Boutiques'],
  ['ফেব্রিক্স', 'Fabrics'],
  ['হাউস', 'House'],
  ['শপ', 'Shop'],
  ['গাজীপুর', 'Gazipur'],
  ['ঢাকা', 'Dhaka'],
  ['লুম', 'Loom'],
  ['নূর', 'Noor'],
  ['নতুন', 'New'],
  ['পণ্য', 'Item'],
  ['আরও', 'more'],
  ['টি', ''],
];

function applyPhraseReplacements(text: string): string {
  let result = text;
  for (const [bn, en] of PHRASE_REPLACEMENTS) {
    if (result.includes(bn)) {
      result = result.split(bn).join(en);
    }
  }
  return toEnglishDigits(result).replace(/\s{2,}/g, ' ').trim();
}

export function localizeCategory(category: string, lang: Language): string {
  if (lang === 'bn') return category;
  return CATEGORY_EN_MAP[category] ?? applyPhraseReplacements(category);
}

export function localizeKidsAge(age: string, lang: Language): string {
  if (lang === 'bn') return age;
  return KIDS_AGE_EN_MAP[age] ?? applyPhraseReplacements(age);
}

export function localizeShopName(shopName: string, lang: Language): string {
  if (lang === 'bn') return shopName;
  const trimmed = shopName.trim();
  return SHOP_NAME_EN_MAP[trimmed] ?? applyPhraseReplacements(trimmed);
}

function normalizeDisplayTitle(text: string): string {
  return text
    .replace(/\b(Women|Men)'(\s)/gi, "$1's$2")
    .replace(/\s{2,}/g, ' ')
    .trim();
}

export function localizeProductName(
  name: string,
  lang: Language,
  item?: Pick<ClothingItem, 'nameBn' | 'nameEn'>,
): string {
  if (lang === 'en' && item?.nameEn?.trim()) {
    return normalizeDisplayTitle(item.nameEn.trim());
  }
  if (lang === 'bn' && item?.nameBn?.trim()) return item.nameBn.trim();
  if (lang === 'bn') return name;
  const trimmed = name.trim();
  return normalizeDisplayTitle(
    PRODUCT_NAME_EN_MAP[trimmed] ?? applyPhraseReplacements(trimmed),
  );
}

export function localizeProductDescription(
  description: string,
  item: ClothingItem,
  lang: Language,
): string {
  if (lang === 'en' && item.descriptionEn?.trim()) {
    return item.descriptionEn.trim();
  }
  if (lang === 'bn' && item.descriptionBn?.trim()) {
    return item.descriptionBn.trim();
  }
  if (lang === 'bn') return description;
  const trimmed = description.trim();
  if (PRODUCT_DESC_EN_MAP[trimmed]) return PRODUCT_DESC_EN_MAP[trimmed];
  if (trimmed.includes('থেকে সংগৃহীত মানসম্মত পণ্য')) {
    return `Quality product curated from ${localizeShopName(
      item.shopName || item.sellerName,
      'en',
    )}.`;
  }
  if (!trimmed || trimmed === 'আরামদায়ক ও মানসম্মত পোশাক।') {
    return 'Comfortable, quality apparel curated for everyday wear.';
  }
  return applyPhraseReplacements(trimmed);
}

export function localizeSpecNote(
  specNote: string | undefined,
  lang: Language,
  item?: Pick<ClothingItem, 'specNoteBn' | 'specNoteEn'>,
): string | undefined {
  if (lang === 'en' && item?.specNoteEn?.trim()) return item.specNoteEn.trim();
  if (lang === 'bn' && item?.specNoteBn?.trim()) return item.specNoteBn.trim();
  if (!specNote) return undefined;
  if (lang === 'bn') return specNote;
  const trimmed = specNote.trim();
  return SPEC_NOTE_EN_MAP[trimmed] ?? applyPhraseReplacements(trimmed);
}

export function localizeColor(color: string, lang: Language): string {
  if (lang === 'bn') return color;
  const trimmed = color.trim();
  return COLOR_EN_MAP[trimmed] ?? applyPhraseReplacements(trimmed);
}

export function localizeSize(size: string, lang: Language): string {
  if (lang === 'bn') return size;
  const trimmed = size.trim();
  return SIZE_EN_MAP[trimmed] ?? applyPhraseReplacements(trimmed);
}

export function localizeFabricMeta(
  value: string | undefined,
  kind: 'width' | 'fabric' | 'shrinkage',
  lang: Language,
): string {
  if (lang === 'bn') {
    if (value) return value;
    if (kind === 'width') return '৪৪ ইঞ্চি';
    if (kind === 'fabric') return '১০০% সুতি লন';
    return 'রঙ পাকা; প্রথম ধোয়ায় ~২% হালকা সঙ্কোচন হতে পারে';
  }
  if (kind === 'width') {
    if (!value || value === '৪৪ ইঞ্চি') return '44 inches';
    return applyPhraseReplacements(value);
  }
  if (kind === 'fabric') {
    if (!value || value.includes('১০০% সুতি লন')) {
      return '100% Cotton Lawn (Voile Finish)';
    }
    return applyPhraseReplacements(value);
  }
  if (!value || value.includes('সঙ্কোচন')) {
    return 'Colorfast; minimal (~2%) shrinkage on first wash';
  }
  return applyPhraseReplacements(value);
}

const TAILOR_EN_MAP: Record<
  string,
  {name: string; location: string; specialty: string; wageRange: string}
> = {
  'tailor-1': {
    name: 'Master Karim Tailors',
    location: 'Joydebpur Bazar, Lane 2 (near Grand Mosque), Gazipur',
    specialty: 'Three-piece, kurti, regular dress & blouse fitting',
    wageRange: '৳350 – ৳550',
  },
  'tailor-2': {
    name: 'Sonargaon Fashion Tailors',
    location: 'Chowrasta City Market, 2nd Floor (Shop 14), Gazipur',
    specialty: 'Long/flared dress, borka & panjabi tailoring',
    wageRange: '৳400 – ৳700',
  },
};

export function localizeTailor(
  tailor: TailorListing,
  lang: Language,
): TailorListing {
  if (lang === 'bn') return tailor;
  const en = TAILOR_EN_MAP[tailor.id];
  if (!en) return tailor;
  return {...tailor, ...en};
}

export function localizeTailorDisclaimer(lang: Language): string {
  return lang === 'bn'
    ? 'দর্জির কাজ, সময় ও মজুরি সরাসরি দর্জির সাথে—আমরা শুধু ঠিকানা দিই।'
    : 'Work, delivery time, and fees are arranged directly with the tailor—we only share addresses.';
}
