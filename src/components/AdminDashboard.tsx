import React, {useCallback, useEffect, useState} from 'react';
import {
  BarChart3,
  Bell,
  BellRing,
  Boxes,
  Camera,
  FileBarChart2,
  Languages,
  LayoutDashboard,
  Lock,
  LogOut,
  Menu,
  Package,
  RefreshCw,
  Settings,
  ShoppingBag,
  Store,
  TicketPercent,
  Users,
  Wallet,
  X,
} from 'lucide-react';
import type {
  AdminAuditLogRecord,
  AdminCustomerSummary,
  AdminDateRange,
  AdminOverviewData,
  AdminSellerSummary,
  ClothingAvailability,
  ClothingItem,
  CustomCouponRecord,
  CustomOrderRequest,
  InventoryLogRecord,
  MarketplaceSettings,
  OfferSettings,
  SellerOrderItem,
  SiteFeedback,
  StoreOrder,
} from '../types';
import type {SellerLocationsMap} from '../config/gazipurLocations';
import {
  adminFetchAuditLogsApi,
  adminFetchCustomCouponsApi,
  adminFetchCustomersApi,
  adminFetchInventoryLogsApi,
  adminFetchOrderRequestsApi,
  adminFetchOrdersApi,
  adminFetchOverviewApi,
  adminFetchProductsApi,
  adminVerifyPinApi,
} from '../services/adminApi';
import {
  adminFetchOrderItemsApi,
  adminFetchSellersApi,
  adminFetchSettingsApi,
  adminFetchSiteFeedbackApi,
  adminLogoutApi,
} from '../services/sellerApi';
import {
  ADMIN_NAV_ITEMS,
  ADMIN_RANGE_LABELS,
  readStoredAdminLang,
  saveStoredAdminLang,
  t,
  type AdminLang,
  type AdminSectionId,
} from './admin/adminI18n';
import {AdminOverviewPanel} from './admin/AdminOverviewPanel';
import {AdminOrdersPanel} from './admin/AdminOrdersPanel';
import {AdminRequestOrdersPanel} from './admin/AdminRequestOrdersPanel';
import {AdminProductsPanel} from './admin/AdminProductsPanel';
import {AdminMerchantsPanel} from './admin/AdminMerchantsPanel';
import {AdminInventoryPanel} from './admin/AdminInventoryPanel';
import {AdminCustomersPanel} from './admin/AdminCustomersPanel';
import {AdminPromotionsPanel} from './admin/AdminPromotionsPanel';
import {AdminFinancePanel} from './admin/AdminFinancePanel';
import {AdminReportsPanel} from './admin/AdminReportsPanel';
import {AdminSettingsPanel} from './admin/AdminSettingsPanel';
import {AdminPWAInstallButton} from './admin/AdminPWAInstallButton';
import {OfflineIndicator} from './OfflineIndicator';
import {usePushNotifications} from '../hooks/usePushNotifications';
import {PushAlertControlCard} from './PushAlertControlCard';

interface AdminDashboardProps {
  clothing: ClothingItem[];
  authenticated: boolean;
  onUnlock: () => void;
  onLock: () => void;
  onRefreshCatalog: () => Promise<void>;
  onClothingAdded: (item: ClothingItem) => void;
  onClothingUpdated: (
    id: string,
    price: number,
    availability: ClothingAvailability,
  ) => void;
  onClothingAvailabilityChanged: (
    id: string,
    availability: ClothingAvailability,
  ) => void;
  onClothingDeleted: (id: string) => void;
  offerSettings: OfferSettings;
  onOfferSettingsChanged: (next: OfferSettings) => void;
  sellerLocations: SellerLocationsMap;
  onSellerLocationsChanged: (next: SellerLocationsMap) => void;
}

const NAV_ICONS: Record<AdminSectionId, React.ComponentType<{className?: string}>> = {
  overview: LayoutDashboard,
  orders: ShoppingBag,
  requestOrders: Camera,
  products: Package,
  merchants: Store,
  inventory: Boxes,
  customers: Users,
  promotions: TicketPercent,
  finance: Wallet,
  reports: FileBarChart2,
  settings: Settings,
};

const MOBILE_PRIMARY_TABS: AdminSectionId[] = [
  'overview',
  'orders',
  'requestOrders',
  'products',
];

export function AdminDashboard({
  authenticated,
  onUnlock,
  onLock,
  onRefreshCatalog,
  offerSettings,
  onOfferSettingsChanged,
  sellerLocations,
  onSellerLocationsChanged,
}: AdminDashboardProps) {
  const [lang, setLang] = useState<AdminLang>(() => readStoredAdminLang());
  const [activeSection, setActiveSection] = useState<AdminSectionId>('overview');
  const [dateRange, setDateRange] = useState<AdminDateRange>('30d');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  // Login screen state
  const [pin, setPin] = useState('');
  const [verifying, setVerifying] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  // Server-sourced Admin data
  const [overview, setOverview] = useState<AdminOverviewData | null>(null);
  const [orders, setOrders] = useState<StoreOrder[]>([]);
  const [orderRequests, setOrderRequests] = useState<CustomOrderRequest[]>([]);
  const [orderItems, setOrderItems] = useState<SellerOrderItem[]>([]);
  const [products, setProducts] = useState<ClothingItem[]>([]);
  const [sellers, setSellers] = useState<AdminSellerSummary[]>([]);
  const [customers, setCustomers] = useState<AdminCustomerSummary[]>([]);
  const [coupons, setCoupons] = useState<CustomCouponRecord[]>([]);
  const [inventoryLogs, setInventoryLogs] = useState<InventoryLogRecord[]>([]);
  const [auditLogs, setAuditLogs] = useState<AdminAuditLogRecord[]>([]);
  const [settings, setSettings] = useState<MarketplaceSettings | null>(null);
  const [feedback, setFeedback] = useState<SiteFeedback[]>([]);

  const [loading, setLoading] = useState(false);
  const [dataError, setDataError] = useState<string | null>(null);
  const adminPush = usePushNotifications({
    role: 'admin',
    enabled: authenticated,
  });

  const toggleLang = () => {
    setLang((prev) => {
      const next: AdminLang = prev === 'bn' ? 'en' : 'bn';
      saveStoredAdminLang(next);
      return next;
    });
  };

  const loadAllAdminData = useCallback(
    async (range: AdminDateRange = dateRange) => {
      setLoading(true);
      setDataError(null);
      try {
        const [
          overviewRes,
          ordersRes,
          orderItemsRes,
          productsRes,
          sellersRes,
          customersRes,
          couponsRes,
          invRes,
          auditRes,
          settingsRes,
          feedbackRes,
          orderRequestsRes,
        ] = await Promise.all([
          adminFetchOverviewApi(range),
          adminFetchOrdersApi(),
          adminFetchOrderItemsApi(),
          adminFetchProductsApi(),
          adminFetchSellersApi(),
          adminFetchCustomersApi(),
          adminFetchCustomCouponsApi(),
          adminFetchInventoryLogsApi(),
          adminFetchAuditLogsApi(),
          adminFetchSettingsApi(),
          adminFetchSiteFeedbackApi(),
          adminFetchOrderRequestsApi().catch(() => [] as CustomOrderRequest[]),
        ]);
        setOverview(overviewRes);
        setOrders(ordersRes);
        setOrderItems(orderItemsRes);
        setProducts(productsRes);
        setSellers(sellersRes);
        setCustomers(customersRes);
        setCoupons(couponsRes);
        setInventoryLogs(invRes);
        setAuditLogs(auditRes);
        setSettings(settingsRes);
        setFeedback(feedbackRes);
        setOrderRequests(orderRequestsRes);
      } catch (err) {
        const e = err as Error & {status?: number};
        if (e.status === 401) {
          onLock();
          return;
        }
        setDataError(
          e.message ||
            t(
              lang,
              'অ্যাডমিন তথ্য লোড করা যায়নি। আবার চেষ্টা করুন।',
              'Failed to load admin data. Please try again.',
            ),
        );
      } finally {
        setLoading(false);
      }
    },
    [dateRange, lang, onLock],
  );

  useEffect(() => {
    if (!authenticated) return;
    void loadAllAdminData(dateRange);
  }, [authenticated, dateRange, loadAllAdminData]);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!pin.trim()) return;
    setVerifying(true);
    setAuthError(null);
    try {
      const res = await adminVerifyPinApi(pin.trim());
      if (res.authenticated) {
        setPin('');
        onUnlock();
      } else {
        setAuthError(t(lang, 'পিন সঠিক নয়।', 'Invalid PIN or password.'));
      }
    } catch (err) {
      setAuthError(
        err instanceof Error
          ? err.message
          : t(lang, 'লগইন করা যায়নি।', 'Login failed.'),
      );
    } finally {
      setVerifying(false);
    }
  };

  const handleLogout = async () => {
    try {
      await adminLogoutApi();
    } catch {
      // ignore
    }
    onLock();
  };

  const refreshAfterMutation = async (refreshStorefront = false) => {
    await loadAllAdminData(dateRange);
    if (refreshStorefront) {
      try {
        await onRefreshCatalog();
      } catch {
        // non-blocking storefront refresh
      }
    }
  };

  const badgeCount = (id: AdminSectionId): number => {
    if (id === 'requestOrders') {
      return orderRequests.filter((r) => r.status === 'Pending Review').length;
    }
    if (!overview) return 0;
    if (id === 'orders') return overview.kpis.pendingOrders;
    if (id === 'products') return overview.kpis.pendingProductApprovals;
    if (id === 'merchants') return overview.kpis.pendingMerchants;
    if (id === 'inventory')
      return overview.kpis.lowStockCount + overview.kpis.outOfStockCount;
    return 0;
  };

  const selectSection = (id: AdminSectionId) => {
    setActiveSection(id);
    setMobileMenuOpen(false);
  };

  // =========================================================================
  // Login Gate
  // =========================================================================
  if (!authenticated) {
    return (
      <div className="min-h-screen bg-slate-50 flex flex-col items-center justify-center p-4">
        <div className="w-full max-w-sm bg-white border border-slate-200 rounded-xl p-6 space-y-5">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <img
                src="/oriyelle-icon-192.png"
                alt="Oriyelle"
                className="w-9 h-9 rounded-lg border border-slate-200 object-cover"
              />
              <div>
                <h1 className="text-sm font-bold text-slate-900">Oriyelle Admin</h1>
                <p className="text-[11px] text-slate-500">
                  {t(lang, 'নিরাপদ কন্ট্রোল প্যানেল', 'Secure Control Panel')}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={toggleLang}
              className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold border border-slate-200 rounded-md hover:bg-slate-50 cursor-pointer"
            >
              <Languages className="w-3.5 h-3.5" />
              <span>{lang === 'bn' ? 'EN' : 'বাং'}</span>
            </button>
          </div>

          <form onSubmit={handleLogin} className="space-y-3.5">
            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-slate-700 flex items-center gap-1.5">
                <Lock className="w-3.5 h-3.5 text-slate-500" />
                <span>{t(lang, 'অ্যাডমিন পিন / পাসওয়ার্ড', 'Admin PIN / Password')}</span>
              </label>
              <input
                type="password"
                autoComplete="current-password"
                required
                value={pin}
                onChange={(e) => setPin(e.target.value)}
                placeholder="••••"
                className="w-full px-3.5 py-2.5 text-sm font-mono tracking-widest border border-slate-300 rounded-lg focus:outline-none focus:border-emerald-800"
              />
            </div>

            {authError && (
              <p className="text-xs text-rose-700 bg-rose-50 border border-rose-200 px-3 py-2 rounded-lg">
                {authError}
              </p>
            )}

            <button
              type="submit"
              disabled={verifying}
              className="w-full py-2.5 text-xs font-bold bg-slate-900 text-white rounded-lg hover:bg-slate-800 cursor-pointer disabled:opacity-50"
            >
              {verifying
                ? t(lang, 'যাচাই হচ্ছে...', 'Verifying...')
                : t(lang, 'অ্যাডমিন প্যানেলে প্রবেশ করুন', 'Sign in to Admin')}
            </button>
          </form>

          <AdminPWAInstallButton lang={lang} />

          <p className="text-[11px] text-slate-400 text-center">
            {t(
              lang,
              'সার্ভার সেশন কুকি দ্বারা সুরক্ষিত।',
              'Protected by HTTP-only server session cookies.',
            )}
          </p>
        </div>
      </div>
    );
  }

  const activeNav = ADMIN_NAV_ITEMS.find((item) => item.id === activeSection) || ADMIN_NAV_ITEMS[0];

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 flex">
      <OfflineIndicator />

      {/* Desktop Fixed Sidebar */}
      <aside className="hidden lg:flex w-60 shrink-0 bg-white border-r border-slate-200 flex-col sticky top-0 h-screen">
        <div className="h-14 px-4 border-b border-slate-200 flex items-center gap-2.5 shrink-0">
          <img
            src="/oriyelle-icon-192.png"
            alt="Oriyelle"
            className="w-7 h-7 rounded-md border border-slate-200 object-cover"
          />
          <div className="min-w-0">
            <p className="text-xs font-bold text-slate-900 truncate">Oriyelle.com</p>
            <p className="text-[10px] text-slate-500 uppercase tracking-wider">
              {t(lang, 'অ্যাডমিন প্যানেল', 'Admin Console')}
            </p>
          </div>
        </div>

        <nav className="flex-1 overflow-y-auto p-3 space-y-0.5">
          {ADMIN_NAV_ITEMS.map((item) => {
            const Icon = NAV_ICONS[item.id];
            const active = activeSection === item.id;
            const count = badgeCount(item.id);
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => selectSection(item.id)}
                className={`w-full flex items-center justify-between gap-2 px-3 py-2 rounded-lg text-xs font-medium cursor-pointer transition-colors ${
                  active
                    ? 'bg-emerald-50 text-emerald-900 font-semibold border border-emerald-200/80'
                    : 'text-slate-600 hover:bg-slate-100 border border-transparent'
                }`}
              >
                <span className="flex items-center gap-2.5 min-w-0">
                  <Icon className="w-4 h-4 shrink-0" />
                  <span className="truncate">{lang === 'bn' ? item.bn : item.en}</span>
                </span>
                {count > 0 && (
                  <span className="px-1.5 py-0.5 text-[10px] font-mono tabular-nums font-bold rounded bg-amber-100 text-amber-900">
                    {count}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        <div className="p-3 border-t border-slate-200 space-y-2 shrink-0">
          <AdminPWAInstallButton lang={lang} compact />
          <button
            type="button"
            onClick={() => void handleLogout()}
            className="w-full flex items-center gap-2 px-3 py-2 rounded-lg text-xs font-semibold text-rose-700 hover:bg-rose-50 cursor-pointer"
          >
            <LogOut className="w-4 h-4" />
            <span>{t(lang, 'লগআউট', 'Log out')}</span>
          </button>
        </div>
      </aside>

      {/* Mobile Slide-Over Navigation Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-slate-950/50"
            onClick={() => setMobileMenuOpen(false)}
          />
          <div className="relative w-64 max-w-[82vw] bg-white h-full border-r border-slate-200 flex flex-col z-10">
            <div className="h-14 px-4 border-b border-slate-200 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <img
                  src="/oriyelle-icon-192.png"
                  alt="Oriyelle"
                  className="w-7 h-7 rounded-md border border-slate-200"
                />
                <span className="text-xs font-bold text-slate-900">Oriyelle Admin</span>
              </div>
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                className="p-1.5 text-slate-500 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <nav className="flex-1 overflow-y-auto p-3 space-y-0.5">
              {ADMIN_NAV_ITEMS.map((item) => {
                const Icon = NAV_ICONS[item.id];
                const active = activeSection === item.id;
                const count = badgeCount(item.id);
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => selectSection(item.id)}
                    className={`w-full flex items-center justify-between gap-2 px-3 py-2.5 rounded-lg text-xs font-medium cursor-pointer ${
                      active
                        ? 'bg-emerald-50 text-emerald-900 font-semibold'
                        : 'text-slate-700 hover:bg-slate-100'
                    }`}
                  >
                    <span className="flex items-center gap-2.5">
                      <Icon className="w-4 h-4" />
                      <span>{lang === 'bn' ? item.bn : item.en}</span>
                    </span>
                    {count > 0 && (
                      <span className="px-1.5 py-0.5 text-[10px] font-mono tabular-nums font-bold rounded bg-amber-100 text-amber-900">
                        {count}
                      </span>
                    )}
                  </button>
                );
              })}
            </nav>
            <div className="p-3 border-t border-slate-200 space-y-2">
              <AdminPWAInstallButton lang={lang} compact />
              <button
                type="button"
                onClick={() => void handleLogout()}
                className="w-full flex items-center gap-2 px-3 py-2 rounded-lg text-xs font-semibold text-rose-700 hover:bg-rose-50 cursor-pointer"
              >
                <LogOut className="w-4 h-4" />
                <span>{t(lang, 'লগআউট', 'Log out')}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Main Content Workspace */}
      <div className="flex-1 min-w-0 flex flex-col">
        <header className="sticky top-0 z-30 h-14 bg-white border-b border-slate-200 px-3 sm:px-5 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Open menu"
              className="lg:hidden p-1.5 rounded-md border border-slate-200 text-slate-700 cursor-pointer"
            >
              <Menu className="w-4 h-4" />
            </button>
            <div className="min-w-0">
              <p className="text-[10px] text-slate-400 hidden sm:block">
                Oriyelle Admin / {lang === 'bn' ? activeNav.bn : activeNav.en}
              </p>
              <h1 className="text-sm font-bold text-slate-900 truncate">
                {lang === 'bn' ? activeNav.bn : activeNav.en}
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {(activeSection === 'overview' || activeSection === 'finance') && (
              <select
                aria-label="Date range"
                value={dateRange}
                onChange={(e) => setDateRange(e.target.value as AdminDateRange)}
                className="text-[11px] font-semibold bg-white border border-slate-200 rounded-md px-2 py-1.5 cursor-pointer"
              >
                {(Object.keys(ADMIN_RANGE_LABELS) as AdminDateRange[]).map((r) => (
                  <option key={r} value={r}>
                    {ADMIN_RANGE_LABELS[r][lang]}
                  </option>
                ))}
              </select>
            )}
            <button
              type="button"
              onClick={() => selectSection('settings')}
              title={
                adminPush.subscribed
                  ? t(lang, 'ফোন নোটিফিকেশন চালু আছে', 'Phone alerts active')
                  : t(lang, 'ফোন নোটিফিকেশন চালু করুন', 'Enable phone alerts')
              }
              className={`p-1.5 rounded-md border cursor-pointer ${
                adminPush.subscribed
                  ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                  : 'border-slate-200 bg-white hover:bg-slate-50 text-slate-700'
              }`}
            >
              {adminPush.subscribed ? (
                <BellRing className="w-3.5 h-3.5" />
              ) : (
                <Bell className="w-3.5 h-3.5" />
              )}
            </button>
            <button
              type="button"
              onClick={() => void loadAllAdminData(dateRange)}
              title={t(lang, 'রিফ্রেশ', 'Refresh')}
              className="p-1.5 rounded-md border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            </button>
            <button
              type="button"
              onClick={toggleLang}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-semibold rounded-md border border-slate-200 bg-white hover:bg-slate-50 cursor-pointer whitespace-nowrap"
            >
              <Languages className="w-3.5 h-3.5" />
              <span>{lang === 'bn' ? 'EN' : 'বাং'}</span>
            </button>
          </div>
        </header>

        <main className="flex-1 p-3 sm:p-5 pb-20 lg:pb-6 max-w-[1440px] w-full mx-auto">
          {dataError && (
            <div className="mb-4 bg-rose-50 border border-rose-200 text-rose-800 text-xs px-4 py-2.5 rounded-lg">
              {dataError}
            </div>
          )}

          {activeSection === 'overview' && (
            <div className="space-y-4">
              {!adminPush.subscribed &&
                (adminPush.supported || adminPush.needsIosInstall) &&
                adminPush.permission !== 'denied' && (
                  <PushAlertControlCard
                    lang={lang}
                    role="admin"
                    variant="compact"
                    supported={adminPush.supported}
                    permission={adminPush.permission}
                    subscribed={adminPush.subscribed}
                    busy={adminPush.busy}
                    error={adminPush.error}
                    notice={adminPush.notice}
                    needsIosInstall={adminPush.needsIosInstall}
                    onEnable={adminPush.enablePush}
                    onDisable={adminPush.disablePush}
                    onSendTest={adminPush.sendTestPush}
                  />
                )}
              <AdminOverviewPanel
                lang={lang}
                data={overview}
                loading={loading}
                error={dataError}
                onRetry={() => void loadAllAdminData(dateRange)}
                onNavigate={selectSection}
              />
            </div>
          )}

          {activeSection === 'orders' && (
            <AdminOrdersPanel
              lang={lang}
              orders={orders}
              loading={loading}
              onOrdersChanged={() => refreshAfterMutation(false)}
            />
          )}

          {activeSection === 'requestOrders' && (
            <AdminRequestOrdersPanel
              lang={lang}
              requests={orderRequests}
              loading={loading}
              onChanged={() => refreshAfterMutation(false)}
            />
          )}

          {activeSection === 'products' && (
            <AdminProductsPanel
              lang={lang}
              products={products}
              loading={loading}
              onProductsChanged={() => refreshAfterMutation(true)}
            />
          )}

          {activeSection === 'merchants' && (
            <AdminMerchantsPanel
              lang={lang}
              sellers={sellers}
              loading={loading}
              onSellersChanged={() => refreshAfterMutation(true)}
            />
          )}

          {activeSection === 'inventory' && (
            <AdminInventoryPanel
              lang={lang}
              products={products}
              logs={inventoryLogs}
              loading={loading}
              onChanged={() => refreshAfterMutation(true)}
            />
          )}

          {activeSection === 'customers' && (
            <AdminCustomersPanel
              lang={lang}
              customers={customers}
              loading={loading}
              onChanged={() => refreshAfterMutation(false)}
            />
          )}

          {activeSection === 'promotions' && (
            <AdminPromotionsPanel
              lang={lang}
              coupons={coupons}
              onCouponsChanged={() => refreshAfterMutation(false)}
            />
          )}

          {activeSection === 'finance' && (
            <AdminFinancePanel
              lang={lang}
              overview={overview}
              orderItems={orderItems}
              loading={loading}
              onChanged={() => refreshAfterMutation(false)}
            />
          )}

          {activeSection === 'reports' && (
            <AdminReportsPanel
              lang={lang}
              overview={overview}
              orders={orders}
              orderItems={orderItems}
              sellers={sellers}
              feedback={feedback}
            />
          )}

          {activeSection === 'settings' && (
            <AdminSettingsPanel
              lang={lang}
              clothing={products}
              settings={settings}
              offerSettings={offerSettings}
              sellerLocations={sellerLocations}
              auditLogs={auditLogs}
              onSettingsChanged={() => refreshAfterMutation(false)}
              onOfferSettingsChanged={onOfferSettingsChanged}
              onSellerLocationsChanged={onSellerLocationsChanged}
              pushControl={
                <PushAlertControlCard
                  lang={lang}
                  role="admin"
                  supported={adminPush.supported}
                  permission={adminPush.permission}
                  subscribed={adminPush.subscribed}
                  busy={adminPush.busy}
                  error={adminPush.error}
                  notice={adminPush.notice}
                  needsIosInstall={adminPush.needsIosInstall}
                  onEnable={adminPush.enablePush}
                  onDisable={adminPush.disablePush}
                  onSendTest={adminPush.sendTestPush}
                />
              }
            />
          )}
        </main>

        {/* Mobile Compact Bottom Tab Bar */}
        <nav className="lg:hidden fixed bottom-0 inset-x-0 z-30 h-14 bg-white border-t border-slate-200 grid grid-cols-5">
          {MOBILE_PRIMARY_TABS.map((id) => {
            const def = ADMIN_NAV_ITEMS.find((i) => i.id === id)!;
            const Icon = NAV_ICONS[id];
            const active = activeSection === id;
            const count = badgeCount(id);
            return (
              <button
                key={id}
                type="button"
                onClick={() => selectSection(id)}
                className={`relative flex flex-col items-center justify-center gap-0.5 text-[10px] font-semibold cursor-pointer ${
                  active ? 'text-emerald-800' : 'text-slate-500'
                }`}
              >
                <Icon className="w-4 h-4" />
                <span className="truncate">{lang === 'bn' ? def.shortBn : def.shortEn}</span>
                {count > 0 && (
                  <span className="absolute top-1.5 right-3 min-w-[14px] h-3.5 px-1 text-[9px] font-mono tabular-nums font-bold rounded-full bg-amber-500 text-white flex items-center justify-center">
                    {count > 9 ? '9+' : count}
                  </span>
                )}
              </button>
            );
          })}
          <button
            type="button"
            onClick={() => setMobileMenuOpen(true)}
            className={`flex flex-col items-center justify-center gap-0.5 text-[10px] font-semibold cursor-pointer ${
              !MOBILE_PRIMARY_TABS.includes(activeSection)
                ? 'text-emerald-800'
                : 'text-slate-500'
            }`}
          >
            <BarChart3 className="w-4 h-4" />
            <span>{t(lang, 'আরও', 'More')}</span>
          </button>
        </nav>
      </div>
    </div>
  );
}
