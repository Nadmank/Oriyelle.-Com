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
import {CustomerProvider, useCustomer} from './context/CustomerContext';
import {StorefrontHome} from './components/StorefrontHome';
import {FloatingWhatsAppButton} from './components/FloatingWhatsAppButton';
import {MobileBottomNav} from './components/MobileBottomNav';
import type {AccountSectionTab} from './components/CustomerAccountPage';
import type {PolicyModalKind} from './components/InfoModal';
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
const FreeDeliveryPage = lazy(() =>
  import('./components/FreeDeliveryPage').then((m) => ({
    default: m.FreeDeliveryPage,
  })),
);
const CustomerAccountPage = lazy(() =>
  import('./components/CustomerAccountPage').then((m) => ({
    default: m.CustomerAccountPage,
  })),
);
const MerchantsDirectoryPage = lazy(() =>
  import('./components/MerchantsDirectoryPage').then((m) => ({
    default: m.MerchantsDirectoryPage,
  })),
);
const CategoriesPage = lazy(() =>
  import('./components/CategoriesPage').then((m) => ({
    default: m.CategoriesPage,
  })),
);
const RequestOrderCheckoutPage = lazy(() =>
  import('./components/RequestOrderCheckoutPage').then((m) => ({
    default: m.RequestOrderCheckoutPage,
  })),
);

type AppRoute =
  | 'home'
  | 'categories'
  | 'catalog'
  | 'merchants'
  | 'product-detail'
  | 'checkout'
  | 'request-order'
  | 'free-delivery'
  | 'account'
  | 'nadman-control'
  | 'seller';

const VALID_ACCOUNT_TABS = new Set<AccountSectionTab>([
  'benefits',
  'referral',
  'orders',
  'profile',
  'support',
  'faq',
  'contact',
  'settings',
]);

function parseAccountTab(raw: string | null): AccountSectionTab {
  if (raw && VALID_ACCOUNT_TABS.has(raw as AccountSectionTab)) {
    return raw as AccountSectionTab;
  }
  return 'benefits';
}

function resolveRoute(
  pathname: string,
  search = '',
  hash = '',
): {
  route: AppRoute;
  productId: string | null;
  category: string | null;
  accountTab: AccountSectionTab;
} {
  const normalized = pathname.replace(/\/+$/, '') || '/';
  const params = new URLSearchParams(search);
  const panelParam = (params.get('panel') || '').toLowerCase();
  const categoryParam = params.get('category')?.trim() || null;
  const accountTab = parseAccountTab(params.get('tab'));
  const normalizedHash = hash.replace(/^#/, '').replace(/\/+$/, '').toLowerCase();

  if (
    normalized === '/seller' ||
    normalized.startsWith('/seller/') ||
    normalizedHash === '/seller' ||
    normalizedHash.startsWith('/seller/') ||
    normalizedHash === 'seller'
  ) {
    return {
      route: 'seller',
      productId: null,
      category: null,
      accountTab: 'benefits',
    };
  }
  if (
    normalized === '/admin' ||
    normalized.startsWith('/admin/') ||
    normalized === '/nadman-control' ||
    normalized === '/seller-hub' ||
    panelParam === 'admin' ||
    panelParam === 'nadman-control' ||
    normalizedHash === 'admin' ||
    normalizedHash === '/admin' ||
    normalizedHash === 'nadman-control'
  ) {
    return {
      route: 'nadman-control',
      productId: null,
      category: null,
      accountTab: 'benefits',
    };
  }
  if (normalized === '/free-delivery') {
    return {
      route: 'free-delivery',
      productId: null,
      category: null,
      accountTab: 'benefits',
    };
  }
  if (normalized === '/account' || normalized.startsWith('/account/')) {
    return {
      route: 'account',
      productId: null,
      category: null,
      accountTab,
    };
  }
  if (normalized === '/merchants' || normalized.startsWith('/merchants/')) {
    return {
      route: 'merchants',
      productId: null,
      category: null,
      accountTab: 'benefits',
    };
  }
  if (normalized === '/categories' || normalized.startsWith('/categories/')) {
    return {
      route: 'categories',
      productId: null,
      category: null,
      accountTab: 'benefits',
    };
  }
  if (normalized === '/catalog') {
    return {
      route: 'catalog',
      productId: null,
      category: categoryParam,
      accountTab: 'benefits',
    };
  }
  if (normalized === '/checkout') {
    return {
      route: 'checkout',
      productId: null,
      category: null,
      accountTab: 'benefits',
    };
  }
  if (normalized === '/request-order') {
    return {
      route: 'request-order',
      productId: null,
      category: null,
      accountTab: 'benefits',
    };
  }
  if (normalized.startsWith('/product/')) {
    const id = decodeURIComponent(normalized.slice('/product/'.length));
    if (id) {
      return {
        route: 'product-detail',
        productId: id,
        category: null,
        accountTab: 'benefits',
      };
    }
  }
  return {
    route: 'home',
    productId: null,
    category: null,
    accountTab: 'benefits',
  };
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
  const [accountTab, setAccountTab] = useState<AccountSectionTab>(
    initialLocation.accountTab,
  );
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
  const [showLangHint, setShowLangHint] = useState(false);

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
  const {summary: customerSummary} = useCustomer();
  const [cartEverOpened, setCartEverOpened] = useState(false);
  const t = TRANSLATIONS[lang];

  useEffect(() => {
    if (cartOpen) setCartEverOpened(true);
  }, [cartOpen]);

  useEffect(() => {
    if (route === 'nadman-control' || route === 'seller') return;
    try {
      if (window.localStorage.getItem('oriyelle_lang_hint_seen_v1')) {
        return;
      }
    } catch {
      return;
    }
    const timer = window.setTimeout(() => {
      try {
        window.localStorage.setItem('oriyelle_lang_hint_seen_v1', '1');
      } catch {
        // ignore storage errors
      }
      setShowLangHint(true);
    }, 600);
    return () => window.clearTimeout(timer);
  }, [route]);

  useEffect(() => {
    if (!showLangHint) return;
    const autoClose = window.setTimeout(() => {
      setShowLangHint(false);
    }, 10000);
    return () => window.clearTimeout(autoClose);
  }, [showLangHint]);

  const dismissLangHint = useCallback(() => {
    setShowLangHint(false);
    try {
      window.localStorage.setItem('oriyelle_lang_hint_seen_v1', '1');
    } catch {
      // ignore storage errors
    }
  }, []);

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

  const navigateTo = useCallback(
    (
      nextRoute: AppRoute,
      productId?: string,
      nextTab?: AccountSectionTab,
      nextCategory?: string,
    ) => {
      const currentParams = new URLSearchParams(window.location.search);
      const refParam = currentParams.get('ref');
      const buildPath = (
        basePath: string,
        extraTab?: AccountSectionTab,
        extraCategory?: string,
      ) => {
        const nextParams = new URLSearchParams();
        if (extraTab && extraTab !== 'benefits') {
          nextParams.set('tab', extraTab);
        }
        if (extraCategory && extraCategory !== 'সব') {
          nextParams.set('category', extraCategory);
        }
        if (refParam) {
          nextParams.set('ref', refParam);
        }
        const qs = nextParams.toString();
        return qs ? `${basePath}?${qs}` : basePath;
      };

      const targetPath =
        nextRoute === 'seller'
          ? '/seller'
          : nextRoute === 'nadman-control'
            ? '/admin'
            : nextRoute === 'free-delivery'
              ? buildPath('/free-delivery')
              : nextRoute === 'account'
                ? buildPath('/account', nextTab)
                : nextRoute === 'merchants'
                  ? buildPath('/merchants')
                  : nextRoute === 'categories'
                    ? buildPath('/categories')
                    : nextRoute === 'catalog'
                      ? buildPath('/catalog', undefined, nextCategory)
                      : nextRoute === 'checkout'
                        ? buildPath('/checkout')
                        : nextRoute === 'request-order'
                          ? buildPath('/request-order')
                          : nextRoute === 'product-detail' && productId
                            ? buildPath(`/product/${encodeURIComponent(productId)}`)
                            : buildPath('/');
      if (window.location.pathname + window.location.search !== targetPath) {
        window.history.pushState({}, '', targetPath);
      }
      if (productId) {
        setActiveProductId(productId);
      }
      if (nextTab) {
        setAccountTab(nextTab);
      }
      setRoute(nextRoute);
      window.scrollTo({top: 0, behavior: 'smooth'});
    },
    [],
  );

  const navigateToFreeDelivery = useCallback(() => {
    setSearchOpen(false);
    setMobileMenuOpen(false);
    setHelpMenuOpen(false);
    navigateTo('free-delivery');
  }, [navigateTo]);

  const navigateToAccount = useCallback(
    (tab: AccountSectionTab = 'benefits') => {
      setSearchOpen(false);
      setMobileMenuOpen(false);
      setHelpMenuOpen(false);
      navigateTo('account', undefined, tab);
    },
    [navigateTo],
  );

  useEffect(() => {
    const handleRouteChange = () => {
      const resolved = resolveRoute(
        window.location.pathname,
        window.location.search,
        window.location.hash,
      );
      setRoute(resolved.route);
      setAccountTab(resolved.accountTab);
      if (resolved.route === 'catalog') {
        setSelectedCategory(resolved.category || 'সব');
      }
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
    navigateTo('catalog', undefined, undefined, category);
  };

  const handleOpenMerchant = (shopName: string) => {
    setSelectedCategory('সব');
    setSearchQuery(shopName);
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

                <div className="relative shrink-0">
                  <button
                    type="button"
                    onClick={() => {
                      setLang((prev) => (prev === 'bn' ? 'en' : 'bn'));
                      if (showLangHint) {
                        dismissLangHint();
                      }
                    }}
                    aria-label="Toggle language"
                    className="min-h-[36px] sm:min-h-[34px] px-2 py-1 text-[11px] font-bold tracking-wide text-[#1A1A1A] border border-[#E5E7EB] bg-[#F3F4F6] hover:bg-[#1C1E21] hover:text-white hover:border-[#1C1E21] rounded-[2px] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    {lang === 'bn' ? 'EN/বাং' : 'বাং/EN'}
                  </button>

                  {showLangHint && (
                    <div
                      role="dialog"
                      aria-label="ভাষা পরিবর্তনের নির্দেশনা"
                      className="absolute right-0 top-full mt-2.5 w-64 sm:w-72 bg-white border border-[#1C1E21] shadow-xl rounded-md p-3.5 z-50 text-left animate-fade-up"
                    >
                      <span
                        aria-hidden="true"
                        className="absolute -top-1.5 right-4 w-3 h-3 bg-white border-l border-t border-[#1C1E21] rotate-45"
                      />
                      <div className="flex items-start justify-between gap-2">
                        <p className="text-xs font-bold text-[#111111]">
                          ভাষা বদলান (বাংলা ↔ English)
                        </p>
                        <button
                          type="button"
                          onClick={dismissLangHint}
                          aria-label="নির্দেশনা বন্ধ করুন"
                          className="p-0.5 text-[#6B7280] hover:text-[#111111] cursor-pointer shrink-0"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </div>
                      <p className="text-[11px] text-[#52525B] leading-relaxed mt-1.5">
                        উপরের এই <strong>বাং/EN</strong> সুইচে চাপ দিলে পুরো ওয়েবসাইটের লেখা মুহূর্তেই বাংলা বা ইংরেজিতে বদলে যাবে।
                      </p>
                      <div className="flex items-center justify-between gap-2 mt-3">
                        <span className="text-[10px] text-[#71717A]">
                          ১০ সেকেন্ডে বন্ধ হবে
                        </span>
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => {
                              setLang((prev) => (prev === 'bn' ? 'en' : 'bn'));
                              dismissLangHint();
                            }}
                            className="min-h-[32px] px-2.5 py-1 rounded bg-[#E05248] hover:bg-[#C9433A] text-white text-[11px] font-semibold cursor-pointer whitespace-nowrap"
                          >
                            {lang === 'bn' ? 'English' : 'বাংলায় দেখুন'}
                          </button>
                          <button
                            type="button"
                            onClick={dismissLangHint}
                            className="min-h-[32px] px-2.5 py-1 rounded border border-[#E5E7EB] text-[#18181B] hover:bg-[#F4F4F5] text-[11px] font-semibold cursor-pointer whitespace-nowrap"
                          >
                            বুঝেছি
                          </button>
                        </div>
                      </div>
                    </div>
                  )}
                </div>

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
            onOpenCategories={() => navigateTo('categories')}
            onViewAll={() => handleOpenCategory('সব')}
            onOpenProduct={handleOpenClothingProduct}
            onOpenFreeDelivery={navigateToFreeDelivery}
            onOpenReferFriend={() => navigateToAccount('referral')}
            onSelectMerchant={handleOpenMerchant}
            onVisitMerchants={() => navigateTo('merchants')}
            onOpenRequestOrder={() => navigateTo('request-order')}
          />
        )}

        {route === 'categories' && (
          <div key="categories-view" className="animate-fade-up-fast">
            <Suspense
              fallback={
                <div className="bg-white border border-[#E5E7EB] rounded-[2px] p-10 text-center text-sm text-[#6B7280]">
                  {lang === 'bn'
                    ? 'ক্যাটাগরি লোড হচ্ছে...'
                    : 'Loading categories...'}
                </div>
              }
            >
              <CategoriesPage
                clothing={clothing}
                loading={loading}
                lang={lang}
                onBackHome={() => navigateTo('home')}
                onSelectCategory={handleOpenCategory}
                onViewAllProducts={() => handleOpenCategory('সব')}
              />
            </Suspense>
          </div>
        )}

        {route === 'merchants' && (
          <div key="merchants-view" className="animate-fade-up-fast">
            <Suspense
              fallback={
                <div className="bg-white border border-[#E5E7EB] rounded-[2px] p-10 text-center text-sm text-[#6B7280]">
                  {lang === 'bn'
                    ? 'মার্চেন্ট তালিকা লোড হচ্ছে...'
                    : 'Loading merchants...'}
                </div>
              }
            >
              <MerchantsDirectoryPage
                lang={lang}
                onBackHome={() => navigateTo('home')}
                onSelectMerchant={handleOpenMerchant}
                onOpenBecomeMerchant={() => navigateTo('seller')}
              />
            </Suspense>
          </div>
        )}

        {route === 'free-delivery' && (
          <div key="free-delivery-view" className="animate-fade-up-fast">
            <Suspense
              fallback={
                <div className="bg-white border border-[#E5E7EB] rounded-[2px] p-10 text-center text-sm text-[#6B7280]">
                  {lang === 'bn'
                    ? 'ফ্রি ডেলিভারি কালেকশন লোড হচ্ছে...'
                    : 'Loading free delivery collection...'}
                </div>
              }
            >
              <FreeDeliveryPage
                clothing={clothing}
                loading={loading}
                lang={lang}
                onBackHome={() => navigateTo('home')}
                onOpenProduct={handleOpenClothingProduct}
                onOpenReferFriend={() => navigateToAccount('referral')}
              />
            </Suspense>
          </div>
        )}

        {route === 'account' && (
          <div key="account-view" className="animate-fade-up-fast">
            <Suspense
              fallback={
                <div className="bg-white border border-[#E5E7EB] rounded-[2px] p-10 text-center text-sm text-[#6B7280]">
                  {lang === 'bn'
                    ? 'অ্যাকাউন্ট লোড হচ্ছে...'
                    : 'Loading account...'}
                </div>
              }
            >
              <CustomerAccountPage
                lang={lang}
                initialTab={accountTab}
                onBackHome={() => navigateTo('home')}
                onOpenFreeDelivery={navigateToFreeDelivery}
                onOpenReportIssue={() => setIssueModalOpen(true)}
              />
            </Suspense>
          </div>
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
                  onOpenAccount={() => navigateToAccount('benefits')}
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

        {route === 'request-order' && (
          <div key="request-order-view" className="animate-fade-up-fast">
            <Suspense
              fallback={
                <div className="bg-white border border-[#E5E7EB] rounded-[2px] p-10 text-center text-sm text-[#6B7280]">
                  {lang === 'bn'
                    ? 'অর্ডার রিকোয়েস্ট পেজ লোড হচ্ছে...'
                    : 'Loading request order page...'}
                </div>
              }
            >
              <RequestOrderCheckoutPage
                lang={lang}
                onBackHome={() => navigateTo('home')}
              />
            </Suspense>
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

      {/* 4-Column Storefront Footer */}
      {isStorefront && (
        <footer className="border-t border-[#EEEEEE] bg-[#FAFAFA] pb-24 md:pb-12">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 sm:py-16">
            <div className="grid grid-cols-2 md:grid-cols-4 gap-8 sm:gap-10">
              {/* Column 1: Brand summary & social links */}
              <div className="col-span-2 md:col-span-1 space-y-4">
                <button
                  type="button"
                  onClick={() => jumpToHomeSection()}
                  className="inline-flex items-center gap-2.5 group cursor-pointer"
                >
                  <img
                    src={OFFICIAL_LOGO_URL}
                    alt="Oriyelle.com logo"
                    className="w-8 h-8 object-contain mix-blend-multiply shrink-0 transition-transform duration-200 group-hover:scale-105"
                  />
                  <span className="font-display text-lg font-bold tracking-tight text-[#222222]">
                    Oriyelle.com
                  </span>
                </button>
                <p className="text-xs sm:text-[13px] text-[#777777] leading-relaxed max-w-xs">
                  {lang === 'bn'
                    ? 'প্রতিদিনের আধুনিক ও রুচিশীল ফ্যাশনের বিশ্বস্ত অনলাইন ঠিকানা।'
                    : 'Your destination for modern, thoughtful fashion and everyday essentials.'}
                </p>
                <div className="space-y-1.5">
                  <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[11px] font-semibold uppercase tracking-[0.08em]">
                    <a
                      href={OFFICIAL_FACEBOOK_URL}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-[#555555] hover:text-[#171717] transition-colors"
                    >
                      Facebook
                    </a>
                    <span aria-hidden="true" className="text-[#D4D4D4]">
                      ·
                    </span>
                    <a
                      href={supportWhatsAppUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-[#555555] hover:text-[#171717] transition-colors"
                    >
                      WhatsApp
                    </a>
                  </div>
                  <a
                    href={`mailto:${SUPPORT_EMAIL}`}
                    className="block text-[11.5px] text-[#555555] hover:text-[#171717] transition-colors font-medium"
                  >
                    {SUPPORT_EMAIL}
                  </a>
                </div>
              </div>

              {/* Column 2: Customer Service */}
              <div className="space-y-3">
                <h3 className="text-[11px] font-semibold uppercase tracking-[0.12em] text-[#222222]">
                  {lang === 'bn' ? 'কাস্টমার সার্ভিস' : 'Customer Service'}
                </h3>
                <ul className="space-y-1">
                  <li>
                    <a
                      href={supportWhatsAppUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-xs sm:text-[13px] text-[#666666] hover:text-[#171717] py-1 block transition-colors"
                    >
                      {lang === 'bn' ? 'যোগাযোগ করুন' : 'Contact Us'}
                    </a>
                  </li>
                  <li>
                    <button
                      type="button"
                      onClick={() => setIssueModalOpen(true)}
                      className="text-xs sm:text-[13px] text-[#666666] hover:text-[#171717] py-1 block text-left transition-colors cursor-pointer"
                    >
                      {lang === 'bn' ? 'সহায়তা ও সাপোর্ট' : 'Help & Support'}
                    </button>
                  </li>
                  <li>
                    <button
                      type="button"
                      onClick={() => setPolicyModal('delivery')}
                      className="text-xs sm:text-[13px] text-[#666666] hover:text-[#171717] py-1 block text-left transition-colors cursor-pointer"
                    >
                      {lang === 'bn'
                        ? 'ডেলিভারি তথ্য'
                        : 'Delivery Information'}
                    </button>
                  </li>
                  <li>
                    <button
                      type="button"
                      onClick={() => setPolicyModal('return')}
                      className="text-xs sm:text-[13px] text-[#666666] hover:text-[#171717] py-1 block text-left transition-colors cursor-pointer"
                    >
                      {lang === 'bn'
                        ? 'রিটার্ন ও এক্সচেঞ্জ পলিসি'
                        : 'Return & Exchange Policy'}
                    </button>
                  </li>
                </ul>
              </div>

              {/* Column 3: Information */}
              <div className="space-y-3">
                <h3 className="text-[11px] font-semibold uppercase tracking-[0.12em] text-[#222222]">
                  {lang === 'bn' ? 'তথ্য' : 'Information'}
                </h3>
                <ul className="space-y-1">
                  <li>
                    <button
                      type="button"
                      onClick={() => setPolicyModal('about')}
                      className="text-xs sm:text-[13px] text-[#666666] hover:text-[#171717] py-1 block text-left transition-colors cursor-pointer"
                    >
                      {lang === 'bn' ? 'অরিয়েলে সম্পর্কে' : 'About Oriyelle'}
                    </button>
                  </li>
                  <li>
                    <button
                      type="button"
                      onClick={() => setPolicyModal('size-guide')}
                      className="text-xs sm:text-[13px] text-[#666666] hover:text-[#171717] py-1 block text-left transition-colors cursor-pointer"
                    >
                      {lang === 'bn' ? 'সাইজ গাইড' : 'Size Guide'}
                    </button>
                  </li>
                  <li>
                    <button
                      type="button"
                      onClick={() => setPolicyModal('privacy')}
                      className="text-xs sm:text-[13px] text-[#666666] hover:text-[#171717] py-1 block text-left transition-colors cursor-pointer"
                    >
                      {lang === 'bn' ? 'প্রাইভেসি পলিসি' : 'Privacy Policy'}
                    </button>
                  </li>
                  <li>
                    <button
                      type="button"
                      onClick={() => setPolicyModal('terms')}
                      className="text-xs sm:text-[13px] text-[#666666] hover:text-[#171717] py-1 block text-left transition-colors cursor-pointer"
                    >
                      {lang === 'bn'
                        ? 'শর্তাবলী ও নীতিমালা'
                        : 'Terms & Conditions'}
                    </button>
                  </li>
                </ul>
              </div>

              {/* Column 4: Shopping */}
              <div className="col-span-2 md:col-span-1 space-y-3">
                <h3 className="text-[11px] font-semibold uppercase tracking-[0.12em] text-[#222222]">
                  {lang === 'bn' ? 'শপিং' : 'Shopping'}
                </h3>
                <ul className="space-y-1">
                  <li>
                    <button
                      type="button"
                      onClick={() => handleOpenCategory('ছেলেদের পোশাক')}
                      className="text-xs sm:text-[13px] text-[#666666] hover:text-[#171717] py-1 block text-left transition-colors cursor-pointer"
                    >
                      {lang === 'bn' ? 'ছেলেদের ফ্যাশন' : "Men's Fashion"}
                    </button>
                  </li>
                  <li>
                    <button
                      type="button"
                      onClick={() => handleOpenCategory('মেয়েদের ওড়না')}
                      className="text-xs sm:text-[13px] text-[#666666] hover:text-[#171717] py-1 block text-left transition-colors cursor-pointer"
                    >
                      {lang === 'bn' ? 'মেয়েদের ফ্যাশন' : "Women's Fashion"}
                    </button>
                  </li>
                  <li>
                    <button
                      type="button"
                      onClick={() => handleOpenCategory('সব')}
                      className="text-xs sm:text-[13px] text-[#666666] hover:text-[#171717] py-1 block text-left transition-colors cursor-pointer"
                    >
                      {lang === 'bn' ? 'সব পণ্য' : 'All Products'}
                    </button>
                  </li>
                </ul>
                <div className="pt-2 flex flex-col items-start gap-2">
                  <a
                    href={supportWhatsAppUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 min-h-[38px] text-[11px] font-semibold uppercase tracking-[0.06em] text-white bg-[#171717] hover:bg-[#333333] transition-colors rounded-[2px]"
                  >
                    <MessageCircle className="w-3.5 h-3.5 shrink-0" />
                    <span>{lang === 'bn' ? 'হোয়াটসঅ্যাপ' : 'WhatsApp'}</span>
                  </a>
                  <a
                    href={`mailto:${SUPPORT_EMAIL}`}
                    className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 min-h-[38px] text-[11px] font-semibold uppercase tracking-[0.06em] text-[#222222] bg-white border border-[#D4D4D4] hover:border-[#171717] transition-colors rounded-[2px]"
                  >
                    <Mail className="w-3.5 h-3.5 shrink-0" />
                    <span>{lang === 'bn' ? 'ইমেইল' : 'Email'}</span>
                  </a>
                </div>
              </div>
            </div>

            <div className="mt-10 pt-6 border-t border-[#E5E5E5] flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-[#777777]">
              <p>
                {lang === 'bn'
                  ? '© ২০২৬ Oriyelle.com। সর্বস্বত্ব সংরক্ষিত।'
                  : '© 2026 Oriyelle.com. All Rights Reserved.'}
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
            onOpenAccount={() => navigateToAccount('benefits')}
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
                : route === 'account'
                  ? 'account'
                  : 'other'
          }
          totalItems={totalItems}
          hasReward={Boolean(
            customerSummary && customerSummary.totalAvailableFreeDeliveries > 0,
          )}
          onHome={() => jumpToHomeSection()}
          onCategories={() => handleOpenCategory('সব')}
          onOpenCart={openCart}
          onAccount={() => navigateToAccount('benefits')}
        />
      )}
    </div>
  );
}

export default function App() {
  return (
    <CustomerProvider>
      <CartProvider>
        <OriyelleAppShell />
      </CartProvider>
    </CustomerProvider>
  );
}
