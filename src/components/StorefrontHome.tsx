import {useEffect, useMemo, useRef, useState} from 'react';
import {
  ArrowRight,
  Bell,
  BellRing,
  Check,
  CheckCircle2,
  ChevronRight,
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
  X,
} from 'lucide-react';
import type {
  ClothingItem,
  ClothingOrderSelection,
  PublicMerchant,
} from '../types';
import type {Language} from '../i18n/translations';
import {
  formatBdt,
  formatDiscountLabel,
  getDiscountPercent,
} from '../utils/imageUtils';
import {localizeCategory, localizeProductName} from '../i18n/catalogText';
import {
  OFFICIAL_FACEBOOK_URL,
  ORDER_PHONE,
  SUPPORT_EMAIL,
} from '../config/storeConfig';
import {useCart} from '../context/CartContext';
import {useWishlist} from '../hooks/useWishlist';
import {fetchPublicMerchantsApi} from '../services/sellerApi';
import {CatalogImage} from './CatalogImage';
import {FreeDeliveryPromoBanner} from './FreeDeliveryPromoBanner';
import {HomepageFeedbackSection} from './HomepageFeedbackSection';
import {ScrollReveal} from './ScrollReveal';
import {usePushNotifications} from '../hooks/usePushNotifications';

import {
  CATEGORY_GROUP_MEN,
  CATEGORY_GROUP_WINTER,
  CATEGORY_GROUP_WOMEN,
} from '../utils/categoryMatching';

// Static ES imports guarantee Vite bundles & hashes local studio imagery cleanly
import heroMensWomensClean from '../assets/images/hero_mens_womens_clean_1798195631461.webp';
import catMensImg from '../assets/images/cat_mens_fashion_1798554135208.webp';
import catWomensImg from '../assets/images/cat_womens_fashion_1798554135922.webp';
import catWinterImg from '../assets/images/cat_winter_collection_1798554137697.webp';

interface StorefrontHomeProps {
  clothing: ClothingItem[];
  loading: boolean;
  error: string | null;
  lang: Language;
  onRetry: () => Promise<void>;
  onSelectCategory: (category: string) => void;
  onOpenCategories?: () => void;
  onViewAll: () => void;
  onOpenProduct: (selection: ClothingOrderSelection) => void;
  onOpenFreeDelivery?: () => void;
  onOpenReferFriend?: () => void;
  onSelectMerchant?: (shopName: string) => void;
  onVisitMerchants?: () => void;
  onOpenRequestOrder?: () => void;
}

interface HomeProductCardProps {
  item: ClothingItem;
  badgeText?: string;
  lang: Language;
  isWishlisted: boolean;
  onToggleWishlist: (id: string) => void;
  onOpenProduct: (selection: ClothingOrderSelection) => void;
}

function QuadArrowLink({
  onClick,
  ariaLabel,
}: {
  onClick: () => void;
  ariaLabel: string;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={ariaLabel}
      className="group inline-flex items-center py-1 px-1 text-[#52525B] hover:text-[#E05344] transition-colors shrink-0 cursor-pointer"
    >
      <ChevronRight className="w-3.5 h-3.5 -mr-1.5 transition-transform group-hover:translate-x-0.5" strokeWidth={2.2} />
      <ChevronRight className="w-3.5 h-3.5 -mr-1.5 transition-transform group-hover:translate-x-0.5" strokeWidth={2.2} />
      <ChevronRight className="w-3.5 h-3.5 -mr-1.5 transition-transform group-hover:translate-x-0.5" strokeWidth={2.2} />
      <ChevronRight className="w-3.5 h-3.5 transition-transform group-hover:translate-x-0.5" strokeWidth={2.2} />
    </button>
  );
}

function HomeProductCard({
  item,
  badgeText,
  lang,
  isWishlisted,
  onToggleWishlist,
  onOpenProduct,
}: HomeProductCardProps) {
  const {addToCart} = useCart();
  const [justAdded, setJustAdded] = useState(false);
  const addedTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (addedTimerRef.current !== null) {
        window.clearTimeout(addedTimerRef.current);
      }
    };
  }, []);

  const isAvailable = item.availability === 'Available';
  const isFabric = item.category === 'থান/গজ কাপড়';
  const defaultSize = isFabric ? '২.৫ গজ' : item.sizes[0] || 'M';
  const defaultColor = item.colors[0] || 'স্ট্যান্ডার্ড';
  const defaultUnitPrice = isFabric ? Math.round(item.price * 2.5) : item.price;
  const discountPercent = isAvailable
    ? getDiscountPercent(item.price, item.originalPrice)
    : 0;
  const displayBadgeText =
    discountPercent > 0
      ? formatDiscountLabel(discountPercent, lang)
      : badgeText;

  const localizedName = localizeProductName(item.name, lang, item);
  const localizedCat = localizeCategory(item.category, lang);

  const handleOpen = () => {
    onOpenProduct({
      item,
      selectedYards: isFabric ? 2.5 : undefined,
      selectedSize: defaultSize,
      selectedColor: defaultColor,
      quantity: 1,
      calculatedSubtotal: defaultUnitPrice,
    });
  };

  const handleAddToCart = (e: React.MouseEvent<HTMLButtonElement>) => {
    e.stopPropagation();
    if (!isAvailable) return;
    addToCart({
      item,
      quantity: 1,
      selectedSize: defaultSize,
      selectedColor: defaultColor,
      selectedYards: isFabric ? 2.5 : undefined,
      unitPriceOverride: defaultUnitPrice,
    });
    setJustAdded(true);
    if (addedTimerRef.current !== null) {
      window.clearTimeout(addedTimerRef.current);
    }
    addedTimerRef.current = window.setTimeout(() => {
      setJustAdded(false);
      addedTimerRef.current = null;
    }, 1500);
  };

  const handleWishlist = (e: React.MouseEvent<HTMLButtonElement>) => {
    e.stopPropagation();
    onToggleWishlist(item.id);
  };

  return (
    <article className="group flex flex-col h-full bg-white">
      {/* Studio Image Frame */}
      <div className="relative overflow-hidden bg-[#F7F5F2] border border-gray-200/80 aspect-[4/5] w-full shrink-0 rounded-[4px]">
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
            className="w-full h-full object-cover object-top transition-transform duration-500 ease-out group-hover:scale-[1.04]"
          />
        </button>

        {displayBadgeText && (
          <span
            className={`absolute top-2 left-2 px-1.5 py-0.5 text-[9.5px] font-bold uppercase tracking-wide rounded-sm pointer-events-none ${
              discountPercent > 0
                ? 'bg-[#E05344] text-white'
                : 'bg-white/95 text-[#111111] border border-gray-200/80'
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
          className="absolute top-2 right-2 w-8 h-8 rounded-full bg-white/90 hover:bg-white border border-gray-200/60 flex items-center justify-center transition-transform duration-150 active:scale-95 shadow-sm cursor-pointer"
        >
          <Heart
            className={`w-3.5 h-3.5 transition-colors ${
              isWishlisted
                ? 'fill-[#E05344] text-[#E05344]'
                : 'text-[#18181B] hover:text-[#E05344]'
            }`}
            strokeWidth={1.7}
          />
        </button>
      </div>

      {/* Product Copy & Dual Actions */}
      <div className="flex flex-col flex-1 pt-2.5 gap-2">
        <div className="space-y-1 flex-1 flex flex-col">
          <p className="text-[10.5px] sm:text-[11px] text-[#71717A] truncate">
            {localizedCat}
          </p>

          <button
            type="button"
            onClick={handleOpen}
            className="text-left w-full cursor-pointer"
          >
            <h3 className="text-[12.5px] sm:text-[13.5px] font-semibold text-[#18181B] leading-[1.3] line-clamp-2 min-h-[2.6em] group-hover:text-[#E05344] transition-colors">
              {localizedName}
            </h3>
          </button>

          <p className="font-mono tabular-nums flex flex-wrap items-baseline gap-x-1.5 mt-auto pt-0.5">
            <span className="text-[14px] sm:text-[15.5px] font-bold text-[#111111]">
              {formatBdt(item.price)}
              {isFabric && (
                <span className="text-[10.5px] font-sans font-normal text-gray-500">
                  {lang === 'bn' ? '/গজ' : '/yd'}
                </span>
              )}
            </span>
            {discountPercent > 0 && item.originalPrice && (
              <span className="text-[11px] font-normal text-gray-400 line-through tabular-nums">
                {formatBdt(item.originalPrice)}
              </span>
            )}
          </p>
        </div>

        <div className="pt-0.5">
          {isAvailable ? (
            <div className="grid grid-cols-2 gap-1.5">
              <button
                type="button"
                onClick={handleOpen}
                className="min-h-[36px] px-1.5 sm:px-2 py-1.5 text-[10.5px] sm:text-[11px] font-semibold rounded-[4px] bg-[#E05344] hover:bg-[#C94436] text-white transition-colors duration-150 inline-flex items-center justify-center whitespace-nowrap cursor-pointer"
              >
                <span className="truncate">
                  {lang === 'bn' ? 'কিনুন' : 'Buy Now'}
                </span>
              </button>

              <button
                type="button"
                onClick={handleAddToCart}
                className={`min-h-[36px] px-1.5 sm:px-2 py-1.5 text-[10.5px] sm:text-[11px] font-semibold rounded-[4px] transition-colors duration-150 inline-flex items-center justify-center gap-1 whitespace-nowrap cursor-pointer ${
                  justAdded
                    ? 'bg-emerald-700 text-white'
                    : 'bg-[#111111] hover:bg-[#27272A] text-white'
                }`}
              >
                {justAdded ? (
                  <>
                    <Check className="w-3 h-3 shrink-0" strokeWidth={2.5} />
                    <span>{lang === 'bn' ? 'হয়েছে' : 'Added'}</span>
                  </>
                ) : (
                  <span className="truncate">
                    {lang === 'bn' ? 'কার্টে দিন' : 'Add to Cart'}
                  </span>
                )}
              </button>
            </div>
          ) : (
            <button
              type="button"
              disabled
              className="w-full min-h-[36px] px-2.5 py-1.5 text-[11px] font-medium rounded-[4px] border border-gray-200 bg-[#F7F5F2] text-gray-400 cursor-not-allowed whitespace-nowrap"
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
    <div className="grid grid-cols-2 lg:grid-cols-4 gap-x-3 gap-y-6 sm:gap-5">
      {Array.from({length: count}).map((_, idx) => (
        <div key={idx} className="bg-white animate-pulse space-y-2.5">
          <div className="aspect-[4/5] bg-[#F3F4F6] rounded-[4px]" />
          <div className="h-2.5 bg-gray-100 w-1/3" />
          <div className="h-3.5 bg-gray-200 w-4/5" />
          <div className="h-3.5 bg-gray-200 w-1/2" />
          <div className="grid grid-cols-2 gap-1.5">
            <div className="h-8 bg-gray-200 rounded-[4px]" />
            <div className="h-8 bg-gray-100 rounded-[4px]" />
          </div>
        </div>
      ))}
    </div>
  );
}

function TripleArrow({className = ''}: {className?: string}) {
  return (
    <span className={`inline-flex items-center shrink-0 ${className}`} aria-hidden="true">
      <ChevronRight className="w-3.5 h-3.5 -mr-2" strokeWidth={2.2} />
      <ChevronRight className="w-3.5 h-3.5 -mr-2" strokeWidth={2.2} />
      <ChevronRight className="w-3.5 h-3.5" strokeWidth={2.2} />
    </span>
  );
}

export function StorefrontHome({
  clothing,
  loading,
  error,
  lang,
  onRetry,
  onSelectCategory,
  onOpenCategories,
  onViewAll,
  onOpenProduct,
  onOpenFreeDelivery,
  onOpenReferFriend,
  onSelectMerchant,
  onVisitMerchants,
  onOpenRequestOrder,
}: StorefrontHomeProps) {
  const {isWishlisted, toggleWishlist} = useWishlist();
  const storePush = usePushNotifications({role: 'customer', enabled: true});
  const [merchants, setMerchants] = useState<PublicMerchant[]>([]);
  const [merchantsLoading, setMerchantsLoading] = useState(true);
  const requestSectionRef = useRef<HTMLElement | null>(null);
  const [showRequestHint, setShowRequestHint] = useState(false);

  useEffect(() => {
    if (!onOpenRequestOrder) return;
    try {
      if (window.localStorage.getItem('oriyelle_req_hint_seen_v1')) {
        return;
      }
    } catch {
      return;
    }

    const node = requestSectionRef.current;
    if (!node || typeof IntersectionObserver === 'undefined') return;

    const observer = new IntersectionObserver(
      (entries) => {
        const entry = entries[0];
        if (entry && entry.isIntersecting) {
          try {
            if (window.localStorage.getItem('oriyelle_req_hint_seen_v1')) {
              observer.disconnect();
              return;
            }
            window.localStorage.setItem('oriyelle_req_hint_seen_v1', '1');
          } catch {
            // ignore storage errors
          }
          setShowRequestHint(true);
          observer.disconnect();
        }
      },
      {threshold: 0.35},
    );

    observer.observe(node);
    return () => observer.disconnect();
  }, [onOpenRequestOrder]);

  useEffect(() => {
    if (!showRequestHint) return;
    const autoHide = window.setTimeout(() => {
      setShowRequestHint(false);
    }, 10000);
    return () => window.clearTimeout(autoHide);
  }, [showRequestHint]);

  useEffect(() => {
    let cancelled = false;
    setMerchantsLoading(true);
    fetchPublicMerchantsApi({bestOnly: true, limit: 5})
      .then((list) => {
        if (!cancelled) {
          setMerchants(list);
        }
      })
      .catch(() => {
        // Non-blocking fallback
      })
      .finally(() => {
        if (!cancelled) {
          setMerchantsLoading(false);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [clothing.length]);

  const {trendingNow, whatsNew} = useMemo(() => {
    const normalizeTitle = (name: string) => name.trim().toLowerCase();
    const normalizeImg = (url: string) => url.trim().toLowerCase();

    const sortedClothing = [...clothing].sort(
      (a, b) =>
        (Date.parse(b.createdAt || '') || 0) -
        (Date.parse(a.createdAt || '') || 0),
    );

    const uniqueCatalog: ClothingItem[] = [];
    const seenIds = new Set<string>();
    const seenTitles = new Set<string>();
    const seenImages = new Set<string>();

    for (const item of sortedClothing) {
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

    const usedTopIds = new Set<string>();
    const takeUnique = (
      candidates: ClothingItem[],
      limit: number,
      target: ClothingItem[],
    ) => {
      for (const item of candidates) {
        if (target.length >= limit) break;
        if (usedTopIds.has(item.id)) continue;
        target.push(item);
        usedTopIds.add(item.id);
      }
    };

    // 1. Reserve strictly the 4 newest unique uploads for What's New
    const whatsNewSlice: ClothingItem[] = [];
    takeUnique(uniqueCatalog, 4, whatsNewSlice);

    // 2. Fill Trending Now with 4 DISTINCT remaining items (best/limited tags & highest discounts first)
    const remainingForTrending = uniqueCatalog
      .filter((i) => !usedTopIds.has(i.id))
      .sort((a, b) => {
        const aTagged =
          a.collectionTag === 'best' || a.collectionTag === 'limited' ? 1 : 0;
        const bTagged =
          b.collectionTag === 'best' || b.collectionTag === 'limited' ? 1 : 0;
        if (bTagged !== aTagged) return bTagged - aTagged;
        const aDisc = getDiscountPercent(a.price, a.originalPrice);
        const bDisc = getDiscountPercent(b.price, b.originalPrice);
        if (bDisc !== aDisc) return bDisc - aDisc;
        return (
          (Date.parse(b.createdAt || '') || 0) -
          (Date.parse(a.createdAt || '') || 0)
        );
      });
    const trendingSlice: ClothingItem[] = [];
    takeUnique(remainingForTrending, 4, trendingSlice);

    return {
      trendingNow: trendingSlice,
      whatsNew: whatsNewSlice,
    };
  }, [clothing]);

  const showcaseCategories = [
    {
      id: 'men',
      labelEn: "Men's Fashion",
      labelBn: 'ছেলেদের ফ্যাশন',
      targetCategory: CATEGORY_GROUP_MEN,
      imageUrl: catMensImg,
    },
    {
      id: 'women',
      labelEn: "Women's Fashion",
      labelBn: 'মেয়েদের ফ্যাশন',
      targetCategory: CATEGORY_GROUP_WOMEN,
      imageUrl: catWomensImg,
    },
    {
      id: 'winter',
      labelEn: 'Winter Collection',
      labelBn: 'শীতের কালেকশন',
      targetCategory: CATEGORY_GROUP_WINTER,
      imageUrl: catWinterImg,
    },
  ];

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
      {/* 1. Hero Headline Strip (#E3E5E8) + Panoramic Men & Women Banner */}
      <section className="w-full overflow-hidden">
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

        {/* Full-Width Moody Men & Women Photo with Floating Overlays */}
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

            <div
              aria-hidden="true"
              className="absolute inset-y-0 left-0 w-[44%] bg-gradient-to-r from-[#12151C]/80 via-[#12151C]/35 to-transparent pointer-events-none"
            />
            <div
              aria-hidden="true"
              className="absolute inset-y-0 right-0 w-[44%] bg-gradient-to-l from-[#18141B]/80 via-[#18141B]/35 to-transparent pointer-events-none"
            />

            {/* Left Floating Overlay: MEN'S FASHION */}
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
                  className="btn-cta-lift inline-flex items-center justify-center min-h-[34px] sm:min-h-[40px] lg:min-h-[44px] px-3.5 sm:px-5 lg:px-6 py-1.5 sm:py-2.5 text-[10.5px] sm:text-xs font-bold uppercase tracking-[0.06em] sm:tracking-[0.08em] text-[#0B1620] bg-[#5BC7E8] hover:bg-[#43B7DB] rounded-[2px] shadow-md whitespace-nowrap shrink-0 mt-0.5 cursor-pointer"
                >
                  {lang === 'bn' ? 'এখনই দেখুন' : 'SHOP NOW'}
                </button>
              </div>
            </div>

            {/* Right Floating Overlay: WOMEN'S FASHION */}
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
                  onClick={() => onSelectCategory(CATEGORY_GROUP_WOMEN)}
                  className="btn-cta-lift inline-flex items-center justify-center min-h-[34px] sm:min-h-[40px] lg:min-h-[44px] px-3.5 sm:px-5 lg:px-6 py-1.5 sm:py-2.5 text-[10.5px] sm:text-xs font-bold uppercase tracking-[0.06em] sm:tracking-[0.08em] text-white bg-[#F05E91] hover:bg-[#DF487D] rounded-[2px] shadow-md whitespace-nowrap shrink-0 mt-0.5 cursor-pointer"
                >
                  {lang === 'bn' ? 'এখনই দেখুন' : 'SHOP NOW'}
                </button>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 2. Dark Trust & Value Proposition Strip */}
      <section className="w-full bg-[#1C1E21] text-white py-5 sm:py-7">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-x-3 gap-y-4 sm:gap-6 text-center">
            {trustStripItems.map((item, idx) => {
              const Icon = item.icon;
              return (
                <ScrollReveal key={item.titleEn} delayMs={idx * 60}>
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

      {/* Error State (non-blocking if Firestore offline) */}
      {error && (
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-6">
          <div className="bg-red-50 border border-red-200 p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-[4px]">
            <p className="text-sm text-red-800">{error}</p>
            <button
              type="button"
              onClick={() => void onRetry()}
              className="px-4 py-2 min-h-[40px] text-xs font-semibold uppercase tracking-wider text-white bg-[#171717] hover:bg-[#333333] rounded-[4px] self-start sm:self-center whitespace-nowrap cursor-pointer"
            >
              {lang === 'bn' ? 'আবার চেষ্টা করুন' : 'Retry'}
            </button>
          </div>
        </div>
      )}

      {/* 3. Trending Now */}
      {(loading || trendingNow.length > 0) && (
        <section
          id="trending-now"
          className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-10 pb-8 sm:pt-12 sm:pb-10 scroll-mt-20"
        >
          <div className="flex items-center justify-between gap-4 mb-4 sm:mb-6">
            <h2 className="font-display text-[19px] sm:text-[23px] font-bold tracking-tight text-[#0F0F0F]">
              {lang === 'bn' ? 'ট্রেন্ডিং নাউ' : 'Trending Now'}
            </h2>
            <QuadArrowLink
              onClick={onViewAll}
              ariaLabel={
                lang === 'bn'
                  ? 'সব ট্রেন্ডিং পণ্য দেখুন'
                  : 'View all trending products'
              }
            />
          </div>

          {loading && clothing.length === 0 ? (
            <ProductGridSkeleton count={4} />
          ) : (
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-x-3 gap-y-6 sm:gap-5">
              {trendingNow.map((item) => (
                <HomeProductCard
                  key={item.id}
                  item={item}
                  badgeText={lang === 'bn' ? 'ট্রেন্ডিং' : 'TRENDING'}
                  lang={lang}
                  isWishlisted={isWishlisted(item.id)}
                  onToggleWishlist={toggleWishlist}
                  onOpenProduct={onOpenProduct}
                />
              ))}
            </div>
          )}
        </section>
      )}

      {/* 4. What's New */}
      {(loading || whatsNew.length > 0) && (
        <section
          id="whats-new"
          className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-10 border-t border-[#EEEEEE] scroll-mt-20"
        >
          <div className="flex items-center justify-between gap-4 mb-4 sm:mb-6">
            <h2 className="font-display text-[19px] sm:text-[23px] font-bold tracking-tight text-[#0F0F0F]">
              {lang === 'bn' ? "হোয়াটস নিউ · নতুন পণ্য" : "What's New"}
            </h2>
            <QuadArrowLink
              onClick={onViewAll}
              ariaLabel={
                lang === 'bn'
                  ? 'সব নতুন পণ্য দেখুন'
                  : "View all what's new products"
              }
            />
          </div>

          {loading && clothing.length === 0 ? (
            <ProductGridSkeleton count={4} />
          ) : (
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-x-3 gap-y-6 sm:gap-5">
              {whatsNew.map((item) => (
                <HomeProductCard
                  key={item.id}
                  item={item}
                  badgeText={lang === 'bn' ? 'নতুন' : 'NEW'}
                  lang={lang}
                  isWishlisted={isWishlisted(item.id)}
                  onToggleWishlist={toggleWishlist}
                  onOpenProduct={onOpenProduct}
                />
              ))}
            </div>
          )}
        </section>
      )}

      {/* 5. Shop by Categories (Single Editorial Cards Row — Swipeable on Mobile, 4-Col Grid on Desktop) */}
      <section
        id="categories"
        className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-12 border-t border-[#EEEEEE] scroll-mt-20 space-y-4 sm:space-y-6"
      >
        <div className="flex items-center justify-between gap-4">
          <h2 className="font-display text-[19px] sm:text-[23px] font-bold tracking-tight text-[#0F0F0F]">
            {lang === 'bn' ? 'ক্যাটাগরি অনুযায়ী কিনুন' : 'Shop by Categories'}
          </h2>
          <button
            type="button"
            onClick={() => (onOpenCategories ? onOpenCategories() : onViewAll())}
            className="text-xs sm:text-[13px] font-semibold text-[#52525B] hover:text-[#111111] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            {lang === 'bn' ? 'সব দেখুন' : 'See All'}
          </button>
        </div>

        <div className="flex overflow-x-auto no-scrollbar snap-x snap-mandatory gap-3 pb-1 -mx-4 px-4 sm:mx-0 sm:px-0 lg:grid lg:grid-cols-4 lg:gap-5">
          {showcaseCategories.map((cat) => (
            <button
              key={cat.id}
              type="button"
              onClick={() => onSelectCategory(cat.targetCategory)}
              className="group snap-start shrink-0 w-[62vw] max-w-[225px] sm:w-[220px] lg:w-auto lg:max-w-none flex flex-col text-left bg-white border border-[#E5E7EB] hover:border-[#111111] rounded-[6px] overflow-hidden transition-colors cursor-pointer"
            >
              <div className="relative aspect-[3/4] w-full bg-[#EFECE8] overflow-hidden">
                <img
                  src={cat.imageUrl}
                  alt={lang === 'bn' ? cat.labelBn : cat.labelEn}
                  loading="lazy"
                  decoding="async"
                  className="w-full h-full object-cover object-top transition-transform duration-500 ease-out group-hover:scale-[1.04]"
                />
              </div>
              <div className="px-3.5 py-3 flex items-center justify-between gap-2 bg-white border-t border-[#F0F0F0]">
                <div className="min-w-0">
                  <h3 className="font-display text-[14px] sm:text-[15px] font-bold text-[#111111] leading-snug truncate group-hover:text-[#E05344] transition-colors">
                    {lang === 'bn' ? cat.labelBn : cat.labelEn}
                  </h3>
                  <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#52525B] group-hover:text-[#E05344] transition-colors mt-0.5">
                    <span>{lang === 'bn' ? 'এক্সপ্লোর' : 'Explore'}</span>
                    <TripleArrow className="transition-transform group-hover:translate-x-0.5" />
                  </span>
                </div>
              </div>
            </button>
          ))}

          {/* 4th Card: More (opens dedicated /categories page) */}
          <button
            type="button"
            onClick={() => (onOpenCategories ? onOpenCategories() : onViewAll())}
            className="group snap-start shrink-0 w-[62vw] max-w-[225px] sm:w-[220px] lg:w-auto lg:max-w-none flex flex-col text-left bg-[#F7F5F2] hover:bg-[#EFECE8] border border-[#E5E7EB] hover:border-[#111111] rounded-[6px] overflow-hidden transition-colors cursor-pointer"
          >
            <div className="relative aspect-[3/4] w-full flex flex-col items-center justify-center p-5 text-center gap-3">
              <div className="w-12 h-12 rounded-full bg-white border border-[#E5E7EB] group-hover:border-[#111111] flex items-center justify-center text-[#111111] group-hover:text-[#E05344] transition-colors">
                <TripleArrow className="scale-110" />
              </div>
              <div className="space-y-1">
                <p className="font-display text-[18px] sm:text-[20px] font-bold text-[#111111] group-hover:text-[#E05344] transition-colors">
                  {lang === 'bn' ? 'আরও দেখুন' : 'More'}
                </p>
                <p className="text-[11px] sm:text-xs text-[#6B7280] leading-snug">
                  {lang === 'bn' ? 'সব ক্যাটাগরি একসাথে' : 'Browse every category'}
                </p>
              </div>
            </div>
            <div className="px-3.5 py-3 flex items-center justify-between gap-2 bg-white border-t border-[#F0F0F0]">
              <div className="min-w-0">
                <h3 className="font-display text-[14px] sm:text-[15px] font-bold text-[#111111] leading-snug truncate group-hover:text-[#E05344] transition-colors">
                  {lang === 'bn' ? 'সব ক্যাটাগরি' : 'All Categories'}
                </h3>
                <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#52525B] group-hover:text-[#E05344] transition-colors mt-0.5">
                  <span>{lang === 'bn' ? 'দেখুন' : 'Explore'}</span>
                  <TripleArrow className="transition-transform group-hover:translate-x-0.5" />
                </span>
              </div>
            </div>
          </button>
        </div>
      </section>

      {/* 6. Oriyelle Rewards (Centered Warm Banner) */}
      {onOpenFreeDelivery && onOpenReferFriend && (
        <FreeDeliveryPromoBanner
          lang={lang}
          onClaimFreeDelivery={onOpenFreeDelivery}
          onReferFriend={onOpenReferFriend}
        />
      )}

      {/* 7. Shop by Merchants (Compact Horizontal Strip) */}
      <section
        id="oriyelle-merchants"
        className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-9 sm:py-12 scroll-mt-20"
      >
        <ScrollReveal>
          <div className="flex items-center justify-between gap-4 mb-4 sm:mb-5">
            <h2 className="font-display text-[18px] sm:text-[22px] font-bold tracking-tight text-[#0F0F0F]">
              {lang === 'bn' ? 'মার্চেন্ট অনুযায়ী শপ' : 'Shop by Merchants'}
            </h2>
            {onVisitMerchants && (
              <button
                type="button"
                onClick={onVisitMerchants}
                className="text-xs sm:text-[13px] font-semibold text-[#52525B] hover:text-[#111111] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                {lang === 'bn' ? 'সব দেখুন' : 'See All'}
              </button>
            )}
          </div>
        </ScrollReveal>

        {merchantsLoading && merchants.length === 0 ? (
          <div className="flex overflow-x-auto no-scrollbar gap-3.5 pb-1 lg:grid lg:grid-cols-4 lg:gap-4">
            {Array.from({length: 4}).map((_, idx) => (
              <div
                key={idx}
                className="min-w-[248px] lg:min-w-0 bg-white border border-[#E5E7EB] rounded-lg px-4 py-4 animate-pulse flex items-center gap-3.5"
              >
                <div className="w-11 h-11 rounded-full bg-gray-200 shrink-0" />
                <div className="space-y-2 flex-1">
                  <div className="h-4 bg-gray-200 w-3/4" />
                  <div className="h-3 bg-gray-100 w-1/2" />
                </div>
              </div>
            ))}
          </div>
        ) : merchants.length === 0 ? (
          <div className="bg-[#FAFAFA] border border-[#E5E7EB] rounded-lg p-6 text-center space-y-1.5">
            <p className="text-sm font-medium text-[#18181B]">
              {lang === 'bn'
                ? 'এখনো কোনো মার্চেন্ট যুক্ত হননি।'
                : 'No merchants listed yet.'}
            </p>
            <p className="text-xs text-[#71717A]">
              {lang === 'bn'
                ? 'নতুন মার্চেন্ট রেজিস্ট্রেশন করলেই স্বয়ংক্রিয়ভাবে এখানে তালিকাভুক্ত হবেন।'
                : 'Newly registered merchants automatically appear here.'}
            </p>
          </div>
        ) : (
          <div className="flex overflow-x-auto no-scrollbar gap-3.5 pb-1 lg:grid lg:grid-cols-4 lg:gap-4">
            {merchants.map((merchant) => {
              const initial =
                merchant.shopName.trim().charAt(0).toUpperCase() || 'M';
              return (
                <button
                  key={merchant.sellerId}
                  type="button"
                  onClick={() =>
                    onSelectMerchant
                      ? onSelectMerchant(merchant.shopName)
                      : onViewAll()
                  }
                  className="group min-w-[248px] sm:min-w-[265px] lg:min-w-0 text-left bg-white hover:border-[#18181B] border border-[#E5E7EB] rounded-lg px-4 sm:px-5 py-4 sm:py-4.5 transition-colors flex items-center gap-3.5 cursor-pointer"
                >
                  <div className="w-11 h-11 sm:w-12 sm:h-12 rounded-full bg-[#171717] text-white font-display font-bold text-sm flex items-center justify-center shrink-0">
                    {initial}
                  </div>
                  <div className="min-w-0 flex-1 space-y-1">
                    <h3 className="text-[14px] sm:text-[15px] font-semibold text-[#18181B] group-hover:text-[#E05344] transition-colors truncate">
                      {merchant.shopName}
                    </h3>
                    <span className="inline-flex items-center gap-1 text-xs font-medium text-[#52525B] group-hover:text-[#111111] whitespace-nowrap">
                      <span>{lang === 'bn' ? 'শপ দেখুন' : 'Visit Store'}</span>
                      <ArrowRight className="w-3.5 h-3.5 transition-transform group-hover:translate-x-0.5" />
                    </span>
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </section>

      {/* 7B. Request for an order (White Editorial Template Card) */}
      {onOpenRequestOrder && (
        <section
          ref={requestSectionRef}
          id="request-order"
          className="relative max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pb-9 sm:pb-12"
        >
          {showRequestHint && (
            <div
              role="dialog"
              aria-label="Request for an order নির্দেশনা"
              className="mb-3 mx-auto max-w-md bg-white border border-[#1C1E21] shadow-xl rounded-md p-3.5 text-left animate-fade-up relative z-30"
            >
              <div className="flex items-start justify-between gap-2">
                <p className="text-xs font-bold text-[#111111]">
                  পছন্দের পণ্য কোথাও খুঁজে পাচ্ছেন না?
                </p>
                <button
                  type="button"
                  onClick={() => setShowRequestHint(false)}
                  aria-label="নির্দেশনা বন্ধ করুন"
                  className="p-0.5 text-[#6B7280] hover:text-[#111111] cursor-pointer shrink-0"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
              <p className="text-[11px] text-[#52525B] leading-relaxed mt-1.5">
                যেকোনো পণ্যের ছবি এখানে দিলে অরিয়েলে টিম সেটি খুঁজে দাম জানিয়ে আপনার ঠিকানায় পৌঁছে দেবে!
              </p>
              <div className="flex items-center justify-between gap-2 mt-3">
                <span className="text-[10px] text-[#71717A]">
                  ১০ সেকেন্ডে বন্ধ হবে
                </span>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      setShowRequestHint(false);
                      onOpenRequestOrder();
                    }}
                    className="min-h-[32px] px-2.5 py-1 rounded bg-[#E05344] hover:bg-[#C9433A] text-white text-[11px] font-semibold cursor-pointer whitespace-nowrap"
                  >
                    ছবি আপলোড করুন
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowRequestHint(false)}
                    className="min-h-[32px] px-2.5 py-1 rounded border border-[#E5E7EB] text-[#18181B] hover:bg-[#F4F4F5] text-[11px] font-semibold cursor-pointer whitespace-nowrap"
                  >
                    বুঝেছি
                  </button>
                </div>
              </div>
            </div>
          )}

          <ScrollReveal>
            <div className="bg-white border border-[#E5E7EB] rounded-[4px] px-5 py-6 sm:px-8 sm:py-8 text-center max-w-3xl mx-auto space-y-3.5">
              <h2 className="font-display text-[19px] sm:text-[23px] font-bold tracking-tight text-[#111111] text-balance">
                Request for an order
              </h2>
              <p className="text-xs sm:text-sm text-[#52525B] leading-relaxed max-w-xl mx-auto">
                {lang === 'bn'
                  ? 'আপনি যদি পছন্দের কোনো পণ্য কোথাও খুঁজে না পান, তাহলে শুধু সেই পণ্যটির একটি ছবি আপলোড করুন—আমরা আপনার জন্য পণ্যটি খুঁজে এনে পৌঁছে দিবো।'
                  : "Can't find a product anywhere? Upload a photo of the item you are looking for, and we will source and deliver it to your doorstep."}
              </p>
              <div className="pt-1">
                <button
                  type="button"
                  onClick={onOpenRequestOrder}
                  className="inline-flex items-center justify-center gap-2 min-h-[44px] px-7 py-2.5 bg-[#E05344] hover:bg-[#C9433A] text-white text-xs sm:text-[13px] font-bold uppercase tracking-[0.06em] rounded-[2px] transition-colors cursor-pointer whitespace-nowrap"
                >
                  <span>{lang === 'bn' ? 'অর্ডার করুন' : 'Order Now'}</span>
                  <ArrowRight className="w-4 h-4 shrink-0" />
                </button>
              </div>
            </div>
          </ScrollReveal>
        </section>
      )}

      {/* 8. THE ORIYELLE EXPERIENCE (Compact) */}
      <section className="w-full bg-[#F8F8F8] border-t border-[#EEEEEE] py-8 sm:py-10">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <ScrollReveal>
            <div className="text-center max-w-lg mx-auto mb-5 sm:mb-7 space-y-1">
              <h2 className="font-display text-[15px] sm:text-[18px] font-semibold tracking-[0.06em] uppercase text-[#222222]">
                {lang === 'bn'
                  ? 'অরিয়েলে অভিজ্ঞতা'
                  : 'THE ORIYELLE EXPERIENCE'}
              </h2>
              <p className="text-[11px] sm:text-xs text-[#777777]">
                {lang === 'bn'
                  ? 'মান, সরলতা ও যত্নকে ঘিরেই আমাদের প্রতিটি ধাপ।'
                  : 'Built around thoughtful quality, simplicity, and care.'}
              </p>
            </div>
          </ScrollReveal>

          <div className="grid grid-cols-2 gap-x-4 gap-y-5 sm:gap-x-8 sm:gap-y-6 max-w-3xl mx-auto">
            {experienceItems.map((pillar, idx) => {
              const Icon = pillar.icon;
              return (
                <ScrollReveal key={pillar.titleEn} delayMs={idx * 40}>
                  <div className="flex flex-col items-center text-center space-y-1.5 px-1">
                    <div className="w-9 h-9 rounded-full bg-white border border-[#E5E5E5] flex items-center justify-center text-[#222222]">
                      <Icon className="w-4 h-4" strokeWidth={1.5} />
                    </div>
                    <h3 className="text-[12px] sm:text-[13px] font-semibold text-[#222222] leading-snug">
                      {lang === 'bn' ? pillar.titleBn : pillar.titleEn}
                    </h3>
                    <p className="text-[11px] text-[#777777] leading-snug max-w-[200px]">
                      {lang === 'bn' ? pillar.subBn : pillar.subEn}
                    </p>
                  </div>
                </ScrollReveal>
              );
            })}
          </div>
        </div>
      </section>

      {/* 9. Homepage Visitor Feedback Section */}
      <HomepageFeedbackSection lang={lang} />

      {/* 10. STAY CONNECTED WITH ORIYELLE */}
      <section className="w-full bg-white border-t border-[#EEEEEE] py-12 sm:py-16">
        <div className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8 text-center space-y-5">
          <ScrollReveal>
            <div className="space-y-2">
              <p className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.2em] text-[#777777]">
                <CheckCircle2 className="w-3.5 h-3.5 text-[#222222]" strokeWidth={1.8} />
                <span>{lang === 'bn' ? 'অফিশিয়াল চ্যানেল' : 'OFFICIAL CHANNELS'}</span>
              </p>
              <h2 className="font-display text-[19px] sm:text-[24px] font-semibold tracking-[0.06em] uppercase text-[#222222]">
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

          <ScrollReveal delayMs={60}>
            <div className="flex flex-wrap items-center justify-center gap-3 pt-1">
              <a
                href={OFFICIAL_FACEBOOK_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="min-h-[42px] px-6 py-2.5 bg-[#171717] hover:bg-[#333333] text-white text-[11px] sm:text-xs font-semibold uppercase tracking-[0.08em] inline-flex items-center gap-2 transition-colors rounded-[4px]"
              >
                <Facebook className="w-4 h-4 shrink-0" strokeWidth={1.7} />
                <span>{lang === 'bn' ? 'ফেসবুক পেজ' : 'Facebook'}</span>
              </a>
              <a
                href={whatsappUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="min-h-[42px] px-6 py-2.5 bg-white hover:bg-[#171717] text-[#171717] hover:text-white border border-[#171717] text-[11px] sm:text-xs font-semibold uppercase tracking-[0.08em] inline-flex items-center gap-2 transition-colors rounded-[4px]"
              >
                <MessageCircle className="w-4 h-4 shrink-0" strokeWidth={1.7} />
                <span>{lang === 'bn' ? 'হোয়াটসঅ্যাপ' : 'WhatsApp'}</span>
              </a>
              <a
                href={`mailto:${SUPPORT_EMAIL}`}
                className="min-h-[42px] px-6 py-2.5 bg-white hover:bg-[#F8F8F8] text-[#222222] border border-[#D4D4D4] text-[11px] sm:text-xs font-semibold uppercase tracking-[0.08em] inline-flex items-center gap-2 transition-colors rounded-[4px]"
              >
                <Mail className="w-4 h-4 shrink-0" strokeWidth={1.7} />
                <span>{SUPPORT_EMAIL}</span>
              </a>
              {(storePush.supported || storePush.needsIosInstall) && (
                <button
                  type="button"
                  disabled={storePush.busy}
                  onClick={() =>
                    storePush.subscribed
                      ? void storePush.sendTestPush()
                      : void storePush.enablePush()
                  }
                  className={`min-h-[42px] px-6 py-2.5 text-[11px] sm:text-xs font-semibold uppercase tracking-[0.08em] inline-flex items-center gap-2 transition-colors rounded-[4px] cursor-pointer disabled:opacity-50 ${
                    storePush.subscribed
                      ? 'bg-[#F0FDF4] text-[#15803D] border border-[#BBF7D0]'
                      : 'bg-[#E05344] hover:bg-[#C9433A] text-white'
                  }`}
                >
                  {storePush.subscribed ? (
                    <BellRing className="w-4 h-4 shrink-0" strokeWidth={1.7} />
                  ) : (
                    <Bell className="w-4 h-4 shrink-0" strokeWidth={1.7} />
                  )}
                  <span>
                    {storePush.subscribed
                      ? lang === 'bn'
                        ? 'নোটিফিকেশন চালু আছে'
                        : 'Alerts Enabled'
                      : lang === 'bn'
                        ? 'ফোন নোটিফিকেশন চালু করুন'
                        : 'Enable Store Alerts'}
                  </span>
                </button>
              )}
            </div>
            {(storePush.notice || storePush.error) && (
              <p
                className={`text-xs pt-2 ${
                  storePush.error ? 'text-[#B91C1C]' : 'text-[#15803D]'
                }`}
              >
                {storePush.error || storePush.notice}
              </p>
            )}
          </ScrollReveal>
        </div>
      </section>
    </div>
  );
}
