import {useCallback, useEffect, useMemo, useRef, useState} from 'react';
import {
  Check,
  ChevronLeft,
  ChevronRight,
  Headphones,
  RefreshCcw,
  ShieldCheck,
  Star,
  Truck,
} from 'lucide-react';
import type {ClothingItem, ClothingOrderSelection} from '../types';
import {useCart} from '../context/CartContext';
import type {Language} from '../i18n/translations';
import {
  formatBdt,
  formatDiscountLabel,
  getDiscountPercent,
} from '../utils/imageUtils';
import {
  localizeProductName,
  localizeSpecNote,
} from '../i18n/catalogText';
import {CatalogImage} from './CatalogImage';
import {HomepageFeedbackSection} from './HomepageFeedbackSection';
import {ScrollReveal} from './ScrollReveal';

// Static ES imports guarantee Vite bundles & hashes local studio imagery cleanly
import heroMensWomensClean from '../assets/images/hero_mens_womens_clean_1798195631461.webp';
import lookbookMens from '../assets/images/lookbook_mens_1798184276057.webp';
import lookbookWomens from '../assets/images/lookbook_womens_1798184277505.webp';
import lookbookWinterFabric from '../assets/images/lookbook_winter_fabric_1798184277643.webp';
import catWinterImg from '../assets/images/product_winter_hoodie_1798067704347.webp';
import catMenImg from '../assets/images/product_mens_fullsleeve_tshirt_1798067703824.webp';
import catOrnaImg from '../assets/images/product_designer_cotton_orna_1798067705686.webp';
import catFabricImg from '../assets/images/fabric_cotton_yardage_1796779648230.webp';
import catThreePieceImg from '../assets/images/product_three_piece_emerald_1798046844902.webp';
import catReadymadeImg from '../assets/images/clothing_modest_borka_orna_1796779649662.webp';
import catKidsImg from '../assets/images/clothing_kids_cotton_set_1796779650052.webp';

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

const CATEGORY_CARDS = [
  {
    id: 'winter',
    value: 'শীতের পোশাক',
    labelBn: 'শীতের পোশাক',
    labelEn: 'Winter Collection',
    subBn: 'জ্যাকেট, হুডি ও উষ্ণ ফ্লিস',
    subEn: 'Jackets, hoodies & warm fleece',
    seasonal: true,
    image: catWinterImg,
  },
  {
    id: 'men',
    value: 'ছেলেদের পোশাক',
    labelBn: 'ছেলেদের কালেকশন',
    labelEn: "Men's Wear",
    subBn: 'শার্ট, প্যান্ট ও ফুল হাতা টি-শার্ট',
    subEn: 'Shirts, pants & full-sleeve tees',
    seasonal: false,
    image: catMenImg,
  },
  {
    id: 'orna',
    value: 'মেয়েদের ওড়না',
    labelBn: 'মেয়েদের ওড়না',
    labelEn: "Women's Fashion",
    subBn: 'সুতি, জর্জেট ও ডিজাইনার ওড়না',
    subEn: 'Cotton, georgette & designer',
    seasonal: false,
    image: catOrnaImg,
  },
  {
    id: 'fabric',
    value: 'থান/গজ কাপড়',
    labelBn: 'গজ কাপড়',
    labelEn: 'Yardage Fabrics',
    subBn: 'মানসম্মত আনস্টিচড কাপড়',
    subEn: 'Quality unstitched fabrics',
    seasonal: false,
    image: catFabricImg,
  },
] as const;

const LOOKBOOK_SHOWCASE = [
  {
    id: 'look-men',
    category: 'ছেলেদের পোশাক',
    kickerBn: 'মেন্স এডিট',
    kickerEn: "MEN'S EDIT",
    titleBn: 'ছেলেদের কালেকশন',
    titleEn: 'Tailored Everyday Wear',
    image: lookbookMens,
  },
  {
    id: 'look-women',
    category: 'মেয়েদের ওড়না',
    kickerBn: 'উইমেন্স এডিট',
    kickerEn: "WOMEN'S EDIT",
    titleBn: 'মেয়েদের ফ্যাশন ও ওড়না',
    titleEn: "Women's Fashionable Wear",
    image: lookbookWomens,
  },
  {
    id: 'look-winter-fabric',
    category: 'থান/গজ কাপড়',
    kickerBn: 'শীত ও ফ্যাব্রিক',
    kickerEn: 'WINTER & FABRICS',
    titleBn: 'শীতের পোশাক ও গজ কাপড়',
    titleEn: 'Knitwear & Yardage Cloth',
    image: lookbookWinterFabric,
  },
  {
    id: 'look-winter',
    category: 'শীতের পোশাক',
    kickerBn: 'উইন্টার কালেকশন',
    kickerEn: 'WINTER COLLECTION',
    titleBn: 'হুডি, জ্যাকেট ও ফ্লিস',
    titleEn: 'Hoodies, Jackets & Fleece',
    image: catWinterImg,
  },
  {
    id: 'look-women-winter',
    category: 'মেয়েদের শীতের গেঞ্জি',
    kickerBn: 'মেয়েদের শীতের পোশাক',
    kickerEn: "WOMEN'S WINTER",
    titleBn: 'শীতের গেঞ্জি ও নিটওয়্যার',
    titleEn: 'Warm Sweaters & Knits',
    image:
      'https://res.cloudinary.com/vgwrkect/image/upload/v1798192125/eqr2dz8paxnppfk2ue56.jpg',
  },
  {
    id: 'look-womens-wear',
    category: 'মেয়েদের পোশাক',
    kickerBn: 'উইমেন্স ওয়্যার',
    kickerEn: "WOMEN'S WEAR",
    titleBn: 'থ্রি-পিস ও কুর্তি কালেকশন',
    titleEn: 'Three-Piece & Kurtis',
    image: catThreePieceImg,
  },
  {
    id: 'look-readymade',
    category: 'রেডিমেড (থ্রি-পিস, ওড়না, বোরকা)',
    kickerBn: 'রেডিমেড',
    kickerEn: 'READYMADE',
    titleBn: 'থ্রি-পিস, ওড়না ও বোরকা',
    titleEn: 'Three-Piece, Orna & Borka',
    image: catReadymadeImg,
  },
  {
    id: 'look-kids',
    category: 'বাচ্চাদের পোশাক',
    kickerBn: 'কিডস এডিট',
    kickerEn: "KIDS' EDIT",
    titleBn: 'বাচ্চাদের উৎসব ও ক্যাজুয়াল পোশাক',
    titleEn: 'Festive & Everyday Cotton',
    image: catKidsImg,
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
      'The printed cotton yardage fabric quality was excellent—fast color and exact 44-inch width.',
    tagBn: 'যাচাইকৃত ক্রেতা · গজ কাপড়',
    tagEn: 'Verified Buyer · Yardage',
  },
  {
    id: 'rev-2',
    nameBn: 'রাকিবুল ইসলাম',
    nameEn: 'Rakibul Islam',
    locationBn: 'টঙ্গী, গাজীপুর',
    locationEn: 'Tongi, Gazipur',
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
  badgeText?: string;
  badgeTone?: 'coral' | 'dark';
  lang: Language;
  onOpenProduct: (selection: ClothingOrderSelection) => void;
}

function ProductCard({
  item,
  badgeText,
  badgeTone = 'coral',
  lang,
  onOpenProduct,
}: ProductCardProps) {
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

  const badgeClass =
    discountPercent > 0 || badgeTone === 'coral'
      ? 'bg-[#E05248] text-white'
      : 'bg-[#1C1E21] text-white';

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

  const localizedName = localizeProductName(item.name, lang, item);
  const localizedSpecNote = localizeSpecNote(item.specNote, lang, item);
  const specLine =
    localizedSpecNote ||
    (isFabric
      ? `${lang === 'bn' ? 'বহর' : 'Width'}: ${
          lang === 'bn' ? item.widthInfo || '৪৪ ইঞ্চি' : '44 in'
        }`
      : `${lang === 'bn' ? 'সাইজ' : 'Sizes'}: ${item.sizes.slice(0, 4).join(', ')}`);

  return (
    <article className="group flex flex-col bg-white">
      {/* Sharp #F3F4F6 studio square image container */}
      <button
        type="button"
        onClick={handleOpen}
        className="relative aspect-square w-full bg-[#F3F4F6] overflow-hidden text-left block rounded-none"
      >
        <CatalogImage
          src={item.imageUrl}
          alt={localizedName}
          fallbackTitle={localizedName}
          className="w-full h-full object-cover card-img-zoom"
        />
        {displayBadgeText && (
          <span
            className={`absolute top-2.5 left-2.5 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider rounded-none ${badgeClass}`}
          >
            {displayBadgeText}
          </span>
        )}
      </button>

      {/* Left-aligned Garderobe card metadata */}
      <div className="pt-3 flex flex-col flex-1 gap-1.5">
        <div className="flex-1 space-y-1">
          <div
            className="flex items-center gap-0.5 text-amber-400"
            aria-label="5 out of 5 stars"
          >
            {[0, 1, 2, 3, 4].map((s) => (
              <Star key={s} className="w-3 h-3 fill-current" />
            ))}
          </div>

          <button
            type="button"
            onClick={handleOpen}
            className="text-left w-full"
          >
            <h3 className="text-[13px] sm:text-[15px] font-bold text-[#1A1A1A] leading-snug line-clamp-2 group-hover:text-[#E05248] transition-colors">
              {localizedName}
            </h3>
          </button>

          <p className="text-[11px] sm:text-xs text-[#6B7280] truncate">
            {specLine}
          </p>

          {isAvailable &&
            (item.limitedStock || item.sellerSponsoredFreeDelivery) && (
              <p className="text-[10px] sm:text-[11px] font-semibold flex flex-wrap items-center gap-x-1.5">
                {item.limitedStock && (
                  <span className="text-[#B45309]">
                    {lang === 'bn' ? 'লিমিটেড স্টক' : 'Limited Stock'}
                  </span>
                )}
                {item.limitedStock && item.sellerSponsoredFreeDelivery && (
                  <span className="text-[#D1D5DB]" aria-hidden="true">
                    ·
                  </span>
                )}
                {item.sellerSponsoredFreeDelivery && (
                  <span className="text-[#059669]">
                    {lang === 'bn'
                      ? 'ফ্রি ডেলিভারি'
                      : 'Free Delivery'}
                  </span>
                )}
              </p>
            )}

          <p className="font-mono text-sm sm:text-[15px] font-semibold text-[#1A1A1A] tabular-nums pt-0.5 flex flex-wrap items-baseline gap-x-2">
            <span>
              {formatBdt(item.price)}
              {isFabric && (
                <span className="text-[11px] font-sans font-normal text-[#6B7280]">
                  {lang === 'bn' ? '/গজ' : '/yd'}
                </span>
              )}
            </span>
            {discountPercent > 0 && item.originalPrice && (
              <span className="text-xs font-normal text-[#6B7280] line-through tabular-nums">
                {formatBdt(item.originalPrice)}
              </span>
            )}
          </p>
        </div>

        <div className="pt-1.5">
          {isAvailable ? (
            <button
              type="button"
              onClick={handleOpen}
              className="btn-cta-lift inline-flex items-center justify-center min-h-[40px] sm:min-h-[38px] px-4 py-2 text-[11px] sm:text-xs font-bold tracking-wide rounded-[2px] bg-[#E05248] hover:bg-[#C9433A] text-white whitespace-nowrap"
            >
              {lang === 'bn' ? 'অর্ডার করুন' : 'Order Now'}
            </button>
          ) : (
            <button
              type="button"
              disabled
              className="inline-flex items-center justify-center min-h-[40px] sm:min-h-[38px] px-4 py-2 text-[11px] sm:text-xs font-medium rounded-[2px] border border-[#E5E7EB] bg-[#F3F4F6] text-[#6B7280] cursor-not-allowed whitespace-nowrap"
            >
              {lang === 'bn' ? 'স্টক শেষ' : 'Sold Out'}
            </button>
          )}
        </div>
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

  // Bottom editorial showcase carousel scroll state
  const showcaseRef = useRef<HTMLDivElement | null>(null);
  const [canScrollLeft, setCanScrollLeft] = useState(false);
  const [canScrollRight, setCanScrollRight] = useState(true);

  const updateShowcaseScrollState = useCallback(() => {
    const el = showcaseRef.current;
    if (!el) return;
    setCanScrollLeft(el.scrollLeft > 4);
    setCanScrollRight(el.scrollLeft + el.clientWidth < el.scrollWidth - 4);
  }, []);

  useEffect(() => {
    updateShowcaseScrollState();
    const handleResize = () => updateShowcaseScrollState();
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, [updateShowcaseScrollState]);

  const scrollShowcase = (direction: -1 | 1) => {
    const el = showcaseRef.current;
    if (!el) return;
    const distance = Math.max(260, Math.round(el.clientWidth * 0.8));
    el.scrollBy({left: direction * distance, behavior: 'smooth'});
  };

  // Homepage category & lookbook images remain strictly fixed so seller uploads never alter them
  const lookbookCards = LOOKBOOK_SHOWCASE;

  // Keep Men's Edit & Women's Edit static (no scroll); Yardage + remaining categories scroll horizontally
  const featuredEdits = useMemo(() => lookbookCards.slice(0, 2), [lookbookCards]);
  const yardageAndMoreCards = useMemo(() => lookbookCards.slice(2), [lookbookCards]);

  // Split curated catalog into strictly distinct New Arrivals & Best Sellers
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
        ? 'নতুন শীতের কালেকশন ও গজ কাপড়ে সেরা মান ও দ্রুত গাজীপুর ডেলিভারি।'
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
          `${offerSettings.minItems}টি বা তার বেশি পণ্য অর্ডার করলে ডেলিভারি চার্জ সম্পূর্ণ ফ্রি!`
      : `Order any ${offerSettings.minItems}+ items and enjoy FREE delivery across Gazipur.`;
  }, [offerSettings, lang]);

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
            <div className="absolute left-[3.5%] sm:left-[6%] lg:left-[8%] top-1/2 -translate-y-1/2 z-10 w-[34%] max-w-[260px]">
              <div className="animate-fade-up anim-delay-3 flex flex-col items-start text-left space-y-1.5 sm:space-y-2.5 lg:space-y-3">
                <div className="space-y-0.5 drop-shadow-[0_2px_10px_rgba(0,0,0,0.65)]">
                  <p className="font-display text-[13px] sm:text-2xl md:text-3xl lg:text-[42px] font-extrabold leading-[1.02] tracking-tight text-[#5BC7E8]">
                    {lang === 'bn' ? 'ছেলেদের' : "MEN'S"}
                  </p>
                  <p className="font-display text-[13px] sm:text-2xl md:text-3xl lg:text-[42px] font-extrabold leading-[1.02] tracking-tight text-white">
                    {lang === 'bn' ? 'ফ্যাশন' : 'FASHION'}
                  </p>
                </div>
                <p className="text-[9px] sm:text-xs lg:text-sm text-white/90 leading-snug drop-shadow-[0_1px_6px_rgba(0,0,0,0.75)] max-w-[195px]">
                  {lang === 'bn'
                    ? 'নতুন ও ফ্রেশ কালেকশন এখন Oriyelle.com স্টোরে'
                    : 'New & Fresh collection arrivals at Oriyelle.com'}
                </p>
                <button
                  type="button"
                  onClick={() => onSelectCategory('ছেলেদের পোশাক')}
                  className="btn-cta-lift inline-flex items-center justify-center min-h-[28px] sm:min-h-[40px] lg:min-h-[44px] px-2.5 sm:px-5 lg:px-6 py-1 sm:py-2.5 text-[9px] sm:text-xs font-bold uppercase tracking-[0.06em] sm:tracking-[0.08em] text-[#0B1620] bg-[#5BC7E8] hover:bg-[#43B7DB] rounded-[2px] shadow-md whitespace-nowrap shrink-0 mt-0.5"
                >
                  {lang === 'bn' ? 'এখনই দেখুন' : 'SHOP NOW'}
                </button>
              </div>
            </div>

            {/* Right Floating Overlay: WOMEN'S FASHION (Positioned in middle-right like original image) */}
            <div className="absolute right-[3.5%] sm:right-[6%] lg:right-[8%] top-1/2 -translate-y-1/2 z-10 w-[34%] max-w-[260px]">
              <div className="animate-fade-up anim-delay-3 flex flex-col items-end text-right sm:items-start sm:text-left space-y-1.5 sm:space-y-2.5 lg:space-y-3">
                <div className="space-y-0.5 drop-shadow-[0_2px_10px_rgba(0,0,0,0.65)]">
                  <p className="font-display text-[13px] sm:text-2xl md:text-3xl lg:text-[42px] font-extrabold leading-[1.02] tracking-tight text-[#F05E91]">
                    {lang === 'bn' ? 'মেয়েদের' : "WOMEN'S"}
                  </p>
                  <p className="font-display text-[13px] sm:text-2xl md:text-3xl lg:text-[42px] font-extrabold leading-[1.02] tracking-tight text-white">
                    {lang === 'bn' ? 'ফ্যাশন' : 'FASHION'}
                  </p>
                </div>
                <p className="text-[9px] sm:text-xs lg:text-sm text-white/90 leading-snug drop-shadow-[0_1px_6px_rgba(0,0,0,0.75)] max-w-[195px]">
                  {lang === 'bn'
                    ? 'নতুন ও ফ্রেশ কালেকশন এখন Oriyelle.com স্টোরে'
                    : 'New & Fresh collection arrivals at Oriyelle.com'}
                </p>
                <button
                  type="button"
                  onClick={() => onSelectCategory('মেয়েদের ওড়না')}
                  className="btn-cta-lift inline-flex items-center justify-center min-h-[28px] sm:min-h-[40px] lg:min-h-[44px] px-2.5 sm:px-5 lg:px-6 py-1 sm:py-2.5 text-[9px] sm:text-xs font-bold uppercase tracking-[0.06em] sm:tracking-[0.08em] text-white bg-[#F05E91] hover:bg-[#DF487D] rounded-[2px] shadow-md whitespace-nowrap shrink-0 mt-0.5"
                >
                  {lang === 'bn' ? 'এখনই দেখুন' : 'SHOP NOW'}
                </button>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 2. Dark Trust & Value Proposition Strip (#1C1E21, 4-col desktop / 2x2 mobile) */}
      <section className="w-full bg-[#1C1E21] text-white py-10 sm:py-12">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-x-4 gap-y-8 sm:gap-8 text-center">
            {trustStripItems.map((item, idx) => {
              const Icon = item.icon;
              return (
                <ScrollReveal key={item.titleEn} delayMs={idx * 70}>
                  <div className="flex flex-col items-center space-y-2.5 px-1">
                    <Icon
                      className="w-7 h-7 sm:w-8 sm:h-8 text-white"
                      strokeWidth={1.5}
                    />
                    <h2 className="text-[13px] sm:text-sm font-bold text-white leading-snug">
                      {lang === 'bn' ? item.titleBn : item.titleEn}
                    </h2>
                    <p className="text-[11px] sm:text-xs text-[#9CA3AF] leading-relaxed max-w-[210px]">
                      {lang === 'bn' ? item.subBn : item.subEn}
                    </p>
                  </div>
                </ScrollReveal>
              );
            })}
          </div>
        </div>
      </section>

      {/* 3. Shop by Category ("ক্যাটাগরি অনুযায়ী কিনুন") */}
      <section
        id="categories"
        className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 sm:py-16 scroll-mt-20"
      >
        <ScrollReveal>
          <div className="flex items-end justify-between gap-4 mb-7 sm:mb-9">
            <div className="space-y-1">
              <p className="text-[11px] sm:text-xs font-medium tracking-wide text-[#6B7280]">
                {lang === 'bn'
                  ? 'আমাদের কালেকশন দেখে নিন'
                  : 'Explore curated collections'}
              </p>
              <h2 className="font-display text-xl sm:text-3xl font-extrabold text-[#1A1A1A] tracking-tight">
                {lang === 'bn' ? 'ক্যাটাগরি অনুযায়ী কিনুন' : 'Shop by Category'}
              </h2>
            </div>
            <button
              type="button"
              onClick={onViewAll}
              className="btn-cta-lift min-h-[40px] px-4 sm:px-5 py-2 text-[11px] sm:text-xs font-bold uppercase tracking-[0.06em] text-[#1A1A1A] bg-white border border-[#1C1E21] hover:bg-[#1C1E21] hover:text-white rounded-[2px] whitespace-nowrap shrink-0"
            >
              {lang === 'bn' ? 'সব দেখুন' : 'View All'}
            </button>
          </div>
        </ScrollReveal>

        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5 sm:gap-6">
          {CATEGORY_CARDS.map((cat, idx) => (
            <ScrollReveal key={cat.id} delayMs={(idx % 4) * 75} className="flex flex-col">
              <article className="group flex flex-col flex-1 bg-white">
                <button
                  type="button"
                  onClick={() => onSelectCategory(cat.value)}
                  className="relative aspect-square w-full overflow-hidden bg-[#F3F4F6] text-left block rounded-none"
                >
                  <CatalogImage
                    src={cat.image}
                    alt={lang === 'bn' ? cat.labelBn : cat.labelEn}
                    fallbackTitle={lang === 'bn' ? cat.labelBn : cat.labelEn}
                    className="w-full h-full object-cover card-img-zoom"
                  />
                  {cat.seasonal && (
                    <span className="absolute top-2.5 left-2.5 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider bg-[#E05248] text-white rounded-none">
                      {lang === 'bn' ? 'নতুন' : 'NEW'}
                    </span>
                  )}
                </button>
                <div className="pt-3 flex flex-col flex-1 gap-1.5">
                  <div className="flex-1 space-y-0.5">
                    <div
                      className="flex items-center gap-0.5 text-amber-400"
                      aria-hidden="true"
                    >
                      {[0, 1, 2, 3, 4].map((s) => (
                        <Star key={s} className="w-3 h-3 fill-current" />
                      ))}
                    </div>
                    <button
                      type="button"
                      onClick={() => onSelectCategory(cat.value)}
                      className="text-left w-full"
                    >
                      <h3 className="text-[13px] sm:text-[15px] font-bold text-[#1A1A1A] group-hover:text-[#E05248] transition-colors">
                        {lang === 'bn' ? cat.labelBn : cat.labelEn}
                      </h3>
                    </button>
                    <p className="text-[11px] sm:text-xs text-[#6B7280] line-clamp-1">
                      {lang === 'bn' ? cat.subBn : cat.subEn}
                    </p>
                  </div>
                  <div className="pt-1.5">
                    <button
                      type="button"
                      onClick={() => onSelectCategory(cat.value)}
                      className="btn-cta-lift inline-flex items-center justify-center min-h-[38px] px-3.5 py-2 text-[11px] sm:text-xs font-bold tracking-wide text-white bg-[#E05248] hover:bg-[#C9433A] rounded-[2px] whitespace-nowrap"
                    >
                      {lang === 'bn' ? 'বিস্তারিত দেখুন' : 'Explore'}
                    </button>
                  </div>
                </div>
              </article>
            </ScrollReveal>
          ))}
        </div>
      </section>

      {/* Error State (non-blocking if Firestore offline) */}
      {error && (
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 mb-8">
          <div className="bg-red-50 border border-red-200 rounded-[2px] p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <p className="text-sm text-red-800">{error}</p>
            <button
              type="button"
              onClick={() => void onRetry()}
              className="px-4 py-2 min-h-[40px] text-xs font-bold uppercase tracking-wider text-white bg-[#1C1E21] hover:bg-[#E05248] rounded-[2px] self-start sm:self-center whitespace-nowrap"
            >
              {lang === 'bn' ? 'আবার চেষ্টা করুন' : 'Retry'}
            </button>
          </div>
        </div>
      )}

      {/* 4. New Arrivals ("নতুন কালেকশন") */}
      <section
        id="new-arrivals"
        className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 sm:py-14 border-t border-[#E5E7EB] scroll-mt-20"
      >
        <ScrollReveal>
          <div className="flex items-end justify-between gap-4 mb-7 sm:mb-9">
            <div className="space-y-1">
              <p className="text-[11px] sm:text-xs font-medium tracking-wide text-[#6B7280]">
                {lang === 'bn'
                  ? 'সর্বশেষ যুক্ত হওয়া পণ্যগুলো'
                  : 'Check out latest products'}
              </p>
              <h2 className="font-display text-xl sm:text-3xl font-extrabold text-[#1A1A1A] tracking-tight">
                {lang === 'bn' ? 'নতুন কালেকশন' : 'New Arrivals'}
              </h2>
            </div>
            <button
              type="button"
              onClick={onViewAll}
              className="btn-cta-lift min-h-[40px] px-4 sm:px-5 py-2 text-[11px] sm:text-xs font-bold uppercase tracking-[0.06em] text-[#1A1A1A] bg-white border border-[#1C1E21] hover:bg-[#1C1E21] hover:text-white rounded-[2px] whitespace-nowrap shrink-0"
            >
              {lang === 'bn' ? 'সব দেখুন' : 'View All'}
            </button>
          </div>
        </ScrollReveal>

        {loading && clothing.length === 0 ? (
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5 sm:gap-6">
            {[0, 1, 2, 3].map((idx) => (
              <div key={idx} className="bg-white animate-pulse space-y-3">
                <div className="aspect-square bg-[#F3F4F6]" />
                <div className="h-3 bg-gray-200 w-1/3" />
                <div className="h-4 bg-gray-200 w-3/4" />
                <div className="h-9 bg-gray-200 w-24" />
              </div>
            ))}
          </div>
        ) : (
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-x-3.5 gap-y-8 sm:gap-6">
            {newArrivals.map((item, idx) => (
              <ScrollReveal key={item.id} delayMs={(idx % 4) * 75} className="flex flex-col">
                <ProductCard
                  item={item}
                  badgeText={lang === 'bn' ? 'নতুন' : 'NEW'}
                  badgeTone="coral"
                  lang={lang}
                  onOpenProduct={onOpenProduct}
                />
              </ScrollReveal>
            ))}
          </div>
        )}
      </section>

      {/* 5. Mid-Page Winter Offer Callout (#F3F4F6 bordered editorial band) */}
      <ScrollReveal>
        <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-4 sm:py-6">
          <div className="bg-[#F3F4F6] border border-[#E5E7EB] px-5 sm:px-10 py-8 sm:py-10 flex flex-col md:flex-row md:items-center justify-between gap-5">
            <div className="space-y-1.5 max-w-xl">
              <p className="text-[11px] font-bold uppercase tracking-[0.1em] text-[#E05248]">
                {lang === 'bn' ? 'শীতের বিশেষ অফার' : 'Seasonal Offer'}
              </p>
              <h2 className="font-display text-lg sm:text-2xl font-extrabold text-[#1A1A1A] leading-snug text-balance">
                {lang === 'bn'
                  ? 'যেকোনো ২টি পণ্য অর্ডার করলেই ডেলিভারি চার্জ সম্পূর্ণ ফ্রি!'
                  : 'Order any 2 items and get Free Delivery!'}
              </h2>
              <p className="text-xs sm:text-sm text-[#6B7280]">{offerSubtitle}</p>
            </div>

            <button
              type="button"
              onClick={() => scrollToSection('best-sellers')}
              className="btn-cta-lift inline-flex items-center justify-center min-h-[44px] px-6 py-3 text-xs font-bold uppercase tracking-[0.06em] text-white bg-[#1C1E21] hover:bg-[#E05248] rounded-[2px] whitespace-nowrap shrink-0 self-start md:self-center"
            >
              {lang === 'bn' ? 'পণ্য দেখুন' : 'Shop Offer Items'}
            </button>
          </div>
        </section>
      </ScrollReveal>

      {/* 6. Best Sellers ("জনপ্রিয় পণ্য") */}
      <section
        id="best-sellers"
        className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 sm:py-16 scroll-mt-20"
      >
        <ScrollReveal>
          <div className="flex items-end justify-between gap-4 mb-7 sm:mb-9">
            <div className="space-y-1">
              <p className="text-[11px] sm:text-xs font-medium tracking-wide text-[#6B7280]">
                {lang === 'bn' ? 'সবচেয়ে পছন্দের পণ্যসমূহ' : 'Customer favorites'}
              </p>
              <h2 className="font-display text-xl sm:text-3xl font-extrabold text-[#1A1A1A] tracking-tight">
                {lang === 'bn' ? 'জনপ্রিয় পণ্য' : 'Popular Products'}
              </h2>
            </div>
            <button
              type="button"
              onClick={onViewAll}
              className="btn-cta-lift min-h-[40px] px-4 sm:px-5 py-2 text-[11px] sm:text-xs font-bold uppercase tracking-[0.06em] text-[#1A1A1A] bg-white border border-[#1C1E21] hover:bg-[#1C1E21] hover:text-white rounded-[2px] whitespace-nowrap shrink-0"
            >
              {lang === 'bn' ? 'সব দেখুন' : 'View All'}
            </button>
          </div>
        </ScrollReveal>

        {!loading && bestSellers.length > 0 && (
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-x-3.5 gap-y-8 sm:gap-6">
            {bestSellers.map((item, idx) => {
              const isLimited = item.collectionTag === 'limited';
              return (
                <ScrollReveal key={item.id} delayMs={(idx % 4) * 75} className="flex flex-col">
                  <ProductCard
                    item={item}
                    badgeText={
                      isLimited
                        ? lang === 'bn'
                          ? 'সীমিত'
                          : 'SALE!'
                        : lang === 'bn'
                          ? 'জনপ্রিয়'
                          : 'HOT'
                    }
                    badgeTone={isLimited ? 'coral' : 'dark'}
                    lang={lang}
                    onOpenProduct={onOpenProduct}
                  />
                </ScrollReveal>
              );
            })}
          </div>
        )}
      </section>

      {/* 7. Customer Trust Reviews */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 sm:py-14 border-t border-[#E5E7EB]">
        <ScrollReveal>
          <div className="max-w-xl space-y-1 mb-7 sm:mb-9">
            <p className="text-[11px] sm:text-xs font-medium tracking-wide text-[#6B7280]">
              {lang === 'bn' ? 'ক্রেতাদের অভিজ্ঞতা' : 'Verified reviews'}
            </p>
            <h2 className="font-display text-xl sm:text-3xl font-extrabold text-[#1A1A1A] tracking-tight">
              {lang === 'bn'
                ? 'কেন গ্রাহকরা Oriyelle.com-এ আস্থা রাখেন'
                : 'Trusted by Oriyelle.com Shoppers'}
            </h2>
          </div>
        </ScrollReveal>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 sm:gap-6">
          {CUSTOMER_REVIEWS.map((review, idx) => (
            <ScrollReveal key={review.id} delayMs={idx * 90} className="flex">
              <article className="bg-white border border-[#E5E7EB] rounded-[2px] p-5 sm:p-6 flex flex-col justify-between gap-4 w-full">
                <div className="space-y-3">
                  <div
                    className="flex items-center gap-0.5 text-amber-400"
                    aria-label="5 out of 5 stars"
                  >
                    {[0, 1, 2, 3, 4].map((s) => (
                      <Star key={s} className="w-3.5 h-3.5 fill-current" />
                    ))}
                  </div>
                  <p className="text-sm text-[#1A1A1A] leading-relaxed">
                    “{lang === 'bn' ? review.quoteBn : review.quoteEn}”
                  </p>
                </div>

                <div className="pt-3.5 border-t border-[#E5E7EB] space-y-0.5">
                  <p className="text-sm font-bold text-[#1A1A1A]">
                    {lang === 'bn' ? review.nameBn : review.nameEn}
                  </p>
                  <p className="text-xs text-[#6B7280]">
                    {lang === 'bn' ? review.locationBn : review.locationEn} ·{' '}
                    <span className="text-[#E05248] font-medium">
                      {lang === 'bn' ? review.tagBn : review.tagEn}
                    </span>
                  </p>
                </div>
              </article>
            </ScrollReveal>
          ))}
        </div>
      </section>

      {/* 8. Bottom Dark Editorial Visual Showcase (#1C1E21): Static Men's & Women's + Scrollable Yardage Row */}
      <section className="w-full bg-[#1C1E21] py-12 sm:py-16 mt-4">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-8 sm:space-y-10">
          {/* Static Featured Edits: Men's on top, Women's below on mobile; 2-column side-by-side on desktop (NO horizontal scroll) */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 sm:gap-6">
            {featuredEdits.map((card, idx) => (
              <ScrollReveal key={card.id} delayMs={idx * 110}>
                <button
                  type="button"
                  onClick={() => onSelectCategory(card.category)}
                  className="group relative w-full aspect-[3/4] overflow-hidden bg-[#272A2E] text-left block rounded-none"
                >
                  <CatalogImage
                    src={card.image}
                    alt={lang === 'bn' ? card.titleBn : card.titleEn}
                    fallbackTitle={lang === 'bn' ? card.titleBn : card.titleEn}
                    className="w-full h-full object-cover object-center card-img-zoom"
                  />
                  <div
                    aria-hidden="true"
                    className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/20 to-transparent"
                  />
                  <div className="absolute bottom-0 inset-x-0 p-5 sm:p-6 text-white space-y-1">
                    <p className="text-[10px] sm:text-[11px] font-bold uppercase tracking-[0.12em] text-[#E05248]">
                      {lang === 'bn' ? card.kickerBn : card.kickerEn}
                    </p>
                    <p className="font-display text-lg sm:text-xl font-bold leading-snug">
                      {lang === 'bn' ? card.titleBn : card.titleEn}
                    </p>
                  </div>
                </button>
              </ScrollReveal>
            ))}
          </div>

          {/* Horizontally Scrollable Row: Starts with Yardage Cloth + All Remaining Categories */}
          <ScrollReveal>
            <div className="pt-8 border-t border-white/10 space-y-5">
              <div className="flex items-end justify-between gap-4">
                <div className="space-y-1">
                  <p className="text-[11px] sm:text-xs font-medium tracking-wide text-[#9CA3AF]">
                    {lang === 'bn'
                      ? `ডানে স্ক্রল করে আরও ${yardageAndMoreCards.length}টি ক্যাটাগরি দেখুন`
                      : `Scroll right to explore ${yardageAndMoreCards.length} categories`}
                  </p>
                  <h2 className="font-display text-xl sm:text-2xl font-extrabold text-white tracking-tight">
                    {lang === 'bn'
                      ? 'গজ কাপড় ও আরও ক্যাটাগরি'
                      : 'Yardage & More Categories'}
                  </h2>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => scrollShowcase(-1)}
                    disabled={!canScrollLeft}
                    aria-label={lang === 'bn' ? 'আগের ক্যাটাগরি' : 'Previous categories'}
                    className="min-w-[44px] min-h-[44px] rounded-[2px] border border-white/25 text-white hover:bg-white hover:text-[#1C1E21] hover:border-white inline-flex items-center justify-center transition-colors disabled:opacity-35 disabled:cursor-not-allowed disabled:hover:bg-transparent disabled:hover:text-white disabled:hover:border-white/25"
                  >
                    <ChevronLeft className="w-5 h-5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => scrollShowcase(1)}
                    disabled={!canScrollRight}
                    aria-label={lang === 'bn' ? 'আরও ক্যাটাগরি দেখুন' : 'Next categories'}
                    className="min-w-[44px] min-h-[44px] rounded-[2px] border border-white/25 text-white hover:bg-white hover:text-[#1C1E21] hover:border-white inline-flex items-center justify-center transition-colors disabled:opacity-35 disabled:cursor-not-allowed disabled:hover:bg-transparent disabled:hover:text-white disabled:hover:border-white/25"
                  >
                    <ChevronRight className="w-5 h-5" />
                  </button>
                </div>
              </div>

              <div
                ref={showcaseRef}
                onScroll={updateShowcaseScrollState}
                className="flex gap-4 sm:gap-6 overflow-x-auto snap-x snap-mandatory scroll-smooth pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
              >
                {yardageAndMoreCards.map((card) => (
                  <button
                    key={card.id}
                    type="button"
                    onClick={() => onSelectCategory(card.category)}
                    className="group relative shrink-0 snap-start w-[76%] sm:w-[45%] lg:w-[calc((100%-3rem)/3)] aspect-[3/4] overflow-hidden bg-[#272A2E] text-left block rounded-none"
                  >
                    <CatalogImage
                      src={card.image}
                      alt={lang === 'bn' ? card.titleBn : card.titleEn}
                      fallbackTitle={lang === 'bn' ? card.titleBn : card.titleEn}
                      className="w-full h-full object-cover object-center card-img-zoom"
                    />
                    <div
                      aria-hidden="true"
                      className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/20 to-transparent"
                    />
                    <div className="absolute bottom-0 inset-x-0 p-5 sm:p-6 text-white space-y-1">
                      <p className="text-[10px] sm:text-[11px] font-bold uppercase tracking-[0.12em] text-[#E05248]">
                        {lang === 'bn' ? card.kickerBn : card.kickerEn}
                      </p>
                      <p className="font-display text-lg sm:text-xl font-bold leading-snug">
                        {lang === 'bn' ? card.titleBn : card.titleEn}
                      </p>
                    </div>
                  </button>
                ))}
              </div>
            </div>
          </ScrollReveal>
        </div>
      </section>

      {/* 9. Homepage Visitor Feedback Section ("মতামত সেকশন") */}
      <HomepageFeedbackSection lang={lang} />
    </div>
  );
}
