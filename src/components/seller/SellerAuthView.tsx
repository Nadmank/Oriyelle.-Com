import React, {useEffect, useRef, useState} from 'react';
import {
  CheckCircle2,
  ExternalLink,
  ImagePlus,
  Languages,
  Loader2,
  Lock,
  Phone,
  ShieldCheck,
  Store,
  Upload,
  User,
} from 'lucide-react';
import type {Language} from '../../i18n/translations';
import {CLOTHING_CATEGORIES, type SellerSession} from '../../types';
import {
  createQuickSellerProduct,
  loginSeller,
  registerSeller,
  translateProductText,
} from '../../services/sellerPortalService';
import {uploadProductImageToCloudinary} from '../../utils/cloudinaryUpload';
import {
  formatBdt,
  formatDiscountLabel,
  getDiscountPercent,
} from '../../utils/imageUtils';
import {localizeCategory} from '../../i18n/catalogText';
import {isValidBdPhone} from '../../utils/phoneValidation';
import {OFFICIAL_LOGO_URL} from '../../config/storeConfig';
import {SizePicker, getDefaultSizesForCategory} from './SizePicker';

interface SellerAuthViewProps {
  lang: Language;
  onToggleLang: () => void;
  onAuthenticated: (session: SellerSession) => void;
}

type AuthTab = 'quick' | 'login' | 'register';

const QUICK_SELLER_PROFILE_KEY = 'oriyelle_quick_seller_profile_v1';

interface UploadedProductSummary {
  productId: string;
  name: string;
  nameBn: string;
  nameEn: string;
  shopName: string;
  price: number;
  originalPrice?: number;
  category: string;
  sizes: string[];
  imageUrl: string;
  translated: boolean;
}

function loadSavedQuickProfile(): {
  sellerName: string;
  phone: string;
  shopName: string;
} {
  try {
    const raw = window.localStorage.getItem(QUICK_SELLER_PROFILE_KEY);
    if (!raw) return {sellerName: '', phone: '', shopName: ''};
    const parsed = JSON.parse(raw) as Partial<{
      sellerName: string;
      phone: string;
      shopName: string;
    }>;
    return {
      sellerName:
        typeof parsed.sellerName === 'string' ? parsed.sellerName : '',
      phone: typeof parsed.phone === 'string' ? parsed.phone : '',
      shopName: typeof parsed.shopName === 'string' ? parsed.shopName : '',
    };
  } catch {
    return {sellerName: '', phone: '', shopName: ''};
  }
}

export function SellerAuthView({
  lang,
  onToggleLang,
  onAuthenticated,
}: SellerAuthViewProps) {
  const [tab, setTab] = useState<AuthTab>('quick');

  // Quick Upload fields (defaults remembered for repeat uploads)
  const savedProfile = loadSavedQuickProfile();
  const [qSellerName, setQSellerName] = useState(savedProfile.sellerName);
  const [qPhone, setQPhone] = useState(savedProfile.phone);
  const [qShopName, setQShopName] = useState(savedProfile.shopName);
  const [qProductName, setQProductName] = useState('');
  const [qPrice, setQPrice] = useState('');
  const [qOriginalPrice, setQOriginalPrice] = useState('');
  const [qCategory, setQCategory] = useState<string>(CLOTHING_CATEGORIES[0]);
  const [qCustomCategory, setQCustomCategory] = useState('');
  const [qSizes, setQSizes] = useState<string[]>(() =>
    getDefaultSizesForCategory(CLOTHING_CATEGORIES[0]),
  );
  const [qDesc, setQDesc] = useState('');
  const [qImageFile, setQImageFile] = useState<File | null>(null);
  const [qImagePreview, setQImagePreview] = useState<string | null>(null);
  const [qUploading, setQUploading] = useState(false);
  const [qUploadedItem, setQUploadedItem] =
    useState<UploadedProductSummary | null>(null);
  const qFileInputRef = useRef<HTMLInputElement | null>(null);

  // Login fields
  const [loginPhone, setLoginPhone] = useState('');
  const [loginPin, setLoginPin] = useState('');

  // Registration fields
  const [sellerName, setSellerName] = useState('');
  const [regPhone, setRegPhone] = useState('');
  const [shopName, setShopName] = useState('');
  const [regPin, setRegPin] = useState('');

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const isBn = lang === 'bn';

  useEffect(() => {
    return () => {
      if (qImagePreview) {
        URL.revokeObjectURL(qImagePreview);
      }
    };
  }, [qImagePreview]);

  const switchTab = (next: AuthTab) => {
    setTab(next);
    setError(null);
  };

  const handleQuickImageSelected = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setError(
        isBn
          ? 'অনুগ্রহ করে একটি সঠিক ছবির ফাইল বেছে নিন।'
          : 'Please choose a valid image file.',
      );
      return;
    }
    if (qImagePreview) {
      URL.revokeObjectURL(qImagePreview);
    }
    setQImageFile(file);
    setQImagePreview(URL.createObjectURL(file));
    setError(null);
  };

  const clearQuickImage = () => {
    setQImageFile(null);
    if (qImagePreview) {
      URL.revokeObjectURL(qImagePreview);
      setQImagePreview(null);
    }
    if (qFileInputRef.current) {
      qFileInputRef.current.value = '';
    }
  };

  const handleQuickUploadSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setQUploadedItem(null);

    const cleanSellerName = qSellerName.trim();
    const cleanPhone = qPhone.trim();
    const cleanShopName = qShopName.trim();
    const cleanProductName = qProductName.trim();
    const numericPrice = Number(qPrice);
    const numericOrigPrice = qOriginalPrice.trim()
      ? Number(qOriginalPrice)
      : undefined;

    if (!cleanSellerName) {
      setError(
        isBn ? 'সেলারের নাম লিখুন।' : 'Please enter the seller name.',
      );
      return;
    }
    if (cleanPhone && !isValidBdPhone(cleanPhone)) {
      setError(
        isBn
          ? 'সঠিক ১১ ডিজিটের মোবাইল নম্বর দিন অথবা ফাঁকা রাখুন।'
          : 'Enter a valid 11-digit BD phone number or leave it blank.',
      );
      return;
    }
    if (!cleanShopName) {
      setError(
        isBn
          ? 'সেলার শপের নাম লিখুন (যা ক্রেতারা দেখবেন)।'
          : 'Please enter the public shop name.',
      );
      return;
    }
    if (!cleanProductName) {
      setError(isBn ? 'পণ্যের নাম লিখুন।' : 'Please enter the product name.');
      return;
    }
    if (!Number.isFinite(numericPrice) || numericPrice <= 0) {
      setError(
        isBn
          ? 'সঠিক বিক্রয়মূল্য (৳) লিখুন।'
          : 'Please enter a valid selling price in BDT.',
      );
      return;
    }
    if (!qImageFile) {
      setError(
        isBn
          ? 'পণ্যের একটি ছবি বেছে নিন।'
          : 'Please select a product image.',
      );
      return;
    }

    const resolvedCategory =
      qCategory === '__custom__' ? qCustomCategory.trim() : qCategory;
    if (!resolvedCategory) {
      setError(
        isBn
          ? 'নতুন ক্যাটাগরির নাম লিখুন অথবা তালিকা থেকে একটি ক্যাটাগরি বেছে নিন।'
          : 'Please enter a new category name or select one from the list.',
      );
      return;
    }

    setQUploading(true);
    try {
      const effectiveSizes =
        qSizes.length > 0 ? qSizes : getDefaultSizesForCategory(resolvedCategory);
      const rawSpecNote = `সাইজ: ${effectiveSizes.join(', ')}`;
      const cleanDesc = qDesc.trim();

      // Upload image to Cloudinary and auto-translate EN <-> BN in parallel
      const [secureUrl, translated] = await Promise.all([
        uploadProductImageToCloudinary(qImageFile),
        translateProductText({
          name: cleanProductName,
          description: cleanDesc,
          specNote: rawSpecNote,
          category: resolvedCategory,
        }),
      ]);

      const {productId, shopName: savedShopName} =
        await createQuickSellerProduct({
          sellerName: cleanSellerName,
          phone: cleanPhone || undefined,
          shopName: cleanShopName,
          name: cleanProductName,
          price: numericPrice,
          originalPrice:
            numericOrigPrice &&
            Number.isFinite(numericOrigPrice) &&
            numericOrigPrice > numericPrice
              ? numericOrigPrice
              : undefined,
          category: resolvedCategory,
          sizes: effectiveSizes,
          specNote: rawSpecNote,
          imageUrl: secureUrl,
          description: cleanDesc || undefined,
          nameBn: translated.nameBn,
          nameEn: translated.nameEn,
          descriptionBn: cleanDesc ? translated.descriptionBn : undefined,
          descriptionEn: cleanDesc ? translated.descriptionEn : undefined,
          specNoteBn: translated.specNoteBn,
          specNoteEn: translated.specNoteEn,
        });

      // Remember seller info locally for fast repeat uploads
      try {
        window.localStorage.setItem(
          QUICK_SELLER_PROFILE_KEY,
          JSON.stringify({
            sellerName: cleanSellerName,
            phone: cleanPhone,
            shopName: cleanShopName,
          }),
        );
      } catch {
        // Ignore storage errors
      }

      setQUploadedItem({
        productId,
        name: cleanProductName,
        nameBn: translated.nameBn,
        nameEn: translated.nameEn,
        shopName: savedShopName,
        price: Math.round(numericPrice),
        originalPrice:
          numericOrigPrice &&
          Number.isFinite(numericOrigPrice) &&
          numericOrigPrice > numericPrice
            ? Math.round(numericOrigPrice)
            : undefined,
        category: resolvedCategory,
        sizes: effectiveSizes,
        imageUrl: secureUrl,
        translated: translated.translated,
      });

      setQProductName('');
      setQPrice('');
      setQOriginalPrice('');
      setQDesc('');
      setQSizes(getDefaultSizesForCategory(resolvedCategory));
      clearQuickImage();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : isBn
            ? 'আপলোড করা যায়নি। আবার চেষ্টা করুন।'
            : 'Upload failed. Please try again.',
      );
    } finally {
      setQUploading(false);
    }
  };

  const handleLoginSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!isValidBdPhone(loginPhone)) {
      setError(
        isBn
          ? 'সঠিক ১১ ডিজিটের মোবাইল নম্বর দিন (01XXXXXXXXX)।'
          : 'Please enter a valid 11-digit BD phone number (01XXXXXXXXX).',
      );
      return;
    }
    if (!/^\d{4}$/.test(loginPin.trim())) {
      setError(
        isBn
          ? '৪ সংখ্যার সঠিক পিন (PIN) লিখুন।'
          : 'Please enter your 4-digit numeric PIN.',
      );
      return;
    }

    setSubmitting(true);
    try {
      const session = await loginSeller({
        phone: loginPhone,
        pin: loginPin,
      });
      onAuthenticated(session);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : isBn
            ? 'লগইন করা যায়নি। আবার চেষ্টা করুন।'
            : 'Could not log in. Please try again.',
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleRegisterSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!sellerName.trim()) {
      setError(
        isBn ? 'আপনার পূর্ণ নাম লিখুন।' : 'Please enter your full name.',
      );
      return;
    }
    if (!isValidBdPhone(regPhone)) {
      setError(
        isBn
          ? 'সঠিক ১১ ডিজিটের মোবাইল নম্বর দিন (01XXXXXXXXX)।'
          : 'Please enter a valid 11-digit BD phone number (01XXXXXXXXX).',
      );
      return;
    }
    if (!shopName.trim()) {
      setError(
        isBn
          ? 'আপনার শপের নাম লিখুন (যা ক্রেতারা দেখবেন)।'
          : 'Please enter your public shop name.',
      );
      return;
    }
    if (!/^\d{4}$/.test(regPin.trim())) {
      setError(
        isBn
          ? '৪ সংখ্যার একটি পিন (PIN) সেট করুন।'
          : 'Please choose a 4-digit numeric PIN.',
      );
      return;
    }

    setSubmitting(true);
    try {
      const session = await registerSeller({
        sellerName,
        phone: regPhone,
        shopName,
        pin: regPin,
      });
      onAuthenticated(session);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : isBn
            ? 'অ্যাকাউন্ট তৈরি করা যায়নি। আবার চেষ্টা করুন।'
            : 'Could not create account. Please try again.',
      );
    } finally {
      setSubmitting(false);
    }
  };

  const previewPrice = Number(qPrice) > 0 ? Math.round(Number(qPrice)) : 0;
  const previewOriginal =
    qOriginalPrice.trim() && Number(qOriginalPrice) > previewPrice
      ? Math.round(Number(qOriginalPrice))
      : undefined;
  const previewDiscount = getDiscountPercent(previewPrice, previewOriginal);

  return (
    <div className="min-h-screen bg-[#F9FAFB] flex flex-col justify-center px-4 py-8 sm:py-10">
      <div
        className={`w-full mx-auto space-y-5 ${
          tab === 'quick' ? 'max-w-3xl' : 'max-w-md'
        }`}
      >
        {/* Top Brand + Language Toggle */}
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <img
              src={OFFICIAL_LOGO_URL}
              alt="Oriyelle.com logo"
              className="w-9 h-9 object-contain mix-blend-multiply shrink-0"
            />
            <div>
              <p className="font-display text-2xl font-semibold tracking-tight text-[#111827] leading-tight">
                Oriyelle.com
              </p>
              <p className="text-xs sm:text-sm font-medium text-[#065F46]">
                {isBn ? 'সেলার পোর্টাল' : 'Seller Portal'}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <a
              href="/"
              className="min-h-[44px] px-3.5 rounded-lg bg-white border border-gray-200 text-xs font-semibold text-[#111827] hover:bg-gray-50 inline-flex items-center gap-1.5 transition-colors"
            >
              <ExternalLink className="w-3.5 h-3.5 shrink-0" />
              <span>{isBn ? 'স্টোর দেখুন' : 'View Store'}</span>
            </a>
            <button
              type="button"
              onClick={onToggleLang}
              className="min-h-[44px] px-3.5 rounded-lg bg-white border border-gray-200 text-xs font-semibold text-[#111827] hover:bg-gray-50 transition-colors"
            >
              {isBn ? 'EN' : 'বাং'}
            </button>
          </div>
        </div>

        {/* Main Card */}
        <div className="bg-white border border-gray-200 rounded-2xl shadow-sm p-5 sm:p-7 space-y-5">
          {/* 3-Tab Switcher */}
          <div
            role="tablist"
            aria-label={isBn ? 'সেলার মেনু' : 'Seller portal menu'}
            className="grid grid-cols-3 gap-1.5 bg-[#F3F4F6] p-1 rounded-xl"
          >
            <button
              type="button"
              role="tab"
              aria-selected={tab === 'quick'}
              onClick={() => switchTab('quick')}
              className={`min-h-[44px] px-2 rounded-lg text-xs sm:text-sm font-semibold transition-colors ${
                tab === 'quick'
                  ? 'bg-white text-[#065F46] shadow-xs'
                  : 'text-[#4B5563] hover:text-[#111827]'
              }`}
            >
              {isBn ? 'দ্রুত আপলোড' : 'Quick Upload'}
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={tab === 'login'}
              onClick={() => switchTab('login')}
              className={`min-h-[44px] px-2 rounded-lg text-xs sm:text-sm font-semibold transition-colors ${
                tab === 'login'
                  ? 'bg-white text-[#065F46] shadow-xs'
                  : 'text-[#4B5563] hover:text-[#111827]'
              }`}
            >
              {isBn ? 'সেলার লগইন' : 'Login'}
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={tab === 'register'}
              onClick={() => switchTab('register')}
              className={`min-h-[44px] px-2 rounded-lg text-xs sm:text-sm font-semibold transition-colors ${
                tab === 'register'
                  ? 'bg-white text-[#065F46] shadow-xs'
                  : 'text-[#4B5563] hover:text-[#111827]'
              }`}
            >
              {isBn ? 'রেজিস্টার' : 'Register'}
            </button>
          </div>

          {error && (
            <div
              role="alert"
              className="bg-red-50 border border-red-200 text-red-700 text-xs sm:text-sm font-medium rounded-xl px-3.5 py-3 leading-relaxed"
            >
              {error}
            </div>
          )}

          {tab === 'quick' ? (
            <div className="space-y-5">
              {/* Success Banner after publishing */}
              {qUploadedItem && (
                <div className="bg-[#ECFDF5] border border-[#065F46]/25 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center gap-4">
                  <img
                    src={qUploadedItem.imageUrl}
                    alt={qUploadedItem.name}
                    className="w-16 h-16 rounded-lg object-cover border border-[#065F46]/20 shrink-0"
                  />
                  <div className="min-w-0 flex-1 space-y-1">
                    <p className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#065F46]">
                      <CheckCircle2 className="w-4 h-4 shrink-0" />
                      <span>
                        {isBn
                          ? 'Cloudinary-তে আপলোড ও স্টোরে লাইভ হয়েছে!'
                          : 'Uploaded to Cloudinary & Live on Store!'}
                      </span>
                    </p>
                    <p className="text-xs text-[#111827] truncate">
                      {isBn ? qUploadedItem.nameBn : qUploadedItem.nameEn} ·{' '}
                      {qUploadedItem.shopName} ·{' '}
                      <span className="font-mono font-semibold">
                        {formatBdt(qUploadedItem.price)}
                      </span>
                    </p>
                    <p className="text-[11px] text-[#065F46]/90 inline-flex items-center gap-1">
                      <Languages className="w-3.5 h-3.5 shrink-0" />
                      <span>
                        {qUploadedItem.translated
                          ? isBn
                            ? `বাংলা ও ইংরেজিতে অটো-ট্রান্সলেট হয়েছে · সাইজ: ${qUploadedItem.sizes.join(', ')}`
                            : `Auto-translated EN/BN · Sizes: ${qUploadedItem.sizes.join(', ')}`
                          : isBn
                            ? `মূল ভাষায় সেভ হয়েছে · সাইজ: ${qUploadedItem.sizes.join(', ')}`
                            : `Saved in original text · Sizes: ${qUploadedItem.sizes.join(', ')}`}
                      </span>
                    </p>
                  </div>
                  <div className="flex flex-col sm:flex-row gap-2 shrink-0">
                    <a
                      href={`/catalog?category=${encodeURIComponent(qUploadedItem.category)}`}
                      className="min-h-[42px] px-3.5 rounded-lg bg-white border border-[#065F46]/30 hover:bg-[#ECFDF5] text-[#065F46] text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap"
                    >
                      <span>{isBn ? 'ক্যাটাগরিতে দেখুন' : 'View Category'}</span>
                    </a>
                    <a
                      href={`/product/${encodeURIComponent(qUploadedItem.productId)}`}
                      className="min-h-[42px] px-4 rounded-lg bg-[#065F46] hover:bg-[#064E3B] text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap"
                    >
                      <ExternalLink className="w-3.5 h-3.5 shrink-0" />
                      <span>{isBn ? 'প্রিভিউ দেখুন' : 'View Live'}</span>
                    </a>
                  </div>
                </div>
              )}

              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
                {/* Upload Form */}
                <form
                  onSubmit={handleQuickUploadSubmit}
                  className="lg:col-span-7 space-y-4"
                >
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                    <div>
                      <label
                        htmlFor="quick-seller-name"
                        className="block text-xs font-semibold text-[#111827] mb-1.5"
                      >
                        {isBn ? 'সেলারের নাম *' : 'Seller Name *'}
                      </label>
                      <div className="relative">
                        <User className="w-4 h-4 text-[#6B7280] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                        <input
                          id="quick-seller-name"
                          type="text"
                          required
                          disabled={qUploading}
                          value={qSellerName}
                          onChange={(e) => setQSellerName(e.target.value)}
                          placeholder={
                            isBn ? 'যেমন: মো. করিম' : 'e.g. Karim Hossain'
                          }
                          className="w-full min-h-[44px] pl-9 pr-3 py-2 text-sm bg-white border border-gray-300 rounded-xl focus:border-[#065F46] focus:outline-none disabled:bg-gray-50"
                        />
                      </div>
                    </div>

                    <div>
                      <label
                        htmlFor="quick-seller-phone"
                        className="block text-xs font-semibold text-[#111827] mb-1.5"
                      >
                        {isBn
                          ? 'ফোন নম্বর (অপশনাল)'
                          : 'Phone Number (Optional)'}
                      </label>
                      <div className="relative">
                        <Phone className="w-4 h-4 text-[#6B7280] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                        <input
                          id="quick-seller-phone"
                          type="tel"
                          inputMode="numeric"
                          disabled={qUploading}
                          value={qPhone}
                          onChange={(e) => setQPhone(e.target.value)}
                          placeholder="01XXXXXXXXX"
                          className="w-full min-h-[44px] pl-9 pr-3 py-2 text-sm font-mono bg-white border border-gray-300 rounded-xl focus:border-[#065F46] focus:outline-none disabled:bg-gray-50"
                        />
                      </div>
                    </div>
                  </div>

                  <div>
                    <label
                      htmlFor="quick-shop-name"
                      className="block text-xs font-semibold text-[#111827] mb-1.5"
                    >
                      {isBn
                        ? 'সেলার শপ (ক্রেতারা দেখবেন) *'
                        : 'Seller Shop Name (Shown Publicly) *'}
                    </label>
                    <div className="relative">
                      <Store className="w-4 h-4 text-[#6B7280] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        id="quick-shop-name"
                        type="text"
                        required
                        disabled={qUploading}
                        value={qShopName}
                        onChange={(e) => setQShopName(e.target.value)}
                        placeholder={
                          isBn ? 'যেমন: Export Fabrics' : 'e.g. Export Fabrics'
                        }
                        className="w-full min-h-[44px] pl-9 pr-3 py-2 text-sm bg-white border border-gray-300 rounded-xl focus:border-[#065F46] focus:outline-none disabled:bg-gray-50"
                      />
                    </div>
                  </div>

                  <div>
                    <label
                      htmlFor="quick-product-name"
                      className="block text-xs font-semibold text-[#111827] mb-1.5"
                    >
                      {isBn ? 'পণ্যের নাম *' : 'Product Name *'}
                    </label>
                    <input
                      id="quick-product-name"
                      type="text"
                      required
                      disabled={qUploading}
                      value={qProductName}
                      onChange={(e) => setQProductName(e.target.value)}
                      placeholder={
                        isBn
                          ? 'যেমন: প্রিমিয়াম ভেলভেট ফ্লিস হুডি'
                          : 'e.g. Velvet Fleece Hoodie'
                      }
                      className="w-full min-h-[44px] px-3.5 py-2 text-sm bg-white border border-gray-300 rounded-xl focus:border-[#065F46] focus:outline-none disabled:bg-gray-50"
                    />
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                    <div>
                      <label
                        htmlFor="quick-price"
                        className="block text-xs font-semibold text-[#111827] mb-1.5"
                      >
                        {isBn ? 'বিক্রয়মূল্য (৳) *' : 'Selling Price (BDT) *'}
                      </label>
                      <input
                        id="quick-price"
                        type="number"
                        inputMode="numeric"
                        min={1}
                        required
                        disabled={qUploading}
                        value={qPrice}
                        onChange={(e) => setQPrice(e.target.value)}
                        placeholder={isBn ? 'যেমন: 1350' : 'e.g. 1350'}
                        className="w-full min-h-[44px] px-3.5 py-2 text-sm font-mono bg-white border border-gray-300 rounded-xl focus:border-[#065F46] focus:outline-none disabled:bg-gray-50"
                      />
                    </div>

                    <div>
                      <label
                        htmlFor="quick-original-price"
                        className="block text-xs font-semibold text-[#111827] mb-1.5"
                      >
                        {isBn
                          ? 'কাটা দাম (অপশনাল, ছাড়ের জন্য)'
                          : 'Original Price (Optional)'}
                      </label>
                      <input
                        id="quick-original-price"
                        type="number"
                        inputMode="numeric"
                        min={1}
                        disabled={qUploading}
                        value={qOriginalPrice}
                        onChange={(e) => setQOriginalPrice(e.target.value)}
                        placeholder={isBn ? 'যেমন: 1499' : 'e.g. 1499'}
                        className="w-full min-h-[44px] px-3.5 py-2 text-sm font-mono bg-white border border-gray-300 rounded-xl focus:border-[#065F46] focus:outline-none disabled:bg-gray-50"
                      />
                    </div>
                  </div>

                  <div className="space-y-2.5">
                    <label
                      htmlFor="quick-category"
                      className="block text-xs font-semibold text-[#111827]"
                    >
                      {isBn ? 'ক্যাটাগরি *' : 'Category *'}
                    </label>
                    <select
                      id="quick-category"
                      disabled={qUploading}
                      value={qCategory}
                      onChange={(e) => {
                        const nextCat = e.target.value;
                        setQCategory(nextCat);
                        if (nextCat !== '__custom__') {
                          setQSizes(getDefaultSizesForCategory(nextCat));
                        }
                      }}
                      className="w-full min-h-[44px] px-3 py-2 text-sm bg-white border border-gray-300 rounded-xl focus:border-[#065F46] focus:outline-none disabled:bg-gray-50"
                    >
                      {CLOTHING_CATEGORIES.map((cat) => (
                        <option key={cat} value={cat}>
                          {localizeCategory(cat, lang)}
                        </option>
                      ))}
                      <option value="__custom__">
                        {isBn
                          ? '+ নতুন ক্যাটাগরি তৈরি করুন'
                          : '+ Create New Category'}
                      </option>
                    </select>
                    {qCategory === '__custom__' && (
                      <input
                        type="text"
                        required
                        disabled={qUploading}
                        value={qCustomCategory}
                        onChange={(e) => setQCustomCategory(e.target.value)}
                        placeholder={
                          isBn
                            ? 'যেমন: হিজাব, পাঞ্জাবি, ব্যাগ, জুতা'
                            : 'e.g. Hijab, Panjabi, Bags, Shoes'
                        }
                        className="w-full min-h-[44px] px-3.5 py-2 text-sm bg-white border border-[#065F46] rounded-xl focus:outline-none disabled:bg-gray-50"
                      />
                    )}
                    <p className="text-[11px] text-[#6B7280] leading-relaxed">
                      {isBn
                        ? 'আপলোড করলেই পণ্যটি অটোমেটিক এই ক্যাটাগরিতে যুক্ত হবে। হোমপেজের ক্যাটাগরির ছবিগুলো অপরিবর্তিত থাকবে।'
                        : 'Your product automatically appears in this category. Homepage category cover photos remain unchanged.'}
                    </p>
                  </div>

                  {/* Interactive Size Picker */}
                  <div className="p-3.5 rounded-xl bg-[#F9FAFB] border border-gray-200">
                    <SizePicker
                      category={
                        qCategory === '__custom__'
                          ? qCustomCategory.trim()
                          : qCategory
                      }
                      selectedSizes={qSizes}
                      onChange={setQSizes}
                      lang={lang}
                      disabled={qUploading}
                      idPrefix="quick"
                    />
                  </div>

                  {/* Multi-line Product Description */}
                  <div>
                    <div className="flex items-center justify-between gap-2 mb-1.5">
                      <label
                        htmlFor="quick-desc"
                        className="block text-xs font-semibold text-[#111827]"
                      >
                        {isBn
                          ? 'পণ্যের বিবরণ (যে ভাষাতেই লিখুন)'
                          : 'Product Description (Bangla or English)'}
                      </label>
                      <span className="inline-flex items-center gap-1 text-[11px] font-medium text-[#065F46]">
                        <Languages className="w-3.5 h-3.5 shrink-0" />
                        <span>{isBn ? 'অটো EN/বাং' : 'Auto EN/BN'}</span>
                      </span>
                    </div>
                    <textarea
                      id="quick-desc"
                      rows={3}
                      disabled={qUploading}
                      value={qDesc}
                      onChange={(e) => setQDesc(e.target.value)}
                      placeholder={
                        isBn
                          ? 'কাপড়ের মান, ফিটিং, রঙ বা বিশেষ বৈশিষ্ট্য লিখুন। বাংলা, ইংরেজি বা বাংলিশে লিখলেই সাইটের ভাষা অনুযায়ী অটোমেটিক বদলে যাবে।'
                          : 'Describe fabric, fit, feel, or care details. Write in Bangla, English, or Banglish — it auto-translates for both site languages.'
                      }
                      className="w-full px-3.5 py-2.5 text-sm bg-white border border-gray-300 rounded-xl focus:border-[#065F46] focus:outline-none disabled:bg-gray-50 resize-y leading-relaxed"
                    />
                  </div>

                  {/* Image Picker */}
                  <div className="space-y-2">
                    <label className="block text-xs font-semibold text-[#111827]">
                      {isBn
                        ? 'পণ্যের ছবি (সরাসরি Cloudinary-তে আপলোড হবে) *'
                        : 'Product Image (Uploads directly to Cloudinary) *'}
                    </label>
                    <input
                      ref={qFileInputRef}
                      type="file"
                      accept="image/*"
                      disabled={qUploading}
                      onChange={handleQuickImageSelected}
                      className="sr-only"
                      id="quick-image-input"
                    />
                    <label
                      htmlFor="quick-image-input"
                      className="w-full min-h-[84px] border-2 border-dashed border-gray-300 hover:border-[#065F46] rounded-xl flex flex-col items-center justify-center gap-1.5 p-3 cursor-pointer bg-[#F9FAFB] transition-colors text-center"
                    >
                      <ImagePlus className="w-5 h-5 text-[#065F46]" />
                      <span className="text-xs font-semibold text-[#111827]">
                        {qImageFile
                          ? qImageFile.name
                          : isBn
                            ? 'গ্যালারি বা ক্যামেরা থেকে ছবি বেছে নিন'
                            : 'Choose photo from gallery or camera'}
                      </span>
                      <span className="text-[11px] text-[#6B7280]">
                        {isBn
                          ? 'Cloudinary CDN-এ সেভ হয়ে সাথে সাথে প্রিভিউ দেখাবে'
                          : 'Saved to Cloudinary CDN with live storefront preview'}
                      </span>
                    </label>
                    {qImageFile && (
                      <button
                        type="button"
                        disabled={qUploading}
                        onClick={clearQuickImage}
                        className="text-xs font-semibold text-red-600 hover:underline"
                      >
                        {isBn ? 'ছবি বাদ দিন' : 'Remove photo'}
                      </button>
                    )}
                  </div>

                  <button
                    type="submit"
                    disabled={qUploading}
                    className="w-full min-h-[48px] px-5 py-3 rounded-xl bg-[#065F46] hover:bg-[#064E3B] text-white text-sm sm:text-base font-semibold inline-flex items-center justify-center gap-2 transition-colors disabled:opacity-65"
                  >
                    {qUploading ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin" />
                        <span>
                          {isBn
                            ? 'আপলোড ও বাংলা-ইংরেজি অনুবাদ হচ্ছে...'
                            : 'Uploading & auto-translating...'}
                        </span>
                      </>
                    ) : (
                      <>
                        <Upload className="w-4 h-4" />
                        <span>
                          {isBn
                            ? 'Cloudinary-তে আপলোড ও প্রকাশ করুন'
                            : 'Upload to Cloudinary & Publish'}
                        </span>
                      </>
                    )}
                  </button>
                </form>

                {/* Live Storefront Card Preview */}
                <aside className="lg:col-span-5 bg-[#F9FAFB] border border-gray-200 rounded-xl p-4 space-y-3">
                  <p className="text-xs font-semibold text-[#4B5563]">
                    {isBn ? 'লাইভ প্রিভিউ (স্টোরে যেমন দেখাবে)' : 'Live Storefront Preview'}
                  </p>
                  <div className="bg-white border border-gray-200 p-3 space-y-2.5">
                    <div className="relative aspect-square w-full bg-[#F3F4F6] overflow-hidden flex items-center justify-center">
                      {qImagePreview ? (
                        <img
                          src={qImagePreview}
                          alt="Live preview"
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <div className="text-center text-[#6B7280] space-y-1 p-4">
                          <ImagePlus className="w-7 h-7 mx-auto opacity-40" />
                          <p className="text-xs">
                            {isBn ? 'ছবি দিলে এখানে দেখাবে' : 'Selected photo preview'}
                          </p>
                        </div>
                      )}
                      {previewDiscount > 0 && (
                        <span className="absolute top-2.5 left-2.5 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider bg-[#E05248] text-white">
                          {formatDiscountLabel(previewDiscount, lang)}
                        </span>
                      )}
                    </div>
                    <div className="space-y-1">
                      <p className="text-[11px] text-[#6B7280] truncate">
                        {qShopName.trim() ||
                          (isBn ? 'সেলার শপের নাম' : 'Seller Shop Name')}{' '}
                        ·{' '}
                        {localizeCategory(
                          qCategory === '__custom__'
                            ? qCustomCategory.trim() ||
                                (isBn ? 'নতুন ক্যাটাগরি' : 'New Category')
                            : qCategory,
                          lang,
                        )}
                      </p>
                      <h3 className="text-sm font-bold text-[#1A1A1A] leading-snug line-clamp-2">
                        {qProductName.trim() ||
                          (isBn ? 'পণ্যের নাম এখানে দেখাবে' : 'Product Title Preview')}
                      </h3>
                      <p className="font-mono text-sm font-semibold text-[#1A1A1A] flex items-baseline gap-2">
                        <span>{formatBdt(previewPrice || 0)}</span>
                        {previewOriginal && (
                          <span className="text-xs font-normal text-[#6B7280] line-through">
                            {formatBdt(previewOriginal)}
                          </span>
                        )}
                      </p>
                      {qSizes.length > 0 && (
                        <p className="text-[11px] text-[#4B5563]">
                          {isBn ? 'সাইজ:' : 'Sizes:'}{' '}
                          <span className="font-medium text-[#111827]">
                            {qSizes.join(', ')}
                          </span>
                        </p>
                      )}
                      {qDesc.trim() && (
                        <p className="text-[11px] text-[#6B7280] line-clamp-2 leading-relaxed">
                          {qDesc.trim()}
                        </p>
                      )}
                    </div>
                  </div>
                  <div className="flex items-start gap-2 text-[11px] text-[#065F46] leading-relaxed">
                    <ShieldCheck className="w-4 h-4 shrink-0 mt-0.5" />
                    <span>
                      {isBn
                        ? 'আপনার ব্যক্তিগত নাম ও ফোন নম্বর গোপন থাকবে। ওয়েবসাইটে শুধুমাত্র শপের নাম দেখানো হবে।'
                        : 'Your personal name and optional phone remain private. Only the shop name appears publicly.'}
                    </span>
                  </div>
                </aside>
              </div>
            </div>
          ) : tab === 'login' ? (
            <form onSubmit={handleLoginSubmit} className="space-y-4">
              <div>
                <label
                  htmlFor="seller-login-phone"
                  className="block text-xs font-semibold text-[#111827] mb-1.5"
                >
                  {isBn ? 'মোবাইল নম্বর (১১ ডিজিট)' : 'Phone Number (11 digits)'}
                </label>
                <div className="relative">
                  <Phone className="w-4 h-4 text-[#6B7280] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    id="seller-login-phone"
                    type="tel"
                    inputMode="numeric"
                    autoComplete="tel"
                    required
                    value={loginPhone}
                    onChange={(e) => {
                      setLoginPhone(e.target.value);
                      if (error) setError(null);
                    }}
                    placeholder="01XXXXXXXXX"
                    className="w-full min-h-[46px] pl-10 pr-3.5 py-2.5 text-base font-mono bg-white border border-gray-300 rounded-xl focus:border-[#065F46] focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label
                  htmlFor="seller-login-pin"
                  className="block text-xs font-semibold text-[#111827] mb-1.5"
                >
                  {isBn ? '৪ সংখ্যার পিন (PIN)' : '4-Digit PIN'}
                </label>
                <div className="relative">
                  <Lock className="w-4 h-4 text-[#6B7280] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    id="seller-login-pin"
                    type="password"
                    inputMode="numeric"
                    maxLength={4}
                    autoComplete="current-password"
                    required
                    value={loginPin}
                    onChange={(e) => {
                      setLoginPin(e.target.value.replace(/\D/g, '').slice(0, 4));
                      if (error) setError(null);
                    }}
                    placeholder="••••"
                    className="w-full min-h-[46px] pl-10 pr-3.5 py-2.5 text-base font-mono tracking-[0.4em] bg-white border border-gray-300 rounded-xl focus:border-[#065F46] focus:outline-none"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="w-full min-h-[48px] px-4 py-3 rounded-xl bg-[#065F46] hover:bg-[#064E3B] text-white text-sm sm:text-base font-semibold inline-flex items-center justify-center gap-2 transition-colors disabled:opacity-60"
              >
                {submitting && <Loader2 className="w-4 h-4 animate-spin" />}
                <span>
                  {submitting
                    ? isBn
                      ? 'যাচাই করা হচ্ছে...'
                      : 'Signing in...'
                    : isBn
                      ? 'ড্যাশবোর্ডে লগইন করুন'
                      : 'Log In to Dashboard'}
                </span>
              </button>
            </form>
          ) : (
            <form onSubmit={handleRegisterSubmit} className="space-y-4">
              <div>
                <label
                  htmlFor="seller-reg-name"
                  className="block text-xs font-semibold text-[#111827] mb-1.5"
                >
                  {isBn
                    ? 'আপনার পূর্ণ নাম (গোপন থাকবে)'
                    : 'Your Full Name (Private)'}
                </label>
                <div className="relative">
                  <User className="w-4 h-4 text-[#6B7280] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    id="seller-reg-name"
                    type="text"
                    required
                    value={sellerName}
                    onChange={(e) => {
                      setSellerName(e.target.value);
                      if (error) setError(null);
                    }}
                    placeholder={
                      isBn ? 'যেমন: মো. করিম হোসেন' : 'e.g. Karim Hossain'
                    }
                    className="w-full min-h-[46px] pl-10 pr-3.5 py-2.5 text-base bg-white border border-gray-300 rounded-xl focus:border-[#065F46] focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label
                  htmlFor="seller-reg-phone"
                  className="block text-xs font-semibold text-[#111827] mb-1.5"
                >
                  {isBn
                    ? 'মোবাইল নম্বর (১১ ডিজিট · গোপন থাকবে)'
                    : 'Phone Number (11 digits · Private)'}
                </label>
                <div className="relative">
                  <Phone className="w-4 h-4 text-[#6B7280] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    id="seller-reg-phone"
                    type="tel"
                    inputMode="numeric"
                    autoComplete="tel"
                    required
                    value={regPhone}
                    onChange={(e) => {
                      setRegPhone(e.target.value);
                      if (error) setError(null);
                    }}
                    placeholder="01XXXXXXXXX"
                    className="w-full min-h-[46px] pl-10 pr-3.5 py-2.5 text-base font-mono bg-white border border-gray-300 rounded-xl focus:border-[#065F46] focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label
                  htmlFor="seller-reg-shop"
                  className="block text-xs font-semibold text-[#111827] mb-1.5"
                >
                  {isBn
                    ? 'শপের নাম (ক্রেতারা দেখবেন)'
                    : 'Shop Name (Shown Publicly)'}
                </label>
                <div className="relative">
                  <Store className="w-4 h-4 text-[#6B7280] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    id="seller-reg-shop"
                    type="text"
                    required
                    value={shopName}
                    onChange={(e) => {
                      setShopName(e.target.value);
                      if (error) setError(null);
                    }}
                    placeholder={isBn ? 'যেমন: নূর বুটিকস' : 'e.g. Noor Boutiques'}
                    className="w-full min-h-[46px] pl-10 pr-3.5 py-2.5 text-base bg-white border border-gray-300 rounded-xl focus:border-[#065F46] focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label
                  htmlFor="seller-reg-pin"
                  className="block text-xs font-semibold text-[#111827] mb-1.5"
                >
                  {isBn
                    ? '৪ সংখ্যার পিন (PIN) সেট করুন'
                    : 'Set a 4-Digit PIN'}
                </label>
                <div className="relative">
                  <Lock className="w-4 h-4 text-[#6B7280] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    id="seller-reg-pin"
                    type="password"
                    inputMode="numeric"
                    maxLength={4}
                    autoComplete="new-password"
                    required
                    value={regPin}
                    onChange={(e) => {
                      setRegPin(e.target.value.replace(/\D/g, '').slice(0, 4));
                      if (error) setError(null);
                    }}
                    placeholder="••••"
                    className="w-full min-h-[46px] pl-10 pr-3.5 py-2.5 text-base font-mono tracking-[0.4em] bg-white border border-gray-300 rounded-xl focus:border-[#065F46] focus:outline-none"
                  />
                </div>
              </div>

              <div className="flex items-start gap-2 bg-[#ECFDF5] border border-[#065F46]/20 rounded-xl px-3.5 py-2.5 text-xs text-[#065F46] leading-relaxed">
                <ShieldCheck className="w-4 h-4 shrink-0 mt-0.5" />
                <span>
                  {isBn
                    ? 'আপনার আসল নাম ও ফোন নম্বর সম্পূর্ণ গোপন থাকবে। ওয়েবসাইটে শুধুমাত্র শপের নাম দেখানো হবে।'
                    : 'Your personal name and phone number stay strictly private. Only your shop name is shown publicly.'}
                </span>
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="w-full min-h-[48px] px-4 py-3 rounded-xl bg-[#065F46] hover:bg-[#064E3B] text-white text-sm sm:text-base font-semibold inline-flex items-center justify-center gap-2 transition-colors disabled:opacity-60"
              >
                {submitting && <Loader2 className="w-4 h-4 animate-spin" />}
                <span>
                  {submitting
                    ? isBn
                      ? 'অ্যাকাউন্ট তৈরি হচ্ছে...'
                      : 'Creating account...'
                    : isBn
                      ? 'অ্যাকাউন্ট তৈরি করুন'
                      : 'Create Seller Account'}
                </span>
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
