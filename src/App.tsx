import {Suspense, lazy, useCallback, useEffect, useState} from 'react';
import {
  Check,
  Facebook,
  Mail,
  Menu,
  MessageCircle,
  Search,
  ShoppingBag,
  User,
  X,
} from 'lucide-react';
import {
  ORDER_PHONE,
  type ClothingAvailability,
  type ClothingItem,
  type ClothingOrderSelection,
} from './types';
import {
  OFFICIAL_FACEBOOK_URL,
  OFFICIAL_LOGO_URL,
  SUPPORT_EMAIL,
} from './config/storeConfig';
import {fetchCatalogBootstrap} from './services/firestoreService';
import {readCatalogCache, writeCatalogCache} from './utils/catalogCache';
import {TRANSLATIONS, type Language} from './i18n/translations';
import {localizeProductName} from './i18n/catalogText';
import {CartProvider, useCart} from './context/CartContext';
import {StorefrontHome} from './components/StorefrontHome';
import {FloatingWhatsAppButton} from './components/FloatingWhatsAppButton';
import {MobileBottomNav} from './components/MobileBottomNav';
import type {PolicyModalKind} from './components/InfoModal';
import {ScrollReveal} from './components/ScrollReveal';
import {StorefrontInstallButton} from './components/StorefrontInstallButton';

const ClothingCatalog = lazy(() =>
  import('./components/ClothingCatalog').then((m) => ({
    default: m.ClothingCatalog,
  })),
);
const ClothingCheckoutPage = lazy(() =>
  import('./components/ClothingCheckoutPage').then((m) => ({
    default: m.ClothingCheckoutPage,
  })),
);
const ProductDetailPage = lazy(() =>
  import('./components/ProductDetailPage').then((m) => ({
    default: m.ProductDetailPage,
  })),
);
const AdminDashboard = lazy(() =>
  import('./components/AdminDashboard').then((m) => ({
    default: m.AdminDashboard,
  })),
);
const SellerPortal = lazy(() =>
  import('./components/seller/SellerPortal').then((m) => ({
    default: m.SellerPortal,
  })),
);
const CartDrawer = lazy(() =>
  import('./components/CartDrawer').then((m) => ({default: m.CartDrawer})),
);
const CodCheckoutModal = lazy(() =>
  import('./components/CodCheckoutModal').then((m) => ({
    default: m.CodCheckoutModal,
  })),
);
const InfoModal = lazy(() =>
  import('./components/InfoModal').then((m) => ({default: m.InfoModal})),
);
const ReportIssueModal = lazy(() =>
  import('./components/ReportIssueModal').then((m) => ({
    default: m.ReportIssueModal,
  })),
);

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
  category: string | null;
} {
  const normalized = pathname.replace(/\/+$/, '') || '/';
  const params = new URLSearchParams(search);
  const panelParam = (params.get('panel') || '').toLowerCase();
  const categoryParam = params.get('category')?.trim() || null;
  const normalizedHash = hash.replace(/^#/, '').replace(/\/+$/, '').toLowerCase();

  if (
    normalized === '/seller' ||
    normalized.startsWith('/seller/') ||
    normalizedHash === '/seller' ||
    normalizedHash.startsWith('/seller/') ||
    normalizedHash === 'seller'
  ) {
    return {route: 'seller', productId: null, category: null};
  }
  if (
    normalized === '/nadman-control' ||
    normalized === '/seller-hub' ||
    panelParam === 'nadman-control' ||
    normalizedHash === 'nadman-control'
  ) {
    return {route: 'nadman-control', productId: null, category: null};
  }
  if (normalized === '/catalog') {
    return {route: 'catalog', productId: null, category: categoryParam};
  }
  if (normalized === '/checkout') {
    return {route: 'checkout', productId: null, category: null};
  }
  if (normalized.startsWith('/product/')) {
    const id = decodeURIComponent(normalized.slice('/product/'.length));
    if (id) {
      return {route: 'product-detail', productId: id, category: null};
    }
  }
  return {route: 'home', productId: null, category: null};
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
  const [selectedCategory, setSelectedCategory] = useState<string>(
    initialLocation.category || 'সব',
  );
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
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [helpMenuOpen, setHelpMenuOpen] = useState(false);

  const [lang, setLang] = useState<Language>('en');

  const [initialCache] = useState(() => readCatalogCache());
  const [clothing, setClothing] = useState<ClothingItem[]>(
    () => initialCache?.clothing ?? [],
  );
  const [loading, setLoading] = useState(() => !(initialCache?.clothing?.length));
  const [error, setError] = useState<string | null>(null);

  // Owner Control Panel auth held strictly in React memory
  const [adminAuthenticated, setAdminAuthenticated] = useState(false);

  const {
    totalItems,
    isOpen: cartOpen,
    offerSettings,
    setOfferSettings,
    sellerLocations,
    setSellerLocations,
    openCart,
    closeCart,
    toastText,
    dismissToast,
  } = useCart();
  const [cartEverOpened, setCartEverOpened] = useState(false);
  const t = TRANSLATIONS[lang];

  useEffect(() => {
    if (cartOpen) setCartEverOpened(true);
  }, [cartOpen]);

  useEffect(() => {
    if (initialCache?.offerSettings) {
      setOfferSettings(initialCache.offerSettings);
    }
    if (initialCache?.sellerLocations) {
      setSellerLocations(initialCache.sellerLocations);
    }
  }, [initialCache, setOfferSettings, setSellerLocations]);

  const loadCatalogs = useCallback(async (showSpinner = false) => {
    if (showSpinner) {
      setLoading(true);
    }
    setError(null);
    try {
      const {
        clothing: loadedClothing,
        offerSettings: loadedOffer,
        sellerLocations: loadedSellerLocations,
      } = await fetchCatalogBootstrap();
      setClothing(loadedClothing);
      setOfferSettings(loadedOffer);
      setSellerLocations(loadedSellerLocations);
      writeCatalogCache({
        clothing: loadedClothing,
        offerSettings: loadedOffer,
        sellerLocations: loadedSellerLocations,
      });
    } catch (err) {
      setError((prev) =>
        clothing.length > 0
          ? prev
          : err instanceof Error
            ? err.message
            : 'Could not load catalog from Oriyelle.com.',
      );
    } finally {
      setLoading(false);
    }
  }, [clothing.length, setOfferSettings, setSellerLocations]);

  const [headerScrolled, setHeaderScrolled] = useState(false);

  useEffect(() => {
    void loadCatalogs(!(initialCache?.clothing?.length));
    // Intentionally runs once on mount for stale-while-revalidate bootstrap
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (route !== 'nadman-control') return;
    fetch('/api/admin/me', {credentials: 'include'})
      .then((r) => (r.ok ? r.json() : null))
      .then((data: {authenticated?: boolean} | null) => {
        if (data?.authenticated) setAdminAuthenticated(true);
      })
      .catch(() => {
        // Ignore silent check errors
      });
  }, [route]);

  useEffect(() => {
    const onScroll = () => {
      const next = window.scrollY > 50;
      setHeaderScrolled((prev) => (prev === next ? prev : next));
    };
    onScroll();
    window.addEventListener('scroll', onScroll, {passive: true});
    return () => window.removeEventListener('scroll', onScroll);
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
    setMobileMenuOpen(false);
    setHelpMenuOpen(false);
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
    setMobileMenuOpen(false);
    setHelpMenuOpen(false);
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
  const supportWhatsAppUrl = `https://wa.me/${whatsappPhone}?text=${encodeURIComponent(
    lang === 'bn'
      ? 'হ্যালো Oriyelle.com! আমি অর্ডার বা পণ্য সম্পর্কে জানতে চাই।'
      : 'Hello Oriyelle.com! I would like support with an order.',
  )}`;

  const handleClothingAdded = (newItem: ClothingItem) => {
    setClothing((prev) => {
      const next = [newItem, ...prev];
      writeCatalogCache({clothing: next});
      return next;
    });
  };

  const handleClothingUpdated = (
    id: string,
    nextPrice: number,
    availability: ClothingAvailability,
  ) => {
    setClothing((prev) => {
      const next = prev.map((item) =>
        item.id === id ? {...item, price: nextPrice, availability} : item,
      );
      writeCatalogCache({clothing: next});
      return next;
    });
  };

  const handleClothingAvailabilityChanged = (
    id: string,
    availability: ClothingAvailability,
  ) => {
    setClothing((prev) => {
      const next = prev.map((item) =>
        item.id === id ? {...item, availability} : item,
      );
      writeCatalogCache({clothing: next});
      return next;
    });
  };

  const handleClothingDeleted = (id: string) => {
    setClothing((prev) => {
      const next = prev.filter((item) => item.id !== id);
      writeCatalogCache({clothing: next});
      return next;
    });
  };

  if (route === 'seller') {
    return (
      <Suspense
        fallback={
          <div className="min-h-screen bg-[#F1F5F9] flex items-center justify-center p-6">
            <div className="w-8 h-8 border-2 border-[#0F172A]/20 border-t-[#0F172A] rounded-full animate-spin" />
          </div>
        }
      >
        <SellerPortal />
      </Suspense>
    );
  }

  const navLinks = [
    {
      id: 'home',
      label: lang === 'bn' ? 'হোম' : 'HOME',
      active: route === 'home',
      onClick: () => jumpToHomeSection(),
    },
    {
      id: 'men',
      label: lang === 'bn' ? 'ছেলেদের কালেকশন' : 'MEN',
      active: route === 'catalog' && selectedCategory === 'ছেলেদের পোশাক',
      onClick: () => handleOpenCategory('ছেলেদের পোশাক'),
    },
    {
      id: 'women',
      label: lang === 'bn' ? 'মেয়েদের কালেকশন' : 'WOMEN',
      active: route === 'catalog' && selectedCategory === 'মেয়েদের ওড়না',
      onClick: () => handleOpenCategory('মেয়েদের ওড়না'),
    },
    {
      id: 'winter',
      label: lang === 'bn' ? 'শীতের পোশাক' : 'WINTER',
      active: route === 'catalog' && selectedCategory === 'শীতের পোশাক',
      onClick: () => handleOpenCategory('শীতের পোশাক'),
    },
    {
      id: 'fabric',
      label: lang === 'bn' ? 'গজ কাপড় ও ওড়না' : 'FABRICS',
      active: route === 'catalog' && selectedCategory === 'থান/গজ কাপড়',
      onClick: () => handleOpenCategory('থান/গজ কাপড়'),
    },
  ];

  return (
    <div className="min-h-screen flex flex-col bg-[#FFFFFF] text-[#1A1A1A] overflow-x-clip">
      {/* 1. Top Announcement Bar (#1C1E21, 36px height, non-sticky) */}
      {isStorefront && (
        <div className="bg-[#1C1E21] text-white h-9 flex items-center">
          <div className="max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-4">
            <p className="text-[11px] sm:text-xs font-normal tracking-wide text-gray-200 truncate">
              {lang === 'bn' ? (
                <>
                  গাজীপুরে{' '}
                  <button
                    type="button"
                    onClick={() => setPolicyModal('delivery')}
                    className="underline underline-offset-2 text-white hover:text-[#E05248] transition-colors"
                  >
                    ক্যাশ অন ডেলিভারি
                  </button>{' '}
                  সুবিধা! চার্জ মাত্র ৳৪০–৳১০০
                </>
              ) : (
                <>
                  <button
                    type="button"
                    onClick={() => setPolicyModal('delivery')}
                    className="underline underline-offset-2 text-white hover:text-[#E05248] transition-colors"
                  >
                    Cash on Delivery
                  </button>{' '}
                  Available in Gazipur (৳40–৳100)
                </>
              )}
            </p>

            <div className="hidden sm:flex items-center gap-3.5 text-gray-300 shrink-0">
              <a
                href={OFFICIAL_FACEBOOK_URL}
                target="_blank"
                rel="noopener noreferrer"
                aria-label="Oriyelle.com Facebook"
                className="hover:text-white transition-colors"
              >
                <Facebook className="w-3.5 h-3.5" strokeWidth={1.75} />
              </a>
              <a
                href={`mailto:${SUPPORT_EMAIL}`}
                aria-label={`Email ${SUPPORT_EMAIL}`}
                className="hover:text-white transition-colors"
              >
                <Mail className="w-3.5 h-3.5" strokeWidth={1.75} />
              </a>
              <a
                href={supportWhatsAppUrl}
                target="_blank"
                rel="noopener noreferrer"
                aria-label="WhatsApp Support"
                className="hover:text-white transition-colors"
              >
                <MessageCircle className="w-3.5 h-3.5" strokeWidth={1.75} />
              </a>
            </div>
          </div>
        </div>
      )}

      {/* 2. Main Navigation Header */}
      <header
        className={`sticky top-0 z-30 bg-[#FFFFFF] border-b border-[#E5E7EB] transition-[background-color,box-shadow,backdrop-filter] duration-300 ${
          headerScrolled ? 'header-scrolled' : ''
        }`}
      >
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-14 sm:h-16 flex items-center justify-between gap-2 sm:gap-6">
          {/* Left: Mobile Hamburger + Geometric O Monogram & Brand Wordmark */}
          <div className="flex items-center gap-2 sm:gap-3 shrink-0">
            {isStorefront && (
              <button
                type="button"
                onClick={() => {
                  setMobileMenuOpen(true);
                  setHelpMenuOpen(false);
                }}
                aria-label={lang === 'bn' ? 'মেনু খুলুন' : 'Open menu'}
                className="md:hidden min-w-[44px] min-h-[44px] -ml-2 flex items-center justify-center text-[#1A1A1A] hover:bg-[#F3F4F6] rounded-[2px] transition-colors"
              >
                <Menu className="w-5 h-5" strokeWidth={1.8} />
              </button>
            )}

            <button
              type="button"
              onClick={() => jumpToHomeSection()}
              className="inline-flex items-center gap-2 sm:gap-2.5 whitespace-nowrap shrink-0 py-1 group"
            >
              <img
                src={OFFICIAL_LOGO_URL}
                alt="Oriyelle.com logo"
                className="w-8 h-8 sm:w-9 sm:h-9 object-contain mix-blend-multiply shrink-0 transition-transform duration-200 group-hover:scale-105"
              />
              <span className="font-display text-lg sm:text-xl font-bold tracking-tight text-[#1A1A1A]">
                Oriyelle.com
              </span>
            </button>
          </div>

          {isStorefront ? (
            <>
              {/* Center: Desktop Horizontal Nav Links */}
              <nav
                aria-label="Primary navigation"
                className="hidden md:flex items-center gap-5 lg:gap-7 text-[12px] lg:text-[13px] font-semibold tracking-[0.06em] text-[#6B7280]"
              >
                {navLinks.map((link) => (
                  <button
                    key={link.id}
                    type="button"
                    onClick={link.onClick}
                    className={`py-2 border-b-2 transition-colors whitespace-nowrap shrink-0 ${
                      link.active
                        ? 'text-[#1A1A1A] border-[#E05248]'
                        : 'border-transparent hover:text-[#1A1A1A]'
                    }`}
                  >
                    {link.label}
                  </button>
                ))}
              </nav>

              {/* Right: Search, Order/Help, Language Toggle, Cart Bag */}
              <div className="flex items-center gap-0.5 sm:gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() => {
                    setSearchOpen((prev) => !prev);
                    setHelpMenuOpen(false);
                  }}
                  aria-label={lang === 'bn' ? 'পণ্য খুঁজুন' : 'Search products'}
                  className="min-w-[40px] min-h-[44px] sm:min-w-[40px] sm:min-h-[40px] flex items-center justify-center text-[#1A1A1A] hover:text-[#E05248] hover:bg-[#F3F4F6] rounded-[2px] transition-colors"
                >
                  {searchOpen ? (
                    <X className="w-[18px] h-[18px]" strokeWidth={1.8} />
                  ) : (
                    <Search className="w-[18px] h-[18px]" strokeWidth={1.8} />
                  )}
                </button>

                {/* Order Help & Customer Info menu (no link to /seller or /nadman-control) */}
                <div className="relative">
                  <button
                    type="button"
                    onClick={() => {
                      setHelpMenuOpen((prev) => !prev);
                      setSearchOpen(false);
                    }}
                    aria-label={
                      lang === 'bn'
                        ? 'অর্ডার তথ্য ও সহায়তা'
                        : 'Order info & customer support'
                    }
                    className="min-w-[40px] min-h-[44px] sm:min-w-[40px] sm:min-h-[40px] flex items-center justify-center text-[#1A1A1A] hover:text-[#E05248] hover:bg-[#F3F4F6] rounded-[2px] transition-colors"
                  >
                    <User className="w-[18px] h-[18px]" strokeWidth={1.8} />
                  </button>

                  {helpMenuOpen && (
                    <>
                      <div
                        className="fixed inset-0 z-30"
                        onClick={() => setHelpMenuOpen(false)}
                      />
                      <div className="absolute right-0 mt-1.5 w-52 bg-white border border-[#E5E7EB] shadow-lg rounded-[2px] z-40 py-1 text-left">
                        <p className="px-3.5 py-2 text-[11px] font-semibold uppercase tracking-wider text-[#6B7280] border-b border-[#E5E7EB]">
                          {lang === 'bn' ? 'গ্রাহক সহায়তা' : 'Customer Care'}
                        </p>
                        <button
                          type="button"
                          onClick={() => {
                            setHelpMenuOpen(false);
                            setPolicyModal('delivery');
                          }}
                          className="w-full text-left px-3.5 py-2.5 text-xs font-medium text-[#1A1A1A] hover:bg-[#F3F4F6] hover:text-[#E05248] transition-colors"
                        >
                          {lang === 'bn'
                            ? 'ডেলিভারি চার্জ ও এলাকা'
                            : 'Delivery Rates & Area'}
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setHelpMenuOpen(false);
                            setPolicyModal('size-guide');
                          }}
                          className="w-full text-left px-3.5 py-2.5 text-xs font-medium text-[#1A1A1A] hover:bg-[#F3F4F6] hover:text-[#E05248] transition-colors"
                        >
                          {lang === 'bn' ? 'সাইজ গাইড' : 'Size Guide'}
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setHelpMenuOpen(false);
                            setPolicyModal('return');
                          }}
                          className="w-full text-left px-3.5 py-2.5 text-xs font-medium text-[#1A1A1A] hover:bg-[#F3F4F6] hover:text-[#E05248] transition-colors"
                        >
                          {lang === 'bn' ? 'রিটার্ন ও এক্সচেঞ্জ' : 'Returns & Exchange'}
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setHelpMenuOpen(false);
                            setIssueModalOpen(true);
                          }}
                          className="w-full text-left px-3.5 py-2.5 text-xs font-medium text-[#1A1A1A] hover:bg-[#F3F4F6] hover:text-[#E05248] transition-colors"
                        >
                          {lang === 'bn'
                            ? 'পণ্য নিয়ে অভিযোগ জানান'
                            : 'Report an Issue'}
                        </button>
                        <a
                          href={`mailto:${SUPPORT_EMAIL}`}
                          onClick={() => setHelpMenuOpen(false)}
                          className="w-full block text-left px-3.5 py-2.5 text-xs font-medium text-[#1A1A1A] hover:bg-[#F3F4F6] hover:text-[#E05248] transition-colors"
                        >
                          {lang === 'bn' ? 'ইমেইল সাপোর্ট' : 'Email Support'}
                        </a>
                      </div>
                    </>
                  )}
                </div>

                <button
                  type="button"
                  onClick={() => setLang((prev) => (prev === 'bn' ? 'en' : 'bn'))}
                  aria-label="Toggle language"
                  className="min-h-[36px] sm:min-h-[34px] px-2 py-1 text-[11px] font-bold tracking-wide text-[#1A1A1A] border border-[#E5E7EB] bg-[#F3F4F6] hover:bg-[#1C1E21] hover:text-white hover:border-[#1C1E21] rounded-[2px] transition-colors whitespace-nowrap shrink-0"
                >
                  {lang === 'bn' ? 'EN/বাং' : 'বাং/EN'}
                </button>

                <button
                  type="button"
                  onClick={openCart}
                  aria-label={lang === 'bn' ? 'শপিং কার্ট খুলুন' : 'Open cart'}
                  className="relative min-w-[40px] min-h-[44px] sm:min-w-[40px] sm:min-h-[40px] flex items-center justify-center text-[#1A1A1A] hover:text-[#E05248] hover:bg-[#F3F4F6] rounded-[2px] transition-colors"
                >
                  <ShoppingBag className="w-[18px] h-[18px]" strokeWidth={1.8} />
                  <span className="absolute top-1.5 sm:top-1 right-0.5 min-w-[16px] h-[16px] px-1 rounded-[2px] bg-[#E05248] text-white text-[9px] font-mono font-semibold flex items-center justify-center tabular-nums">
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
                className="px-3 sm:px-4 py-2 min-h-[40px] text-xs sm:text-sm font-semibold text-[#1A1A1A] bg-white border border-[#1C1E21] hover:bg-[#1C1E21] hover:text-white rounded-[2px] transition-colors whitespace-nowrap shrink-0"
              >
                {t.nav.backToStorefront}
              </button>
            </div>
          )}
        </div>

        {/* Expandable Inline Search Bar */}
        {isStorefront && searchOpen && (
          <div className="border-t border-[#E5E7EB] bg-white">
            <div className="max-w-3xl mx-auto px-4 sm:px-6 py-3">
              <div className="relative">
                <Search className="w-4 h-4 text-[#6B7280] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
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
                  className="w-full pl-10 pr-4 py-2.5 min-h-[44px] text-base sm:text-sm bg-[#F3F4F6] border border-[#E5E7EB] rounded-[2px] focus:bg-white focus:border-[#1C1E21] focus:outline-none"
                />
              </div>
            </div>
          </div>
        )}
      </header>

      {/* Mobile Slide-Out Hamburger Navigation Drawer */}
      {isStorefront && mobileMenuOpen && (
        <div
          className="fixed inset-0 z-50 md:hidden flex"
          role="dialog"
          aria-modal="true"
          aria-label={lang === 'bn' ? 'মোবাইল মেনু' : 'Mobile menu'}
        >
          <div
            className="fixed inset-0 bg-black/50"
            onClick={() => setMobileMenuOpen(false)}
          />
          <aside className="relative z-10 w-[82vw] max-w-xs bg-white h-full flex flex-col border-r border-[#E5E7EB] shadow-2xl">
            <div className="h-14 px-4 flex items-center justify-between border-b border-[#E5E7EB] bg-[#1C1E21] text-white">
              <div className="inline-flex items-center gap-2">
                <img
                  src={OFFICIAL_LOGO_URL}
                  alt="Oriyelle.com logo"
                  className="w-7 h-7 object-contain invert mix-blend-screen shrink-0"
                />
                <span className="font-display text-base font-bold">
                  Oriyelle.com
                </span>
              </div>
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                aria-label={lang === 'bn' ? 'মেনু বন্ধ করুন' : 'Close menu'}
                className="min-w-[44px] min-h-[44px] -mr-2 flex items-center justify-center text-gray-300 hover:text-white"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <nav className="flex-1 overflow-y-auto divide-y divide-[#E5E7EB]">
              <div className="py-2">
                {navLinks.map((link) => (
                  <button
                    key={link.id}
                    type="button"
                    onClick={link.onClick}
                    className={`w-full min-h-[48px] px-5 flex items-center justify-between text-left text-sm font-semibold tracking-wide transition-colors ${
                      link.active
                        ? 'text-[#E05248] bg-[#F3F4F6] border-l-[3px] border-[#E05248]'
                        : 'text-[#1A1A1A] hover:bg-[#F3F4F6]'
                    }`}
                  >
                    <span>{link.label}</span>
                  </button>
                ))}
              </div>

              <div className="py-2">
                <p className="px-5 py-2 text-[11px] font-semibold uppercase tracking-wider text-[#6B7280]">
                  {lang === 'bn' ? 'গ্রাহক সেবা' : 'Customer Care'}
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setMobileMenuOpen(false);
                    setPolicyModal('delivery');
                  }}
                  className="w-full min-h-[44px] px-5 text-left text-sm text-[#1A1A1A] hover:bg-[#F3F4F6]"
                >
                  {lang === 'bn' ? 'ডেলিভারি চার্জ ও তথ্য' : 'Delivery Info'}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMobileMenuOpen(false);
                    setPolicyModal('size-guide');
                  }}
                  className="w-full min-h-[44px] px-5 text-left text-sm text-[#1A1A1A] hover:bg-[#F3F4F6]"
                >
                  {lang === 'bn' ? 'সাইজ গাইড' : 'Size Guide'}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMobileMenuOpen(false);
                    setPolicyModal('return');
                  }}
                  className="w-full min-h-[44px] px-5 text-left text-sm text-[#1A1A1A] hover:bg-[#F3F4F6]"
                >
                  {lang === 'bn' ? 'রিটার্ন পলিসি' : 'Return Policy'}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMobileMenuOpen(false);
                    setIssueModalOpen(true);
                  }}
                  className="w-full min-h-[44px] px-5 text-left text-sm text-[#1A1A1A] hover:bg-[#F3F4F6]"
                >
                  {lang === 'bn' ? 'পণ্য নিয়ে অভিযোগ জানান' : 'Report an Issue'}
                </button>
                <a
                  href={`mailto:${SUPPORT_EMAIL}`}
                  onClick={() => setMobileMenuOpen(false)}
                  className="w-full min-h-[44px] px-5 flex items-center text-left text-sm text-[#1A1A1A] hover:bg-[#F3F4F6]"
                >
                  {SUPPORT_EMAIL}
                </a>
              </div>
            </nav>

            <div className="p-4 border-t border-[#E5E7EB] bg-[#F3F4F6] space-y-2.5 pb-[max(1rem,env(safe-area-inset-bottom))]">
              <button
                type="button"
                onClick={() => setLang((prev) => (prev === 'bn' ? 'en' : 'bn'))}
                className="w-full min-h-[44px] bg-white border border-[#1C1E21] text-[#1A1A1A] text-xs font-bold uppercase tracking-wider rounded-[2px]"
              >
                {lang === 'bn' ? 'Switch to English (EN)' : 'বাংলায় দেখুন (বাং)'}
              </button>
              <p className="text-[11px] text-center text-[#6B7280]">
                {lang === 'bn'
                  ? 'ক্যাশ অন ডেলিভারি · শুধুমাত্র গাজীপুর'
                  : 'Cash on Delivery · Gazipur Only'}
              </p>
            </div>
          </aside>
        </div>
      )}

      {/* Main Content */}
      <main
        className={`flex-1 w-full ${
          isStorefront
            ? route === 'home'
              ? 'pb-16 md:pb-0'
              : 'max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-5 sm:pt-10 pb-24 md:pb-16'
            : 'max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-5 sm:pt-10 pb-12'
        }`}
      >
        {route === 'home' && (
          <StorefrontHome
            clothing={clothing}
            loading={loading}
            error={error}
            lang={lang}
            onRetry={() => loadCatalogs(true)}
            onSelectCategory={handleOpenCategory}
            onViewAll={() => handleOpenCategory('সব')}
            onOpenProduct={handleOpenClothingProduct}
          />
        )}

        {route === 'catalog' && (
          <div key="catalog-view" className="animate-fade-up-fast">
            <Suspense
              fallback={
                <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5 sm:gap-6">
                  {Array.from({length: 8}).map((_, i) => (
                    <div key={i} className="bg-white animate-pulse space-y-2.5">
                      <div className="aspect-square bg-[#F3F4F6]" />
                      <div className="h-3 bg-gray-200 w-1/3" />
                      <div className="h-4 bg-gray-200 w-3/4" />
                    </div>
                  ))}
                </div>
              }
            >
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
                onRetry={() => loadCatalogs(true)}
                onOrderClothing={handleOpenClothingProduct}
              />
            </Suspense>
          </div>
        )}

        {route === 'product-detail' && (
          <div
            key={`pdp-${activeProductId || 'none'}`}
            className="animate-fade-up-fast"
          >
            {loading ? (
              <div className="bg-white border border-[#E5E7EB] rounded-[2px] p-10 text-center text-sm text-[#6B7280]">
                {lang === 'bn' ? 'পণ্যের তথ্য লোড হচ্ছে...' : 'Loading product...'}
              </div>
            ) : activeProduct ? (
              <Suspense
                fallback={
                  <div className="bg-white border border-[#E5E7EB] rounded-[2px] p-10 text-center text-sm text-[#6B7280]">
                    {lang === 'bn' ? 'পণ্যের তথ্য লোড হচ্ছে...' : 'Loading product...'}
                  </div>
                }
              >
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
              </Suspense>
            ) : (
              <div className="bg-white border border-[#E5E7EB] rounded-[2px] p-10 text-center space-y-4">
                <p className="text-base font-semibold text-[#1A1A1A]">
                  {lang === 'bn'
                    ? 'পণ্যটি খুঁজে পাওয়া যায়নি'
                    : 'Product not found'}
                </p>
                <button
                  type="button"
                  onClick={() => navigateTo('home')}
                  className="px-5 py-2.5 min-h-[44px] text-sm font-semibold text-white bg-[#E05248] hover:bg-[#C9433A] rounded-[2px] transition-colors"
                >
                  {lang === 'bn' ? 'হোমপেজে ফিরুন' : 'Back to Home'}
                </button>
              </div>
            )}
          </div>
        )}

        {route === 'checkout' && (
          <div key="checkout-view" className="animate-fade-up-fast">
            {checkoutSelection ? (
              <Suspense
                fallback={
                  <div className="bg-white border border-[#E5E7EB] rounded-[2px] p-10 text-center text-sm text-[#6B7280]">
                    {lang === 'bn' ? 'চেকআউট লোড হচ্ছে...' : 'Loading checkout...'}
                  </div>
                }
              >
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
              </Suspense>
            ) : (
              <div className="bg-white border border-[#E5E7EB] rounded-[2px] p-10 text-center space-y-4">
                <p className="text-base font-semibold text-[#1A1A1A]">
                  {lang === 'bn'
                    ? 'চেকআউটের জন্য আগে একটি পণ্য বেছে নিন'
                    : 'Please select a product before checking out'}
                </p>
                <button
                  type="button"
                  onClick={() => navigateTo('home')}
                  className="px-5 py-2.5 min-h-[44px] text-sm font-semibold text-white bg-[#E05248] hover:bg-[#C9433A] rounded-[2px] transition-colors"
                >
                  {lang === 'bn' ? 'হোমপেজে ফিরুন' : 'Back to Home'}
                </button>
              </div>
            )}
          </div>
        )}

        {route === 'nadman-control' && (
          <Suspense
            fallback={
              <div className="bg-white border border-[#E5E7EB] rounded-[2px] p-10 text-center text-sm text-[#6B7280]">
                Loading panel...
              </div>
            }
          >
            <AdminDashboard
              clothing={clothing}
              authenticated={adminAuthenticated}
              onUnlock={() => setAdminAuthenticated(true)}
              onLock={() => {
                setAdminAuthenticated(false);
                void fetch('/api/admin/logout', {
                  method: 'POST',
                  credentials: 'include',
                  headers: {'X-Requested-With': 'OriyellePortal'},
                });
              }}
              onRefreshCatalog={() => loadCatalogs(true)}
              onClothingAdded={handleClothingAdded}
              onClothingUpdated={handleClothingUpdated}
              onClothingAvailabilityChanged={handleClothingAvailabilityChanged}
              onClothingDeleted={handleClothingDeleted}
              offerSettings={offerSettings}
              onOfferSettingsChanged={(next) => {
                setOfferSettings(next);
                writeCatalogCache({offerSettings: next});
              }}
              sellerLocations={sellerLocations}
              onSellerLocationsChanged={(next) => {
                setSellerLocations(next);
                writeCatalogCache({sellerLocations: next});
              }}
            />
          </Suspense>
        )}
      </main>

      {/* Comprehensive 3-Column Footer */}
      {isStorefront && (
        <footer className="border-t border-[#E5E7EB] bg-white pb-24 md:pb-12">
          <ScrollReveal>
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 sm:py-14">
            <div className="grid grid-cols-1 md:grid-cols-3 gap-8 sm:gap-10">
              {/* Column 1: Brand summary & social links */}
              <div className="space-y-4">
                <button
                  type="button"
                  onClick={() => jumpToHomeSection()}
                  className="inline-flex items-center gap-2.5 group"
                >
                  <img
                    src={OFFICIAL_LOGO_URL}
                    alt="Oriyelle.com logo"
                    className="w-9 h-9 object-contain mix-blend-multiply shrink-0 transition-transform duration-200 group-hover:scale-105"
                  />
                  <span className="font-display text-xl font-bold text-[#1A1A1A]">
                    Oriyelle.com
                  </span>
                </button>
                <p className="text-sm text-[#6B7280] leading-relaxed max-w-xs">
                  {lang === 'bn'
                    ? 'Oriyelle.com — আপনার বিশ্বস্ত অনলাইন ফ্যাশন ও ফ্যাব্রিক স্টোর।'
                    : 'Oriyelle.com — Your trusted online fashion & fabric store.'}
                </p>
                <div className="flex items-center gap-4 text-xs font-semibold uppercase tracking-wider">
                  <a
                    href={OFFICIAL_FACEBOOK_URL}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-[#6B7280] hover:text-[#E05248] transition-colors"
                  >
                    Facebook
                  </a>
                  <span aria-hidden="true" className="text-gray-300">
                    /
                  </span>
                  <a
                    href={supportWhatsAppUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-[#6B7280] hover:text-[#E05248] transition-colors"
                  >
                    WhatsApp
                  </a>
                </div>
              </div>

              {/* Column 2: Customer Care */}
              <div className="space-y-3">
                <h3 className="text-xs font-bold uppercase tracking-[0.08em] text-[#1A1A1A]">
                  {lang === 'bn' ? 'গ্রাহক সেবা' : 'Customer Care'}
                </h3>
                <ul className="space-y-0.5">
                  <li>
                    <button
                      type="button"
                      onClick={() => setPolicyModal('size-guide')}
                      className="text-sm text-[#6B7280] hover:text-[#E05248] py-1.5 block text-left transition-colors"
                    >
                      {lang === 'bn' ? 'সাইজ গাইড' : 'Size Guide'}
                    </button>
                  </li>
                  <li>
                    <button
                      type="button"
                      onClick={() => setPolicyModal('return')}
                      className="text-sm text-[#6B7280] hover:text-[#E05248] py-1.5 block text-left transition-colors"
                    >
                      {lang === 'bn' ? 'রিটার্ন পলিসি' : 'Return Policy'}
                    </button>
                  </li>
                  <li>
                    <button
                      type="button"
                      onClick={() => setPolicyModal('delivery')}
                      className="text-sm text-[#6B7280] hover:text-[#E05248] py-1.5 block text-left transition-colors"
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
                      className="text-sm text-[#6B7280] hover:text-[#E05248] py-1.5 block text-left transition-colors"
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
                      className="text-sm text-[#6B7280] hover:text-[#E05248] py-1.5 block text-left transition-colors"
                    >
                      {lang === 'bn' ? 'প্রাইভেসি পলিসি' : 'Privacy Policy'}
                    </button>
                  </li>
                </ul>
              </div>

              {/* Column 3: Direct Contact & WhatsApp Order Support */}
              <div className="space-y-3.5">
                <h3 className="text-xs font-bold uppercase tracking-[0.08em] text-[#1A1A1A]">
                  {lang === 'bn' ? 'যোগাযোগ ও সাপোর্ট' : 'Direct Contact'}
                </h3>
                <div className="space-y-1.5 text-sm text-[#6B7280]">
                  <p>
                    {lang === 'bn'
                      ? 'গাজীপুর, বাংলাদেশ'
                      : 'Gazipur, Bangladesh'}
                  </p>
                  <p>
                    <a
                      href={`mailto:${SUPPORT_EMAIL}`}
                      className="text-[#1A1A1A] font-medium hover:text-[#E05248] underline underline-offset-2 transition-colors"
                    >
                      {SUPPORT_EMAIL}
                    </a>
                  </p>
                  <p>Oriyelle.com</p>
                </div>
                <div className="flex flex-wrap items-center gap-2.5">
                  <a
                    href={supportWhatsAppUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="btn-cta-lift inline-flex items-center gap-2 px-5 py-2.5 min-h-[44px] text-xs font-bold uppercase tracking-wider text-white bg-[#1C1E21] hover:bg-[#E05248] rounded-[2px]"
                  >
                    <MessageCircle className="w-4 h-4 shrink-0" />
                    <span>
                      {lang === 'bn'
                        ? 'WhatsApp সাপোর্ট'
                        : 'WhatsApp Support'}
                    </span>
                  </a>
                  <a
                    href={`mailto:${SUPPORT_EMAIL}`}
                    className="btn-cta-lift inline-flex items-center gap-2 px-5 py-2.5 min-h-[44px] text-xs font-bold uppercase tracking-wider text-[#1A1A1A] bg-white border border-[#1C1E21] hover:bg-[#1C1E21] hover:text-white rounded-[2px]"
                  >
                    <Mail className="w-4 h-4 shrink-0" />
                    <span>
                      {lang === 'bn' ? 'ইমেইল সাপোর্ট' : 'Email Support'}
                    </span>
                  </a>
                </div>
              </div>
            </div>

            <div className="mt-10 pt-6 border-t border-[#E5E7EB] flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-[#6B7280]">
              <p>
                © {new Date().getFullYear()} Oriyelle.com.{' '}
                {lang === 'bn' ? 'সর্বস্বত্ব সংরক্ষিত।' : 'All rights reserved.'}
              </p>
              {route === 'home' && (
                <StorefrontInstallButton lang={lang} compact />
              )}
              <p>
                {lang === 'bn'
                  ? 'ক্যাশ অন ডেলিভারি · শুধুমাত্র গাজীপুর'
                  : 'Cash on Delivery · Gazipur Only'}
              </p>
            </div>
          </div>
          </ScrollReveal>
        </footer>
      )}

      {/* Non-blocking Add-to-Cart Toast */}
      {toastText && isStorefront && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-20 md:bottom-6 left-1/2 -translate-x-1/2 z-50 flex items-center gap-3 bg-[#1C1E21] text-white px-4 py-2.5 rounded-[2px] shadow-xl max-w-[92vw] border border-white/10"
        >
          <Check className="w-4 h-4 text-[#E05248] shrink-0" />
          <span className="text-xs sm:text-sm truncate max-w-[200px] sm:max-w-xs">
            {lang === 'bn'
              ? `"${toastText}" কার্টে যুক্ত হয়েছে`
              : `Added "${localizeProductName(toastText, 'en')}" to cart`}
          </span>
          <button
            type="button"
            onClick={() => {
              dismissToast();
              openCart();
            }}
            className="text-xs font-bold uppercase tracking-wider text-[#E05248] hover:text-white whitespace-nowrap shrink-0 underline underline-offset-2"
          >
            {lang === 'bn' ? 'কার্ট দেখুন' : 'View Cart'}
          </button>
        </div>
      )}

      {/* Slide-Over Cart Drawer */}
      {cartEverOpened && (
        <Suspense fallback={null}>
          <CartDrawer
            lang={lang}
            onProceedToOrder={() => {
              closeCart();
              setCodModalOpen(true);
            }}
          />
        </Suspense>
      )}

      {/* Cash-on-Delivery Checkout Modal */}
      {codModalOpen && (
        <Suspense fallback={null}>
          <CodCheckoutModal
            isOpen={codModalOpen}
            lang={lang}
            onClose={() => setCodModalOpen(false)}
          />
        </Suspense>
      )}

      {/* Footer Policy Info Modal */}
      {policyModal && (
        <Suspense fallback={null}>
          <InfoModal
            kind={policyModal}
            lang={lang}
            onClose={() => setPolicyModal(null)}
            onReportIssue={() => {
              setPolicyModal(null);
              setIssueModalOpen(true);
            }}
          />
        </Suspense>
      )}

      {/* Quick WhatsApp Report an Issue Modal */}
      {issueModalOpen && (
        <Suspense fallback={null}>
          <ReportIssueModal
            isOpen={issueModalOpen}
            lang={lang}
            onClose={() => setIssueModalOpen(false)}
          />
        </Suspense>
      )}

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
