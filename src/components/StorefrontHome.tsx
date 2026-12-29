import {useEffect, useMemo, useRef, useState} from 'react';
import {
  ArrowRight,
  Check,
  CheckCircle2,
  Facebook,
  Headphones,
  Heart,
  Lock,
  Mail,
  MessageCircle,
  RefreshCcw,
  ShieldCheck,
  ShoppingBag,
  Sparkles,
  Truck,
} from 'lucide-react';
import type {ClothingItem, ClothingOrderSelection} from '../types';
import type {Language} from '../i18n/translations';
import {
  formatBdt,
  formatDiscountLabel,
  getDiscountPercent,
} from '../utils/imageUtils';
import {localizeProductName} from '../i18n/catalogText';
import {
  OFFICIAL_FACEBOOK_URL,
  ORDER_PHONE,
  SUPPORT_EMAIL,
} from '../config/storeConfig';
import {useCart} from '../context/CartContext';
import {useWishlist} from '../hooks/useWishlist';
import {CatalogImage} from './CatalogImage';
import {FreeDeliveryPromoBanner} from './FreeDeliveryPromoBanner';
import {HomepageFeedbackSection} from './HomepageFeedbackSection';
import {ScrollReveal} from './ScrollReveal';

// Static ES imports guarantee Vite bundles & hashes local studio imagery cleanly
import heroMensWomensClean from '../assets/images/hero_mens_womens_clean_1798195631461.webp';
import lookbookMens from '../assets/images/lookbook_mens_1798184276057.webp';
import lookbookWomens from '../assets/images/lookbook_womens_1798184277505.webp';
import lookbookWinterFabric from '../assets/images/lookbook_winter_fabric_1798184277643.webp';
import catWinterImg from '../assets/images/product_winter_hoodie_1798067704347.webp';
import catFabricImg from '../assets/images/fabric_cotton_yardage_1796779648230.webp';
import catThreePieceImg from '../assets/images/product_three_piece_emerald_1798046844902.webp';

interface StorefrontHomeProps {
  clothing: ClothingItem[];
  loading: boolean;
  error: string | null;
  lang: Language;
  onRetry: () => Promise<void>;
  onSelectCategory: (category: string) => void;
  onViewAll: () => void;
  onOpenProduct: (selection: ClothingOrderSelection) => void;
  onOpenFreeDelivery?: () => void;
  onOpenReferFriend?: () => void;
}

const EXPLORE_CATEGORY_CARDS = [
  {
    id: 'men',
    value: 'ছেলেদের পোশাক',
    labelBn: 'ছেলেদের ফ্যাশন',
    labelEn: "Men's Fashion",
    subBn: 'শার্ট, টি-শার্ট ও প্রতিদিনের স্টাইল',
    subEn: 'Everyday essentials & refined cuts',
    image: lookbookMens,
    objectPos: 'object-top',
  },
  {
    id: 'women',
    value: 'মেয়েদের ওড়না',
    labelBn: 'মেয়েদের ফ্যাশন',
    labelEn: "Women's Fashion",
    subBn: 'ওড়না, থ্রি-পিস ও এলিগ্যান্ট কালেকশন',
    subEn: 'Graceful silhouettes & designer wear',
    image: lookbookWomens,
    objectPos: 'object-top',
  },
  {
    id: 'winter',
    value: 'শীতের পোশাক',
    labelBn: 'শীতের কালেকশন',
    labelEn: 'Winter Collection',
    subBn: 'হুডি, জ্যাকেট ও আরামদায়ক ফ্লিস',
    subEn: 'Warm layers for cooler days',
    image: catWinterImg,
    objectPos: 'object-center',
  },
  {
    id: 'fabric',
    value: 'থান/গজ কাপড়',
    labelBn: 'ফ্যাব্রিক ও গজ কাপড়',
    labelEn: 'Fabric & Yards',
    subBn: 'মানসম্মত আনস্টিচড ও গজ কাপড়',
    subEn: 'Quality unstitched yardage cloth',
    image: catFabricImg,
    objectPos: 'object-center',
  },
] as const;

interface HomeProductCardProps {
  item: ClothingItem;
  badgeText?: string;
  lang: Language;
  isWishlisted: boolean;
  onToggleWishlist: (id: string) => void;
  onAddToCart: (item: ClothingItem) => void;
  onOpenProduct: (selection: ClothingOrderSelection) => void;
  variant?: 'default' | 'featured' | 'horizontal';
}

function HomeProductCard({
  item,
  badgeText,
  lang,
  isWishlisted,
  onToggleWishlist,
  onAddToCart,
  onOpenProduct,
  variant = 'default',
}: HomeProductCardProps) {
  const [justAdded, setJustAdded] = useState(false);
  const timerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (timerRef.current !== null) {
        window.clearTimeout(timerRef.current);
      }
    };
  }, []);

  const isAvailable = item.availability === 'Available';
  const isFabric = item.category === 'থান/গজ কাপড়';
  const defaultUnitPrice = isFabric ? Math.round(item.price * 2.5) : item.price;
  const discountPercent = isAvailable
    ? getDiscountPercent(item.price, item.originalPrice)
    : 0;
  const displayBadgeText =
    discountPercent > 0
      ? formatDiscountLabel(discountPercent, lang)
      : badgeText;

  const localizedName = localizeProductName(item.name, lang, item);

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

  const handleAdd = (e: React.MouseEvent<HTMLButtonElement>) => {
    e.stopPropagation();
    if (!isAvailable) return;
    onAddToCart(item);
    setJustAdded(true);
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
    }
    timerRef.current = window.setTimeout(() => {
      setJustAdded(false);
    }, 1500);
  };

  const handleWishlist = (e: React.MouseEvent<HTMLButtonElement>) => {
    e.stopPropagation();
    onToggleWishlist(item.id);
  };

  const isHorizontal = variant === 'horizontal';
  const isFeatured = variant === 'featured';

  return (
    <article
      className={`group flex bg-white h-full ${
        isHorizontal
          ? 'flex-col lg:flex-row lg:items-stretch lg:border lg:border-[#EEEEEE] lg:p-3 lg:gap-5'
          : 'flex-col'
      }`}
    >
      {/* Image container */}
      <div
        className={`relative overflow-hidden bg-[#F8F8F8] shrink-0 ${
          isHorizontal
            ? 'aspect-[4/5] w-full lg:w-44 xl:w-48'
            : isFeatured
              ? 'aspect-[4/5] sm:aspect-[16/13] lg:aspect-auto lg:flex-1 lg:min-h-[420px] w-full'
              : 'aspect-[4/5] w-full'
        }`}
      >
        <button
          type="button"
          onClick={handleOpen}
          aria-label={localizedName}
          className="block w-full h-full text-left cursor-pointer"
        >
          <CatalogImage
            src={item.imageUrl}
            alt={localizedName}
            fallbackTitle={localizedName}
            className="w-full h-full object-cover object-center transition-transform duration-700 ease-out group-hover:scale-[1.04]"
          />
        </button>

        {displayBadgeText && (
          <span
            className={`absolute top-2.5 left-2.5 px-2.5 py-1 text-[10px] font-semibold uppercase tracking-[0.08em] pointer-events-none ${
              discountPercent > 0
                ? 'bg-[#171717] text-white'
                : 'bg-white/92 text-[#171717] border border-[#E5E5E5]'
            }`}
          >
            {displayBadgeText}
          </span>
        )}

        <button
          type="button"
          onClick={handleWishlist}
          aria-pressed={isWishlisted}
          aria-label={
            isWishlisted
              ? lang === 'bn'
                ? 'উইশলিস্ট থেকে সরান'
                : 'Remove from wishlist'
              : lang === 'bn'
                ? 'উইশলিস্টে যোগ করুন'
                : 'Add to wishlist'
          }
          className="absolute top-2 right-2 w-9 h-9 rounded-full bg-white/92 hover:bg-white border border-black/5 flex items-center justify-center transition-transform duration-200 active:scale-95 shadow-xs"
        >
          <Heart
            className={`w-4 h-4 transition-colors ${
              isWishlisted
                ? 'fill-[#E05248] text-[#E05248]'
                : 'text-[#222222] hover:text-[#E05248]'
            }`}
            strokeWidth={1.7}
          />
        </button>
      </div>

      {/* Product info & action */}
      <div
        className={`flex flex-col flex-1 ${
          isHorizontal
            ? 'pt-3 lg:pt-1 lg:justify-between gap-2.5'
            : isFeatured
              ? 'pt-4 gap-3'
              : 'pt-3 gap-2.5'
        }`}
      >
        <div className="space-y-1.5 flex-1">
          <button
            type="button"
            onClick={handleOpen}
            className="text-left w-full cursor-pointer"
          >
            <h3
              className={`font-medium text-[#222222] leading-snug line-clamp-2 group-hover:text-[#E05248] transition-colors ${
                isFeatured
                  ? 'font-display text-lg sm:text-xl font-semibold tracking-tight'
                  : isHorizontal
                    ? 'text-[13px] sm:text-[14px] lg:text-[15px]'
                    : 'text-[13px] sm:text-[14px]'
              }`}
            >
              {localizedName}
            </h3>
          </button>

          <p
            className={`font-mono font-semibold text-[#171717] tabular-nums flex flex-wrap items-baseline gap-x-2 ${
              isFeatured ? 'text-base sm:text-lg' : 'text-[13px] sm:text-[14px]'
            }`}
          >
            <span>
              {formatBdt(item.price)}
              {isFabric && (
                <span className="text-[11px] font-sans font-normal text-[#777777]">
                  {lang === 'bn' ? '/গজ' : '/yd'}
                </span>
              )}
            </span>
            {discountPercent > 0 && item.originalPrice && (
              <span className="text-xs font-normal text-[#777777] line-through tabular-nums">
                {formatBdt(item.originalPrice)}
              </span>
            )}
          </p>

          {!isAvailable && (
            <p className="text-[11px] font-medium text-[#777777]">
              {lang === 'bn' ? 'বর্তমানে স্টক নেই' : 'Currently unavailable'}
            </p>
          )}
        </div>

        <div className={isFeatured ? 'pt-1 sm:max-w-[240px]' : 'pt-0.5'}>
          {isAvailable ? (
            <button
              type="button"
              onClick={handleAdd}
              className={`w-full min-h-[40px] px-3.5 py-2 text-[11px] sm:text-xs font-semibold uppercase tracking-[0.07em] border transition-colors duration-200 inline-flex items-center justify-center gap-1.5 whitespace-nowrap cursor-pointer ${
                justAdded
                  ? 'bg-[#171717] text-white border-[#171717]'
                  : 'bg-white text-[#171717] border-[#D4D4D4] hover:bg-[#171717] hover:text-white hover:border-[#171717]'
              }`}
            >
              {justAdded ? (
                <>
                  <Check className="w-3.5 h-3.5 shrink-0" strokeWidth={2.5} />
                  <span>{lang === 'bn' ? 'যোগ হয়েছে' : 'Added'}</span>
                </>
              ) : (
                <>
                  <ShoppingBag className="w-3.5 h-3.5 shrink-0" strokeWidth={1.7} />
                  <span>{lang === 'bn' ? 'কার্টে যোগ করুন' : 'Add to Cart'}</span>
                </>
              )}
            </button>
          ) : (
            <button
              type="button"
              disabled
              className="w-full min-h-[40px] px-3.5 py-2 text-[11px] sm:text-xs font-medium uppercase tracking-[0.06em] border border-[#EEEEEE] bg-[#F8F8F8] text-[#888888] cursor-not-allowed whitespace-nowrap"
            >
              {lang === 'bn' ? 'স্টক শেষ' : 'Sold Out'}
            </button>
          )}
        </div>
      </div>
    </article>
  );
}

function ProductGridSkeleton({count = 4}: {count?: number}) {
  return (
    <div className="grid grid-cols-2 lg:grid-cols-4 gap-x-3.5 gap-y-8 sm:gap-6">
      {Array.from({length: count}).map((_, idx) => (
        <div key={idx} className="bg-white animate-pulse space-y-3">
          <div className="aspect-[4/5] bg-[#F3F4F6]" />
          <div className="h-3.5 bg-gray-200 w-4/5" />
          <div className="h-3.5 bg-gray-200 w-1/3" />
          <div className="h-10 bg-gray-100 w-full" />
        </div>
      ))}
    </div>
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
  onOpenFreeDelivery,
  onOpenReferFriend,
}: StorefrontHomeProps) {
  const {addToCart} = useCart();
  const {isWishlisted, toggleWishlist} = useWishlist();

  const handleAddToCart = (item: ClothingItem) => {
    addToCart({item});
  };

  // Partition unique catalog cleanly into non-overlapping sections:
  // New Arrivals (4) + Trending Now (4) + Customer Favourites (4) + Curated For You (remaining up to 3)
  const {newArrivals, trendingNow, customerFavourites, curatedForYou} =
    useMemo(() => {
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

      const usedIds = new Set<string>();
      const take = (
        candidates: ClothingItem[],
        limit: number,
        target: ClothingItem[],
      ) => {
        for (const item of candidates) {
          if (target.length >= limit) break;
          if (usedIds.has(item.id)) continue;
          target.push(item);
          usedIds.add(item.id);
        }
      };

      const taggedNew = uniqueCatalog.filter((i) => i.collectionTag === 'new');
      const taggedBestOrLimited = uniqueCatalog.filter(
        (i) => i.collectionTag === 'best' || i.collectionTag === 'limited',
      );

      const newSlice: ClothingItem[] = [];
      take(taggedNew, 4, newSlice);
      take(uniqueCatalog, 4, newSlice);

      const trendingSlice: ClothingItem[] = [];
      take(taggedBestOrLimited, 4, trendingSlice);
      take(uniqueCatalog, 4, trendingSlice);

      const favouritesSlice: ClothingItem[] = [];
      take(uniqueCatalog, 4, favouritesSlice);

      const curatedSlice: ClothingItem[] = [];
      take(uniqueCatalog, 3, curatedSlice);

      return {
        newArrivals: newSlice,
        trendingNow: trendingSlice,
        customerFavourites: favouritesSlice,
        curatedForYou: curatedSlice,
      };
    }, [clothing]);

  const experienceItems = [
    {
      icon: Sparkles,
      titleBn: 'বাছাইকৃত পণ্যসমূহ',
      titleEn: 'Carefully Selected Products',
      subBn: 'মান, কাপড় ও ডিজাইন দেখে প্রতিটি পণ্য নির্বাচন করা হয়।',
      subEn: 'Every piece is chosen for fabric feel, finish, and lasting style.',
    },
    {
      icon: ShoppingBag,
      titleBn: 'সহজ শপিং অভিজ্ঞতা',
      titleEn: 'Convenient Shopping',
      subBn: 'মোবাইল ও ডেস্কটপ—দুটিতেই ঝামেলাহীন ব্রাউজিং ও অর্ডার।',
      subEn: 'Effortless browsing and quick cart ordering on mobile and desktop.',
    },
    {
      icon: MessageCircle,
      titleBn: 'গ্রাহককেন্দ্রিক সাপোর্ট',
      titleEn: 'Customer-Focused Support',
      subBn: 'সাইজ বা অর্ডার সংক্রান্ত যেকোনো প্রশ্নে সরাসরি সহায়তা।',
      subEn: 'Real help over WhatsApp and email whenever you need guidance.',
    },
    {
      icon: Lock,
      titleBn: 'নিরাপদ ও সহজ অর্ডারিং',
      titleEn: 'Secure & Easy Ordering',
      subBn: 'কোনো অগ্রিম ঝামেলা ছাড়াই দ্রুত ও স্বচ্ছ অর্ডার প্রক্রিয়া।',
      subEn: 'Simple, transparent checkout with clear pricing and zero hidden steps.',
    },
  ];

  const whatsappUrl = `https://wa.me/${ORDER_PHONE.replace(/\D/g, '')}?text=${encodeURIComponent(
    lang === 'bn'
      ? 'আসসালামু আলাইকুম, Oriyelle.com সম্পর্কে জানতে চাই।'
      : 'Hello, I would like to learn more about Oriyelle.com.',
  )}`;

  const heroTrustItems = [
    lang === 'bn' ? 'সেরা কালেকশন' : 'Top Collection',
    lang === 'bn' ? 'উন্নত মান' : 'Premium Quality',
    lang === 'bn' ? 'ক্যাশ অন ডেলিভারি' : 'Gazipur COD',
  ];

  const trustStripItems = [
    {
      icon: ShieldCheck,
      titleBn: 'ক্যাশ অন ডেলিভারি (COD)',
      titleEn: 'Cash on Delivery (COD)',
      subBn: 'গাজীপুরে পণ্য হাতে পেয়ে টাকা পরিশোধের সুবিধা',
      subEn: 'Pay safely upon delivery in Gazipur',
    },
    {
      icon: Truck,
      titleBn: 'দ্রুত ডেলিভারি',
      titleEn: 'Fast Gazipur Delivery',
      subBn: 'গাজীপুর জুড়ে নির্দিষ্ট সময়ে নিরাপদ ডেলিভারি (৳৪০–৳১০০)',
      subEn: 'Reliable delivery across Gazipur (৳40–৳100)',
    },
    {
      icon: RefreshCcw,
      titleBn: 'সহজ রিটার্ন ও এক্সচেঞ্জ',
      titleEn: 'Easy Return & Exchange',
      subBn: 'সাইজ বা পণ্যে সমস্যা থাকলে পরিবর্তনের সুযোগ',
      subEn: 'Hassle-free exchange if goods have issues',
    },
    {
      icon: Headphones,
      titleBn: '২৪/৭ সাপোর্ট',
      titleEn: '24/7 Support',
      subBn: 'যেকোনো প্রয়োজনে সরাসরি সহায়তা',
      subEn: 'Dedicated direct order assistance',
    },
  ];

  return (
    <div className="bg-white">
      {/* 1. Hero Headline Strip (#E3E5E8) + Panoramic Men & Women Banner with Floating Overlays */}
      <section className="w-full overflow-hidden">
        {/* Compact Light-Gray Headline Strip */}
        <div className="w-full bg-[#E3E5E8]">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8 lg:py-9 flex flex-col items-center text-center space-y-3 sm:space-y-4">
            <h1 className="animate-fade-up font-display text-[30px] sm:text-4xl lg:text-[46px] font-extrabold text-[#1A1A1A] leading-[1.1] tracking-tight text-balance">
              {lang === 'bn' ? (
                'সেরা মানের পোশাক ও গজ কাপড়, এখন আপনার হাতের মুঠোয়'
              ) : (
                <>
                  What You Need?
                  <br />
                  Search or Scroll More!
                </>
              )}
            </h1>

            <p className="animate-fade-up anim-delay-1 text-xs sm:text-sm md:text-base text-[#4B5563] leading-relaxed max-w-xl">
              {lang === 'bn'
                ? 'শীতের এক্সক্লুসিভ কালেকশন, ছেলেদের ফ্যাশন ও মেয়েদের ওড়না—গাজীপুর জুড়ে ক্যাশ অন ডেলিভারি সুবিধা।'
                : "Exclusive winter wear, men's fashion, women's fashionable wear, and yardage fabrics with Cash on Delivery across Gazipur."}
            </p>

            {/* 3 Mini Checkmark Trust Items */}
            <div className="animate-fade-up anim-delay-2 flex flex-wrap items-center justify-center gap-x-5 gap-y-2 pt-0.5">
              {heroTrustItems.map((label) => (
                <span
                  key={label}
                  className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#1A1A1A]"
                >
                  <span className="w-4 h-4 rounded-full bg-[#1C1E21] text-white inline-flex items-center justify-center shrink-0">
                    <Check className="w-2.5 h-2.5" strokeWidth={3} />
                  </span>
                  <span>{label}</span>
                </span>
              ))}
            </div>
          </div>
        </div>

        {/* Full-Width Moody Men & Women Photo with Direct Floating Overlays (Desktop + Mobile) */}
        <div className="w-full bg-[#191C23]">
          <div className="relative w-full max-w-[1600px] mx-auto aspect-[16/9] sm:aspect-[2/1] lg:aspect-[16/7] max-h-[560px] overflow-hidden">
            <img
              src={heroMensWomensClean}
              alt="Oriyelle.com Men's and Women's Fashion Collection"
              loading="eager"
              decoding="async"
              fetchPriority="high"
              className="w-full h-full object-cover object-top"
            />

            {/* Subtle edge scrims behind floating text (leaves faces & white doorframe clear) */}
            <div
              aria-hidden="true"
              className="absolute inset-y-0 left-0 w-[44%] bg-gradient-to-r from-[#12151C]/80 via-[#12151C]/35 to-transparent pointer-events-none"
            />
            <div
              aria-hidden="true"
              className="absolute inset-y-0 right-0 w-[44%] bg-gradient-to-l from-[#18141B]/80 via-[#18141B]/35 to-transparent pointer-events-none"
            />

            {/* Left Floating Overlay: MEN'S FASHION (Positioned in middle-left like original image) */}
            <div className="absolute left-[3.5%] sm:left-[6%] lg:left-[8%] top-1/2 -translate-y-1/2 z-10 w-[35%] max-w-[280px]">
              <div className="animate-fade-up anim-delay-3 flex flex-col items-start text-left space-y-1.5 sm:space-y-2.5 lg:space-y-3">
                <div className="space-y-0.5 drop-shadow-[0_2px_10px_rgba(0,0,0,0.65)]">
                  <p className="font-display text-[15px] sm:text-[26px] md:text-[32px] lg:text-[46px] font-extrabold leading-[1.02] tracking-tight text-[#5BC7E8]">
                    {lang === 'bn' ? 'ছেলেদের' : "MEN'S"}
                  </p>
                  <p className="font-display text-[15px] sm:text-[26px] md:text-[32px] lg:text-[46px] font-extrabold leading-[1.02] tracking-tight text-white">
                    {lang === 'bn' ? 'ফ্যাশন' : 'FASHION'}
                  </p>
                </div>
                <p className="text-[9.5px] sm:text-xs lg:text-sm text-white/90 leading-snug drop-shadow-[0_1px_6px_rgba(0,0,0,0.75)] max-w-[195px]">
                  {lang === 'bn'
                    ? 'নতুন ও ফ্রেশ কালেকশন এখন Oriyelle.com স্টোরে'
                    : 'New & Fresh collection arrivals at Oriyelle.com'}
                </p>
                <button
                  type="button"
                  onClick={() => onSelectCategory('ছেলেদের পোশাক')}
                  className="btn-cta-lift inline-flex items-center justify-center min-h-[34px] sm:min-h-[40px] lg:min-h-[44px] px-3.5 sm:px-5 lg:px-6 py-1.5 sm:py-2.5 text-[10.5px] sm:text-xs font-bold uppercase tracking-[0.06em] sm:tracking-[0.08em] text-[#0B1620] bg-[#5BC7E8] hover:bg-[#43B7DB] rounded-[2px] shadow-md whitespace-nowrap shrink-0 mt-0.5"
                >
                  {lang === 'bn' ? 'এখনই দেখুন' : 'SHOP NOW'}
                </button>
              </div>
            </div>

            {/* Right Floating Overlay: WOMEN'S FASHION (Positioned in middle-right like original image) */}
            <div className="absolute right-[3.5%] sm:right-[6%] lg:right-[8%] top-1/2 -translate-y-1/2 z-10 w-[35%] max-w-[280px]">
              <div className="animate-fade-up anim-delay-3 flex flex-col items-end text-right sm:items-start sm:text-left space-y-1.5 sm:space-y-2.5 lg:space-y-3">
                <div className="space-y-0.5 drop-shadow-[0_2px_10px_rgba(0,0,0,0.65)]">
                  <p className="font-display text-[15px] sm:text-[26px] md:text-[32px] lg:text-[46px] font-extrabold leading-[1.02] tracking-tight text-[#F05E91]">
                    {lang === 'bn' ? 'মেয়েদের' : "WOMEN'S"}
                  </p>
                  <p className="font-display text-[15px] sm:text-[26px] md:text-[32px] lg:text-[46px] font-extrabold leading-[1.02] tracking-tight text-white">
                    {lang === 'bn' ? 'ফ্যাশন' : 'FASHION'}
                  </p>
                </div>
                <p className="text-[9.5px] sm:text-xs lg:text-sm text-white/90 leading-snug drop-shadow-[0_1px_6px_rgba(0,0,0,0.75)] max-w-[195px]">
                  {lang === 'bn'
                    ? 'নতুন ও ফ্রেশ কালেকশন এখন Oriyelle.com স্টোরে'
                    : 'New & Fresh collection arrivals at Oriyelle.com'}
                </p>
                <button
                  type="button"
                  onClick={() => onSelectCategory('মেয়েদের ওড়না')}
                  className="btn-cta-lift inline-flex items-center justify-center min-h-[34px] sm:min-h-[40px] lg:min-h-[44px] px-3.5 sm:px-5 lg:px-6 py-1.5 sm:py-2.5 text-[10.5px] sm:text-xs font-bold uppercase tracking-[0.06em] sm:tracking-[0.08em] text-white bg-[#F05E91] hover:bg-[#DF487D] rounded-[2px] shadow-md whitespace-nowrap shrink-0 mt-0.5"
                >
                  {lang === 'bn' ? 'এখনই দেখুন' : 'SHOP NOW'}
                </button>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 2. Dark Trust & Value Proposition Strip (#1C1E21, 4-col desktop / 2x2 mobile) */}
      <section className="w-full bg-[#1C1E21] text-white py-5 sm:py-7">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-x-3 gap-y-4 sm:gap-6 text-center">
            {trustStripItems.map((item, idx) => {
              const Icon = item.icon;
              return (
                <ScrollReveal key={item.titleEn} delayMs={idx * 70}>
                  <div className="flex flex-col items-center space-y-1 sm:space-y-1.5 px-1">
                    <Icon
                      className="w-5 h-5 sm:w-6 sm:h-6 text-white"
                      strokeWidth={1.5}
                    />
                    <h2 className="text-[11px] sm:text-[13px] font-bold text-white leading-snug">
                      {lang === 'bn' ? item.titleBn : item.titleEn}
                    </h2>
                    <p className="text-[9.5px] sm:text-[11px] text-[#9CA3AF] leading-snug max-w-[190px]">
                      {lang === 'bn' ? item.subBn : item.subEn}
                    </p>
                  </div>
                </ScrollReveal>
              );
            })}
          </div>
        </div>
      </section>

      {/* ================================================================
          REDESIGN BOUNDARY: Everything strictly below the 4-item Trust Strip
          ================================================================ */}

      {/* Error State (non-blocking if Firestore offline) */}
      {error && (
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-8">
          <div className="bg-red-50 border border-red-200 p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <p className="text-sm text-red-800">{error}</p>
            <button
              type="button"
              onClick={() => void onRetry()}
              className="px-4 py-2 min-h-[40px] text-xs font-semibold uppercase tracking-wider text-white bg-[#171717] hover:bg-[#333333] self-start sm:self-center whitespace-nowrap cursor-pointer"
            >
              {lang === 'bn' ? 'আবার চেষ্টা করুন' : 'Retry'}
            </button>
          </div>
        </div>
      )}

      {/* 3. EXPLORE OUR COLLECTION (Shop by Category) */}
      <section
        id="categories"
        className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-14 sm:py-20 scroll-mt-20"
      >
        <ScrollReveal>
          <div className="text-center max-w-xl mx-auto mb-9 sm:mb-12 space-y-2">
            <h2 className="font-display text-[22px] sm:text-[30px] font-semibold tracking-[0.06em] uppercase text-[#222222]">
              {lang === 'bn'
                ? 'আমাদের কালেকশন দেখুন'
                : 'EXPLORE OUR COLLECTION'}
            </h2>
            <p className="text-xs sm:text-sm text-[#777777] leading-relaxed">
              {lang === 'bn'
                ? 'প্রতিটি উপলক্ষের জন্য বাছাইকৃত আধুনিক ফ্যাশন স্টাইল।'
                : 'Discover styles curated for every occasion.'}
            </p>
          </div>
        </ScrollReveal>

        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5 sm:gap-5">
          {EXPLORE_CATEGORY_CARDS.map((cat, idx) => (
            <ScrollReveal key={cat.id} delayMs={(idx % 4) * 65}>
              <button
                type="button"
                onClick={() => onSelectCategory(cat.value)}
                className="group relative block w-full aspect-[3/4] overflow-hidden bg-[#F3F4F6] text-left cursor-pointer"
              >
                <CatalogImage
                  src={cat.image}
                  alt={lang === 'bn' ? cat.labelBn : cat.labelEn}
                  fallbackTitle={lang === 'bn' ? cat.labelBn : cat.labelEn}
                  className={`w-full h-full object-cover ${cat.objectPos} transition-transform duration-700 ease-out group-hover:scale-[1.05]`}
                />
                <div
                  aria-hidden="true"
                  className="absolute inset-0 bg-gradient-to-t from-black/72 via-black/15 to-transparent"
                />
                <div className="absolute bottom-0 inset-x-0 p-4 sm:p-5 text-white space-y-1">
                  <h3 className="font-display text-[15px] sm:text-lg font-semibold leading-tight tracking-tight">
                    {lang === 'bn' ? cat.labelBn : cat.labelEn}
                  </h3>
                  <p className="text-[11px] sm:text-xs text-white/80 line-clamp-1">
                    {lang === 'bn' ? cat.subBn : cat.subEn}
                  </p>
                  <span className="inline-flex items-center gap-1 pt-1 text-[10px] sm:text-[11px] font-semibold uppercase tracking-[0.1em] text-white/95 group-hover:gap-2 transition-all">
                    <span>{lang === 'bn' ? 'দেখুন' : 'Explore'}</span>
                    <ArrowRight className="w-3 h-3" />
                  </span>
                </div>
              </button>
            </ScrollReveal>
          ))}
        </div>
      </section>

      {/* Free Delivery & Repeatable Referral Banner (Placed strictly below Explore Our Collection) */}
      {onOpenFreeDelivery && onOpenReferFriend && (
        <FreeDeliveryPromoBanner
          lang={lang}
          onClaimFreeDelivery={onOpenFreeDelivery}
          onReferFriend={onOpenReferFriend}
        />
      )}

      {/* 4. NEW ARRIVALS (4 Unique Products) */}
      {(loading || newArrivals.length > 0) && (
        <section
          id="new-arrivals"
          className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 sm:py-16 border-t border-[#EEEEEE] scroll-mt-20"
        >
          <ScrollReveal>
            <div className="flex items-end justify-between gap-4 mb-8 sm:mb-10">
              <div className="space-y-1.5">
                <h2 className="font-display text-[20px] sm:text-[28px] font-semibold tracking-[0.06em] uppercase text-[#222222]">
                  {lang === 'bn' ? 'নতুন কালেকশন' : 'NEW ARRIVALS'}
                </h2>
                <p className="text-xs sm:text-sm text-[#777777]">
                  {lang === 'bn'
                    ? 'আপনার জন্য যত্নে বাছাইকৃত সর্বশেষ স্টাইল।'
                    : 'Fresh styles, thoughtfully selected for you.'}
                </p>
              </div>
              <button
                type="button"
                onClick={onViewAll}
                className="min-h-[38px] px-4 py-2 text-[11px] font-semibold uppercase tracking-[0.08em] text-[#222222] border border-[#222222] hover:bg-[#171717] hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                {lang === 'bn' ? 'সব দেখুন' : 'VIEW ALL'}
              </button>
            </div>
          </ScrollReveal>

          {loading && clothing.length === 0 ? (
            <ProductGridSkeleton count={4} />
          ) : (
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-x-3.5 gap-y-8 sm:gap-6">
              {newArrivals.map((item, idx) => (
                <ScrollReveal key={item.id} delayMs={(idx % 4) * 60}>
                  <HomeProductCard
                    item={item}
                    badgeText={lang === 'bn' ? 'নতুন' : 'NEW'}
                    lang={lang}
                    isWishlisted={isWishlisted(item.id)}
                    onToggleWishlist={toggleWishlist}
                    onAddToCart={handleAddToCart}
                    onOpenProduct={onOpenProduct}
                  />
                </ScrollReveal>
              ))}
            </div>
          )}
        </section>
      )}

      {/* 5. FULL-WIDTH EDITORIAL CAMPAIGN BANNER */}
      <section className="w-full py-6 sm:py-10">
        <ScrollReveal>
          <div className="relative w-full h-[380px] sm:h-[460px] lg:h-[520px] overflow-hidden bg-[#171717]">
            <img
              src={lookbookWinterFabric}
              alt={
                lang === 'bn'
                  ? 'স্টাইলই আপনার পরিচয় — Oriyelle.com কালেকশন'
                  : 'Style Is A Statement — Oriyelle.com Collection'
              }
              loading="lazy"
              decoding="async"
              className="w-full h-full object-cover object-center"
            />
            <div
              aria-hidden="true"
              className="absolute inset-0 bg-gradient-to-r from-black/75 via-black/45 to-black/25"
            />
            <div className="absolute inset-0 max-w-7xl mx-auto px-5 sm:px-8 lg:px-12 flex flex-col justify-center items-start text-white">
              <div className="max-w-lg space-y-3 sm:space-y-4">
                <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-white/80">
                  {lang === 'bn' ? 'অরিয়েল এডিটোরিয়াল' : 'ORIYELLE EDITORIAL'}
                </p>
                <h2 className="font-display text-3xl sm:text-4xl lg:text-5xl font-semibold tracking-[0.03em] leading-[1.1] uppercase">
                  {lang === 'bn'
                    ? 'স্টাইলই আপনার পরিচয়'
                    : 'STYLE IS A STATEMENT'}
                </h2>
                <p className="text-xs sm:text-sm md:text-[15px] text-white/85 leading-relaxed max-w-md">
                  {lang === 'bn'
                    ? 'আধুনিক ফ্যাশন ও চিরায়ত আভিজাত্যের সমন্বয়ে আপনার প্রতিদিনের ও উৎসবের পোশাক।'
                    : 'Designed to bring modern fashion and timeless elegance together.'}
                </p>
                <button
                  type="button"
                  onClick={onViewAll}
                  className="mt-2 min-h-[44px] px-7 py-3 bg-white text-[#171717] hover:bg-[#F3F4F6] text-[11px] sm:text-xs font-semibold uppercase tracking-[0.1em] transition-colors inline-flex items-center gap-2 cursor-pointer"
                >
                  <span>
                    {lang === 'bn'
                      ? 'কালেকশন এক্সপ্লোর করুন'
                      : 'EXPLORE THE COLLECTION'}
                  </span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          </div>
        </ScrollReveal>
      </section>

      {/* 6. TRENDING NOW (Next 4 Unique Products) */}
      {(loading || trendingNow.length > 0) && (
        <section
          id="trending-now"
          className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-14 sm:py-18 scroll-mt-20"
        >
          <ScrollReveal>
            <div className="flex items-end justify-between gap-4 mb-8 sm:mb-10">
              <div className="space-y-1.5">
                <h2 className="font-display text-[20px] sm:text-[28px] font-semibold tracking-[0.06em] uppercase text-[#222222]">
                  {lang === 'bn' ? 'ট্রেন্ডিং নাউ' : 'TRENDING NOW'}
                </h2>
                <p className="text-xs sm:text-sm text-[#777777]">
                  {lang === 'bn'
                    ? 'এই সিজনের বিশেষ পছন্দের ও আলোচিত স্টাইল।'
                    : 'Notable silhouettes from the current edit.'}
                </p>
              </div>
              <button
                type="button"
                onClick={onViewAll}
                className="min-h-[38px] px-4 py-2 text-[11px] font-semibold uppercase tracking-[0.08em] text-[#222222] border border-[#222222] hover:bg-[#171717] hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                {lang === 'bn' ? 'সব দেখুন' : 'VIEW ALL'}
              </button>
            </div>
          </ScrollReveal>

          {loading && clothing.length === 0 ? (
            <ProductGridSkeleton count={4} />
          ) : (
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-x-3.5 gap-y-8 sm:gap-6">
              {trendingNow.map((item, idx) => (
                <ScrollReveal key={item.id} delayMs={(idx % 4) * 60}>
                  <HomeProductCard
                    item={item}
                    badgeText={lang === 'bn' ? 'ট্রেন্ডিং' : 'TRENDING'}
                    lang={lang}
                    isWishlisted={isWishlisted(item.id)}
                    onToggleWishlist={toggleWishlist}
                    onAddToCart={handleAddToCart}
                    onOpenProduct={onOpenProduct}
                  />
                </ScrollReveal>
              ))}
            </div>
          )}
        </section>
      )}

      {/* 7. BRAND STORYTELLING ("MORE THAN JUST FASHION.") */}
      <section className="w-full bg-[#F8F8F8] border-y border-[#EEEEEE]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-14 sm:py-20">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-center">
            <ScrollReveal className="lg:col-span-6">
              <div className="relative aspect-[4/4] sm:aspect-[5/4] lg:aspect-[4/4] overflow-hidden bg-[#EDEDED]">
                <img
                  src={catThreePieceImg}
                  alt={
                    lang === 'bn'
                      ? 'Oriyelle.com ব্র্যান্ড স্টোরি'
                      : 'Discover Oriyelle fashion philosophy'
                  }
                  loading="lazy"
                  decoding="async"
                  className="w-full h-full object-cover object-center"
                />
              </div>
            </ScrollReveal>

            <ScrollReveal delayMs={100} className="lg:col-span-6">
              <div className="space-y-4 sm:space-y-5 max-w-lg lg:pl-4">
                <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-[#777777]">
                  {lang === 'bn' ? 'আমাদের গল্প' : 'OUR PHILOSOPHY'}
                </p>
                <h2 className="font-display text-2xl sm:text-4xl font-semibold tracking-[0.02em] leading-[1.15] text-[#222222] uppercase">
                  {lang === 'bn'
                    ? 'শুধু ফ্যাশন নয়, একটি জীবনধারা।'
                    : 'MORE THAN JUST FASHION.'}
                </h2>
                <p className="text-sm sm:text-[15px] text-[#555555] leading-relaxed">
                  {lang === 'bn'
                    ? 'Oriyelle-এ আমরা বিশ্বাস করি প্রতিটি পোশাক হওয়া উচিত রুচিশীল, আরামদায়ক ও আপনার ব্যক্তিত্বের প্রতিফলন। প্রতিদিনের সাধারণ ব্যবহার থেকে শুরু করে বিশেষ উপলক্ষ—আমাদের প্রতিটি কালেকশন যত্নসহকারে বাছাই করা হয়।'
                    : 'At Oriyelle, we believe style should feel effortless, confident, and personal. From everyday essentials to statement pieces, every collection is curated with attention to quality, comfort, and modern design.'}
                </p>
                <div className="pt-2">
                  <button
                    type="button"
                    onClick={onViewAll}
                    className="min-h-[44px] px-7 py-3 bg-[#171717] hover:bg-[#333333] text-white text-[11px] sm:text-xs font-semibold uppercase tracking-[0.1em] transition-colors inline-flex items-center gap-2 cursor-pointer"
                  >
                    <span>
                      {lang === 'bn' ? 'অরিয়েল ঘুরে দেখুন' : 'DISCOVER ORIYELLE'}
                    </span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            </ScrollReveal>
          </div>
        </div>
      </section>

      {/* 8. CUSTOMER FAVOURITES (Next 4 Unique Products — zero fake ratings/stats) */}
      {(loading || customerFavourites.length > 0) && (
        <section
          id="customer-favourites"
          className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-14 sm:py-18 scroll-mt-20"
        >
          <ScrollReveal>
            <div className="flex items-end justify-between gap-4 mb-8 sm:mb-10">
              <div className="space-y-1.5">
                <h2 className="font-display text-[20px] sm:text-[28px] font-semibold tracking-[0.06em] uppercase text-[#222222]">
                  {lang === 'bn'
                    ? 'কাস্টমার ফেভারিটস'
                    : 'CUSTOMER FAVOURITES'}
                </h2>
                <p className="text-xs sm:text-sm text-[#777777]">
                  {lang === 'bn'
                    ? 'প্রতিদিনের ও উৎসবের সাজের জন্য সময়োপযোগী নির্বাচন।'
                    : 'Timeless pieces crafted for everyday versatility.'}
                </p>
              </div>
              <button
                type="button"
                onClick={onViewAll}
                className="min-h-[38px] px-4 py-2 text-[11px] font-semibold uppercase tracking-[0.08em] text-[#222222] border border-[#222222] hover:bg-[#171717] hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                {lang === 'bn' ? 'সব দেখুন' : 'VIEW ALL'}
              </button>
            </div>
          </ScrollReveal>

          {loading && clothing.length === 0 ? (
            <ProductGridSkeleton count={4} />
          ) : (
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-x-3.5 gap-y-8 sm:gap-6">
              {customerFavourites.map((item, idx) => (
                <ScrollReveal key={item.id} delayMs={(idx % 4) * 60}>
                  <HomeProductCard
                    item={item}
                    lang={lang}
                    isWishlisted={isWishlisted(item.id)}
                    onToggleWishlist={toggleWishlist}
                    onAddToCart={handleAddToCart}
                    onOpenProduct={onOpenProduct}
                  />
                </ScrollReveal>
              ))}
            </div>
          )}
        </section>
      )}

      {/* 9. CURATED FOR YOU (Remaining 3 Unique Products — Asymmetric Spotlight) */}
      {curatedForYou.length > 0 && (
        <section
          id="curated-for-you"
          className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-14 sm:py-18 border-t border-[#EEEEEE] scroll-mt-20"
        >
          <ScrollReveal>
            <div className="text-center max-w-xl mx-auto mb-9 sm:mb-12 space-y-2">
              <h2 className="font-display text-[20px] sm:text-[28px] font-semibold tracking-[0.06em] uppercase text-[#222222]">
                {lang === 'bn' ? 'আপনার জন্য বিশেষ বাছাই' : 'CURATED FOR YOU'}
              </h2>
              <p className="text-xs sm:text-sm text-[#777777]">
                {lang === 'bn'
                  ? 'কালেকশন থেকে নির্বাচিত কিছু স্বতন্ত্র স্টাইল।'
                  : 'A closer look at distinctive pieces from our collection.'}
              </p>
            </div>
          </ScrollReveal>

          {curatedForYou.length === 3 ? (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 sm:gap-8 items-stretch">
              <ScrollReveal className="lg:col-span-6">
                <HomeProductCard
                  item={curatedForYou[0]}
                  badgeText={lang === 'bn' ? 'স্পটলাইট' : 'FEATURED'}
                  lang={lang}
                  isWishlisted={isWishlisted(curatedForYou[0].id)}
                  onToggleWishlist={toggleWishlist}
                  onAddToCart={handleAddToCart}
                  onOpenProduct={onOpenProduct}
                  variant="featured"
                />
              </ScrollReveal>

              <div className="lg:col-span-6 grid grid-cols-2 lg:grid-cols-1 gap-3.5 sm:gap-6">
                {curatedForYou.slice(1).map((item, idx) => (
                  <ScrollReveal key={item.id} delayMs={(idx + 1) * 70}>
                    <HomeProductCard
                      item={item}
                      lang={lang}
                      isWishlisted={isWishlisted(item.id)}
                      onToggleWishlist={toggleWishlist}
                      onAddToCart={handleAddToCart}
                      onOpenProduct={onOpenProduct}
                      variant="horizontal"
                    />
                  </ScrollReveal>
                ))}
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-2 lg:grid-cols-3 gap-x-3.5 gap-y-8 sm:gap-6">
              {curatedForYou.map((item, idx) => (
                <ScrollReveal key={item.id} delayMs={idx * 60}>
                  <HomeProductCard
                    item={item}
                    lang={lang}
                    isWishlisted={isWishlisted(item.id)}
                    onToggleWishlist={toggleWishlist}
                    onAddToCart={handleAddToCart}
                    onOpenProduct={onOpenProduct}
                  />
                </ScrollReveal>
              ))}
            </div>
          )}
        </section>
      )}

      {/* 10. THE ORIYELLE EXPERIENCE (4 Distinct Non-Duplicate Pillars) */}
      <section className="w-full bg-[#F8F8F8] border-t border-[#EEEEEE] py-14 sm:py-18">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <ScrollReveal>
            <div className="text-center max-w-xl mx-auto mb-10 sm:mb-12 space-y-2">
              <h2 className="font-display text-[20px] sm:text-[26px] font-semibold tracking-[0.06em] uppercase text-[#222222]">
                {lang === 'bn'
                  ? 'অরিয়েল অভিজ্ঞতা'
                  : 'THE ORIYELLE EXPERIENCE'}
              </h2>
              <p className="text-xs sm:text-sm text-[#777777]">
                {lang === 'bn'
                  ? 'মান, সরলতা ও যত্নকে ঘিরেই আমাদের প্রতিটি ধাপ।'
                  : 'Built around thoughtful quality, simplicity, and care.'}
              </p>
            </div>
          </ScrollReveal>

          <div className="grid grid-cols-2 lg:grid-cols-4 gap-6 sm:gap-8">
            {experienceItems.map((pillar, idx) => {
              const Icon = pillar.icon;
              return (
                <ScrollReveal key={pillar.titleEn} delayMs={idx * 60}>
                  <div className="flex flex-col items-center text-center space-y-2.5 px-1">
                    <div className="w-11 h-11 rounded-full bg-white border border-[#E5E5E5] flex items-center justify-center text-[#222222]">
                      <Icon className="w-5 h-5" strokeWidth={1.5} />
                    </div>
                    <h3 className="text-[13px] sm:text-[14px] font-semibold text-[#222222] leading-snug">
                      {lang === 'bn' ? pillar.titleBn : pillar.titleEn}
                    </h3>
                    <p className="text-[11px] sm:text-xs text-[#777777] leading-relaxed max-w-[220px]">
                      {lang === 'bn' ? pillar.subBn : pillar.subEn}
                    </p>
                  </div>
                </ScrollReveal>
              );
            })}
          </div>
        </div>
      </section>

      {/* 11. Preserved Homepage Visitor Feedback Section ("মতামত সেকশন") */}
      <HomepageFeedbackSection lang={lang} />

      {/* 12. STAY CONNECTED WITH ORIYELLE (Real Social Links Only) */}
      <section className="w-full bg-white border-t border-[#EEEEEE] py-14 sm:py-18">
        <div className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8 text-center space-y-5">
          <ScrollReveal>
            <div className="space-y-2">
              <p className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.2em] text-[#777777]">
                <CheckCircle2 className="w-3.5 h-3.5 text-[#222222]" strokeWidth={1.8} />
                <span>{lang === 'bn' ? 'অফিশিয়াল চ্যানেল' : 'OFFICIAL CHANNELS'}</span>
              </p>
              <h2 className="font-display text-[20px] sm:text-[26px] font-semibold tracking-[0.06em] uppercase text-[#222222]">
                {lang === 'bn'
                  ? 'অরিয়েলের সাথে যুক্ত থাকুন'
                  : 'STAY CONNECTED WITH ORIYELLE'}
              </h2>
              <p className="text-xs sm:text-sm text-[#777777] max-w-md mx-auto leading-relaxed">
                {lang === 'bn'
                  ? 'নতুন কালেকশন আপডেট ও সরাসরি সহায়তার জন্য আমাদের অফিশিয়াল পেজ ও সাপোর্টে যোগাযোগ করুন।'
                  : 'Follow our official page for new arrivals or reach our support team directly.'}
              </p>
            </div>
          </ScrollReveal>

          <ScrollReveal delayMs={80}>
            <div className="flex flex-wrap items-center justify-center gap-3 pt-1">
              <a
                href={OFFICIAL_FACEBOOK_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="min-h-[44px] px-6 py-2.5 bg-[#171717] hover:bg-[#333333] text-white text-[11px] sm:text-xs font-semibold uppercase tracking-[0.08em] inline-flex items-center gap-2 transition-colors"
              >
                <Facebook className="w-4 h-4 shrink-0" strokeWidth={1.7} />
                <span>{lang === 'bn' ? 'ফেসবুক পেজ' : 'Facebook'}</span>
              </a>
              <a
                href={whatsappUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="min-h-[44px] px-6 py-2.5 bg-white hover:bg-[#171717] text-[#171717] hover:text-white border border-[#171717] text-[11px] sm:text-xs font-semibold uppercase tracking-[0.08em] inline-flex items-center gap-2 transition-colors"
              >
                <MessageCircle className="w-4 h-4 shrink-0" strokeWidth={1.7} />
                <span>{lang === 'bn' ? 'হোয়াটসঅ্যাপ' : 'WhatsApp'}</span>
              </a>
              <a
                href={`mailto:${SUPPORT_EMAIL}`}
                className="min-h-[44px] px-6 py-2.5 bg-white hover:bg-[#F8F8F8] text-[#222222] border border-[#D4D4D4] text-[11px] sm:text-xs font-semibold uppercase tracking-[0.08em] inline-flex items-center gap-2 transition-colors"
              >
                <Mail className="w-4 h-4 shrink-0" strokeWidth={1.7} />
                <span>{SUPPORT_EMAIL}</span>
              </a>
            </div>
          </ScrollReveal>
        </div>
      </section>
    </div>
  );
}
