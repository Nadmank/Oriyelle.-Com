import {useMemo} from 'react';
import {
  ArrowRight,
  RefreshCcw,
  ShieldCheck,
  Star,
  Truck,
} from 'lucide-react';
import type {ClothingItem, ClothingOrderSelection} from '../types';
import {useCart} from '../context/CartContext';
import type {Language} from '../i18n/translations';
import {formatBdt} from '../utils/imageUtils';
import {
  localizeProductName,
  localizeSpecNote,
} from '../i18n/catalogText';
import {CatalogImage} from './CatalogImage';

interface StorefrontHomeProps {
  clothing: ClothingItem[];
  loading: boolean;
  error: string | null;
  lang: Language;
  onRetry: () => Promise<void>;
  onSelectCategory: (category: string) => void;
  onViewAll: () => void;
  onOpenProduct: (selection: ClothingOrderSelection) => void;
}

// Text-free boutique hero photography so the HTML headline stays crisp & legible
const HERO_IMAGE = '/src/assets/images/hero_emerald_boutique_1798046844720.jpg';

const CATEGORY_CARDS = [
  {
    id: 'winter',
    value: 'শীতের পোশাক',
    labelBn: 'শীতের পোশাক',
    labelEn: 'Winter Collection',
    subBn: 'জ্যাকেট, হুডি ও উষ্ণ ফ্লিস',
    subEn: 'Jackets, hoodies & warm fleece',
    seasonal: true,
    image: '/src/assets/images/product_winter_hoodie_1798067704347.jpg',
  },
  {
    id: 'men',
    value: 'ছেলেদের পোশাক',
    labelBn: 'ছেলেদের কালেকশন',
    labelEn: "Men's Wear",
    subBn: 'শার্ট, প্যান্ট ও ফুল হাতা টি-শার্ট',
    subEn: 'Shirts, pants & full-sleeve tees',
    seasonal: false,
    image: '/src/assets/images/product_mens_fullsleeve_tshirt_1798067703824.jpg',
  },
  {
    id: 'orna',
    value: 'মেয়েদের ওড়না',
    labelBn: 'মেয়েদের ওড়না',
    labelEn: "Women's Orna",
    subBn: 'সুতি, জর্জেট ও ডিজাইনার ওড়না',
    subEn: 'Cotton, georgette & designer',
    seasonal: false,
    image: '/src/assets/images/product_designer_cotton_orna_1798067705686.jpg',
  },
  {
    id: 'fabric',
    value: 'থান/গজ কাপড়',
    labelBn: 'গজ কাপড়',
    labelEn: 'Yardage Fabrics',
    subBn: 'মানসম্মত আনস্টিচড কাপড়',
    subEn: 'Quality unstitched fabrics',
    seasonal: false,
    image: '/src/assets/images/fabric_cotton_yardage_1796779648230.jpg',
  },
] as const;

const CUSTOMER_REVIEWS = [
  {
    id: 'rev-1',
    nameBn: 'সাদিয়া আফরিন',
    nameEn: 'Sadia Afrin',
    locationBn: 'জয়দেবপুর, গাজীপুর',
    locationEn: 'Joydebpur, Gazipur',
    quoteBn:
      'প্রিন্টেড সুতি গজ কাপড়ের মান অসাধারণ ছিল—রঙ পাকা ও ৪৪ ইঞ্চি বহর একদম ঠিক। পাশে দর্জির ঠিকানা থাকায় বানানোও সহজ হয়েছে।',
    quoteEn:
      'The printed cotton Goj Kapor fabric quality was excellent—fast color and exact 44-inch width.',
    tagBn: 'যাচাইকৃত ক্রেতা · গজ কাপড়',
    tagEn: 'Verified Buyer · Yardage',
  },
  {
    id: 'rev-2',
    nameBn: 'রাকিবুল ইসলাম',
    nameEn: 'Rakibul Islam',
    locationBn: 'উত্তরা, ঢাকা',
    locationEn: 'Uttara, Dhaka',
    quoteBn:
      'গ্যাবার্ডিন প্যান্টের ওয়েস্ট ৩২ আর লিনেন শার্ট L সাইজ নিয়েছি—দুটোর ফিটিংই একদম পারফেক্ট। কাপড়ের ফিনিশিং খুব ভালো।',
    quoteEn:
      'Ordered waist 32 gabardine pants and size L linen shirt—both fit accurately and feel durable.',
    tagBn: 'যাচাইকৃত ক্রেতা · প্যান্ট ও শার্ট',
    tagEn: 'Verified Buyer · Pants & Shirt',
  },
  {
    id: 'rev-3',
    nameBn: 'নুসরাত জাহান',
    nameEn: 'Nusrat Jahan',
    locationBn: 'চৌরাস্তা, গাজীপুর',
    locationEn: 'Chourasta, Gazipur',
    quoteBn:
      'ডিজাইনার সুতি ওড়না ও ফুল হাতা টি-শার্ট হাতে পেয়ে চেক করে COD-তে বিল দিয়েছি। ডেলিভারি খুবই দ্রুত ও বিশ্বস্ত।',
    quoteEn:
      'Checked my cotton orna and full-sleeve t-shirt parcel before paying COD. Fast and trustworthy delivery.',
    tagBn: 'যাচাইকৃত ক্রেতা · COD ডেলিভারি',
    tagEn: 'Verified Buyer · Fast COD',
  },
] as const;

interface ProductCardProps {
  item: ClothingItem;
  badgeText: string;
  badgeTone: 'emerald' | 'dark' | 'amber';
  lang: Language;
  onOpenProduct: (selection: ClothingOrderSelection) => void;
}

function ProductCard({
  item,
  badgeText,
  badgeTone,
  lang,
  onOpenProduct,
}: ProductCardProps) {
  const isAvailable = item.availability === 'Available';
  const isFabric = item.category === 'থান/গজ কাপড়';
  const defaultUnitPrice = isFabric ? Math.round(item.price * 2.5) : item.price;

  const badgeClass =
    badgeTone === 'emerald'
      ? 'bg-[#065F46] text-white'
      : badgeTone === 'amber'
        ? 'bg-amber-900/90 text-white'
        : 'bg-[#111827] text-white';

  const handleOpen = () => {
    onOpenProduct({
      item,
      selectedYards: isFabric ? 2.5 : undefined,
      selectedSize: isFabric ? '২.৫ গজ' : item.sizes[0] || 'M',
      selectedColor: item.colors[0] || 'স্ট্যান্ডার্ড',
      quantity: 1,
      calculatedSubtotal: defaultUnitPrice,
    });
  };

  const localizedName = localizeProductName(item.name, lang);
  const localizedSpecNote = localizeSpecNote(item.specNote, lang);
  const specLine =
    localizedSpecNote ||
    (isFabric
      ? `${lang === 'bn' ? 'বহর' : 'Width'}: ${
          lang === 'bn' ? item.widthInfo || '৪৪ ইঞ্চি' : '44 in'
        }`
      : `${lang === 'bn' ? 'সাইজ' : 'Sizes'}: ${item.sizes.slice(0, 4).join(', ')}`);

  return (
    <article className="group flex flex-col bg-white border border-gray-200 rounded-xl overflow-hidden transition-all duration-200 hover:-translate-y-0.5 hover:shadow-md">
      {/* Uniform 1:1 square image on neutral studio backdrop */}
      <button
        type="button"
        onClick={handleOpen}
        className="relative aspect-square w-full bg-[#F3F4F6] overflow-hidden text-left block"
      >
        <CatalogImage
          src={item.imageUrl}
          alt={localizedName}
          fallbackTitle={localizedName}
          className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-105"
        />
        <span
          className={`absolute top-2.5 left-2.5 px-2 py-0.5 text-[10px] sm:text-[11px] font-medium tracking-wide rounded-sm ${badgeClass}`}
        >
          {badgeText}
        </span>
      </button>

      {/* Consistent card body baseline */}
      <div className="p-2.5 sm:p-4 flex flex-col flex-1 gap-2 sm:gap-2.5">
        <div className="flex-1 space-y-1">
          <button
            type="button"
            onClick={handleOpen}
            className="text-left w-full"
          >
            <h3 className="text-[13px] sm:text-[15px] font-semibold text-[#111827] leading-snug line-clamp-2 group-hover:text-[#065F46] transition-colors">
              {localizedName}
            </h3>
          </button>
          <p className="text-[11px] sm:text-xs text-[#4B5563] truncate">
            {specLine}
          </p>
          <p className="font-mono text-sm sm:text-[15px] font-semibold text-[#065F46] tabular-nums">
            {formatBdt(item.price)}
            {isFabric && (
              <span className="text-[11px] font-sans font-normal text-[#4B5563]">
                {lang === 'bn' ? '/গজ' : '/yd'}
              </span>
            )}
          </p>
        </div>

        {isAvailable ? (
          <button
            type="button"
            onClick={handleOpen}
            className="w-full h-10 min-h-[40px] inline-flex items-center justify-center px-3 text-xs font-semibold rounded-lg bg-[#065F46] hover:bg-[#064E3B] text-white transition-colors whitespace-nowrap"
          >
            {lang === 'bn' ? 'এখনই কিনুন' : 'Buy Now'}
          </button>
        ) : (
          <button
            type="button"
            disabled
            className="w-full h-10 min-h-[40px] inline-flex items-center justify-center px-3 text-xs font-medium rounded-lg border border-gray-200 bg-gray-100 text-gray-400 cursor-not-allowed whitespace-nowrap"
          >
            {lang === 'bn' ? 'স্টক শেষ' : 'Sold Out'}
          </button>
        )}
      </div>
    </article>
  );
}

export function StorefrontHome({
  clothing,
  loading,
  error,
  lang,
  onRetry,
  onSelectCategory,
  onViewAll,
  onOpenProduct,
}: StorefrontHomeProps) {
  const {offerSettings} = useCart();

  // Split curated catalog into strictly distinct New Arrivals & Best Sellers
  // ensuring unique IDs, titles, images, and prices (falling back only on price if needed).
  const {newArrivals, bestSellers} = useMemo(() => {
    const normalizeTitle = (name: string) => name.trim().toLowerCase();
    const normalizeImg = (url: string) => url.trim().toLowerCase();

    const uniqueCatalog: ClothingItem[] = [];
    const seenIds = new Set<string>();
    const seenTitles = new Set<string>();
    const seenImages = new Set<string>();

    for (const item of clothing) {
      const titleKey = normalizeTitle(item.name);
      const imgKey = normalizeImg(item.imageUrl);
      if (
        seenIds.has(item.id) ||
        (titleKey && seenTitles.has(titleKey)) ||
        (imgKey && seenImages.has(imgKey))
      ) {
        continue;
      }
      seenIds.add(item.id);
      if (titleKey) seenTitles.add(titleKey);
      if (imgKey) seenImages.add(imgKey);
      uniqueCatalog.push(item);
    }

    const taggedNew = uniqueCatalog.filter((i) => i.collectionTag === 'new');
    const taggedBest = uniqueCatalog.filter(
      (i) => i.collectionTag === 'best' || i.collectionTag === 'limited',
    );

    const usedIds = new Set<string>();
    const usedPrices = new Set<number>();

    const pickInto = (
      target: ClothingItem[],
      candidates: ClothingItem[],
      enforceUniquePrice: boolean,
    ) => {
      for (const item of candidates) {
        if (target.length >= 4) break;
        if (usedIds.has(item.id)) continue;
        if (enforceUniquePrice && usedPrices.has(item.price)) continue;
        target.push(item);
        usedIds.add(item.id);
        usedPrices.add(item.price);
      }
    };

    const newSlice: ClothingItem[] = [];
    pickInto(newSlice, taggedNew, true);
    pickInto(newSlice, uniqueCatalog, true);
    pickInto(newSlice, taggedNew, false);
    pickInto(newSlice, uniqueCatalog, false);

    const bestSlice: ClothingItem[] = [];
    pickInto(bestSlice, taggedBest, true);
    pickInto(bestSlice, uniqueCatalog, true);
    pickInto(bestSlice, taggedBest, false);
    pickInto(bestSlice, uniqueCatalog, false);

    return {
      newArrivals: newSlice,
      bestSellers: bestSlice,
    };
  }, [clothing]);

  const scrollToSection = (id: string) => {
    const el = document.getElementById(id);
    if (el) {
      el.scrollIntoView({behavior: 'smooth', block: 'start'});
    }
  };

  const offerSubtitle = useMemo(() => {
    if (!offerSettings.enabled) {
      return lang === 'bn'
        ? 'নতুন শীতের কালেকশন ও গজ কাপড়ে সেরা মান ও দ্রুত ডেলিভারি।'
        : 'Explore our curated winter wear and quality fabrics with fast Gazipur delivery.';
    }
    if (offerSettings.mode === 'fixed' && offerSettings.value > 0) {
      return lang === 'bn'
        ? `যেকোনো ${offerSettings.minItems}টি পণ্য অর্ডার করলেই ${formatBdt(offerSettings.value)} ছাড় অটো যুক্ত হবে।`
        : `Order any ${offerSettings.minItems}+ items to get ${formatBdt(offerSettings.value)} off automatically.`;
    }
    if (offerSettings.mode === 'percent' && offerSettings.value > 0) {
      return lang === 'bn'
        ? `যেকোনো ${offerSettings.minItems}টি পণ্য অর্ডার করলেই ${offerSettings.value}% ছাড় অটো যুক্ত হবে।`
        : `Order any ${offerSettings.minItems}+ items to get ${offerSettings.value}% off automatically.`;
    }
    return lang === 'bn'
      ? offerSettings.noteBn ||
          'অর্ডার কনফার্ম করার সময় সেলার সেরা ডিসকাউন্ট জানিয়ে দেবেন।'
      : 'Order 2+ items and our seller will confirm your special discount directly.';
  }, [offerSettings, lang]);

  return (
    <div className="space-y-0">
      {/* 1. Full-Width High-Impact Hero Banner */}
      <section className="relative overflow-hidden bg-[#111827] -mx-4 sm:mx-0 w-[calc(100%+2rem)] sm:w-full sm:rounded-2xl">
        <div className="relative min-h-[340px] sm:min-h-[500px] lg:min-h-[540px] flex items-center">
          <img
            src={HERO_IMAGE}
            alt="Oriyelle.com winter wear, men's fashion, women's orna and fabrics"
            referrerPolicy="no-referrer"
            className="absolute inset-0 w-full h-full object-cover object-center"
          />
          <div
            aria-hidden="true"
            className="absolute inset-0 bg-gradient-to-r from-[#0B1F19]/92 via-[#0B1F19]/75 to-[#0B1F19]/30"
          />

          <div className="relative z-10 w-full px-5 sm:px-12 lg:px-16 py-10 sm:py-20">
            <div className="max-w-2xl space-y-4 sm:space-y-5 text-white">
              <p className="text-xs sm:text-sm font-medium tracking-wide text-emerald-200">
                Oriyelle.com
              </p>
              <h1 className="font-display text-[26px] sm:text-5xl lg:text-[52px] font-semibold leading-[1.18] tracking-tight text-balance">
                {lang === 'bn' ? (
                  'সেরা মানের পোশাক ও গজ কাপড়, এখন আপনার হাতের মুঠোয়'
                ) : (
                  <>
                    What you need?
                    <br />
                    Search and Scroll!
                  </>
                )}
              </h1>
              <p className="text-sm sm:text-base lg:text-lg text-gray-100/95 leading-relaxed max-w-xl">
                {lang === 'bn'
                  ? 'শীতের এক্সক্লুসিভ কালেকশন, ছেলেদের ফ্যাশন ও মেয়েদের ওড়না—গাজীপুর জুড়ে ক্যাশ অন ডেলিভারি সুবিধা।'
                  : "Exclusive winter wear, men's fashion, Womens fashionable wears, and yardage fabrics with Cash on Delivery across Gazipur."}
              </p>
              <div className="pt-1 sm:pt-2">
                <button
                  type="button"
                  onClick={() => scrollToSection('categories')}
                  className="inline-flex items-center gap-2 px-6 sm:px-7 py-3 sm:py-3.5 min-h-[44px] text-sm sm:text-base font-semibold text-white bg-[#065F46] hover:bg-[#064E3B] rounded-lg transition-colors shadow-lg shadow-black/20"
                >
                  <span>
                    {lang === 'bn' ? 'এখনই কিনুন' : 'Shop Now'}
                  </span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 2. Trust Badges Strip (3 Columns) */}
      <section className="py-6 sm:py-10 border-b border-gray-200">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 sm:gap-8">
          <div className="flex items-start gap-3.5">
            <div className="w-10 h-10 rounded-lg bg-[#ECFDF5] text-[#065F46] flex items-center justify-center shrink-0">
              <ShieldCheck className="w-5 h-5" strokeWidth={1.8} />
            </div>
            <div className="space-y-0.5">
              <h2 className="text-sm font-semibold text-[#111827]">
                {lang === 'bn' ? 'ক্যাশ অন ডেলিভারি (COD)' : 'Cash on Delivery'}
              </h2>
              <p className="text-xs text-[#4B5563] leading-relaxed">
                {lang === 'bn'
                  ? 'পণ্য হাতে পেয়ে টাকা পরিশোধের সুবিধা।'
                  : 'Pay safely in cash after receiving your product.'}
              </p>
            </div>
          </div>

          <div className="flex items-start gap-3.5">
            <div className="w-10 h-10 rounded-lg bg-[#ECFDF5] text-[#065F46] flex items-center justify-center shrink-0">
              <Truck className="w-5 h-5" strokeWidth={1.8} />
            </div>
            <div className="space-y-0.5">
              <h2 className="text-sm font-semibold text-[#111827]">
                {lang === 'bn' ? 'দ্রুত ডেলিভারি' : 'Fast Delivery'}
              </h2>
              <p className="text-xs text-[#4B5563] leading-relaxed">
                {lang === 'bn'
                  ? 'গাজীপুরে নির্দিষ্ট সময়ে দ্রুত ও নিরাপদ ডেলিভারি।'
                  : 'Fast, reliable delivery right to your doorstep in Gazipur.'}
              </p>
            </div>
          </div>

          <div className="flex items-start gap-3.5">
            <div className="w-10 h-10 rounded-lg bg-[#ECFDF5] text-[#065F46] flex items-center justify-center shrink-0">
              <RefreshCcw className="w-5 h-5" strokeWidth={1.8} />
            </div>
            <div className="space-y-0.5">
              <h2 className="text-sm font-semibold text-[#111827]">
                {lang === 'bn'
                  ? 'সহজ রিটার্ন ও এক্সচেঞ্জ'
                  : 'Easy Return & Exchange'}
              </h2>
              <p className="text-xs text-[#4B5563] leading-relaxed">
                {lang === 'bn'
                  ? 'সাইজ বা পণ্যে সমস্যা থাকলে পরিবর্তনের সুযোগ।'
                  : 'Hassle-free size exchange if there is any issue.'}
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* 3. Shop by Category (4 Square Visual Cards) */}
      <section id="categories" className="py-8 sm:py-16 scroll-mt-16 sm:scroll-mt-20">
        <div className="flex items-end justify-between gap-3 mb-5 sm:mb-8">
          <div className="space-y-1">
            <h2 className="font-display text-xl sm:text-3xl font-semibold text-[#111827]">
              {lang === 'bn' ? 'ক্যাটাগরি অনুযায়ী কিনুন' : 'Shop by Category'}
            </h2>
            <p className="text-xs sm:text-sm text-[#4B5563]">
              {lang === 'bn'
                ? 'শীতের পোশাক, ছেলেদের ফ্যাশন, ওড়না ও গজ কাপড়'
                : "Winter wear, men's essentials, orna & yardage fabrics"}
            </p>
          </div>
          <button
            type="button"
            onClick={onViewAll}
            className="text-xs sm:text-sm font-semibold text-[#065F46] hover:text-[#064E3B] inline-flex items-center gap-1 whitespace-nowrap shrink-0 py-1"
          >
            {lang === 'bn' ? 'সব দেখুন' : 'View All'}
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>

        <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-6">
          {CATEGORY_CARDS.map((cat) => (
            <button
              key={cat.id}
              type="button"
              onClick={() => onSelectCategory(cat.value)}
              className="group text-left flex flex-col gap-2.5 focus:outline-none"
            >
              <div className="relative aspect-square w-full rounded-xl overflow-hidden bg-[#F3F4F6] border border-gray-200">
                <CatalogImage
                  src={cat.image}
                  alt={lang === 'bn' ? cat.labelBn : cat.labelEn}
                  fallbackTitle={lang === 'bn' ? cat.labelBn : cat.labelEn}
                  className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-105"
                />
                {cat.seasonal && (
                  <span className="absolute top-2.5 left-2.5 px-2 py-0.5 text-[10px] sm:text-[11px] font-medium bg-[#065F46] text-white rounded-sm">
                    {lang === 'bn' ? 'মৌসুমি' : 'Seasonal'}
                  </span>
                )}
              </div>
              <div className="space-y-0.5">
                <p className="text-sm sm:text-base font-semibold text-[#111827] group-hover:text-[#065F46] transition-colors">
                  {lang === 'bn' ? cat.labelBn : cat.labelEn}
                </p>
                <p className="text-[11px] sm:text-xs text-[#4B5563]">
                  {lang === 'bn' ? cat.subBn : cat.subEn}
                </p>
              </div>
            </button>
          ))}
        </div>
      </section>

      {/* Error State (non-blocking if Firestore offline) */}
      {error && (
        <div className="mb-8 bg-red-50 border border-red-200 rounded-xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <p className="text-sm text-red-800">{error}</p>
          <button
            type="button"
            onClick={() => void onRetry()}
            className="px-4 py-2 text-xs font-semibold text-white bg-[#111827] rounded-lg self-start sm:self-center whitespace-nowrap"
          >
            {lang === 'bn' ? 'আবার চেষ্টা করুন' : 'Retry'}
          </button>
        </div>
      )}

      {/* 4. Curated Section 1: New Arrivals (নতুন কালেকশন) */}
      <section
        id="new-arrivals"
        className="py-8 sm:py-16 border-t border-gray-200 scroll-mt-16 sm:scroll-mt-20"
      >
        <div className="flex items-end justify-between gap-3 mb-5 sm:mb-8">
          <div className="space-y-1">
            <h2 className="font-display text-xl sm:text-3xl font-semibold text-[#111827]">
              {lang === 'bn' ? 'নতুন কালেকশন' : 'New Arrivals'}
            </h2>
            <p className="text-xs sm:text-sm text-[#4B5563]">
              {lang === 'bn'
                ? 'শীতের হুডি, ফুল হাতা টি-শার্ট, ওড়না ও শার্ট'
                : 'Winter hoodie, full-sleeve tee, designer orna & shirt'}
            </p>
          </div>
          <button
            type="button"
            onClick={onViewAll}
            className="text-xs sm:text-sm font-semibold text-[#065F46] hover:text-[#064E3B] inline-flex items-center gap-1 whitespace-nowrap shrink-0 py-1"
          >
            {lang === 'bn' ? 'সব দেখুন' : 'View All'}
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>

        {loading && clothing.length === 0 ? (
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-6">
            {[0, 1, 2, 3].map((idx) => (
              <div
                key={idx}
                className="bg-white border border-gray-200 rounded-xl overflow-hidden animate-pulse"
              >
                <div className="aspect-square bg-gray-200" />
                <div className="p-2.5 sm:p-4 space-y-2.5">
                  <div className="h-4 bg-gray-200 rounded w-3/4" />
                  <div className="h-3 bg-gray-100 rounded w-1/2" />
                  <div className="h-9 bg-gray-100 rounded-lg" />
                </div>
              </div>
            ))}
          </div>
        ) : (
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-6">
            {newArrivals.map((item) => (
              <ProductCard
                key={item.id}
                item={item}
                badgeText={lang === 'bn' ? 'নতুন' : 'New'}
                badgeTone="emerald"
                lang={lang}
                onOpenProduct={onOpenProduct}
              />
            ))}
          </div>
        )}
      </section>

      {/* 5. Mid-Page Winter Promotional Banner */}
      <section className="py-3 sm:py-4">
        <div className="bg-[#065F46] text-white rounded-2xl px-5 sm:px-12 py-8 sm:py-14 flex flex-col md:flex-row md:items-center justify-between gap-5 sm:gap-6">
          <div className="space-y-2 max-w-xl">
            <h2 className="font-display text-xl sm:text-3xl font-semibold leading-snug text-balance">
              {lang === 'bn'
                ? 'শীতের বিশেষ অফার! যেকোনো ২টি পণ্য অর্ডার করলেই পাচ্ছেন আকর্ষণীয় ডিসকাউন্ট।'
                : 'Winter Special Offer! Order any 2 items and enjoy a special discount.'}
            </h2>
            <p className="text-xs sm:text-sm text-emerald-100">{offerSubtitle}</p>
          </div>

          <div className="shrink-0">
            <button
              type="button"
              onClick={() => scrollToSection('best-sellers')}
              className="inline-flex items-center gap-2 px-6 py-3 min-h-[44px] text-sm font-semibold text-[#065F46] bg-white hover:bg-emerald-50 rounded-lg transition-colors whitespace-nowrap"
            >
              <span>{lang === 'bn' ? 'অফার দেখুন' : 'View Offer Items'}</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      </section>

      {/* 6. Curated Section 2: Best Sellers (জনপ্রিয় পণ্য) */}
      <section id="best-sellers" className="py-8 sm:py-16 scroll-mt-16 sm:scroll-mt-20">
        <div className="flex items-end justify-between gap-3 mb-5 sm:mb-8">
          <div className="space-y-1">
            <h2 className="font-display text-xl sm:text-3xl font-semibold text-[#111827]">
              {lang === 'bn' ? 'জনপ্রিয় পণ্য' : 'Best Sellers'}
            </h2>
            <p className="text-xs sm:text-sm text-[#4B5563]">
              {lang === 'bn'
                ? 'প্যান্ট, প্রিন্টেড গজ কাপড়, পাঞ্জাবি ও পার্টি ওড়না'
                : 'Gabardine pants, printed yardage, panjabi & party orna'}
            </p>
          </div>
          <button
            type="button"
            onClick={onViewAll}
            className="text-xs sm:text-sm font-semibold text-[#065F46] hover:text-[#064E3B] inline-flex items-center gap-1 whitespace-nowrap shrink-0 py-1"
          >
            {lang === 'bn' ? 'সব দেখুন' : 'View All'}
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>

        {!loading && bestSellers.length > 0 && (
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-6">
            {bestSellers.map((item) => {
              const isLimited = item.collectionTag === 'limited';
              return (
                <ProductCard
                  key={item.id}
                  item={item}
                  badgeText={
                    isLimited
                      ? lang === 'bn'
                        ? 'সীমিত স্টক'
                        : 'Limited Stock'
                      : lang === 'bn'
                        ? 'জনপ্রিয়'
                        : 'Best Seller'
                  }
                  badgeTone={isLimited ? 'amber' : 'dark'}
                  lang={lang}
                  onOpenProduct={onOpenProduct}
                />
              );
            })}
          </div>
        )}
      </section>

      {/* 7. Customer Trust & Why Choose Us (3-Card Reviews Block) */}
      <section className="py-8 sm:py-16 border-t border-gray-200">
        <div className="max-w-xl space-y-1.5 mb-5 sm:mb-8">
          <h2 className="font-display text-xl sm:text-3xl font-semibold text-[#111827]">
            {lang === 'bn'
              ? 'কেন গ্রাহকরা Oriyelle.com-এ আস্থা রাখেন'
              : 'Trusted by Oriyelle.com Shoppers'}
          </h2>
          <p className="text-xs sm:text-sm text-[#4B5563]">
            {lang === 'bn'
              ? 'গজ কাপড়ের মান, সঠিক সাইজিং ও দ্রুত COD ডেলিভারিতে সন্তুষ্ট ক্রেতাদের মতামত।'
              : 'Verified feedback on fabric quality, accurate sizing, and fast COD delivery.'}
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5 sm:gap-6">
          {CUSTOMER_REVIEWS.map((review) => (
            <article
              key={review.id}
              className="bg-white border border-gray-200 rounded-xl p-4 sm:p-6 flex flex-col justify-between gap-4 sm:gap-5"
            >
              <div className="space-y-3">
                <div
                  className="flex items-center gap-0.5 text-amber-500"
                  aria-label="5 out of 5 stars"
                >
                  {[0, 1, 2, 3, 4].map((s) => (
                    <Star key={s} className="w-4 h-4 fill-current" />
                  ))}
                </div>
                <p className="text-sm text-[#111827] leading-relaxed">
                  “{lang === 'bn' ? review.quoteBn : review.quoteEn}”
                </p>
              </div>

              <div className="pt-4 border-t border-gray-100 space-y-0.5">
                <p className="text-sm font-semibold text-[#111827]">
                  {lang === 'bn' ? review.nameBn : review.nameEn}
                </p>
                <p className="text-xs text-[#4B5563]">
                  {lang === 'bn' ? review.locationBn : review.locationEn} ·{' '}
                  <span className="text-[#065F46] font-medium">
                    {lang === 'bn' ? review.tagBn : review.tagEn}
                  </span>
                </p>
              </div>
            </article>
          ))}
        </div>
      </section>
    </div>
  );
}
