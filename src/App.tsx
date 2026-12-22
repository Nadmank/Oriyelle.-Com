import {useCallback, useEffect, useState} from 'react';
import {
  TOP_NAV_CATEGORIES,
  type ClothingAvailability,
  type ClothingItem,
  type ClothingOrderSelection,
} from './types';
import {fetchClothingWithAutoSeed} from './services/firestoreService';
import {TRANSLATIONS, type Language} from './i18n/translations';
import {ClothingCatalog} from './components/ClothingCatalog';
import {ClothingCheckoutPage} from './components/ClothingCheckoutPage';
import {ProductDetailPage} from './components/ProductDetailPage';
import {AdminDashboard} from './components/AdminDashboard';
import {FloatingWhatsAppButton} from './components/FloatingWhatsAppButton';

type AppRoute = 'clothing' | 'product-detail' | 'checkout' | 'nadman-control';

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
  const normalizedHash = hash.replace(/^#/, '').toLowerCase();

  if (
    normalized === '/nadman-control' ||
    normalized === '/seller-hub' ||
    panelParam === 'nadman-control' ||
    normalizedHash === 'nadman-control'
  ) {
    return {route: 'nadman-control', productId: null};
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
  return {route: 'clothing', productId: null};
}

export default function App() {
  const [initialLocation] = useState(() =>
    resolveRoute(
      window.location.pathname,
      window.location.search,
      window.location.hash,
    ),
  );
  const [route, setRoute] = useState<AppRoute>(initialLocation.route);
  const [selectedCategory, setSelectedCategory] = useState<string>('সব');
  const [activeProductId, setActiveProductId] = useState<string | null>(
    initialLocation.productId,
  );
  const [productInitialSelection, setProductInitialSelection] =
    useState<Partial<ClothingOrderSelection> | null>(null);
  const [checkoutSelection, setCheckoutSelection] =
    useState<ClothingOrderSelection | null>(null);

  const [lang, setLang] = useState<Language>('bn');

  const [clothing, setClothing] = useState<ClothingItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Owner Control Panel auth held strictly in React memory
  const [adminAuthenticated, setAdminAuthenticated] = useState(false);

  const t = TRANSLATIONS[lang];

  const loadCatalogs = async () => {
    setLoading(true);
    setError(null);
    try {
      const loadedClothing = await fetchClothingWithAutoSeed();
      setClothing(loadedClothing);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Could not load catalog from Oriyelle.com.',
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
      nextRoute === 'nadman-control'
        ? '/nadman-control'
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

  const handleSelectNavCategory = (category: string) => {
    setSelectedCategory(category);
    if (route !== 'clothing') {
      navigateTo('clothing');
    } else if (category !== 'সব') {
      window.scrollTo({top: 0, behavior: 'smooth'});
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

  const isStorefront =
    route === 'clothing' || route === 'product-detail' || route === 'checkout';

  const activeProduct = activeProductId
    ? clothing.find((item) => item.id === activeProductId) ?? null
    : null;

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

  return (
    <div className="min-h-screen flex flex-col bg-[#FAFAFA] text-[#18181B]">
      {/* Top Bar: 3-zone header (Wordmark | Clothing Categories | বাংলা / EN) */}
      <header className="sticky top-0 z-30 bg-white/95 backdrop-blur-sm border-b border-zinc-200">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-4 sm:gap-8">
          <button
            type="button"
            onClick={() => handleSelectNavCategory('সব')}
            className="font-display text-xl sm:text-2xl font-semibold tracking-tight text-[#18181B] whitespace-nowrap shrink-0 text-left"
          >
            {t.brandName}
          </button>

          {isStorefront ? (
            <>
              <nav
                aria-label="Clothing categories"
                className="flex items-center gap-4 sm:gap-6 text-xs sm:text-sm font-medium overflow-x-auto no-scrollbar min-w-0"
              >
                {TOP_NAV_CATEGORIES.map((cat) => {
                  const active =
                    route === 'clothing' && selectedCategory === cat.value;
                  return (
                    <button
                      key={cat.value}
                      type="button"
                      onClick={() => handleSelectNavCategory(cat.value)}
                      className={`py-1 border-b-2 transition-colors whitespace-nowrap shrink-0 ${
                        active
                          ? 'text-[#18181B] border-[#6D1D3A]'
                          : 'text-[#52525B] border-transparent hover:text-[#18181B]'
                      }`}
                    >
                      {lang === 'bn' ? cat.labelBn : cat.labelEn}
                    </button>
                  );
                })}
              </nav>

              <div className="shrink-0">
                <div
                  role="group"
                  aria-label="Language switch"
                  className="inline-flex items-center rounded-full bg-zinc-100 p-0.5 border border-zinc-200"
                >
                  <button
                    type="button"
                    onClick={() => setLang('bn')}
                    aria-pressed={lang === 'bn'}
                    className={`px-2.5 py-1 text-xs font-semibold rounded-full transition-colors whitespace-nowrap ${
                      lang === 'bn'
                        ? 'bg-[#6D1D3A] text-white shadow-xs'
                        : 'text-[#52525B] hover:text-[#18181B]'
                    }`}
                  >
                    বাংলা
                  </button>
                  <span
                    aria-hidden="true"
                    className="h-3 w-px bg-zinc-300 mx-0.5"
                  />
                  <button
                    type="button"
                    onClick={() => setLang('en')}
                    aria-pressed={lang === 'en'}
                    className={`px-2.5 py-1 text-xs font-semibold rounded-full transition-colors whitespace-nowrap ${
                      lang === 'en'
                        ? 'bg-[#6D1D3A] text-white shadow-xs'
                        : 'text-[#52525B] hover:text-[#18181B]'
                    }`}
                  >
                    EN
                  </button>
                </div>
              </div>
            </>
          ) : (
            <div className="shrink-0">
              <button
                type="button"
                onClick={() => handleSelectNavCategory('সব')}
                className="px-4 py-2 text-xs sm:text-sm font-medium text-[#18181B] bg-white border border-zinc-300 hover:bg-zinc-50 rounded-lg transition-colors whitespace-nowrap shrink-0"
              >
                {t.nav.backToStorefront}
              </button>
            </div>
          )}
        </div>
      </header>

      {/* Main Workspace */}
      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-10">
        {route === 'clothing' && (
          <ClothingCatalog
            clothing={clothing}
            loading={loading}
            error={error}
            lang={lang}
            selectedCategory={selectedCategory}
            onSelectCategory={setSelectedCategory}
            onRetry={loadCatalogs}
            onOrderClothing={handleOpenClothingProduct}
          />
        )}

        {route === 'product-detail' && (
          <>
            {loading ? (
              <div className="bg-white border border-zinc-200 rounded-2xl p-10 text-center text-sm text-[#52525B]">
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
                onBack={() => navigateTo('clothing')}
                onBuyNow={handleBuyNowFromProduct}
              />
            ) : (
              <div className="bg-white border border-zinc-200 rounded-2xl p-10 text-center space-y-4">
                <p className="text-base font-semibold text-[#18181B]">
                  {lang === 'bn'
                    ? 'পণ্যটি খুঁজে পাওয়া যায়নি'
                    : 'Product not found'}
                </p>
                <button
                  type="button"
                  onClick={() => navigateTo('clothing')}
                  className="px-4 py-2 text-sm font-medium text-white bg-[#6D1D3A] hover:bg-[#53142B] rounded-lg transition-colors"
                >
                  {lang === 'bn'
                    ? 'পোশাক ও কাপড়ের তালিকায় ফিরুন'
                    : 'Back to Catalog'}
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
                  navigateTo('clothing');
                }}
              />
            ) : (
              <div className="bg-white border border-zinc-200 rounded-2xl p-10 text-center space-y-4">
                <p className="text-base font-semibold text-[#18181B]">
                  {lang === 'bn'
                    ? 'চেকআউটের জন্য আগে একটি পণ্য বেছে নিন'
                    : 'Please select a product before checking out'}
                </p>
                <button
                  type="button"
                  onClick={() => navigateTo('clothing')}
                  className="px-4 py-2 text-sm font-medium text-white bg-[#6D1D3A] hover:bg-[#53142B] rounded-lg transition-colors"
                >
                  {lang === 'bn' ? 'পোশাক ও কাপড় দেখুন' : 'Browse Clothing'}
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
          />
        )}
      </main>

      {/* Footer — strictly customer clothing links; Owner Control URL stays hidden */}
      <footer className="border-t border-zinc-200 bg-white mt-12">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-[#52525B]">
          <p>
            © {new Date().getFullYear()} {t.brandName} · {t.nav.footerTagline}
          </p>
          <div className="flex flex-wrap items-center justify-center gap-5">
            {TOP_NAV_CATEGORIES.slice(1).map((cat) => (
              <button
                key={cat.value}
                type="button"
                onClick={() => handleSelectNavCategory(cat.value)}
                className="hover:text-[#18181B] transition-colors whitespace-nowrap"
              >
                {lang === 'bn' ? cat.labelBn : cat.labelEn}
              </button>
            ))}
          </div>
        </div>
      </footer>

      {/* Non-intrusive Floating WhatsApp Button (storefront only) */}
      {isStorefront && <FloatingWhatsAppButton lang={lang} />}
    </div>
  );
}
