import {useEffect, useMemo, useState} from 'react';
import {
  ArrowLeft,
  MapPin,
  MessageCircle,
  Minus,
  Phone,
  Play,
  Plus,
  ShoppingBag,
  ShoppingCart,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import {
  ORDER_PHONE,
  YARD_OPTIONS,
  type ClothingItem,
  type ClothingOrderSelection,
} from '../types';
import {
  TAILOR_DIRECTORY,
  TAILOR_DISCLAIMER_BN,
} from '../config/storeConfig';
import {TRANSLATIONS, type Language} from '../i18n/translations';
import {
  localizeCategory,
  localizeColor,
  localizeFabricMeta,
  localizeKidsAge,
  localizeProductDescription,
  localizeProductName,
  localizeShopName,
  localizeSize,
  localizeTailor,
  localizeTailorDisclaimer,
} from '../i18n/catalogText';
import {
  formatBdt,
  formatDiscountLabel,
  getDiscountPercent,
} from '../utils/imageUtils';
import {useCart} from '../context/CartContext';
import {CatalogImage} from './CatalogImage';
import {toOptimizedCloudinaryVideoUrl} from '../utils/videoCompressor';

function formatVideoDuration(sec?: number): string {
  const safe = Math.max(0, Math.round(sec || 0));
  if (!safe) return '0:30';
  const m = Math.floor(safe / 60);
  const s = safe % 60;
  return `${m}:${String(s).padStart(2, '0')}`;
}

interface ProductDetailPageProps {
  item: ClothingItem;
  initialSelection?: Partial<ClothingOrderSelection> | null;
  lang: Language;
  onBack: () => void;
  onBuyNow: (selection: ClothingOrderSelection) => void;
}

export function ProductDetailPage({
  item,
  initialSelection,
  lang,
  onBack,
  onBuyNow,
}: ProductDetailPageProps) {
  const t = TRANSLATIONS[lang].clothingCatalog;
  const {addToCart} = useCart();
  const isAvailable = item.availability === 'Available';
  const isFabric = item.category === 'থান/গজ কাপড়';
  const isKids = item.category === 'বাচ্চাদের পোশাক';

  const [selectedYards, setSelectedYards] = useState<number>(
    initialSelection?.selectedYards ?? 2.5,
  );
  const [selectedSize, setSelectedSize] = useState<string>(
    initialSelection?.selectedSize ?? item.sizes[0] ?? 'M',
  );
  const [selectedColor, setSelectedColor] = useState<string>(
    initialSelection?.selectedColor ?? item.colors[0] ?? 'স্ট্যান্ডার্ড',
  );
  const [quantity, setQuantity] = useState<number>(
    initialSelection?.quantity ?? 1,
  );
  const [previewOpen, setPreviewOpen] = useState(false);
  const [isZoomed, setIsZoomed] = useState(false);
  const galleryImages = useMemo(() => {
    const list = Array.isArray(item.images)
      ? item.images.filter((u): u is string => Boolean(u && u.trim())).slice(0, 3)
      : [];
    if (list.length > 0) return list;
    return item.imageUrl ? [item.imageUrl] : [];
  }, [item.images, item.imageUrl]);
  const [activeImageIndex, setActiveImageIndex] = useState(0);
  const [showVideoPanel, setShowVideoPanel] = useState(false);
  const [videoPlayRequested, setVideoPlayRequested] = useState(false);
  const hasVideo = Boolean(item.videoUrl && item.videoUrl.trim());
  const activeImageUrl = galleryImages[activeImageIndex] || item.imageUrl || '';
  const videoPosterUrl = galleryImages[0] || item.imageUrl || '';

  useEffect(() => {
    setSelectedYards(initialSelection?.selectedYards ?? 2.5);
    setSelectedSize(initialSelection?.selectedSize ?? item.sizes[0] ?? 'M');
    setSelectedColor(
      initialSelection?.selectedColor ?? item.colors[0] ?? 'স্ট্যান্ডার্ড',
    );
    setQuantity(initialSelection?.quantity ?? 1);
    setActiveImageIndex(0);
    setShowVideoPanel(false);
    setVideoPlayRequested(false);
    setPreviewOpen(false);
    setIsZoomed(false);
  }, [item.id, initialSelection, item.sizes, item.colors]);

  useEffect(() => {
    if (!previewOpen) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setPreviewOpen(false);
        setIsZoomed(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [previewOpen]);

  const selectedYardOption =
    YARD_OPTIONS.find((y) => y.yards === selectedYards) ?? YARD_OPTIONS[2];

  const unitPrice = useMemo(() => {
    if (isFabric) {
      return Math.round(item.price * selectedYards);
    }
    return item.price;
  }, [isFabric, item.price, selectedYards]);

  const subtotalAmount = unitPrice * quantity;
  const discountPercent = isFabric
    ? 0
    : getDiscountPercent(item.price, item.originalPrice);

  // WhatsApp pre-filled message (generated silently without showing a preview box)
  const whatsappMessage = useMemo(() => {
    const choiceText = isFabric
      ? selectedYardOption.labelBn
      : isKids
        ? `${item.ageRange || selectedSize} (${selectedSize})`
        : `${selectedSize} · ${selectedColor}`;
    const qtySuffix = quantity > 1 ? ` × ${quantity}` : '';
    return `অর্ডার (Oriyelle.com): ${item.name}${qtySuffix} | মাপ/গজ: ${choiceText} | পণ্যের দাম: ৳${subtotalAmount} + ডেলিভারি | পেমেন্ট: ১০০% ক্যাশ অন ডেলিভারি (COD)`;
  }, [
    isFabric,
    isKids,
    selectedYardOption.labelBn,
    item.ageRange,
    item.name,
    selectedSize,
    selectedColor,
    quantity,
    subtotalAmount,
  ]);

  const cleanPhone = ORDER_PHONE.replace(/[^0-9]/g, '');
  const whatsappPhone = cleanPhone.startsWith('880')
    ? cleanPhone
    : cleanPhone.startsWith('0')
      ? `88${cleanPhone}`
      : `880${cleanPhone}`;
  const whatsappUrl = `https://wa.me/${whatsappPhone}?text=${encodeURIComponent(
    whatsappMessage,
  )}`;

  const handleBuyNowClick = () => {
    if (!isAvailable) return;
    onBuyNow({
      item,
      selectedYards: isFabric ? selectedYards : undefined,
      selectedYardLabel: isFabric ? selectedYardOption.labelBn : undefined,
      selectedSize: isFabric ? selectedYardOption.shortBn : selectedSize,
      selectedColor,
      selectedAgeRange: isKids ? item.ageRange || selectedSize : undefined,
      quantity,
      calculatedSubtotal: subtotalAmount,
    });
  };

  const handleAddToCartClick = () => {
    if (!isAvailable) return;
    addToCart({
      item,
      quantity,
      selectedSize: isFabric ? selectedYardOption.shortBn : selectedSize,
      selectedColor,
      selectedYards: isFabric ? selectedYards : undefined,
      unitPriceOverride: unitPrice,
    });
  };

  return (
    <div className="space-y-5 sm:space-y-8">
      {/* Back to Catalog Breadcrumb */}
      <div>
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-2 text-xs sm:text-sm font-medium text-[#6B7280] hover:text-[#1A1A1A] transition-colors py-1"
        >
          <ArrowLeft className="w-4 h-4" />
          {lang === 'bn' ? 'সব পোশাক ও কাপড়ে ফিরে যান' : 'Back to Clothing Catalog'}
        </button>
      </div>

      {/* Main 2-Column Product Detail Layout */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 sm:gap-8 items-start">
        {/* Left Column: High-Resolution Product Photo + Specs */}
        <div className="lg:col-span-6 space-y-4 sm:space-y-5">
          {showVideoPanel && hasVideo ? (
            <div className="relative w-full aspect-[4/3] bg-[#1C1E21] border border-[#E5E7EB] rounded-none overflow-hidden">
              {videoPlayRequested ? (
                <video
                  src={toOptimizedCloudinaryVideoUrl(item.videoUrl!)}
                  poster={videoPosterUrl}
                  controls
                  autoPlay
                  playsInline
                  preload="none"
                  className="w-full h-full object-contain bg-black"
                />
              ) : (
                <button
                  type="button"
                  onClick={() => setVideoPlayRequested(true)}
                  aria-label={
                    lang === 'bn' ? 'পণ্যের ভিডিও চালান' : 'Play product video'
                  }
                  className="group relative w-full h-full flex items-center justify-center bg-[#1C1E21]"
                >
                  {videoPosterUrl && (
                    <CatalogImage
                      src={videoPosterUrl}
                      alt={localizeProductName(item.name, lang, item)}
                      category="clothing"
                      fallbackTitle={localizeProductName(item.name, lang, item)}
                      className="w-full h-full object-cover opacity-80 group-hover:opacity-90 transition-opacity"
                    />
                  )}
                  <div className="absolute inset-0 bg-black/35 flex flex-col items-center justify-center gap-2 text-white">
                    <span className="w-14 h-14 rounded-full bg-white/95 text-[#1C1E21] flex items-center justify-center shadow-lg group-hover:scale-105 transition-transform">
                      <Play className="w-6 h-6 fill-[#1C1E21] ml-0.5" />
                    </span>
                    <span className="text-xs font-bold tracking-wide px-2.5 py-1 bg-black/65 rounded-[2px]">
                      {lang === 'bn'
                        ? `ভিডিও দেখুন (${formatVideoDuration(item.videoDurationSec)})`
                        : `Tap to play video (${formatVideoDuration(item.videoDurationSec)})`}
                    </span>
                  </div>
                </button>
              )}
            </div>
          ) : (
            <button
              type="button"
              onClick={() => {
                if (!activeImageUrl) return;
                setIsZoomed(false);
                setPreviewOpen(true);
              }}
              aria-label={
                lang === 'bn'
                  ? `${localizeProductName(item.name, lang, item)} বড় করে দেখুন`
                  : `Preview ${localizeProductName(item.name, lang, item)}`
              }
              className={`group relative block w-full aspect-[4/3] bg-[#F3F4F6] border border-[#E5E7EB] rounded-none overflow-hidden text-left ${
                activeImageUrl ? 'cursor-zoom-in' : 'cursor-default'
              }`}
            >
              <CatalogImage
                src={activeImageUrl}
                alt={localizeProductName(item.name, lang, item)}
                category="clothing"
                fallbackTitle={localizeProductName(item.name, lang, item)}
                className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
              />
              {activeImageUrl && (
                <span className="absolute bottom-3 right-3 inline-flex items-center gap-1.5 px-2.5 py-1.5 bg-[#1C1E21]/85 text-white text-[11px] font-semibold tracking-wide rounded-[2px] backdrop-blur-xs">
                  <ZoomIn className="w-3.5 h-3.5 shrink-0" />
                  {lang === 'bn' ? 'বড় করে দেখুন' : 'Preview'}
                </span>
              )}
            </button>
          )}

          {(galleryImages.length > 1 || hasVideo) && (
            <div className="grid grid-cols-4 gap-2.5">
              {galleryImages.map((imgUrl, idx) => (
                <button
                  key={`${imgUrl}-${idx}`}
                  type="button"
                  onClick={() => {
                    setActiveImageIndex(idx);
                    setShowVideoPanel(false);
                    setVideoPlayRequested(false);
                  }}
                  aria-label={`View photo ${idx + 1}`}
                  className={`relative aspect-square bg-[#F3F4F6] overflow-hidden border-2 transition-colors ${
                    !showVideoPanel && activeImageIndex === idx
                      ? 'border-[#1C1E21]'
                      : 'border-[#E5E7EB] hover:border-[#6B7280]'
                  }`}
                >
                  <CatalogImage
                    src={imgUrl}
                    alt={`${localizeProductName(item.name, lang, item)} ${idx + 1}`}
                    category="clothing"
                    fallbackTitle={localizeProductName(item.name, lang, item)}
                    className="w-full h-full object-cover"
                  />
                </button>
              ))}
              {hasVideo && (
                <button
                  type="button"
                  onClick={() => {
                    setShowVideoPanel(true);
                    setVideoPlayRequested(false);
                  }}
                  aria-label={lang === 'bn' ? 'ভিডিও দেখুন' : 'View video'}
                  className={`relative aspect-square bg-[#1C1E21] overflow-hidden border-2 transition-colors ${
                    showVideoPanel
                      ? 'border-[#E05248]'
                      : 'border-[#E5E7EB] hover:border-[#1C1E21]'
                  }`}
                >
                  {videoPosterUrl && (
                    <CatalogImage
                      src={videoPosterUrl}
                      alt={lang === 'bn' ? 'ভিডিও প্রিভিউ' : 'Video preview'}
                      category="clothing"
                      fallbackTitle="Video"
                      className="w-full h-full object-cover opacity-70"
                    />
                  )}
                  <span className="absolute inset-0 bg-black/30 flex flex-col items-center justify-center gap-0.5 text-white">
                    <Play className="w-5 h-5 fill-white" />
                    <span className="text-[10px] font-mono font-bold tabular-nums">
                      {formatVideoDuration(item.videoDurationSec)}
                    </span>
                  </span>
                </button>
              )}
            </div>
          )}

          {isFabric && (
            <div className="bg-[#F3F4F6] border border-[#E5E7EB] rounded-[2px] p-4 sm:p-5 space-y-2 text-xs sm:text-sm text-[#6B7280]">
              <h2 className="text-sm font-bold text-[#1A1A1A]">
                {lang === 'bn' ? 'কাপড়ের বিবরণ ও নোট' : 'Fabric Details & Notes'}
              </h2>
              <p>
                <span className="font-semibold text-[#1A1A1A]">
                  {t.widthLabel}:
                </span>{' '}
                {localizeFabricMeta(item.widthInfo, 'width', lang)}
              </p>
              <p>
                <span className="font-semibold text-[#1A1A1A]">
                  {t.fabricTypeLabel}:
                </span>{' '}
                {localizeFabricMeta(item.fabricType, 'fabric', lang)}
              </p>
              <p>
                <span className="font-semibold text-[#1A1A1A]">
                  {t.shrinkageNoteLabel}:
                </span>{' '}
                {localizeFabricMeta(item.shrinkageNote, 'shrinkage', lang)}
              </p>
            </div>
          )}

          {isKids && (
            <div className="bg-[#F3F4F6] border border-[#E5E7EB] rounded-[2px] p-4 space-y-1 text-xs sm:text-sm">
              <p className="text-[#1A1A1A]">
                <span className="font-semibold">{t.ageRangeLabel}:</span>{' '}
                <span className="font-bold text-[#E05248]">
                  {item.ageRange
                    ? localizeKidsAge(item.ageRange, lang)
                    : item.sizes.map((s) => localizeSize(s, lang)).join(', ')}
                </span>
              </p>
              <p className="text-[#6B7280]">{t.kidsSizeNote}</p>
            </div>
          )}
        </div>

        {/* Right Column: Contiguous Purchase Module */}
        <div className="lg:col-span-6 bg-white border border-[#E5E7EB] rounded-[2px] p-5 sm:p-8 space-y-5 sm:space-y-6 lg:sticky lg:top-24">
          <div className="space-y-2">
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <span className="text-[#6B7280] uppercase tracking-wider font-semibold">
                {localizeCategory(item.category, lang)}
              </span>
              <span aria-hidden="true" className="text-[#6B7280]">/</span>
              <span className="font-semibold text-[#E05248]">
                {lang === 'bn' ? 'সেলার শপ:' : 'Seller Shop:'}{' '}
                {localizeShopName(item.shopName || item.sellerName, lang)}
              </span>
            </div>
            <h1 className="font-display text-xl sm:text-3xl font-extrabold text-[#1A1A1A] leading-snug tracking-tight">
              {localizeProductName(item.name, lang, item)}
            </h1>
            <p className="text-sm text-[#6B7280] leading-relaxed">
              {localizeProductDescription(item.description, item, lang)}
            </p>
          </div>

          {/* Pricing & Availability */}
          <div className="pt-4 border-t border-[#E5E7EB] space-y-1">
            {isFabric ? (
              <>
                <p className="text-xs text-[#6B7280] font-mono tabular-nums">
                  {lang === 'bn' ? 'প্রতি গজ:' : 'Per yard:'}{' '}
                  {formatBdt(item.price)}
                  {t.perYardSuffix}
                </p>
                <div className="flex items-baseline gap-3">
                  <p className="font-mono text-2xl font-bold text-[#1A1A1A] tabular-nums">
                    {formatBdt(subtotalAmount)}
                  </p>
                  <span className="text-xs text-[#6B7280]">
                    (
                    {lang === 'bn'
                      ? selectedYardOption.shortBn
                      : `${selectedYardOption.yards} ${
                          selectedYardOption.yards === 1 ? 'yd' : 'yds'
                        }`}{' '}
                    × {quantity})
                  </span>
                </div>
              </>
            ) : (
              <div className="flex flex-wrap items-baseline gap-2.5">
                <p className="font-mono text-2xl font-bold text-[#1A1A1A] tabular-nums">
                  {formatBdt(subtotalAmount)}
                </p>
                {discountPercent > 0 && item.originalPrice && (
                  <>
                    <span className="font-mono text-base text-[#6B7280] line-through tabular-nums">
                      {formatBdt(item.originalPrice * quantity)}
                    </span>
                    <span className="px-2 py-0.5 text-[11px] font-bold uppercase tracking-wider bg-[#E05248] text-white rounded-none">
                      {formatDiscountLabel(discountPercent, lang)}
                    </span>
                  </>
                )}
                {quantity > 1 && (
                  <span className="text-xs text-[#6B7280] font-mono tabular-nums">
                    ({quantity} × {formatBdt(unitPrice)})
                  </span>
                )}
              </div>
            )}

            <p
              className={`text-xs font-semibold ${
                isAvailable ? 'text-[#E05248]' : 'text-[#6B7280]'
              }`}
            >
              {isAvailable
                ? lang === 'bn'
                  ? 'স্টকে আছে · সম্পূর্ণ ক্যাশ অন ডেলিভারি (COD)'
                  : 'In Stock · 100% Cash on Delivery (COD)'
                : t.outOfStockLabel}
            </p>
            {item.limitedStock && isAvailable && (
              <p className="text-xs font-semibold text-[#B45309]">
                {lang === 'bn' ? 'লিমিটেড স্টক' : 'Limited Stock'}
              </p>
            )}
            {item.sellerSponsoredFreeDelivery && isAvailable && (
              <p className="inline-block mt-1 px-2.5 py-1 text-[11px] font-bold bg-[#ECFDF5] text-[#065F46] border border-[#059669]/25 rounded-[2px]">
                {lang === 'bn'
                  ? 'ফ্রি ডেলিভারি (সেলার স্পনসরড)'
                  : 'Free Delivery (Seller Sponsored)'}
              </p>
            )}
          </div>

          {/* Interactive Yardage / Size / Color / Quantity Controls */}
          <div className="space-y-4 pt-2">
            {isFabric ? (
              <div className="space-y-2">
                <label className="block text-xs font-bold uppercase tracking-wider text-[#1A1A1A]">
                  {lang === 'bn' ? 'গজ বাছাই করুন' : 'Select Yardage'}
                </label>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {YARD_OPTIONS.map((opt) => {
                    const active = selectedYards === opt.yards;
                    return (
                      <button
                        key={opt.yards}
                        type="button"
                        onClick={() => setSelectedYards(opt.yards)}
                        className={`text-left px-3 py-2.5 min-h-[44px] text-xs rounded-[2px] border transition-colors ${
                          active
                            ? 'bg-[#1C1E21] text-white border-[#1C1E21] font-semibold'
                            : 'bg-[#F3F4F6] text-[#1A1A1A] border-[#E5E7EB] hover:border-[#1C1E21]'
                        }`}
                      >
                        {lang === 'bn' ? opt.labelBn : opt.labelEn}
                      </button>
                    );
                  })}
                </div>
              </div>
            ) : (
              <div className="space-y-2">
                <label className="block text-xs font-bold uppercase tracking-wider text-[#1A1A1A]">
                  {isKids
                    ? lang === 'bn'
                      ? 'বয়স ও মাপ বেছে নিন'
                      : 'Select Age & Size'
                    : lang === 'bn'
                      ? 'মাপ বেছে নিন'
                      : 'Select Size'}
                </label>
                <div className="flex flex-wrap gap-2">
                  {item.sizes.map((sz) => (
                    <button
                      key={sz}
                      type="button"
                      onClick={() => setSelectedSize(sz)}
                      className={`px-3.5 py-2 min-h-[44px] min-w-[44px] text-xs sm:text-sm font-semibold rounded-[2px] border transition-colors whitespace-nowrap ${
                        selectedSize === sz
                          ? 'bg-[#1C1E21] text-white border-[#1C1E21]'
                          : 'bg-white text-[#1A1A1A] border-[#E5E7EB] hover:border-[#1C1E21]'
                      }`}
                    >
                      {localizeSize(sz, lang)}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {item.colors.length > 0 && (
              <div className="space-y-2">
                <label className="block text-xs font-bold uppercase tracking-wider text-[#1A1A1A]">
                  {lang === 'bn' ? 'রং বেছে নিন' : 'Select Color'}
                </label>
                <div className="flex flex-wrap gap-2">
                  {item.colors.map((clr) => (
                    <button
                      key={clr}
                      type="button"
                      onClick={() => setSelectedColor(clr)}
                      className={`px-3.5 py-2 min-h-[44px] text-xs sm:text-sm font-semibold rounded-[2px] border transition-colors whitespace-nowrap ${
                        selectedColor === clr
                          ? 'bg-[#1C1E21] text-white border-[#1C1E21]'
                          : 'bg-white text-[#1A1A1A] border-[#E5E7EB] hover:border-[#1C1E21]'
                      }`}
                    >
                      {localizeColor(clr, lang)}
                    </button>
                  ))}
                </div>
              </div>
            )}

            <div className="flex items-center justify-between gap-4 pt-1">
              <div className="space-y-1">
                <span className="block text-xs font-bold uppercase tracking-wider text-[#1A1A1A]">
                  {lang === 'bn' ? 'পরিমাণ' : 'Quantity'}
                </span>
                <div className="inline-flex items-center border border-[#E5E7EB] rounded-[2px] bg-white">
                  <button
                    type="button"
                    onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                    aria-label="Decrease quantity"
                    className="min-w-[44px] min-h-[44px] flex items-center justify-center text-[#6B7280] hover:text-[#1A1A1A]"
                  >
                    <Minus className="w-4 h-4" />
                  </button>
                  <span className="px-4 font-mono text-sm font-semibold tabular-nums">
                    {quantity}
                  </span>
                  <button
                    type="button"
                    onClick={() => setQuantity((q) => Math.min(10, q + 1))}
                    aria-label="Increase quantity"
                    className="min-w-[44px] min-h-[44px] flex items-center justify-center text-[#6B7280] hover:text-[#1A1A1A]"
                  >
                    <Plus className="w-4 h-4" />
                  </button>
                </div>
              </div>

              <div className="text-right text-xs text-[#6B7280] space-y-0.5">
                <p className="font-bold text-[#1A1A1A]">
                  {lang === 'bn' ? 'ডেলিভারি চার্জ' : 'Delivery Charge'}
                </p>
                <p>
                  {lang === 'bn'
                    ? 'গাজীপুরে দূরত্ব অনুযায়ী ৳৪০–৳১০০'
                    : 'Gazipur distance-based ৳40–৳100'}
                </p>
              </div>
            </div>
          </div>

          {/* Primary Action Stack: Buy Now, Add to Cart, and Order on WhatsApp */}
          <div className="flex flex-col gap-2.5 pt-2">
            <button
              type="button"
              disabled={!isAvailable}
              onClick={handleBuyNowClick}
              className="btn-cta-lift w-full min-h-[48px] inline-flex items-center justify-center gap-2 px-4 py-3.5 text-sm font-bold uppercase tracking-wider text-white bg-[#E05248] hover:bg-[#C9433A] rounded-[2px] whitespace-nowrap disabled:bg-[#F3F4F6] disabled:text-[#6B7280] disabled:cursor-not-allowed"
            >
              <ShoppingBag className="w-4 h-4 shrink-0" />
              {lang === 'bn' ? 'এখনই কিনুন' : 'Buy Now'}
            </button>

            <button
              type="button"
              disabled={!isAvailable}
              onClick={handleAddToCartClick}
              className="btn-cta-lift w-full min-h-[44px] inline-flex items-center justify-center gap-2 px-4 py-3 text-sm font-bold uppercase tracking-wider text-[#1A1A1A] bg-white border border-[#1C1E21] hover:bg-[#1C1E21] hover:text-white rounded-[2px] whitespace-nowrap disabled:bg-[#F3F4F6] disabled:border-[#E5E7EB] disabled:text-[#6B7280] disabled:cursor-not-allowed"
            >
              <ShoppingCart className="w-4 h-4 shrink-0" />
              {lang === 'bn' ? 'কার্টে যোগ করুন' : 'Add to Cart'}
            </button>

            <a
              href={whatsappUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="btn-cta-lift w-full min-h-[44px] inline-flex items-center justify-center gap-2 px-4 py-3 text-sm font-bold uppercase tracking-wider text-white bg-[#1C1E21] hover:bg-[#32363B] rounded-[2px] whitespace-nowrap"
            >
              <MessageCircle className="w-4 h-4 shrink-0" />
              {lang === 'bn' ? 'WhatsApp-এ অর্ডার করুন' : 'Order on WhatsApp'}
            </a>
          </div>
        </div>
      </div>

      {/* শুধুমাত্র থান/গজ কাপড় পণ্যের নিচে কাছাকাছি দর্জির ঠিকানা বক্স */}
      {isFabric && (
        <section className="bg-white border border-[#E5E7EB] rounded-[2px] p-5 sm:p-6 space-y-4">
          <div className="flex items-start gap-2.5">
            <MapPin className="w-5 h-5 text-[#E05248] shrink-0 mt-0.5" />
            <div className="space-y-1">
              <h2 className="font-display text-lg sm:text-xl font-bold text-[#1A1A1A]">
                {lang === 'bn' ? 'কাছাকাছি দর্জি (ঠিকানা)' : 'Nearby Tailors (Directory)'}
              </h2>
              <p className="text-xs text-[#6B7280]">
                {lang === 'bn'
                  ? TAILOR_DISCLAIMER_BN
                  : localizeTailorDisclaimer('en')}
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {TAILOR_DIRECTORY.map((rawTailor) => {
              const tailor = localizeTailor(rawTailor, lang);
              const sanitizedPhone = tailor.phone?.replace(/[^0-9+]/g, '') ?? '';
              return (
                <div
                  key={tailor.id}
                  className="bg-[#F3F4F6] border border-[#E5E7EB] rounded-[2px] p-4 space-y-1.5 text-xs sm:text-sm"
                >
                  <p className="font-bold text-[#1A1A1A]">{tailor.name}</p>
                  <p className="text-[#6B7280]">
                    <span className="font-semibold text-[#1A1A1A]">
                      {lang === 'bn' ? 'গলি/মার্কেট:' : 'Location:'}
                    </span>{' '}
                    {tailor.location}
                  </p>
                  <p className="text-[#6B7280]">
                    <span className="font-semibold text-[#1A1A1A]">
                      {lang === 'bn' ? 'কোন কাজে ভালো:' : 'Specialty:'}
                    </span>{' '}
                    {tailor.specialty}
                  </p>
                  <p className="text-[#6B7280]">
                    <span className="font-semibold text-[#1A1A1A]">
                      {lang === 'bn' ? 'আনুমানিক মজুরি:' : 'Est. Fee:'}
                    </span>{' '}
                    <span className="font-mono font-semibold text-[#1A1A1A]">
                      {tailor.wageRange}
                    </span>
                  </p>
                  <div className="pt-1 flex items-center gap-1.5 text-[#6B7280]">
                    <Phone className="w-3.5 h-3.5 text-[#E05248] shrink-0" />
                    <span className="font-semibold text-[#1A1A1A]">
                      {lang === 'bn' ? 'দর্জির নম্বর:' : 'Phone:'}
                    </span>
                    {sanitizedPhone ? (
                      <a
                        href={`tel:${sanitizedPhone}`}
                        className="font-mono font-semibold text-[#E05248] hover:underline"
                      >
                        {tailor.phone}
                      </a>
                    ) : (
                      <span className="text-[#6B7280]">
                        {lang === 'bn' ? 'শীঘ্রই যুক্ত হবে' : 'Coming soon'}
                      </span>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* Full-Screen Image Preview Lightbox */}
      {previewOpen && item.imageUrl && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={localizeProductName(item.name, lang, item)}
          onClick={() => {
            setPreviewOpen(false);
            setIsZoomed(false);
          }}
          className="fixed inset-0 z-50 flex flex-col bg-[#1C1E21]/95 text-white"
        >
          {/* Top toolbar */}
          <div
            onClick={(e) => e.stopPropagation()}
            className="flex items-center justify-between gap-3 px-4 py-3 border-b border-white/10 shrink-0"
          >
            <div className="min-w-0">
              <p className="text-sm font-bold text-white truncate">
                {localizeProductName(item.name, lang, item)}
              </p>
              <p className="text-[11px] text-white/70 truncate">
                {localizeShopName(item.shopName || item.sellerName, lang)}
              </p>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => setIsZoomed((z) => !z)}
                aria-label={
                  isZoomed
                    ? lang === 'bn'
                      ? 'ছোট করুন'
                      : 'Zoom out'
                    : lang === 'bn'
                      ? 'জুম করুন'
                      : 'Zoom in'
                }
                className="min-w-[44px] min-h-[44px] inline-flex items-center justify-center border border-white/25 hover:border-white bg-white/10 hover:bg-white/20 rounded-[2px] transition-colors"
              >
                {isZoomed ? (
                  <ZoomOut className="w-5 h-5" />
                ) : (
                  <ZoomIn className="w-5 h-5" />
                )}
              </button>
              <button
                type="button"
                onClick={() => {
                  setPreviewOpen(false);
                  setIsZoomed(false);
                }}
                aria-label={lang === 'bn' ? 'বন্ধ করুন' : 'Close preview'}
                className="min-w-[44px] min-h-[44px] inline-flex items-center justify-center bg-[#E05248] hover:bg-[#C9433A] text-white rounded-[2px] transition-colors"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
          </div>

          {/* Image viewport */}
          <div className="flex-1 overflow-auto flex items-center justify-center p-4">
            <img
              src={activeImageUrl}
              alt={localizeProductName(item.name, lang, item)}
              referrerPolicy="no-referrer"
              onClick={(e) => {
                e.stopPropagation();
                setIsZoomed((z) => !z);
              }}
              className={`max-h-[82vh] w-auto object-contain select-none transition-transform duration-200 ${
                isZoomed
                  ? 'scale-[1.75] cursor-zoom-out'
                  : 'max-w-full cursor-zoom-in'
              }`}
            />
          </div>

          {/* Bottom hint */}
          <div className="px-4 py-2.5 text-center text-[11px] text-white/65 border-t border-white/10 shrink-0">
            {lang === 'bn'
              ? 'জুম করতে ছবিতে চাপ দিন · বন্ধ করতে বাইরে বা X বোতামে চাপ দিন'
              : 'Tap image to zoom · Tap outside or X to close'}
          </div>
        </div>
      )}
    </div>
  );
}
