import {useEffect, useMemo, useState} from 'react';
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Download,
  Loader2,
  MapPin,
  Search,
  Smartphone,
  Store,
} from 'lucide-react';
import type {Language} from '../i18n/translations';
import {fetchPublicMerchantsApi} from '../services/sellerApi';
import type {PublicMerchant} from '../types';
import {usePWAInstall} from '../hooks/usePWAInstall';

interface MerchantsDirectoryPageProps {
  lang: Language;
  onBackHome: () => void;
  onSelectMerchant: (shopName: string) => void;
  onOpenBecomeMerchant: () => void;
}

export function MerchantsDirectoryPage({
  lang,
  onBackHome,
  onSelectMerchant,
  onOpenBecomeMerchant,
}: MerchantsDirectoryPageProps) {
  const isBn = lang === 'bn';
  const [merchants, setMerchants] = useState<PublicMerchant[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');

  const {isInstallable, isInstalled, isIOS, install} = usePWAInstall();
  const [installing, setInstalling] = useState(false);
  const [installHint, setInstallHint] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    fetchPublicMerchantsApi()
      .then((list) => {
        if (!cancelled) {
          setMerchants(list);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setMerchants([]);
        }
      })
      .finally(() => {
        if (!cancelled) {
          setLoading(false);
        }
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const filteredMerchants = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return merchants;
    return merchants.filter(
      (m) =>
        m.shopName.toLowerCase().includes(q) ||
        m.ownerName.toLowerCase().includes(q) ||
        m.locationLabel.toLowerCase().includes(q),
    );
  }, [merchants, searchQuery]);

  const handleOneClickInstall = async () => {
    if (installing) return;
    setInstallHint(null);
    setInstalling(true);
    try {
      const accepted = await install();
      if (!accepted) {
        if (isIOS) {
          setInstallHint(
            isBn
              ? 'iPhone-এ ইনস্টল করতে Safari-র নিচের Share আইকনে চাপ দিয়ে "Add to Home Screen" সিলেক্ট করুন।'
              : 'On iPhone, tap Safari Share icon and choose "Add to Home Screen".',
          );
        } else {
          setInstallHint(
            isBn
              ? 'ব্রাউজারের ডান উপরের মেনু (⋮) থেকে "Install app" বা "Add to Home screen"-এ চাপ দিন।'
              : 'Open your browser menu (⋮) and tap "Install app" or "Add to Home screen".',
          );
        }
      }
    } finally {
      setInstalling(false);
    }
  };

  return (
    <div className="space-y-6 sm:space-y-8">
      <div className="space-y-3.5 sm:space-y-4">
        {/* Top Action Row: Back on Left, Small Become a Merchant on Right */}
        <div className="flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={onBackHome}
            className="inline-flex items-center gap-1.5 text-xs sm:text-sm font-medium text-[#6B7280] hover:text-[#1A1A1A] transition-colors py-1.5 cursor-pointer whitespace-nowrap"
          >
            <ArrowLeft className="w-4 h-4 shrink-0" />
            <span>{isBn ? 'হোমপেজে ফিরুন' : 'Back to Home'}</span>
          </button>

          <button
            type="button"
            onClick={onOpenBecomeMerchant}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 min-h-[36px] text-[11px] sm:text-xs font-semibold text-[#18181B] bg-white border border-[#D4D4D8] hover:border-[#18181B] hover:bg-[#18181B] hover:text-white rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Store className="w-3.5 h-3.5 shrink-0" />
            <span>
              {isBn
                ? 'Become a Merchant · লগইন'
                : 'Become a Merchant'}
            </span>
          </button>
        </div>

        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
          <div className="space-y-1.5">
            <p className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.18em] text-[#E05344]">
              <Store className="w-3.5 h-3.5 shrink-0" />
              <span>
                {isBn ? 'অরিয়েলে শপ ডিরেক্টরি' : 'STOREFRONT SHOPS'}
              </span>
            </p>
            <h1 className="font-display text-xl sm:text-3xl font-bold tracking-[0.04em] uppercase text-[#0F0F0F]">
              {isBn
                ? 'অরিয়েলে মার্চেন্টস (Oriyelle Merchants)'
                : 'Oriyelle Merchants'}
            </h1>
            <p className="text-xs sm:text-sm text-[#52525B]">
              {isBn
                ? 'অরিয়েলে থাকা সব মার্চেন্ট শপ এখান থেকে ঘুরে দেখুন।'
                : 'Browse all shops on Oriyelle and explore their collections.'}
            </p>
          </div>

          <div className="relative w-full md:w-72">
            <Search className="w-4 h-4 text-[#6B7280] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={
                isBn
                  ? 'শপ বা এলাকা খুঁজুন...'
                  : 'Search shop or location...'
              }
              className="w-full pl-9 pr-3 py-2.5 min-h-[44px] text-base sm:text-sm bg-[#F3F4F6] border border-[#E5E7EB] rounded-md focus:bg-white focus:border-[#1C1E21] focus:outline-none"
            />
          </div>
        </div>
      </div>

      {loading ? (
        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3.5 sm:gap-5">
          {Array.from({length: 8}).map((_, idx) => (
            <div
              key={idx}
              className="bg-white border border-[#E5E7EB] rounded-lg p-4 animate-pulse space-y-3"
            >
              <div className="w-10 h-10 rounded-full bg-gray-200" />
              <div className="h-4 bg-gray-200 w-3/4" />
              <div className="h-3 bg-gray-100 w-1/2" />
            </div>
          ))}
        </div>
      ) : filteredMerchants.length === 0 ? (
        <div className="bg-white border border-[#E5E7EB] rounded-lg p-8 text-center space-y-2">
          <p className="text-sm font-medium text-[#18181B]">
            {isBn
              ? 'কোনো মার্চেন্ট শপ পাওয়া যায়নি।'
              : 'No merchants found.'}
          </p>
          <p className="text-xs text-[#71717A]">
            {isBn
              ? 'অন্য নাম বা এলাকা লিখে চেষ্টা করুন।'
              : 'Try searching with a different shop name or location.'}
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3.5 sm:gap-5">
          {filteredMerchants.map((merchant) => {
            const initial =
              merchant.shopName.trim().charAt(0).toUpperCase() || 'M';
            return (
              <button
                key={merchant.sellerId}
                type="button"
                onClick={() => onSelectMerchant(merchant.shopName)}
                className="group w-full h-full text-left bg-white hover:border-[#18181B] border border-[#E5E7EB] rounded-lg p-4 sm:p-5 transition-colors flex flex-col justify-between gap-3.5 cursor-pointer"
              >
                <div className="space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <div className="w-10 h-10 rounded-full bg-[#171717] text-white font-display font-bold text-sm flex items-center justify-center shrink-0">
                      {initial}
                    </div>
                    <span className="font-mono text-[11px] font-semibold text-[#065F46] tabular-nums whitespace-nowrap">
                      {merchant.productCount} {isBn ? 'পণ্য' : 'Items'}
                    </span>
                  </div>

                  <div className="space-y-1">
                    <h2 className="font-display text-sm sm:text-base font-bold text-[#18181B] group-hover:text-[#E05344] transition-colors line-clamp-1">
                      {merchant.shopName}
                    </h2>
                    {merchant.ownerName && (
                      <p className="text-[11px] sm:text-xs text-[#52525B] line-clamp-1">
                        {isBn ? 'মার্চেন্ট: ' : 'Merchant: '}
                        {merchant.ownerName}
                      </p>
                    )}
                    <p className="inline-flex items-start gap-1 text-[11px] text-[#71717A] line-clamp-1">
                      <MapPin className="w-3 h-3 shrink-0 mt-0.5" />
                      <span className="truncate">
                        {merchant.locationLabel || 'Gazipur'}
                      </span>
                    </p>
                  </div>
                </div>

                <div className="pt-2.5 border-t border-zinc-100 flex items-center justify-between text-[11px] font-semibold uppercase tracking-wider text-[#18181B] group-hover:text-[#E05344]">
                  <span>{isBn ? 'শপ দেখুন' : 'Visit Shop'}</span>
                  <ArrowRight className="w-3.5 h-3.5 transition-transform group-hover:translate-x-0.5" />
                </div>
              </button>
            );
          })}
        </div>
      )}

      {/* Bottom Merchant CTA & One-Click App Install */}
      <section className="bg-white border border-[#E5E7EB] rounded-lg p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="space-y-1">
          <h2 className="font-display text-base sm:text-lg font-bold text-[#18181B]">
            {isBn
              ? 'এক ক্লিকে অরিয়েলে অ্যাপ ইনস্টল করুন'
              : 'Install Oriyelle App in One Click'}
          </h2>
          <p className="text-xs sm:text-sm text-[#52525B]">
            {isBn
              ? 'অরিয়েলে অ্যাপ আপনার ফোনের হোম স্ক্রিনে রাখুন, অথবা মার্চেন্ট হিসেবে যোগ দিতে লগইন করুন।'
              : 'Install the app on your phone for instant access, or sign in to open your merchant shop.'}
          </p>
          {installHint && (
            <p className="text-xs text-[#B45309] pt-1 leading-relaxed">
              {installHint}
            </p>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          {isInstalled ? (
            <span className="inline-flex items-center gap-1.5 min-h-[42px] px-4 py-2 rounded-md bg-emerald-50 border border-emerald-200 text-xs font-semibold text-emerald-800 whitespace-nowrap">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>
                {isBn ? 'অ্যাপ ইনস্টল করা আছে' : 'App Installed'}
              </span>
            </span>
          ) : (
            <button
              type="button"
              disabled={installing}
              onClick={() => void handleOneClickInstall()}
              className="inline-flex items-center justify-center gap-2 min-h-[44px] px-5 py-2.5 rounded-md bg-[#059669] hover:bg-[#047857] text-white text-xs sm:text-sm font-semibold transition-colors whitespace-nowrap cursor-pointer disabled:opacity-60"
            >
              {installing ? (
                <Loader2 className="w-4 h-4 shrink-0 animate-spin" />
              ) : isInstallable ? (
                <Download className="w-4 h-4 shrink-0" />
              ) : (
                <Smartphone className="w-4 h-4 shrink-0" />
              )}
              <span>
                {isBn
                  ? 'One Click Install App'
                  : 'One Click Install App'}
              </span>
            </button>
          )}

          <button
            type="button"
            onClick={onOpenBecomeMerchant}
            className="inline-flex items-center justify-center gap-1.5 min-h-[44px] px-4 py-2.5 rounded-md border border-[#18181B] text-[#18181B] hover:bg-[#18181B] hover:text-white text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer"
          >
            <span>{isBn ? 'মার্চেন্ট লগইন / আবেদন' : 'Merchant Login'}</span>
            <ArrowRight className="w-3.5 h-3.5 shrink-0" />
          </button>
        </div>
      </section>
    </div>
  );
}
