import React, {useEffect, useRef, useState} from 'react';
import {
  Check,
  ClipboardList,
  ExternalLink,
  ImagePlus,
  Languages,
  Loader2,
  LogOut,
  MapPin,
  Package,
  Pencil,
  Phone,
  Plus,
  Trash2,
  X,
} from 'lucide-react';
import type {Language} from '../../i18n/translations';
import {
  CLOTHING_CATEGORIES,
  type ClothingItem,
  type OrderStatus,
  type SellerSession,
  type StoreOrder,
} from '../../types';
import {
  createSellerProduct,
  deleteSellerProduct,
  subscribeSellerOrders,
  subscribeSellerProducts,
  translateProductText,
  updateSellerOrderStatus,
  updateSellerProductPrice,
} from '../../services/sellerPortalService';
import {uploadProductImageToCloudinary} from '../../utils/cloudinaryUpload';
import {formatBdt} from '../../utils/imageUtils';
import {localizeCategory, localizeProductName} from '../../i18n/catalogText';
import {OFFICIAL_LOGO_URL} from '../../config/storeConfig';
import {SizePicker, getDefaultSizesForCategory} from './SizePicker';

interface SellerDashboardViewProps {
  seller: SellerSession;
  lang: Language;
  onToggleLang: () => void;
  onLogout: () => void;
}

type DashboardTab = 'products' | 'orders';

const SELLER_ORDER_STEPS: Array<{
  status: Extract<OrderStatus, 'Pending' | 'Confirmed' | 'Delivered'>;
  labelBn: string;
  labelEn: string;
}> = [
  {status: 'Pending', labelBn: 'পেন্ডিং', labelEn: 'Pending'},
  {status: 'Confirmed', labelBn: 'কনফার্মড', labelEn: 'Confirmed'},
  {status: 'Delivered', labelBn: 'ডেলিভার্ড', labelEn: 'Delivered'},
];

export function SellerDashboardView({
  seller,
  lang,
  onToggleLang,
  onLogout,
}: SellerDashboardViewProps) {
  const isBn = lang === 'bn';
  const [activeTab, setActiveTab] = useState<DashboardTab>('products');

  // Real-time data state
  const [products, setProducts] = useState<ClothingItem[]>([]);
  const [productsLoading, setProductsLoading] = useState(true);
  const [productsError, setProductsError] = useState<string | null>(null);

  const [orders, setOrders] = useState<StoreOrder[]>([]);
  const [ordersLoading, setOrdersLoading] = useState(true);
  const [ordersError, setOrdersError] = useState<string | null>(null);

  // Toast feedback
  const [toast, setToast] = useState<string | null>(null);

  // Add Product form state
  const [showAddForm, setShowAddForm] = useState(true);
  const [productName, setProductName] = useState('');
  const [productPrice, setProductPrice] = useState('');
  const [productOriginalPrice, setProductOriginalPrice] = useState('');
  const [productCategory, setProductCategory] = useState<string>(
    CLOTHING_CATEGORIES[1],
  );
  const [customCategory, setCustomCategory] = useState('');
  const [productSizes, setProductSizes] = useState<string[]>(() =>
    getDefaultSizesForCategory(CLOTHING_CATEGORIES[1]),
  );
  const [productDesc, setProductDesc] = useState('');
  const [imageFile, setImageFile] = useState<File | null>(null);
  const [imagePreviewUrl, setImagePreviewUrl] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Inline Edit Price state
  const [editingProductId, setEditingProductId] = useState<string | null>(null);
  const [editingPriceValue, setEditingPriceValue] = useState('');
  const [savingProductId, setSavingProductId] = useState<string | null>(null);

  // Inline Delete Confirmation state
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [deletingProductId, setDeletingProductId] = useState<string | null>(null);

  // Order status update state
  const [updatingOrderId, setUpdatingOrderId] = useState<string | null>(null);

  const showSuccessToast = (msg: string) => {
    setToast(msg);
    window.setTimeout(() => {
      setToast((prev) => (prev === msg ? null : prev));
    }, 3200);
  };

  useEffect(() => {
    setProductsLoading(true);
    setProductsError(null);
    const unsub = subscribeSellerProducts(
      seller.sellerId,
      (list) => {
        setProducts(list);
        setProductsLoading(false);
      },
      (msg) => {
        setProductsError(msg);
        setProductsLoading(false);
      },
    );
    return () => unsub();
  }, [seller.sellerId]);

  useEffect(() => {
    setOrdersLoading(true);
    setOrdersError(null);
    const unsub = subscribeSellerOrders(
      seller.sellerId,
      (list) => {
        setOrders(list);
        setOrdersLoading(false);
      },
      (msg) => {
        setOrdersError(msg);
        setOrdersLoading(false);
      },
    );
    return () => unsub();
  }, [seller.sellerId]);

  useEffect(() => {
    return () => {
      if (imagePreviewUrl) {
        URL.revokeObjectURL(imagePreviewUrl);
      }
    };
  }, [imagePreviewUrl]);

  const handleImageSelected = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setFormError(
        isBn
          ? 'অনুগ্রহ করে একটি ছবির ফাইল বেছে নিন।'
          : 'Please select a valid image file.',
      );
      return;
    }
    if (imagePreviewUrl) {
      URL.revokeObjectURL(imagePreviewUrl);
    }
    setImageFile(file);
    setImagePreviewUrl(URL.createObjectURL(file));
    setFormError(null);
  };

  const resetAddForm = () => {
    setProductName('');
    setProductPrice('');
    setProductOriginalPrice('');
    const nextCat =
      productCategory === '__custom__' ? customCategory.trim() : productCategory;
    setProductSizes(getDefaultSizesForCategory(nextCat));
    setProductDesc('');
    setImageFile(null);
    if (imagePreviewUrl) {
      URL.revokeObjectURL(imagePreviewUrl);
      setImagePreviewUrl(null);
    }
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
    setFormError(null);
  };

  const handleAddProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    const trimmedName = productName.trim();
    const numericPrice = Number(productPrice);

    if (!trimmedName) {
      setFormError(isBn ? 'পণ্যের নাম লিখুন।' : 'Please enter product name.');
      return;
    }
    if (!Number.isFinite(numericPrice) || numericPrice <= 0) {
      setFormError(
        isBn
          ? 'সঠিক বিক্রয়মূল্য (৳) লিখুন।'
          : 'Please enter a valid price in BDT.',
      );
      return;
    }
    if (!imageFile) {
      setFormError(
        isBn
          ? 'পণ্যের একটি ছবি আপলোড করুন।'
          : 'Please choose a product image.',
      );
      return;
    }

    const resolvedCategory =
      productCategory === '__custom__'
        ? customCategory.trim()
        : productCategory;
    if (!resolvedCategory) {
      setFormError(
        isBn
          ? 'নতুন ক্যাটাগরির নাম লিখুন অথবা তালিকা থেকে বেছে নিন।'
          : 'Please enter a new category name or pick one from the list.',
      );
      return;
    }

    setUploading(true);
    try {
      const effectiveSizes =
        productSizes.length > 0
          ? productSizes
          : getDefaultSizesForCategory(resolvedCategory);
      const rawSpecNote = `সাইজ: ${effectiveSizes.join(', ')}`;
      const cleanDesc = productDesc.trim();

      const [secureUrl, translated] = await Promise.all([
        uploadProductImageToCloudinary(imageFile),
        translateProductText({
          name: trimmedName,
          description: cleanDesc,
          specNote: rawSpecNote,
          category: resolvedCategory,
        }),
      ]);

      const parsedOrig = productOriginalPrice.trim()
        ? Number(productOriginalPrice)
        : undefined;
      await createSellerProduct({
        seller,
        name: trimmedName,
        price: numericPrice,
        originalPrice:
          parsedOrig && Number.isFinite(parsedOrig) && parsedOrig > numericPrice
            ? parsedOrig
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
      resetAddForm();
      showSuccessToast(
        translated.translated
          ? isBn
            ? 'বাংলা ও ইংরেজিতে অটোমেটিক প্রকাশ হয়েছে!'
            : 'Published in Bangla & English!'
          : isBn
            ? 'পণ্যটি সফলভাবে যুক্ত হয়েছে!'
            : 'Product added successfully!',
      );
    } catch (err) {
      setFormError(
        err instanceof Error
          ? err.message
          : isBn
            ? 'পণ্য যুক্ত করা যায়নি। আবার চেষ্টা করুন।'
            : 'Could not add product. Please try again.',
      );
    } finally {
      setUploading(false);
    }
  };

  const startEditPrice = (item: ClothingItem) => {
    setEditingProductId(item.id);
    setEditingPriceValue(String(item.price));
    setConfirmDeleteId(null);
  };

  const handleSavePrice = async (productId: string) => {
    const parsed = Number(editingPriceValue);
    if (!Number.isFinite(parsed) || parsed <= 0) {
      setProductsError(
        isBn
          ? 'সঠিক মূল্য (৳) লিখুন।'
          : 'Please enter a valid positive price.',
      );
      return;
    }
    setSavingProductId(productId);
    setProductsError(null);
    try {
      await updateSellerProductPrice(productId, parsed);
      setEditingProductId(null);
      showSuccessToast(isBn ? 'মূল্য আপডেট হয়েছে।' : 'Price updated.');
    } catch (err) {
      setProductsError(
        err instanceof Error
          ? err.message
          : isBn
            ? 'মূল্য আপডেট করা যায়নি।'
            : 'Failed to update price.',
      );
    } finally {
      setSavingProductId(null);
    }
  };

  const handleDeleteProduct = async (productId: string) => {
    setDeletingProductId(productId);
    setProductsError(null);
    try {
      await deleteSellerProduct(productId);
      setConfirmDeleteId(null);
      showSuccessToast(isBn ? 'পণ্যটি মুছে ফেলা হয়েছে।' : 'Product deleted.');
    } catch (err) {
      setProductsError(
        err instanceof Error
          ? err.message
          : isBn
            ? 'পণ্য মুছে ফেলা যায়নি।'
            : 'Failed to delete product.',
      );
    } finally {
      setDeletingProductId(null);
    }
  };

  const handleStatusChange = async (
    orderId: string,
    nextStatus: Extract<OrderStatus, 'Pending' | 'Confirmed' | 'Delivered'>,
  ) => {
    setUpdatingOrderId(orderId);
    setOrdersError(null);
    try {
      await updateSellerOrderStatus(orderId, nextStatus);
      showSuccessToast(
        isBn
          ? `অর্ডার স্ট্যাটাস "${nextStatus}" করা হয়েছে।`
          : `Order marked as ${nextStatus}.`,
      );
    } catch (err) {
      setOrdersError(
        err instanceof Error
          ? err.message
          : isBn
            ? 'স্ট্যাটাস আপডেট করা যায়নি।'
            : 'Failed to update order status.',
      );
    } finally {
      setUpdatingOrderId(null);
    }
  };

  const pendingOrdersCount = orders.filter((o) => o.status === 'Pending').length;

  const statusBadgeClass = (status: OrderStatus) => {
    if (status === 'Delivered') {
      return 'bg-emerald-50 text-emerald-700 border-emerald-200';
    }
    if (status === 'Confirmed') {
      return 'bg-blue-50 text-blue-700 border-blue-200';
    }
    if (status === 'Cancelled') {
      return 'bg-red-50 text-red-700 border-red-200';
    }
    return 'bg-amber-50 text-amber-800 border-amber-200';
  };

  return (
    <div className="min-h-screen bg-[#F9FAFB] text-[#111827] pb-24 md:pb-12">
      {/* Sticky Top Header */}
      <header className="sticky top-0 z-30 bg-white border-b border-gray-200">
        <div className="max-w-4xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <img
              src={OFFICIAL_LOGO_URL}
              alt="Oriyelle.com logo"
              className="w-8 h-8 object-contain mix-blend-multiply shrink-0"
            />
            <div className="min-w-0">
              <h1 className="text-base sm:text-lg font-semibold text-[#111827] truncate">
                {seller.shopName}
              </h1>
              <p className="text-[11px] sm:text-xs font-medium text-[#065F46]">
                {isBn ? 'Oriyelle Merchant' : 'Oriyelle Merchant'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={onToggleLang}
              className="min-h-[44px] px-3 rounded-lg bg-gray-100 hover:bg-gray-200 text-xs font-semibold text-[#111827] transition-colors"
            >
              {isBn ? 'EN' : 'বাং'}
            </button>
            <button
              type="button"
              onClick={onLogout}
              className="min-h-[44px] px-3 sm:px-4 rounded-lg border border-gray-300 bg-white hover:bg-gray-50 text-xs sm:text-sm font-semibold text-[#111827] inline-flex items-center gap-1.5 transition-colors"
            >
              <LogOut className="w-4 h-4 shrink-0" />
              <span>{isBn ? 'লগআউট' : 'Logout'}</span>
            </button>
          </div>
        </div>

        {/* Desktop / Tablet Segmented Tabs */}
        <div className="hidden md:block border-t border-gray-100 bg-white">
          <div className="max-w-4xl mx-auto px-6 flex items-center gap-2 py-2">
            <button
              type="button"
              onClick={() => setActiveTab('products')}
              className={`min-h-[44px] px-5 rounded-xl text-sm font-semibold inline-flex items-center gap-2 transition-colors ${
                activeTab === 'products'
                  ? 'bg-[#065F46] text-white'
                  : 'text-[#4B5563] hover:bg-gray-100'
              }`}
            >
              <Package className="w-4 h-4" />
              <span>{isBn ? 'আমার পণ্য' : 'My Products'}</span>
              <span className="font-mono text-xs opacity-90">
                ({products.length})
              </span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('orders')}
              className={`min-h-[44px] px-5 rounded-xl text-sm font-semibold inline-flex items-center gap-2 transition-colors ${
                activeTab === 'orders'
                  ? 'bg-[#065F46] text-white'
                  : 'text-[#4B5563] hover:bg-gray-100'
              }`}
            >
              <ClipboardList className="w-4 h-4" />
              <span>{isBn ? 'আমার অর্ডার' : 'My Orders'}</span>
              <span className="font-mono text-xs opacity-90">
                ({orders.length})
              </span>
              {pendingOrdersCount > 0 && (
                <span className="px-1.5 py-0.5 text-[11px] font-mono rounded-full bg-amber-400 text-[#111827]">
                  {pendingOrdersCount}
                </span>
              )}
            </button>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="max-w-4xl mx-auto px-4 sm:px-6 pt-5 sm:pt-7 space-y-6">
        {activeTab === 'products' ? (
          <>
            {/* Add New Product Card */}
            <section className="bg-white border border-gray-200 rounded-2xl overflow-hidden">
              <button
                type="button"
                onClick={() => setShowAddForm((prev) => !prev)}
                className="w-full min-h-[56px] px-4 sm:px-6 py-3.5 flex items-center justify-between gap-3 text-left hover:bg-gray-50 transition-colors"
              >
                <div className="flex items-center gap-2.5">
                  <span className="w-8 h-8 rounded-lg bg-[#ECFDF5] text-[#065F46] flex items-center justify-center shrink-0">
                    <Plus className="w-4 h-4" />
                  </span>
                  <h2 className="text-sm sm:text-base font-semibold text-[#111827]">
                    {isBn ? 'নতুন পণ্য যোগ করুন' : 'Add New Product'}
                  </h2>
                </div>
                <span className="text-xs font-semibold text-[#065F46]">
                  {showAddForm
                    ? isBn
                      ? 'বন্ধ করুন'
                      : 'Hide'
                    : isBn
                      ? 'ফর্ম খুলুন'
                      : 'Open'}
                </span>
              </button>

              {showAddForm && (
                <form
                  onSubmit={handleAddProduct}
                  className="px-4 sm:px-6 pb-5 sm:pb-6 pt-2 border-t border-gray-100 space-y-4"
                >
                  {formError && (
                    <div
                      role="alert"
                      className="bg-red-50 border border-red-200 text-red-700 text-xs sm:text-sm font-medium rounded-xl px-3.5 py-2.5"
                    >
                      {formError}
                    </div>
                  )}

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label
                        htmlFor="seller-product-name"
                        className="block text-xs font-semibold text-[#111827] mb-1.5"
                      >
                        {isBn ? 'পণ্যের নাম *' : 'Product Name *'}
                      </label>
                      <input
                        id="seller-product-name"
                        type="text"
                        required
                        disabled={uploading}
                        value={productName}
                        onChange={(e) => setProductName(e.target.value)}
                        placeholder={
                          isBn
                            ? 'যেমন: প্রিমিয়াম সুতি টি-শার্ট'
                            : 'e.g. Premium Cotton T-Shirt'
                        }
                        className="w-full min-h-[46px] px-3.5 py-2.5 text-base bg-white border border-gray-300 rounded-xl focus:border-[#065F46] focus:outline-none disabled:bg-gray-50"
                      />
                    </div>

                    <div>
                      <label
                        htmlFor="seller-product-price"
                        className="block text-xs font-semibold text-[#111827] mb-1.5"
                      >
                        {isBn ? 'মূল্য (টাকা / BDT) *' : 'Price (BDT) *'}
                      </label>
                      <input
                        id="seller-product-price"
                        type="number"
                        inputMode="numeric"
                        min={1}
                        required
                        disabled={uploading}
                        value={productPrice}
                        onChange={(e) => setProductPrice(e.target.value)}
                        placeholder={isBn ? 'যেমন: 1350' : 'e.g. 1350'}
                        className="w-full min-h-[46px] px-3.5 py-2.5 text-base font-mono bg-white border border-gray-300 rounded-xl focus:border-[#065F46] focus:outline-none disabled:bg-gray-50"
                      />
                    </div>
                  </div>

                  <div>
                    <label
                      htmlFor="seller-product-original-price"
                      className="block text-xs font-semibold text-[#111827] mb-1.5"
                    >
                      {isBn
                        ? 'আগের/কাটা দাম (অপশনাল, ছাড়ের জন্য)'
                        : 'Original Price (Optional, for % OFF badge)'}
                    </label>
                    <input
                      id="seller-product-original-price"
                      type="number"
                      inputMode="numeric"
                      min={1}
                      disabled={uploading}
                      value={productOriginalPrice}
                      onChange={(e) => setProductOriginalPrice(e.target.value)}
                      placeholder={isBn ? 'যেমন: 1499' : 'e.g. 1499'}
                      className="w-full min-h-[46px] px-3.5 py-2.5 text-base font-mono bg-white border border-gray-300 rounded-xl focus:border-[#065F46] focus:outline-none disabled:bg-gray-50"
                    />
                  </div>

                  <div className="space-y-2.5">
                    <label
                      htmlFor="seller-product-category"
                      className="block text-xs font-semibold text-[#111827]"
                    >
                      {isBn ? 'ক্যাটাগরি *' : 'Category *'}
                    </label>
                    <select
                      id="seller-product-category"
                      disabled={uploading}
                      value={productCategory}
                      onChange={(e) => {
                        const nextCat = e.target.value;
                        setProductCategory(nextCat);
                        if (nextCat !== '__custom__') {
                          setProductSizes(getDefaultSizesForCategory(nextCat));
                        }
                      }}
                      className="w-full min-h-[46px] px-3.5 py-2.5 text-base bg-white border border-gray-300 rounded-xl focus:border-[#065F46] focus:outline-none disabled:bg-gray-50"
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
                    {productCategory === '__custom__' && (
                      <input
                        type="text"
                        required
                        disabled={uploading}
                        value={customCategory}
                        onChange={(e) => setCustomCategory(e.target.value)}
                        placeholder={
                          isBn
                            ? 'যেমন: হিজাব, পাঞ্জাবি, ব্যাগ, জুতা'
                            : 'e.g. Hijab, Panjabi, Bags, Shoes'
                        }
                        className="w-full min-h-[46px] px-3.5 py-2.5 text-base bg-white border border-[#065F46] rounded-xl focus:outline-none disabled:bg-gray-50"
                      />
                    )}
                    <p className="text-[11px] text-[#6B7280] leading-relaxed">
                      {isBn
                        ? 'প্রকাশ করলেই পণ্যটি অটোমেটিক এই ক্যাটাগরিতে যোগ হবে। হোমপেজের ক্যাটাগরির ছবিগুলো অপরিবর্তিত থাকবে।'
                        : 'Your product automatically appears in this category. Homepage category cover photos remain unchanged.'}
                    </p>
                  </div>

                  {/* Interactive Size Picker */}
                  <div className="p-3.5 rounded-xl bg-[#F9FAFB] border border-gray-200">
                    <SizePicker
                      category={
                        productCategory === '__custom__'
                          ? customCategory.trim()
                          : productCategory
                      }
                      selectedSizes={productSizes}
                      onChange={setProductSizes}
                      lang={lang}
                      disabled={uploading}
                      idPrefix="dashboard"
                    />
                  </div>

                  {/* Multi-line Product Description */}
                  <div>
                    <div className="flex items-center justify-between gap-2 mb-1.5">
                      <label
                        htmlFor="seller-product-desc"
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
                      id="seller-product-desc"
                      rows={3}
                      disabled={uploading}
                      value={productDesc}
                      onChange={(e) => setProductDesc(e.target.value)}
                      placeholder={
                        isBn
                          ? 'কাপড়ের মান, ফিটিং বা বিশেষ তথ্য লিখুন। বাংলা, ইংরেজি বা বাংলিশে লিখলেই সাইটের ভাষা অনুযায়ী বদলে যাবে।'
                          : 'Describe fabric, fit, or key details in Bangla, English, or Banglish — it auto-translates for both site languages.'
                      }
                      className="w-full px-3.5 py-2.5 text-sm sm:text-base bg-white border border-gray-300 rounded-xl focus:border-[#065F46] focus:outline-none disabled:bg-gray-50 resize-y leading-relaxed"
                    />
                  </div>

                  {/* Image Picker + Preview */}
                  <div className="space-y-2">
                    <label className="block text-xs font-semibold text-[#111827]">
                      {isBn
                        ? 'পণ্যের ছবি (অটো-কম্প্রেস হবে) *'
                        : 'Product Image (Auto-compressed) *'}
                    </label>
                    <input
                      ref={fileInputRef}
                      type="file"
                      accept="image/*"
                      disabled={uploading}
                      onChange={handleImageSelected}
                      className="sr-only"
                      id="seller-image-input"
                    />

                    {imagePreviewUrl ? (
                      <div className="flex items-center gap-4 p-3 border border-gray-200 rounded-xl bg-[#F9FAFB]">
                        <img
                          src={imagePreviewUrl}
                          alt="Preview"
                          className="w-20 h-20 rounded-lg object-cover border border-gray-200 shrink-0"
                        />
                        <div className="min-w-0 flex-1 space-y-2">
                          <p className="text-xs text-[#4B5563] truncate">
                            {imageFile?.name}
                          </p>
                          <div className="flex flex-wrap gap-2">
                            <label
                              htmlFor="seller-image-input"
                              className="min-h-[40px] px-3 rounded-lg bg-white border border-gray-300 text-xs font-semibold text-[#111827] inline-flex items-center cursor-pointer hover:bg-gray-50"
                            >
                              {isBn ? 'ছবি পরিবর্তন করুন' : 'Change Photo'}
                            </label>
                            <button
                              type="button"
                              disabled={uploading}
                              onClick={() => {
                                setImageFile(null);
                                if (imagePreviewUrl) {
                                  URL.revokeObjectURL(imagePreviewUrl);
                                  setImagePreviewUrl(null);
                                }
                                if (fileInputRef.current) {
                                  fileInputRef.current.value = '';
                                }
                              }}
                              className="min-h-[40px] px-3 rounded-lg text-xs font-semibold text-red-600 hover:bg-red-50"
                            >
                              {isBn ? 'বাদ দিন' : 'Remove'}
                            </button>
                          </div>
                        </div>
                      </div>
                    ) : (
                      <label
                        htmlFor="seller-image-input"
                        className="w-full min-h-[96px] border-2 border-dashed border-gray-300 hover:border-[#065F46] rounded-xl flex flex-col items-center justify-center gap-2 p-4 cursor-pointer bg-[#F9FAFB] transition-colors text-center"
                      >
                        <ImagePlus className="w-6 h-6 text-[#065F46]" />
                        <span className="text-xs sm:text-sm font-semibold text-[#111827]">
                          {isBn
                            ? 'গ্যালারি বা ক্যামেরা থেকে ছবি বেছে নিন'
                            : 'Choose photo from gallery or camera'}
                        </span>
                        <span className="text-[11px] text-[#6B7280]">
                          {isBn
                            ? 'সর্বোচ্চ ৮০০px প্রস্থে স্বয়ংক্রিয়ভাবে কম্প্রেস হবে'
                            : 'Automatically resized to 800px max JPEG before upload'}
                        </span>
                      </label>
                    )}
                  </div>

                  <button
                    type="submit"
                    disabled={uploading}
                    className="w-full min-h-[48px] px-5 py-3 rounded-xl bg-[#065F46] hover:bg-[#064E3B] text-white text-sm sm:text-base font-semibold inline-flex items-center justify-center gap-2 transition-colors disabled:opacity-65"
                  >
                    {uploading ? (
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
                        <Plus className="w-4 h-4" />
                        <span>{isBn ? 'পণ্য প্রকাশ করুন' : 'Publish Product'}</span>
                      </>
                    )}
                  </button>
                </form>
              )}
            </section>

            {/* Product List */}
            <section className="space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="text-base sm:text-lg font-semibold text-[#111827]">
                  {isBn ? 'আমার পণ্যসমূহ' : 'My Products'} ({products.length})
                </h2>
              </div>

              {productsError && (
                <div
                  role="alert"
                  className="bg-red-50 border border-red-200 text-red-700 text-xs sm:text-sm font-medium rounded-xl px-4 py-3"
                >
                  {productsError}
                </div>
              )}

              {productsLoading ? (
                <div className="bg-white border border-gray-200 rounded-2xl p-8 text-center text-sm text-[#4B5563] inline-flex w-full items-center justify-center gap-2">
                  <Loader2 className="w-4 h-4 animate-spin text-[#065F46]" />
                  <span>{isBn ? 'পণ্য লোড হচ্ছে...' : 'Loading products...'}</span>
                </div>
              ) : products.length === 0 ? (
                <div className="bg-white border border-gray-200 rounded-2xl p-8 text-center space-y-2">
                  <Package className="w-8 h-8 text-gray-400 mx-auto" />
                  <p className="text-sm font-semibold text-[#111827]">
                    {isBn
                      ? 'এখনো কোনো পণ্য যোগ করা হয়নি'
                      : 'No products added yet'}
                  </p>
                  <p className="text-xs text-[#6B7280]">
                    {isBn
                      ? 'উপরের ফর্ম ব্যবহার করে আপনার প্রথম পণ্য প্রকাশ করুন।'
                      : 'Use the form above to publish your first product.'}
                  </p>
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  {products.map((item) => {
                    const isEditing = editingProductId === item.id;
                    const isConfirmingDelete = confirmDeleteId === item.id;
                    const isBusy =
                      savingProductId === item.id ||
                      deletingProductId === item.id;

                    return (
                      <article
                        key={item.id}
                        className="bg-white border border-gray-200 rounded-2xl p-3.5 flex flex-col gap-3"
                      >
                        <div className="flex items-start gap-3">
                          <img
                            src={item.imageUrl}
                            alt={item.name}
                            className="w-20 h-20 rounded-xl object-cover bg-gray-100 border border-gray-200 shrink-0"
                          />
                          <div className="min-w-0 flex-1 space-y-1">
                            <p className="text-[11px] font-medium text-[#6B7280] truncate">
                              {localizeCategory(item.category, lang)}
                            </p>
                            <h3 className="text-sm font-semibold text-[#111827] leading-snug line-clamp-2">
                              {localizeProductName(item.name, lang, item)}
                            </h3>
                            <div className="flex flex-wrap items-baseline justify-between gap-2">
                              <p className="text-base font-mono font-bold text-[#065F46] flex items-baseline gap-1.5">
                                <span>{formatBdt(item.price)}</span>
                                {item.originalPrice &&
                                  item.originalPrice > item.price && (
                                    <span className="text-xs font-normal text-[#6B7280] line-through">
                                      {formatBdt(item.originalPrice)}
                                    </span>
                                  )}
                              </p>
                              <a
                                href={`/product/${encodeURIComponent(item.id)}`}
                                onClick={(e) => {
                                  e.preventDefault();
                                  window.history.pushState(
                                    {},
                                    '',
                                    `/product/${encodeURIComponent(item.id)}`,
                                  );
                                  window.dispatchEvent(new PopStateEvent('popstate'));
                                }}
                                className="text-[11px] font-semibold text-[#065F46] hover:underline inline-flex items-center gap-1"
                              >
                                <ExternalLink className="w-3 h-3" />
                                <span>{isBn ? 'স্টোরে দেখুন' : 'View'}</span>
                              </a>
                            </div>
                          </div>
                        </div>

                        {isEditing ? (
                          <div className="flex items-center gap-2 pt-2 border-t border-gray-100">
                            <input
                              type="number"
                              inputMode="numeric"
                              min={1}
                              value={editingPriceValue}
                              onChange={(e) =>
                                setEditingPriceValue(e.target.value)
                              }
                              aria-label={isBn ? 'নতুন মূল্য' : 'New price'}
                              className="flex-1 min-w-0 min-h-[44px] px-3 text-base font-mono border border-[#065F46] rounded-lg focus:outline-none"
                            />
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => handleSavePrice(item.id)}
                              className="min-h-[44px] px-3.5 rounded-lg bg-[#065F46] text-white text-xs font-semibold inline-flex items-center gap-1 disabled:opacity-60"
                            >
                              {savingProductId === item.id ? (
                                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                              ) : (
                                <Check className="w-3.5 h-3.5" />
                              )}
                              <span>{isBn ? 'সেভ' : 'Save'}</span>
                            </button>
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => setEditingProductId(null)}
                              aria-label={isBn ? 'বাতিল' : 'Cancel'}
                              className="min-w-[44px] min-h-[44px] rounded-lg border border-gray-300 text-[#4B5563] flex items-center justify-center"
                            >
                              <X className="w-4 h-4" />
                            </button>
                          </div>
                        ) : isConfirmingDelete ? (
                          <div className="flex items-center justify-between gap-2 pt-2 border-t border-red-100 bg-red-50 -mx-3.5 -mb-3.5 px-3.5 py-2.5 rounded-b-2xl">
                            <span className="text-xs font-semibold text-red-700">
                              {isBn ? 'নিশ্চিতভাবে মুছবেন?' : 'Delete product?'}
                            </span>
                            <div className="flex items-center gap-2">
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() => handleDeleteProduct(item.id)}
                                className="min-h-[40px] px-3 rounded-lg bg-red-600 text-white text-xs font-semibold disabled:opacity-60"
                              >
                                {deletingProductId === item.id
                                  ? '...'
                                  : isBn
                                    ? 'হ্যাঁ, মুছুন'
                                    : 'Delete'}
                              </button>
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() => setConfirmDeleteId(null)}
                                className="min-h-[40px] px-3 rounded-lg bg-white border border-gray-300 text-xs font-semibold text-[#111827]"
                              >
                                {isBn ? 'না' : 'Cancel'}
                              </button>
                            </div>
                          </div>
                        ) : (
                          <div className="grid grid-cols-2 gap-2 pt-2 border-t border-gray-100">
                            <button
                              type="button"
                              onClick={() => startEditPrice(item)}
                              className="min-h-[44px] px-3 rounded-lg border border-gray-300 bg-white hover:bg-gray-50 text-xs font-semibold text-[#111827] inline-flex items-center justify-center gap-1.5"
                            >
                              <Pencil className="w-3.5 h-3.5" />
                              <span>{isBn ? 'দাম বদলান' : 'Edit Price'}</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setConfirmDeleteId(item.id);
                                setEditingProductId(null);
                              }}
                              className="min-h-[44px] px-3 rounded-lg border border-red-200 bg-red-50 hover:bg-red-100 text-xs font-semibold text-red-700 inline-flex items-center justify-center gap-1.5"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                              <span>{isBn ? 'মুছে ফেলুন' : 'Delete'}</span>
                            </button>
                          </div>
                        )}
                      </article>
                    );
                  })}
                </div>
              )}
            </section>
          </>
        ) : (
          /* Tab 2: My Orders */
          <section className="space-y-4">
            <h2 className="text-base sm:text-lg font-semibold text-[#111827]">
              {isBn ? 'আমার অর্ডারসমূহ' : 'My Orders'} ({orders.length})
            </h2>

            {ordersError && (
              <div
                role="alert"
                className="bg-red-50 border border-red-200 text-red-700 text-xs sm:text-sm font-medium rounded-xl px-4 py-3"
              >
                {ordersError}
              </div>
            )}

            {ordersLoading ? (
              <div className="bg-white border border-gray-200 rounded-2xl p-8 text-center text-sm text-[#4B5563] inline-flex w-full items-center justify-center gap-2">
                <Loader2 className="w-4 h-4 animate-spin text-[#065F46]" />
                <span>{isBn ? 'অর্ডার লোড হচ্ছে...' : 'Loading orders...'}</span>
              </div>
            ) : orders.length === 0 ? (
              <div className="bg-white border border-gray-200 rounded-2xl p-8 text-center space-y-2">
                <ClipboardList className="w-8 h-8 text-gray-400 mx-auto" />
                <p className="text-sm font-semibold text-[#111827]">
                  {isBn
                    ? 'এখনো কোনো অর্ডার আসেনি'
                    : 'No orders received yet'}
                </p>
                <p className="text-xs text-[#6B7280]">
                  {isBn
                    ? 'ক্রেতা আপনার পণ্য অর্ডার করলে সাথে সাথে এখানে দেখা যাবে।'
                    : 'New customer orders for your products will appear here in real time.'}
                </p>
              </div>
            ) : (
              <div className="space-y-4">
                {orders.map((order) => {
                  const lineItems = order.items?.length
                    ? order.items
                    : [
                        {
                          productId: order.itemId,
                          name: order.itemName,
                          sellerName: order.sellerName,
                          imageUrl: order.itemImageUrl,
                          quantity: order.quantity,
                          unitPrice: order.unitPrice,
                          selectedSize: order.selectedSize,
                          selectedColor: order.selectedColor,
                          selectedYards: order.selectedYards,
                        },
                      ];
                  const telHref = `tel:${order.phoneNumber.replace(/[^0-9+]/g, '')}`;

                  return (
                    <article
                      key={order.id}
                      className="bg-white border border-gray-200 rounded-2xl p-4 sm:p-5 space-y-4"
                    >
                      {/* Top Row: Order Number + Status Badge */}
                      <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-gray-100">
                        <div>
                          <span className="font-mono text-sm font-bold text-[#065F46]">
                            {order.orderNumber}
                          </span>
                          <p className="text-[11px] text-[#6B7280]">
                            {new Date(order.createdAt).toLocaleString(
                              isBn ? 'bn-BD' : 'en-US',
                              {
                                dateStyle: 'medium',
                                timeStyle: 'short',
                              },
                            )}
                          </p>
                        </div>
                        <span
                          className={`px-2.5 py-1 rounded-full border text-xs font-semibold ${statusBadgeClass(
                            order.status,
                          )}`}
                        >
                          {order.status}
                        </span>
                      </div>

                      {/* Customer Info + One-Tap Call */}
                      <div className="space-y-2 text-sm">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <p className="font-semibold text-[#111827]">
                            {order.customerName}
                          </p>
                          <a
                            href={telHref}
                            className="min-h-[44px] px-3.5 rounded-xl bg-[#ECFDF5] border border-[#065F46]/25 text-[#065F46] text-xs sm:text-sm font-mono font-semibold inline-flex items-center gap-1.5 hover:bg-[#D1FAE5] transition-colors"
                          >
                            <Phone className="w-4 h-4 shrink-0" />
                            <span>{order.phoneNumber}</span>
                          </a>
                        </div>

                        <div className="flex items-start gap-2 text-xs sm:text-sm text-[#4B5563]">
                          <MapPin className="w-4 h-4 shrink-0 mt-0.5 text-[#065F46]" />
                          <span>{order.fullAddress}</span>
                        </div>
                      </div>

                      {/* Ordered Items */}
                      <div className="bg-[#F9FAFB] border border-gray-200 rounded-xl p-3 space-y-2">
                        {lineItems.map((line, idx) => (
                          <div
                            key={`${line.productId}-${idx}`}
                            className="flex items-center justify-between gap-3 text-xs sm:text-sm"
                          >
                            <div className="min-w-0">
                              <p className="font-medium text-[#111827] truncate">
                                {line.name}
                              </p>
                              <p className="text-[11px] text-[#6B7280]">
                                {isBn ? 'পরিমাণ' : 'Qty'}:{' '}
                                <span className="font-mono font-semibold">
                                  {line.quantity}
                                </span>
                                {line.selectedSize
                                  ? ` · ${line.selectedSize}`
                                  : ''}
                                {line.selectedColor
                                  ? ` · ${line.selectedColor}`
                                  : ''}
                              </p>
                            </div>
                            <span className="font-mono font-semibold text-[#111827] shrink-0">
                              {formatBdt(line.unitPrice * line.quantity)}
                            </span>
                          </div>
                        ))}

                        <div className="pt-2 border-t border-gray-200 space-y-1 text-xs">
                          <div className="flex justify-between text-[#4B5563]">
                            <span>
                              {isBn ? 'ডেলিভারি চার্জ' : 'Delivery Charge'}
                            </span>
                            <span className="font-mono">
                              {formatBdt(order.deliveryCharge)}
                            </span>
                          </div>
                          {order.deliveryCharge === 0 && order.orderGroupId && (
                            <p className="text-[11px] text-[#065F46]">
                              {isBn
                                ? 'একই চেকআউটের প্রথম অর্ডারে ডেলিভারি চার্জ যুক্ত আছে।'
                                : 'Delivery charge is included in the primary order of this checkout.'}
                            </p>
                          )}
                          <div className="flex justify-between text-sm font-bold text-[#111827]">
                            <span>{isBn ? 'মোট বিল (COD)' : 'Total Bill (COD)'}</span>
                            <span className="font-mono text-[#065F46]">
                              {formatBdt(order.totalAmount)}
                            </span>
                          </div>
                        </div>
                      </div>

                      {order.notes && (
                        <p className="text-xs text-[#4B5563] italic">
                          {isBn ? 'নোট:' : 'Note:'} {order.notes}
                        </p>
                      )}

                      {/* Status Action Buttons: Pending → Confirmed → Delivered */}
                      <div className="grid grid-cols-3 gap-2 pt-1">
                        {SELLER_ORDER_STEPS.map((step) => {
                          const isCurrent = order.status === step.status;
                          return (
                            <button
                              key={step.status}
                              type="button"
                              disabled={updatingOrderId === order.id || isCurrent}
                              onClick={() =>
                                handleStatusChange(order.id, step.status)
                              }
                              className={`min-h-[44px] px-2 rounded-xl text-xs font-semibold border transition-colors ${
                                isCurrent
                                  ? 'bg-[#065F46] text-white border-[#065F46]'
                                  : 'bg-white text-[#111827] border-gray-300 hover:border-[#065F46] hover:text-[#065F46]'
                              } disabled:opacity-75`}
                            >
                              {updatingOrderId === order.id && !isCurrent
                                ? '...'
                                : isBn
                                  ? step.labelBn
                                  : step.labelEn}
                            </button>
                          );
                        })}
                      </div>
                    </article>
                  );
                })}
              </div>
            )}
          </section>
        )}
      </main>

      {/* Fixed 2-Tab Mobile Bottom Bar */}
      <nav
        aria-label={isBn ? 'মার্চেন্ট মেনু' : 'Merchant menu'}
        className="md:hidden fixed bottom-0 inset-x-0 z-40 bg-white border-t border-gray-200 grid grid-cols-2 pb-[env(safe-area-inset-bottom)]"
      >
        <button
          type="button"
          onClick={() => setActiveTab('products')}
          className={`min-h-[58px] flex flex-col items-center justify-center gap-0.5 text-xs font-semibold transition-colors ${
            activeTab === 'products' ? 'text-[#065F46]' : 'text-[#6B7280]'
          }`}
        >
          <Package className="w-5 h-5" />
          <span>
            {isBn ? 'আমার পণ্য' : 'Products'} ({products.length})
          </span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('orders')}
          className={`relative min-h-[58px] flex flex-col items-center justify-center gap-0.5 text-xs font-semibold transition-colors ${
            activeTab === 'orders' ? 'text-[#065F46]' : 'text-[#6B7280]'
          }`}
        >
          <ClipboardList className="w-5 h-5" />
          <span>
            {isBn ? 'আমার অর্ডার' : 'Orders'} ({orders.length})
          </span>
          {pendingOrdersCount > 0 && (
            <span className="absolute top-1.5 right-[24%] min-w-[18px] h-[18px] px-1 rounded-full bg-amber-400 text-[#111827] text-[10px] font-mono font-bold flex items-center justify-center">
              {pendingOrdersCount}
            </span>
          )}
        </button>
      </nav>

      {/* Non-blocking Success Toast */}
      {toast && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-20 md:bottom-6 left-1/2 -translate-x-1/2 z-50 bg-[#111827] text-white px-4 py-2.5 rounded-xl shadow-xl text-xs sm:text-sm font-medium inline-flex items-center gap-2 max-w-[92vw]"
        >
          <Check className="w-4 h-4 text-emerald-400 shrink-0" />
          <span>{toast}</span>
        </div>
      )}
    </div>
  );
}
