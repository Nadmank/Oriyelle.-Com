import {useCallback, useEffect, useState} from 'react';
import {
  Check,
  MessageCircle,
  Search,
  ShoppingBag,
  X,
} from 'lucide-react';
import {
  ORDER_PHONE,
  type ClothingAvailability,
  type ClothingItem,
  type ClothingOrderSelection,
} from './types';
import {
  fetchClothingWithAutoSeed,
  fetchOfferSettingsFromFirestore,
  fetchSellerLocationsFromFirestore,
} from './services/firestoreService';
import {TRANSLATIONS, type Language} from './i18n/translations';
import {localizeProductName} from './i18n/catalogText';
import {CartProvider, useCart} from './context/CartContext';
import {StorefrontHome} from './components/StorefrontHome';
import {ClothingCatalog} from './components/ClothingCatalog';
import {ClothingCheckoutPage} from './components/ClothingCheckoutPage';
import {ProductDetailPage} from './components/ProductDetailPage';
import {AdminDashboard} from './components/AdminDashboard';
import {SellerPortal} from './components/seller/SellerPortal';
import {FloatingWhatsAppButton} from './components/FloatingWhatsAppButton';
import {MobileBottomNav} from './components/MobileBottomNav';
import {CartDrawer} from './components/CartDrawer';
import {CodCheckoutModal} from './components/CodCheckoutModal';
import {InfoModal, type PolicyModalKind} from './components/InfoModal';
import {ReportIssueModal} from './components/ReportIssueModal';

type AppRoute =
  | 'home'
  | 'catalog'
  | 'product-detail'
  | 'checkout'
  | 'nadman-control'
  | 'seller';

function resolveRoute(
  pathname: string,
  search = '',
  hash = '',
): {
  route: AppRoute;
  productId: string | null;
} {
  const normalized = pathname.replace(/\/+$/, '') || '/';
  const params = new URLSearchParams(search);
  const panelParam = (params.get('panel') || '').toLowerCase();
  const normalizedHash = hash.replace(/^#/, '').replace(/\/+$/, '').toLowerCase();

  if (
    normalized === '/seller' ||
    normalizedHash === '/seller' ||
    normalizedHash === 'seller'
  ) {
    return {route: 'seller', productId: null};
  }
  if (
    normalized === '/nadman-control' ||
    normalized === '/seller-hub' ||
    panelParam === 'nadman-control' ||
    normalizedHash === 'nadman-control'
  ) {
    return {route: 'nadman-control', productId: null};
  }
  if (normalized === '/catalog') {
    return {route: 'catalog', productId: null};
  }
  if (normalized === '/checkout') {
    return {route: 'checkout', productId: null};
  }
  if (normalized.startsWith('/product/')) {
    const id = decodeURIComponent(normalized.slice('/product/'.length));
    if (id) {
      return {route: 'product-detail', productId: id};
    }
  }
  return {route: 'home', productId: null};
}

function OriyelleAppShell() {
  const [initialLocation] = useState(() =>
    resolveRoute(
      window.location.pathname,
      window.location.search,
      window.location.hash,
    ),
  );
  const [route, setRoute] = useState<AppRoute>(initialLocation.route);
  const [selectedCategory, setSelectedCategory] = useState<string>('সব');
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [activeProductId, setActiveProductId] = useState<string | null>(
    initialLocation.productId,
  );
  const [productInitialSelection, setProductInitialSelection] =
    useState<Partial<ClothingOrderSelection> | null>(null);
  const [checkoutSelection, setCheckoutSelection] =
    useState<ClothingOrderSelection | null>(null);
  const [codModalOpen, setCodModalOpen] = useState(false);
  const [policyModal, setPolicyModal] = useState<PolicyModalKind>(null);
  const [issueModalOpen, setIssueModalOpen] = useState(false);

  const [lang, setLang] = useState<Language>('bn');

  const [clothing, setClothing] = useState<ClothingItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Owner Control Panel auth held strictly in React memory
  const [adminAuthenticated, setAdminAuthenticated] = useState(false);

  const {
    totalItems,
    offerSettings,
    setOfferSettings,
    sellerLocations,
    setSellerLocations,
    openCart,
    closeCart,
    toastText,
    dismissToast,
  } = useCart();
  const t = TRANSLATIONS[lang];

  const loadCatalogs = async () => {
    setLoading(true);
    setError(null);
    try {
      const [loadedClothing, loadedOffer, loadedSellerLocations] =
        await Promise.all([
          fetchClothingWithAutoSeed(),
          fetchOfferSettingsFromFirestore(),
          fetchSellerLocationsFromFirestore(),
        ]);
      setClothing(loadedClothing);
      setOfferSettings(loadedOffer);
      setSellerLocations(loadedSellerLocations);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Could not load catalog from Oriyelle.',
      );
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadCatalogs();
  }, []);

  const navigateTo = useCallback((nextRoute: AppRoute, productId?: string) => {
    const targetPath =
      nextRoute === 'seller'
        ? '/seller'
        : nextRoute === 'nadman-control'
          ? '/nadman-control'
          : nextRoute === 'catalog'
            ? '/catalog'
            : nextRoute === 'checkout'
              ? '/checkout'
              : nextRoute === 'product-detail' && productId
                ? `/product/${encodeURIComponent(productId)}`
                : '/';
    if (window.location.pathname !== targetPath) {
      window.history.pushState({}, '', targetPath);
    }
    if (productId) {
      setActiveProductId(productId);
    }
    setRoute(nextRoute);
    window.scrollTo({top: 0, behavior: 'smooth'});
  }, []);

  useEffect(() => {
    const handleRouteChange = () => {
      const resolved = resolveRoute(
        window.location.pathname,
        window.location.search,
        window.location.hash,
      );
      setRoute(resolved.route);
      if (resolved.productId) {
        setActiveProductId(resolved.productId);
      }
    };
    window.addEventListener('popstate', handleRouteChange);
    window.addEventListener('hashchange', handleRouteChange);
    return () => {
      window.removeEventListener('popstate', handleRouteChange);
      window.removeEventListener('hashchange', handleRouteChange);
    };
  }, []);

  const jumpToHomeSection = (sectionId?: string) => {
    setSearchOpen(false);
    if (route !== 'home') {
      navigateTo('home');
      if (sectionId) {
        window.setTimeout(() => {
          document
            .getElementById(sectionId)
            ?.scrollIntoView({behavior: 'smooth', block: 'start'});
        }, 120);
      }
      return;
    }
    if (!sectionId) {
      window.scrollTo({top: 0, behavior: 'smooth'});
    } else {
      document
        .getElementById(sectionId)
        ?.scrollIntoView({behavior: 'smooth', block: 'start'});
    }
  };

  const handleOpenCategory = (category: string) => {
    setSelectedCategory(category);
    setSearchOpen(false);
    navigateTo('catalog');
  };

  const handleSearchInput = (value: string) => {
    setSearchQuery(value);
    if (value.trim() && route !== 'catalog') {
      setSelectedCategory('সব');
      navigateTo('catalog');
    }
  };

  const handleOpenClothingProduct = (selection: ClothingOrderSelection) => {
    setProductInitialSelection(selection);
    navigateTo('product-detail', selection.item.id);
  };

  const handleBuyNowFromProduct = (selection: ClothingOrderSelection) => {
    setProductInitialSelection(selection);
    setCheckoutSelection(selection);
    navigateTo('checkout', selection.item.id);
  };

  const isStorefront = route !== 'nadman-control' && route !== 'seller';
  const activeProduct = activeProductId
    ? clothing.find((item) => item.id === activeProductId) ?? null
    : null;

  const cleanPhone = ORDER_PHONE.replace(/[^0-9]/g, '');
  const whatsappPhone = cleanPhone.startsWith('880')
    ? cleanPhone
    : cleanPhone.startsWith('0')
      ? `88${cleanPhone}`
      : `880${cleanPhone}`;
  const localPhone = cleanPhone.startsWith('880')
    ? cleanPhone.slice(2)
    : cleanPhone;
  const supportWhatsAppUrl = `https://wa.me/${whatsappPhone}?text=${encodeURIComponent(
    lang === 'bn'
      ? 'হ্যালো Oriyelle.com! আমি অর্ডার বা পণ্য সম্পর্কে জানতে চাই।'
      : 'Hello Oriyelle.com! I would like support with an order.',
  )}`;

  const handleClothingAdded = (newItem: ClothingItem) => {
    setClothing((prev) => [newItem, ...prev]);
  };

  const handleClothingUpdated = (
    id: string,
    nextPrice: number,
    availability: ClothingAvailability,
  ) => {
    setClothing((prev) =>
      prev.map((item) =>
        item.id === id ? {...item, price: nextPrice, availability} : item,
      ),
    );
  };

  const handleClothingAvailabilityChanged = (
    id: string,
    availability: ClothingAvailability,
  ) => {
    setClothing((prev) =>
      prev.map((item) => (item.id === id ? {...item, availability} : item)),
    );
  };

  const handleClothingDeleted = (id: string) => {
    setClothing((prev) => prev.filter((item) => item.id !== id));
  };

  if (route === 'seller') {
    return <SellerPortal />;
  }

  return (
    <div className="min-h-screen flex flex-col bg-[#F9FAFB] text-[#111827] overflow-x-clip">
      {/* Sticky Navigation Bar — 3 clean zones */}
      <header className="sticky top-0 z-30 bg-white/95 backdrop-blur-sm border-b border-gray-200">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-14 sm:h-16 flex items-center justify-between gap-2 sm:gap-8">
          {/* Left: Brand Logo */}
          <button
            type="button"
            onClick={() => jumpToHomeSection()}
            className="font-display text-lg sm:text-2xl font-semibold tracking-tight text-[#111827] whitespace-nowrap shrink-0 py-1"
          >
            Oriyelle.com
          </button>

          {isStorefront ? (
            <>
              {/* Center: Navigation Links */}
              <nav
                aria-label="Primary navigation"
                className="hidden md:flex items-center gap-4 lg:gap-6 text-xs lg:text-sm font-medium text-[#4B5563]"
              >
                <button
                  type="button"
                  onClick={() => jumpToHomeSection()}
                  className={`py-1 border-b-2 transition-colors whitespace-nowrap shrink-0 ${
                    route === 'home'
                      ? 'text-[#111827] border-[#065F46]'
                      : 'border-transparent hover:text-[#111827]'
                  }`}
                >
                  {lang === 'bn' ? 'হোম' : 'Home'}
                </button>
                <button
                  type="button"
                  onClick={() => handleOpenCategory('ছেলেদের পোশাক')}
                  className={`py-1 border-b-2 transition-colors whitespace-nowrap shrink-0 ${
                    route === 'catalog' && selectedCategory === 'ছেলেদের পোশাক'
                      ? 'text-[#111827] border-[#065F46]'
                      : 'border-transparent hover:text-[#111827]'
                  }`}
                >
                  {lang === 'bn' ? 'ছেলেদের কালেকশন' : 'Men'}
                </button>
                <button
                  type="button"
                  onClick={() => handleOpenCategory('মেয়েদের ওড়না')}
                  className={`py-1 border-b-2 transition-colors whitespace-nowrap shrink-0 ${
                    route === 'catalog' && selectedCategory === 'মেয়েদের ওড়না'
                      ? 'text-[#111827] border-[#065F46]'
                      : 'border-transparent hover:text-[#111827]'
                  }`}
                >
                  {lang === 'bn' ? 'মেয়েদের কালেকশন' : 'Women'}
                </button>
                <button
                  type="button"
                  onClick={() => handleOpenCategory('শীতের পোশাক')}
                  className={`py-1 border-b-2 transition-colors whitespace-nowrap shrink-0 ${
                    route === 'catalog' && selectedCategory === 'শীতের পোশাক'
                      ? 'text-[#111827] border-[#065F46]'
                      : 'border-transparent hover:text-[#111827]'
                  }`}
                >
                  {lang === 'bn' ? 'শীতের পোশাক' : 'Winter'}
                </button>
                <button
                  type="button"
                  onClick={() => handleOpenCategory('থান/গজ কাপড়')}
                  className={`py-1 border-b-2 transition-colors whitespace-nowrap shrink-0 ${
                    route === 'catalog' && selectedCategory === 'থান/গজ কাপড়'
                      ? 'text-[#111827] border-[#065F46]'
                      : 'border-transparent hover:text-[#111827]'
                  }`}
                >
                  {lang === 'bn' ? 'গজ কাপড় ও ওড়না' : 'Fabrics'}
                </button>
              </nav>

              {/* Right: Search, Language Toggle (EN / বাং), Cart with counter */}
              <div className="flex items-center gap-1 sm:gap-3 shrink-0">
                <button
                  type="button"
                  onClick={() => setSearchOpen((prev) => !prev)}
                  aria-label={lang === 'bn' ? 'পণ্য খুঁজুন' : 'Search products'}
                  className="min-w-[40px] min-h-[40px] flex items-center justify-center text-[#4B5563] hover:text-[#111827] hover:bg-gray-100 rounded-lg transition-colors"
                >
                  {searchOpen ? (
                    <X className="w-5 h-5" />
                  ) : (
                    <Search className="w-5 h-5" />
                  )}
                </button>

                <button
                  type="button"
                  onClick={() => setLang((prev) => (prev === 'bn' ? 'en' : 'bn'))}
                  aria-label="Toggle language"
                  className="min-h-[36px] px-2.5 py-1.5 text-xs font-semibold text-[#111827] bg-gray-100 hover:bg-gray-200 rounded-md transition-colors whitespace-nowrap shrink-0"
                >
                  {lang === 'bn' ? 'EN / বাং' : 'বাং / EN'}
                </button>

                <button
                  type="button"
                  onClick={openCart}
                  aria-label={lang === 'bn' ? 'শপিং ব্যাগ খুলুন' : 'Open cart'}
                  className="relative min-w-[40px] min-h-[40px] flex items-center justify-center text-[#111827] hover:bg-gray-100 rounded-lg transition-colors"
                >
                  <ShoppingBag className="w-5 h-5" />
                  <span className="absolute top-0.5 right-0.5 min-w-[17px] h-[17px] px-1 rounded-full bg-[#065F46] text-white text-[10px] font-mono font-semibold flex items-center justify-center tabular-nums">
                    {totalItems}
                  </span>
                </button>
              </div>
            </>
          ) : (
            <div className="shrink-0">
              <button
                type="button"
                onClick={() => jumpToHomeSection()}
                className="px-3 sm:px-4 py-2 min-h-[40px] text-xs sm:text-sm font-medium text-[#111827] bg-white border border-gray-300 hover:bg-gray-50 rounded-lg transition-colors whitespace-nowrap shrink-0"
              >
                {t.nav.backToStorefront}
              </button>
            </div>
          )}
        </div>

        {/* Expandable Inline Search Bar */}
        {isStorefront && searchOpen && (
          <div className="border-t border-gray-100 bg-white">
            <div className="max-w-3xl mx-auto px-4 sm:px-6 py-3">
              <div className="relative">
                <Search className="w-4 h-4 text-[#4B5563] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="search"
                  autoFocus
                  value={searchQuery}
                  onChange={(e) => handleSearchInput(e.target.value)}
                  placeholder={
                    lang === 'bn'
                      ? 'শীতের হুডি, টি-শার্ট, শার্ট, প্যান্ট, ওড়না বা গজ কাপড় খুঁজুন...'
                      : 'Search hoodie, t-shirt, shirt, pant, orna, or fabric...'
                  }
                  className="w-full pl-10 pr-4 py-2.5 min-h-[44px] text-base sm:text-sm bg-[#F9FAFB] border border-gray-200 rounded-lg focus:border-[#065F46] focus:outline-none"
                />
              </div>
            </div>
          </div>
        )}
      </header>

      {/* Main Content */}
      <main
        className={`flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 ${
          isStorefront ? 'pb-24 md:pb-16' : 'pb-12'
        } ${route === 'home' ? 'pt-0 sm:pt-6' : 'pt-5 sm:pt-10'}`}
      >
        {route === 'home' && (
          <StorefrontHome
            clothing={clothing}
            loading={loading}
            error={error}
            lang={lang}
            onRetry={loadCatalogs}
            onSelectCategory={handleOpenCategory}
            onViewAll={() => handleOpenCategory('সব')}
            onOpenProduct={handleOpenClothingProduct}
          />
        )}

        {route === 'catalog' && (
          <ClothingCatalog
            clothing={clothing}
            loading={loading}
            error={error}
            lang={lang}
            selectedCategory={selectedCategory}
            searchQuery={searchQuery}
            onSearchChange={setSearchQuery}
            onSelectCategory={setSelectedCategory}
            onBackHome={() => jumpToHomeSection()}
            onRetry={loadCatalogs}
            onOrderClothing={handleOpenClothingProduct}
          />
        )}

        {route === 'product-detail' && (
          <>
            {loading ? (
              <div className="bg-white border border-gray-200 rounded-2xl p-10 text-center text-sm text-[#4B5563]">
                {lang === 'bn' ? 'পণ্যের তথ্য লোড হচ্ছে...' : 'Loading product...'}
              </div>
            ) : activeProduct ? (
              <ProductDetailPage
                item={activeProduct}
                initialSelection={
                  productInitialSelection?.item?.id === activeProduct.id
                    ? productInitialSelection
                    : null
                }
                lang={lang}
                onBack={() => navigateTo('catalog')}
                onBuyNow={handleBuyNowFromProduct}
              />
            ) : (
              <div className="bg-white border border-gray-200 rounded-2xl p-10 text-center space-y-4">
                <p className="text-base font-semibold text-[#111827]">
                  {lang === 'bn'
                    ? 'পণ্যটি খুঁজে পাওয়া যায়নি'
                    : 'Product not found'}
                </p>
                <button
                  type="button"
                  onClick={() => navigateTo('home')}
                  className="px-4 py-2 text-sm font-medium text-white bg-[#065F46] hover:bg-[#064E3B] rounded-lg transition-colors"
                >
                  {lang === 'bn' ? 'হোমপেজে ফিরুন' : 'Back to Home'}
                </button>
              </div>
            )}
          </>
        )}

        {route === 'checkout' && (
          <>
            {checkoutSelection ? (
              <ClothingCheckoutPage
                selection={checkoutSelection}
                lang={lang}
                onBackToProduct={() =>
                  navigateTo('product-detail', checkoutSelection.item.id)
                }
                onBackToCatalog={() => {
                  setCheckoutSelection(null);
                  navigateTo('home');
                }}
              />
            ) : (
              <div className="bg-white border border-gray-200 rounded-2xl p-10 text-center space-y-4">
                <p className="text-base font-semibold text-[#111827]">
                  {lang === 'bn'
                    ? 'চেকআউটের জন্য আগে একটি পণ্য বেছে নিন'
                    : 'Please select a product before checking out'}
                </p>
                <button
                  type="button"
                  onClick={() => navigateTo('home')}
                  className="px-4 py-2 text-sm font-medium text-white bg-[#065F46] hover:bg-[#064E3B] rounded-lg transition-colors"
                >
                  {lang === 'bn' ? 'হোমপেজে ফিরুন' : 'Back to Home'}
                </button>
              </div>
            )}
          </>
        )}

        {route === 'nadman-control' && (
          <AdminDashboard
            clothing={clothing}
            authenticated={adminAuthenticated}
            onUnlock={() => setAdminAuthenticated(true)}
            onLock={() => setAdminAuthenticated(false)}
            onRefreshCatalog={loadCatalogs}
            onClothingAdded={handleClothingAdded}
            onClothingUpdated={handleClothingUpdated}
            onClothingAvailabilityChanged={handleClothingAvailabilityChanged}
            onClothingDeleted={handleClothingDeleted}
            offerSettings={offerSettings}
            onOfferSettingsChanged={setOfferSettings}
            sellerLocations={sellerLocations}
            onSellerLocationsChanged={setSellerLocations}
          />
        )}
      </main>

      {/* Comprehensive 3-Column Footer */}
      {isStorefront && (
        <footer className="border-t border-gray-200 bg-white mt-6 sm:mt-8 pb-24 md:pb-12">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 sm:py-14">
            <div className="grid grid-cols-1 md:grid-cols-3 gap-8 sm:gap-10">
              {/* Column 1: Brand summary & social links */}
              <div className="space-y-4">
                <button
                  type="button"
                  onClick={() => jumpToHomeSection()}
                  className="font-display text-2xl font-semibold text-[#111827]"
                >
                  Oriyelle.com
                </button>
                <p className="text-sm text-[#4B5563] leading-relaxed max-w-xs">
                  {lang === 'bn'
                    ? 'Oriyelle.com - আপনার বিশ্বস্ত অনলাইন ফ্যাশন ও ফ্যাব্রিক স্টোর।'
                    : 'Oriyelle.com - Your trusted online fashion & fabric store.'}
                </p>
                <div className="flex items-center gap-4 text-sm font-medium">
                  <a
                    href="https://facebook.com"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-[#4B5563] hover:text-[#065F46] transition-colors"
                  >
                    Facebook
                  </a>
                  <span aria-hidden="true" className="text-gray-300">
                    ·
                  </span>
                  <a
                    href={supportWhatsAppUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-[#4B5563] hover:text-[#065F46] transition-colors"
                  >
                    WhatsApp
                  </a>
                </div>
              </div>

              {/* Column 2: Customer Care */}
              <div className="space-y-3.5">
                <h3 className="text-sm font-semibold text-[#111827]">
                  {lang === 'bn' ? 'গ্রাহক সেবা' : 'Customer Care'}
                </h3>
                <ul className="space-y-0.5">
                  <li>
                    <button
                      type="button"
                      onClick={() => setPolicyModal('size-guide')}
                      className="text-sm text-slate-700 hover:text-emerald-800 py-1.5 block text-left transition-colors"
                    >
                      {lang === 'bn' ? 'সাইজ গাইড' : 'Size Guide'}
                    </button>
                  </li>
                  <li>
                    <button
                      type="button"
                      onClick={() => setPolicyModal('return')}
                      className="text-sm text-slate-700 hover:text-emerald-800 py-1.5 block text-left transition-colors"
                    >
                      {lang === 'bn' ? 'রিটার্ন পলিসি' : 'Return Policy'}
                    </button>
                  </li>
                  <li>
                    <button
                      type="button"
                      onClick={() => setPolicyModal('delivery')}
                      className="text-sm text-slate-700 hover:text-emerald-800 py-1.5 block text-left transition-colors"
                    >
                      {lang === 'bn'
                        ? 'ডেলিভারি চার্জ তথ্য'
                        : 'Delivery Charge Info'}
                    </button>
                  </li>
                  <li>
                    <button
                      type="button"
                      onClick={() => setIssueModalOpen(true)}
                      className="text-sm text-slate-700 hover:text-emerald-800 py-1.5 block text-left transition-colors"
                    >
                      {lang === 'bn'
                        ? 'পণ্য নিয়ে অভিযোগ জানান'
                        : 'Report an Issue'}
                    </button>
                  </li>
                  <li>
                    <button
                      type="button"
                      onClick={() => setPolicyModal('privacy')}
                      className="text-sm text-slate-700 hover:text-emerald-800 py-1.5 block text-left transition-colors"
                    >
                      {lang === 'bn' ? 'প্রাইভেসি পলিসি' : 'Privacy Policy'}
                    </button>
                  </li>
                </ul>
              </div>

              {/* Column 3: Direct Contact & WhatsApp Order Support */}
              <div className="space-y-3.5">
                <h3 className="text-sm font-semibold text-[#111827]">
                  {lang === 'bn' ? 'যোগাযোগ ও সাপোর্ট' : 'Direct Contact'}
                </h3>
                <div className="space-y-1.5 text-sm text-[#4B5563]">
                  <p>
                    {lang === 'bn'
                      ? 'গাজীপুর, বাংলাদেশ'
                      : 'Gazipur, Bangladesh'}
                  </p>
                  <p className="font-mono text-[#111827]">{localPhone}</p>
                  <p>oriyelle.com</p>
                </div>
                <a
                  href={supportWhatsAppUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-2 px-4 py-2.5 text-xs sm:text-sm font-semibold text-white bg-[#065F46] hover:bg-[#064E3B] rounded-lg transition-colors"
                >
                  <MessageCircle className="w-4 h-4 shrink-0" />
                  <span>
                    {lang === 'bn'
                      ? 'WhatsApp অর্ডার সাপোর্ট'
                      : 'WhatsApp Order Support'}
                  </span>
                </a>
              </div>
            </div>

            <div className="mt-10 pt-6 border-t border-gray-100 flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-[#4B5563]">
              <p>
                © {new Date().getFullYear()} Oriyelle.com.{' '}
                {lang === 'bn' ? 'সর্বস্বত্ব সংরক্ষিত।' : 'All rights reserved.'}
              </p>
              <p>
                {lang === 'bn'
                  ? 'ক্যাশ অন ডেলিভারি · শুধুমাত্র গাজীপুর'
                  : 'Cash on Delivery · Gazipur Only'}
              </p>
            </div>
          </div>
        </footer>
      )}

      {/* Non-blocking Add-to-Cart Toast */}
      {toastText && isStorefront && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-20 left-1/2 -translate-x-1/2 z-50 flex items-center gap-3 bg-[#111827] text-white px-4 py-2.5 rounded-lg shadow-xl max-w-[92vw]"
        >
          <Check className="w-4 h-4 text-emerald-400 shrink-0" />
          <span className="text-xs sm:text-sm truncate max-w-[200px] sm:max-w-xs">
            {lang === 'bn'
              ? `"${toastText}" ব্যাগে যুক্ত হয়েছে`
              : `Added "${localizeProductName(toastText, 'en')}" to bag`}
          </span>
          <button
            type="button"
            onClick={() => {
              dismissToast();
              openCart();
            }}
            className="text-xs font-semibold text-emerald-300 hover:text-emerald-200 whitespace-nowrap shrink-0 underline underline-offset-2"
          >
            {lang === 'bn' ? 'ব্যাগ দেখুন' : 'View Bag'}
          </button>
        </div>
      )}

      {/* Slide-Over Cart Drawer */}
      <CartDrawer
        lang={lang}
        onProceedToOrder={() => {
          closeCart();
          setCodModalOpen(true);
        }}
      />

      {/* Cash-on-Delivery Checkout Modal */}
      <CodCheckoutModal
        isOpen={codModalOpen}
        lang={lang}
        onClose={() => setCodModalOpen(false)}
      />

      {/* Footer Policy Info Modal */}
      <InfoModal
        kind={policyModal}
        lang={lang}
        onClose={() => setPolicyModal(null)}
        onReportIssue={() => {
          setPolicyModal(null);
          setIssueModalOpen(true);
        }}
      />

      {/* Quick WhatsApp Report an Issue Modal */}
      <ReportIssueModal
        isOpen={issueModalOpen}
        lang={lang}
        onClose={() => setIssueModalOpen(false)}
      />

      {/* Floating WhatsApp Button (desktop storefront only — mobile uses bottom nav Support tab) */}
      {isStorefront && <FloatingWhatsAppButton lang={lang} />}

      {/* Fixed 4-Tab Mobile Bottom Navigation Bar (storefront only) */}
      {isStorefront && (
        <MobileBottomNav
          lang={lang}
          activeTab={
            route === 'home'
              ? 'home'
              : route === 'catalog'
                ? 'catalog'
                : 'other'
          }
          totalItems={totalItems}
          supportUrl={supportWhatsAppUrl}
          onHome={() => jumpToHomeSection()}
          onCategories={() => handleOpenCategory('সব')}
          onOpenCart={openCart}
        />
      )}
    </div>
  );
}

export default function App() {
  return (
    <CartProvider>
      <OriyelleAppShell />
    </CartProvider>
  );
}
