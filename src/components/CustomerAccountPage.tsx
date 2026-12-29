import React, {useCallback, useEffect, useState} from 'react';
import {
  ArrowLeft,
  Check,
  Copy,
  Facebook,
  Gift,
  HelpCircle,
  Loader2,
  LogOut,
  Mail,
  MessageCircle,
  Package,
  Phone,
  Settings,
  Share2,
  ShieldCheck,
  Truck,
  User,
} from 'lucide-react';
import type {StoreOrder} from '../types';
import {
  OFFICIAL_FACEBOOK_URL,
  ORDER_PHONE,
  SUPPORT_EMAIL,
} from '../config/storeConfig';
import type {Language} from '../i18n/translations';
import {useCustomer} from '../context/CustomerContext';
import {
  customerChangePasswordApi,
  customerFetchOrdersApi,
  type DeliveryReward,
  type ReferralEntry,
} from '../services/customerApi';
import {formatBdt} from '../utils/imageUtils';
import {usePushNotifications} from '../hooks/usePushNotifications';
import {PushAlertControlCard} from './PushAlertControlCard';

export type AccountSectionTab =
  | 'benefits'
  | 'referral'
  | 'orders'
  | 'profile'
  | 'support'
  | 'faq'
  | 'contact'
  | 'settings';

interface CustomerAccountPageProps {
  lang: Language;
  initialTab?: AccountSectionTab;
  onBackHome: () => void;
  onOpenFreeDelivery: () => void;
  onOpenReportIssue: () => void;
  onAfterAuthRedirect?: () => void;
}

function formatShortDate(iso?: string, lang: Language = 'en'): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleDateString(lang === 'bn' ? 'bn-BD' : 'en-GB', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

function getDaysRemaining(expiresAt?: string): number | null {
  if (!expiresAt) return null;
  const diff = Date.parse(expiresAt) - Date.now();
  if (Number.isNaN(diff)) return null;
  return Math.max(0, Math.ceil(diff / (24 * 60 * 60 * 1000)));
}

export function CustomerAccountPage({
  lang,
  initialTab = 'benefits',
  onBackHome,
  onOpenFreeDelivery,
  onOpenReportIssue,
  onAfterAuthRedirect,
}: CustomerAccountPageProps) {
  const {
    customer,
    summary,
    loading,
    pendingRefCode,
    pendingRefReferrerName,
    login,
    register,
    logout,
    updateName,
    refreshAccount,
  } = useCustomer();

  const [activeTab, setActiveTab] = useState<AccountSectionTab>(initialTab);
  const [authMode, setAuthMode] = useState<'login' | 'register'>(
    pendingRefCode ? 'register' : 'login',
  );

  // Auth forms
  const [loginPhone, setLoginPhone] = useState('');
  const [loginPassword, setLoginPassword] = useState('');
  const [regName, setRegName] = useState('');
  const [regPhone, setRegPhone] = useState('');
  const [regPassword, setRegPassword] = useState('');
  const [regRefCode, setRegRefCode] = useState(pendingRefCode);
  const [authBusy, setAuthBusy] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [authNotice, setAuthNotice] = useState<string | null>(null);

  // Orders state
  const [orders, setOrders] = useState<StoreOrder[]>([]);
  const [ordersLoading, setOrdersLoading] = useState(false);

  // Profile / password forms
  const [editName, setEditName] = useState('');
  const [profileBusy, setProfileBusy] = useState(false);
  const [profileMsg, setProfileMsg] = useState<string | null>(null);
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [pwBusy, setPwBusy] = useState(false);
  const [pwMsg, setPwMsg] = useState<string | null>(null);
  const [pwErr, setPwErr] = useState<string | null>(null);

  // Share / copy state
  const [copiedKey, setCopiedKey] = useState<'code' | 'link' | null>(null);
  const customerPush = usePushNotifications({
    role: 'customer',
    enabled: Boolean(customer),
  });

  useEffect(() => {
    setActiveTab(initialTab);
  }, [initialTab]);

  useEffect(() => {
    if (pendingRefCode) {
      setRegRefCode(pendingRefCode);
      setAuthMode('register');
    }
  }, [pendingRefCode]);

  useEffect(() => {
    if (customer) {
      setEditName(customer.name);
    }
  }, [customer]);

  const loadOrders = useCallback(async () => {
    if (!customer) return;
    setOrdersLoading(true);
    try {
      const list = await customerFetchOrdersApi();
      setOrders(list);
    } catch {
      // Keep UI clean
    } finally {
      setOrdersLoading(false);
    }
  }, [customer]);

  useEffect(() => {
    if (customer && activeTab === 'orders') {
      void loadOrders();
    }
    if (customer && (activeTab === 'benefits' || activeTab === 'referral')) {
      void refreshAccount();
    }
  }, [customer, activeTab, loadOrders, refreshAccount]);

  const referralLink = customer?.referralCode
    ? `${window.location.origin}/?ref=${customer.referralCode}`
    : '';

  const cleanPhone = ORDER_PHONE.replace(/[^0-9]/g, '');
  const whatsappSupportUrl = `https://wa.me/${cleanPhone}?text=${encodeURIComponent(
    lang === 'bn'
      ? `আসসালামু আলাইকুম, Oriyelle.com অ্যাকাউন্ট সহায়তা প্রয়োজন।`
      : `Hello, I need help with my Oriyelle.com account.`,
  )}`;

  const shareReferralMessage =
    lang === 'bn'
      ? `Oriyelle.com-এ আমার রেফারেল লিংক দিয়ে অ্যাকাউন্ট খুলে প্রথম অর্ডার করুন — দুজনেই পাবেন ফ্রি ডেলিভারি! ${referralLink}`
      : `Shop at Oriyelle.com with my referral link! Complete your first order and we BOTH get FREE DELIVERY: ${referralLink}`;

  const whatsappShareUrl = `https://wa.me/?text=${encodeURIComponent(shareReferralMessage)}`;

  const handleCopy = async (text: string, key: 'code' | 'link') => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      window.setTimeout(() => setCopiedKey(null), 1800);
    } catch {
      // Fallback ignored
    }
  };

  const handleNativeShare = async () => {
    if (navigator.share) {
      try {
        await navigator.share({
          title: 'Oriyelle.com — Free Delivery',
          text: shareReferralMessage,
          url: referralLink,
        });
      } catch {
        // Cancelled by user
      }
    } else {
      await handleCopy(referralLink, 'link');
    }
  };

  const handleLoginSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError(null);
    setAuthNotice(null);
    setAuthBusy(true);
    try {
      await login(loginPhone, loginPassword);
      setLoginPassword('');
      if (onAfterAuthRedirect) onAfterAuthRedirect();
    } catch (err) {
      setAuthError(
        err instanceof Error
          ? err.message
          : lang === 'bn'
            ? 'লগইন করা যায়নি।'
            : 'Unable to log in.',
      );
    } finally {
      setAuthBusy(false);
    }
  };

  const handleRegisterSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError(null);
    setAuthNotice(null);
    setAuthBusy(true);
    try {
      const res = await register({
        name: regName,
        phone: regPhone,
        password: regPassword,
        referralCode: regRefCode,
      });
      setRegPassword('');
      if (res.referralApplied) {
        setAuthNotice(
          lang === 'bn'
            ? 'অভিনন্দন! আপনার রেফারেল যুক্ত হয়েছে এবং ১ম অর্ডারে ফ্রি ডেলিভারি চালু হয়েছে।'
            : 'Welcome! Referral applied and your 1st Order Free Delivery is active.',
        );
      }
      if (onAfterAuthRedirect) onAfterAuthRedirect();
    } catch (err) {
      setAuthError(
        err instanceof Error
          ? err.message
          : lang === 'bn'
            ? 'রেজিস্ট্রেশন করা যায়নি।'
            : 'Unable to create account.',
      );
    } finally {
      setAuthBusy(false);
    }
  };

  const handleSaveName = async (e: React.FormEvent) => {
    e.preventDefault();
    setProfileMsg(null);
    setProfileBusy(true);
    try {
      await updateName(editName);
      setProfileMsg(
        lang === 'bn' ? 'প্রোফাইল আপডেট হয়েছে।' : 'Profile updated.',
      );
    } catch (err) {
      setProfileMsg(
        err instanceof Error ? err.message : 'Unable to update profile.',
      );
    } finally {
      setProfileBusy(false);
    }
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setPwErr(null);
    setPwMsg(null);
    setPwBusy(true);
    try {
      await customerChangePasswordApi({currentPassword, newPassword});
      setCurrentPassword('');
      setNewPassword('');
      setPwMsg(
        lang === 'bn'
          ? 'পাসওয়ার্ড সফলভাবে পরিবর্তিত হয়েছে।'
          : 'Password updated successfully.',
      );
    } catch (err) {
      setPwErr(
        err instanceof Error ? err.message : 'Unable to update password.',
      );
    } finally {
      setPwBusy(false);
    }
  };

  const statusBadge = (status: string) => {
    const s = status.toLowerCase();
    const map: Record<string, {cls: string; bn: string; en: string}> = {
      available: {
        cls: 'bg-emerald-50 text-emerald-800 border-emerald-200',
        bn: 'ব্যবহারযোগ্য',
        en: 'Available',
      },
      pending: {
        cls: 'bg-amber-50 text-amber-800 border-amber-200',
        bn: 'অপেক্ষমাণ',
        en: 'Pending',
      },
      pending_delivery: {
        cls: 'bg-amber-50 text-amber-800 border-amber-200',
        bn: 'ডেলিভারি চলছে',
        en: 'Pending Delivery',
      },
      awaiting_order: {
        cls: 'bg-stone-100 text-stone-700 border-stone-200',
        bn: 'অর্ডারের অপেক্ষায়',
        en: 'Awaiting Order',
      },
      delivered: {
        cls: 'bg-emerald-50 text-emerald-800 border-emerald-200',
        bn: 'ডেলিভার্ড',
        en: 'Delivered',
      },
      redeemed: {
        cls: 'bg-slate-100 text-slate-700 border-slate-200',
        bn: 'ব্যবহৃত',
        en: 'Redeemed',
      },
      used: {
        cls: 'bg-slate-100 text-slate-700 border-slate-200',
        bn: 'ব্যবহৃত',
        en: 'Used',
      },
      expired: {
        cls: 'bg-rose-50 text-rose-700 border-rose-200',
        bn: 'মেয়াদোত্তীর্ণ',
        en: 'Expired',
      },
      cancelled: {
        cls: 'bg-rose-50 text-rose-700 border-rose-200',
        bn: 'বাতিল',
        en: 'Cancelled',
      },
      qualified: {
        cls: 'bg-emerald-50 text-emerald-800 border-emerald-200',
        bn: 'যোগ্য',
        en: 'Qualified',
      },
    };
    const info = map[s] ?? {
      cls: 'bg-stone-100 text-stone-700 border-stone-200',
      bn: status,
      en: status,
    };
    return (
      <span
        className={`inline-flex items-center px-2 py-0.5 text-[10px] font-semibold uppercase tracking-[0.06em] border ${info.cls}`}
      >
        {lang === 'bn' ? info.bn : info.en}
      </span>
    );
  };

  if (loading) {
    return (
      <div className="max-w-3xl mx-auto px-4 py-20 flex flex-col items-center gap-3 text-[#666666]">
        <Loader2 className="w-6 h-6 animate-spin text-[#171717]" />
        <p className="text-xs font-medium">
          {lang === 'bn' ? 'অ্যাকাউন্ট লোড হচ্ছে...' : 'Loading account...'}
        </p>
      </div>
    );
  }

  // =========================================================================
  // Logged-Out Login / Registration View
  // =========================================================================
  if (!customer) {
    return (
      <div className="bg-[#FAF8F5] min-h-[70vh] py-8 sm:py-14 px-4">
        <div className="max-w-md mx-auto space-y-5">
          <button
            type="button"
            onClick={onBackHome}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#555555] hover:text-[#171717] cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>{lang === 'bn' ? 'হোমপেজে ফিরুন' : 'Back to Home'}</span>
          </button>

          {pendingRefCode && (
            <div className="bg-white border border-[#E6DDD0] p-4 flex items-start gap-3">
              <Gift className="w-5 h-5 text-[#E05248] shrink-0 mt-0.5" />
              <div className="text-xs sm:text-[13px] text-[#333333] leading-relaxed">
                <p className="font-semibold text-[#171717]">
                  {pendingRefReferrerName
                    ? lang === 'bn'
                      ? `${pendingRefReferrerName} আপনাকে আমন্ত্রণ জানিয়েছেন!`
                      : `Invited by ${pendingRefReferrerName}!`
                    : lang === 'bn'
                      ? `রেফারেল কোড ${pendingRefCode} পাওয়া গেছে`
                      : `Referral code ${pendingRefCode} detected`}
                </p>
                <p className="text-[#666666]">
                  {lang === 'bn'
                    ? 'নতুন অ্যাকাউন্ট খুলে প্রথম অর্ডার সম্পন্ন করলে দুজনেই পাবেন ফ্রি ডেলিভারি!'
                    : 'Register and complete your first order so you BOTH get FREE DELIVERY!'}
                </p>
              </div>
            </div>
          )}

          <div className="bg-white border border-[#E5E5E5] p-6 sm:p-7 space-y-5">
            <div className="space-y-1">
              <h1 className="font-display text-2xl font-semibold text-[#171717]">
                {lang === 'bn' ? 'আমার অ্যাকাউন্ট' : 'My Account'}
              </h1>
              <p className="text-xs text-[#666666]">
                {lang === 'bn'
                  ? 'মোবাইল নম্বর দিয়ে লগইন বা অ্যাকাউন্ট খুলে ফ্রি ডেলিভারি ও রেফারেল সুবিধা নিন।'
                  : 'Sign in with your mobile number to unlock free delivery & referral rewards.'}
              </p>
            </div>

            <div className="grid grid-cols-2 border border-[#E5E5E5] p-0.5 bg-[#FAFAFA]">
              <button
                type="button"
                onClick={() => {
                  setAuthMode('login');
                  setAuthError(null);
                }}
                className={`py-2.5 text-xs font-semibold uppercase tracking-[0.06em] transition-colors cursor-pointer ${
                  authMode === 'login'
                    ? 'bg-[#171717] text-white'
                    : 'text-[#666666] hover:text-[#171717]'
                }`}
              >
                {lang === 'bn' ? 'লগইন' : 'Login'}
              </button>
              <button
                type="button"
                onClick={() => {
                  setAuthMode('register');
                  setAuthError(null);
                }}
                className={`py-2.5 text-xs font-semibold uppercase tracking-[0.06em] transition-colors cursor-pointer ${
                  authMode === 'register'
                    ? 'bg-[#171717] text-white'
                    : 'text-[#666666] hover:text-[#171717]'
                }`}
              >
                {lang === 'bn' ? 'নতুন অ্যাকাউন্ট' : 'Register'}
              </button>
            </div>

            {authError && (
              <div className="bg-red-50 border border-red-200 px-3.5 py-2.5 text-xs text-red-800">
                {authError}
              </div>
            )}

            {authMode === 'login' ? (
              <form onSubmit={handleLoginSubmit} className="space-y-3.5">
                <div className="space-y-1">
                  <label className="block text-xs font-semibold text-[#333333]">
                    {lang === 'bn' ? 'মোবাইল নম্বর' : 'Mobile Number'}
                  </label>
                  <input
                    type="tel"
                    required
                    value={loginPhone}
                    onChange={(e) => setLoginPhone(e.target.value)}
                    placeholder="01XXXXXXXXX"
                    className="w-full min-h-[44px] px-3.5 py-2 text-sm border border-[#D4D4D4] focus:outline-none focus:border-[#171717]"
                  />
                </div>
                <div className="space-y-1">
                  <label className="block text-xs font-semibold text-[#333333]">
                    {lang === 'bn' ? 'পাসওয়ার্ড' : 'Password'}
                  </label>
                  <input
                    type="password"
                    required
                    value={loginPassword}
                    onChange={(e) => setLoginPassword(e.target.value)}
                    placeholder="••••••"
                    className="w-full min-h-[44px] px-3.5 py-2 text-sm border border-[#D4D4D4] focus:outline-none focus:border-[#171717]"
                  />
                </div>
                <button
                  type="submit"
                  disabled={authBusy}
                  className="w-full min-h-[44px] bg-[#171717] hover:bg-[#333333] text-white text-xs font-semibold uppercase tracking-[0.08em] disabled:opacity-60 inline-flex items-center justify-center gap-2 cursor-pointer"
                >
                  {authBusy && <Loader2 className="w-4 h-4 animate-spin" />}
                  <span>{lang === 'bn' ? 'লগইন করুন' : 'Sign In'}</span>
                </button>
              </form>
            ) : (
              <form onSubmit={handleRegisterSubmit} className="space-y-3.5">
                <div className="space-y-1">
                  <label className="block text-xs font-semibold text-[#333333]">
                    {lang === 'bn' ? 'পূর্ণ নাম' : 'Full Name'}
                  </label>
                  <input
                    type="text"
                    required
                    value={regName}
                    onChange={(e) => setRegName(e.target.value)}
                    placeholder={
                      lang === 'bn' ? 'আপনার নাম লিখুন' : 'Your full name'
                    }
                    className="w-full min-h-[44px] px-3.5 py-2 text-sm border border-[#D4D4D4] focus:outline-none focus:border-[#171717]"
                  />
                </div>
                <div className="space-y-1">
                  <label className="block text-xs font-semibold text-[#333333]">
                    {lang === 'bn' ? 'মোবাইল নম্বর' : 'Mobile Number'}
                  </label>
                  <input
                    type="tel"
                    required
                    value={regPhone}
                    onChange={(e) => setRegPhone(e.target.value)}
                    placeholder="01XXXXXXXXX"
                    className="w-full min-h-[44px] px-3.5 py-2 text-sm border border-[#D4D4D4] focus:outline-none focus:border-[#171717]"
                  />
                </div>
                <div className="space-y-1">
                  <label className="block text-xs font-semibold text-[#333333]">
                    {lang === 'bn'
                      ? 'পাসওয়ার্ড (কমপক্ষে ৬ অক্ষর)'
                      : 'Password (min 6 characters)'}
                  </label>
                  <input
                    type="password"
                    required
                    minLength={6}
                    value={regPassword}
                    onChange={(e) => setRegPassword(e.target.value)}
                    placeholder="••••••"
                    className="w-full min-h-[44px] px-3.5 py-2 text-sm border border-[#D4D4D4] focus:outline-none focus:border-[#171717]"
                  />
                </div>
                <div className="space-y-1">
                  <label className="block text-xs font-semibold text-[#333333]">
                    {lang === 'bn'
                      ? 'রেফারেল কোড (ঐচ্ছিক)'
                      : 'Referral Code (Optional)'}
                  </label>
                  <input
                    type="text"
                    value={regRefCode}
                    onChange={(e) =>
                      setRegRefCode(e.target.value.toUpperCase().trim())
                    }
                    placeholder="ORYXXXXX"
                    className="w-full min-h-[44px] px-3.5 py-2 text-sm font-mono uppercase border border-[#D4D4D4] focus:outline-none focus:border-[#171717]"
                  />
                </div>
                <button
                  type="submit"
                  disabled={authBusy}
                  className="w-full min-h-[44px] bg-[#171717] hover:bg-[#333333] text-white text-xs font-semibold uppercase tracking-[0.08em] disabled:opacity-60 inline-flex items-center justify-center gap-2 cursor-pointer"
                >
                  {authBusy && <Loader2 className="w-4 h-4 animate-spin" />}
                  <span>
                    {lang === 'bn'
                      ? 'অ্যাকাউন্ট তৈরি করুন'
                      : 'Create Account'}
                  </span>
                </button>
              </form>
            )}

            <div className="pt-3 border-t border-[#EEEEEE] flex items-center justify-between text-xs text-[#666666]">
              <span>
                {lang === 'bn'
                  ? 'সহায়তা প্রয়োজন?'
                  : 'Need help signing in?'}
              </span>
              <a
                href={whatsappSupportUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="font-semibold text-[#171717] hover:text-[#E05248] inline-flex items-center gap-1"
              >
                <MessageCircle className="w-3.5 h-3.5" />
                <span>{lang === 'bn' ? 'সাপোর্ট' : 'Support'}</span>
              </a>
            </div>
          </div>
        </div>
      </div>
    );
  }

  // =========================================================================
  // Logged-In Customer Account Hub
  // =========================================================================
  const menuItems: Array<{
    id: AccountSectionTab;
    icon: React.ComponentType<{className?: string}>;
    labelBn: string;
    labelEn: string;
  }> = [
    {
      id: 'benefits',
      icon: Truck,
      labelBn: 'আমার ডেলিভারি সুবিধা',
      labelEn: 'My Delivery Benefits',
    },
    {
      id: 'referral',
      icon: Gift,
      labelBn: 'বন্ধুকে রেফার করুন',
      labelEn: 'Refer a Friend',
    },
    {
      id: 'orders',
      icon: Package,
      labelBn: 'আমার অর্ডার',
      labelEn: 'My Orders',
    },
    {
      id: 'profile',
      icon: User,
      labelBn: 'আমার প্রোফাইল',
      labelEn: 'My Profile',
    },
    {
      id: 'support',
      icon: MessageCircle,
      labelBn: 'কাস্টমার সাপোর্ট',
      labelEn: 'Customer Support',
    },
    {
      id: 'faq',
      icon: HelpCircle,
      labelBn: 'সাহায্য ও FAQ',
      labelEn: 'Help & FAQ',
    },
    {
      id: 'contact',
      icon: Phone,
      labelBn: 'যোগাযোগ করুন',
      labelEn: 'Contact Us',
    },
    {
      id: 'settings',
      icon: Settings,
      labelBn: 'অ্যাকাউন্ট সেটিংস',
      labelEn: 'Account Settings',
    },
  ];

  const referralRewards: DeliveryReward[] = (summary?.rewards ?? []).filter(
    (r) => r.source === 'referral_earned',
  );
  const referralHistory: ReferralEntry[] = summary?.referrals ?? [];

  return (
    <div className="bg-[#FAF8F5] min-h-[75vh] pb-20">
      <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-10 space-y-6">
        {/* Account Header */}
        <div className="bg-white border border-[#E5E5E5] p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#777777]">
              {lang === 'bn' ? 'স্বাগতম' : 'WELCOME BACK'}
            </p>
            <h1 className="font-display text-2xl font-semibold text-[#171717]">
              {customer.name}
            </h1>
            <p className="text-xs font-mono text-[#666666]">{customer.phone}</p>
          </div>
          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={onOpenFreeDelivery}
              className="min-h-[40px] px-4 py-2 bg-[#F7F3EC] border border-[#E6DDD0] text-xs font-semibold text-[#171717] inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Truck className="w-3.5 h-3.5 text-[#E05248]" />
              <span className="font-mono tabular-nums">
                {summary?.totalAvailableFreeDeliveries ?? 0}
              </span>
              <span>
                {lang === 'bn' ? 'ফ্রি ডেলিভারি' : 'Free Deliveries'}
              </span>
            </button>
            <button
              type="button"
              onClick={() => void logout()}
              className="min-h-[40px] px-4 py-2 border border-[#DCDCDC] bg-white hover:bg-[#171717] hover:text-white text-xs font-semibold text-[#555555] inline-flex items-center gap-1.5 transition-colors cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>{lang === 'bn' ? 'লগআউট' : 'Logout'}</span>
            </button>
          </div>
        </div>

        {authNotice && (
          <div className="bg-emerald-50 border border-emerald-200 px-4 py-3 text-xs sm:text-sm text-emerald-900">
            {authNotice}
          </div>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Navigation Menu */}
          <aside className="lg:col-span-3">
            <nav
              aria-label={
                lang === 'bn' ? 'অ্যাকাউন্ট মেনু' : 'Account navigation'
              }
              className="bg-white border border-[#E5E5E5] flex lg:flex-col overflow-x-auto lg:overflow-visible [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
            >
              {menuItems.map((m) => {
                const Icon = m.icon;
                const active = activeTab === m.id;
                return (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => setActiveTab(m.id)}
                    className={`shrink-0 flex items-center gap-2.5 px-4 py-3.5 text-xs sm:text-[13px] font-medium border-b-2 lg:border-b lg:border-l-2 transition-colors whitespace-nowrap cursor-pointer ${
                      active
                        ? 'bg-[#FAF8F5] text-[#171717] font-semibold border-[#E05248] lg:border-b-[#EEEEEE] lg:border-l-[#E05248]'
                        : 'text-[#555555] border-transparent lg:border-b-[#EEEEEE] hover:text-[#171717] hover:bg-[#FAFAFA]'
                    }`}
                  >
                    <Icon className="w-4 h-4 shrink-0" />
                    <span>{lang === 'bn' ? m.labelBn : m.labelEn}</span>
                  </button>
                );
              })}
            </nav>
          </aside>

          {/* Active Section Panel */}
          <div className="lg:col-span-9 space-y-5">
            {activeTab === 'benefits' && (
              <div className="space-y-5">
                <div className="bg-white border border-[#E5E5E5] p-5 sm:p-6 space-y-5">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <h2 className="font-display text-xl font-semibold text-[#171717] uppercase tracking-[0.03em]">
                      {lang === 'bn'
                        ? 'আমার ডেলিভারি সুবিধা'
                        : 'MY DELIVERY BENEFITS'}
                    </h2>
                    <button
                      type="button"
                      onClick={() => setActiveTab('referral')}
                      className="min-h-[38px] px-4 py-1.5 bg-[#171717] text-white text-[11px] font-semibold uppercase tracking-[0.07em] inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <Gift className="w-3.5 h-3.5" />
                      <span>
                        {lang === 'bn'
                          ? 'বন্ধুকে রেফার করুন'
                          : 'REFER A FRIEND'}
                      </span>
                    </button>
                  </div>

                  {/* Summary Cards */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div className="border border-[#E6DDD0] bg-[#FAF8F5] p-5 space-y-2">
                      <p className="text-[11px] font-semibold uppercase tracking-[0.1em] text-[#777777]">
                        {lang === 'bn'
                          ? 'প্রথম অর্ডার রিওয়ার্ড'
                          : 'FIRST ORDER REWARD'}
                      </p>
                      <div className="flex items-center justify-between gap-2">
                        <p className="font-display text-lg font-semibold text-[#171717]">
                          {lang === 'bn' ? '১ম অর্ডারে ফ্রি' : 'Free Delivery'}
                        </p>
                        {statusBadge(
                          summary?.firstOrderRewardStatus === 'available'
                            ? 'available'
                            : 'used',
                        )}
                      </div>
                      <p className="text-xs text-[#666666]">
                        {lang === 'bn'
                          ? 'কোনো ন্যূনতম অর্ডার নেই — চেকআউটে অটোমেটিক প্রযোজ্য।'
                          : 'No minimum order — applies automatically at checkout.'}
                      </p>
                    </div>

                    <div className="border border-[#E6DDD0] bg-[#FAF8F5] p-5 space-y-2">
                      <p className="text-[11px] font-semibold uppercase tracking-[0.1em] text-[#777777]">
                        {lang === 'bn'
                          ? 'রেফারেল রিওয়ার্ড ওয়ালেট'
                          : 'REFERRAL REWARD'}
                      </p>
                      <div className="flex items-center gap-3 font-mono text-sm tabular-nums">
                        <span className="text-emerald-700 font-bold">
                          {summary?.availableReferralCount ?? 0}{' '}
                          <span className="font-sans text-[11px] font-medium">
                            {lang === 'bn' ? 'ব্যবহারযোগ্য' : 'Available'}
                          </span>
                        </span>
                        <span className="text-amber-700 font-bold">
                          {summary?.pendingReferralCount ?? 0}{' '}
                          <span className="font-sans text-[11px] font-medium">
                            {lang === 'bn' ? 'পেন্ডিং' : 'Pending'}
                          </span>
                        </span>
                        <span className="text-[#555555] font-bold">
                          {summary?.redeemedReferralCount ?? 0}{' '}
                          <span className="font-sans text-[11px] font-medium">
                            {lang === 'bn' ? 'ব্যবহৃত' : 'Redeemed'}
                          </span>
                        </span>
                      </div>
                      <p className="text-xs text-[#666666]">
                        {lang === 'bn'
                          ? 'প্রতিটি সফল রেফারেলে ১টি করে নতুন ৩০ দিন মেয়াদী ফ্রি ডেলিভারি পান (সীমাহীন)!'
                          : 'Each completed referral unlocks another 30-day free delivery reward (no cap)!'}
                      </p>
                    </div>
                  </div>

                  {/* Individual Referral Rewards List */}
                  <div className="space-y-2.5 pt-2">
                    <h3 className="text-xs font-semibold uppercase tracking-[0.08em] text-[#555555]">
                      {lang === 'bn'
                        ? 'অর্জিত রেফারেল রিওয়ার্ড তালিকা'
                        : 'Earned Referral Rewards'}
                    </h3>
                    {referralRewards.length === 0 ? (
                      <p className="text-xs text-[#777777] bg-[#FAFAFA] border border-[#EEEEEE] p-4">
                        {lang === 'bn'
                          ? 'এখনো কোনো রেফারেল রিওয়ার্ড অর্জিত হয়নি। বন্ধুকে আমন্ত্রণ জানান!'
                          : 'No referral rewards earned yet. Share your link with a friend to unlock one!'}
                      </p>
                    ) : (
                      <div className="space-y-2">
                        {referralRewards.map((rwd) => {
                          const daysLeft = getDaysRemaining(rwd.expiresAt);
                          return (
                            <div
                              key={rwd.id}
                              className="flex flex-wrap items-center justify-between gap-2 border border-[#EEEEEE] px-4 py-3 text-xs"
                            >
                              <div className="space-y-0.5">
                                <p className="font-semibold text-[#171717]">
                                  {lang === 'bn'
                                    ? 'ফ্রি ডেলিভারি রিওয়ার্ড'
                                    : 'Free Delivery Reward'}
                                </p>
                                <p className="text-[#777777]">
                                  {lang === 'bn' ? 'মেয়াদ শেষ: ' : 'Expires: '}
                                  {formatShortDate(rwd.expiresAt, lang)}
                                  {rwd.status === 'available' &&
                                    daysLeft !== null && (
                                      <span className="ml-1.5 text-[#E05248] font-medium">
                                        ({daysLeft}
                                        {lang === 'bn' ? ' দিন বাকি' : 'd left'})
                                      </span>
                                    )}
                                </p>
                              </div>
                              {statusBadge(rwd.status)}
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                </div>
              </div>
            )}

            {activeTab === 'referral' && (
              <div className="space-y-5">
                <div className="bg-[#F7F3EC] border border-[#E6DDD0] p-5 sm:p-7 space-y-5">
                  <div className="space-y-1.5">
                    <p className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.16em] text-[#E05248]">
                      <Gift className="w-3.5 h-3.5" />
                      <span>
                        {lang === 'bn' ? 'সীমাহীন রেফারেল লুপ' : 'INVITE FRIENDS'}
                      </span>
                    </p>
                    <h2 className="font-display text-2xl font-semibold text-[#171717] uppercase">
                      {lang === 'bn'
                        ? 'আরেকটি ফ্রি ডেলিভারি চান?'
                        : 'WANT ANOTHER FREE DELIVERY?'}
                    </h2>
                    <p className="text-xs sm:text-sm text-[#555555] leading-relaxed max-w-xl">
                      {lang === 'bn'
                        ? 'বন্ধুদের আমন্ত্রণ জানান এবং একসাথে ফ্রি ডেলিভারি জিতে নিন! আপনার বন্ধু প্রথম অর্ডার সম্পন্ন করলে দুজনেই ১টি করে ফ্রি ডেলিভারি পাবেন — এবং দুজনেই আবার নতুন বন্ধু এনে আবারও জিততে পারবেন।'
                        : 'Invite your friends and earn FREE DELIVERY together! When your friend completes their first order, you BOTH get Free Delivery — and either of you can keep inviting more friends for more rewards.'}
                    </p>
                  </div>

                  {/* Unique Referral Code & Link */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="bg-white border border-[#E6DDD0] p-3.5 flex items-center justify-between gap-2">
                      <div>
                        <p className="text-[10px] font-semibold uppercase tracking-[0.1em] text-[#777777]">
                          {lang === 'bn'
                            ? 'আপনার রেফারেল কোড'
                            : 'UNIQUE REFERRAL CODE'}
                        </p>
                        <p className="font-mono text-lg font-bold tracking-wider text-[#171717]">
                          {customer.referralCode}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          void handleCopy(customer.referralCode, 'code')
                        }
                        className="min-h-[38px] px-3 py-1.5 border border-[#DCDCDC] hover:border-[#171717] text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
                      >
                        {copiedKey === 'code' ? (
                          <Check className="w-3.5 h-3.5 text-emerald-700" />
                        ) : (
                          <Copy className="w-3.5 h-3.5" />
                        )}
                        <span>
                          {copiedKey === 'code'
                            ? lang === 'bn'
                              ? 'কপি হয়েছে'
                              : 'Copied'
                            : lang === 'bn'
                              ? 'কপি'
                              : 'Copy'}
                        </span>
                      </button>
                    </div>

                    <div className="bg-white border border-[#E6DDD0] p-3.5 flex items-center justify-between gap-2 min-w-0">
                      <div className="min-w-0">
                        <p className="text-[10px] font-semibold uppercase tracking-[0.1em] text-[#777777]">
                          {lang === 'bn'
                            ? 'আপনার রেফারেল লিংক'
                            : 'REFERRAL LINK'}
                        </p>
                        <p className="text-xs font-mono text-[#333333] truncate">
                          {referralLink}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => void handleCopy(referralLink, 'link')}
                        className="min-h-[38px] px-3 py-1.5 bg-[#171717] text-white text-xs font-semibold shrink-0 inline-flex items-center gap-1 cursor-pointer"
                      >
                        {copiedKey === 'link' ? (
                          <Check className="w-3.5 h-3.5" />
                        ) : (
                          <Copy className="w-3.5 h-3.5" />
                        )}
                        <span>
                          {copiedKey === 'link'
                            ? lang === 'bn'
                              ? 'কপি হয়েছে'
                              : 'Copied'
                            : lang === 'bn'
                              ? 'কপি'
                              : 'Copy Link'}
                        </span>
                      </button>
                    </div>
                  </div>

                  {/* Share Actions */}
                  <div className="flex flex-wrap items-center gap-2.5">
                    <a
                      href={whatsappShareUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="min-h-[44px] px-5 py-2.5 bg-[#171717] hover:bg-[#333333] text-white text-xs font-semibold uppercase tracking-[0.07em] inline-flex items-center gap-2"
                    >
                      <MessageCircle className="w-4 h-4" />
                      <span>
                        {lang === 'bn'
                          ? 'WhatsApp-এ শেয়ার করুন'
                          : 'Share via WhatsApp'}
                      </span>
                    </a>
                    <button
                      type="button"
                      onClick={() => void handleNativeShare()}
                      className="min-h-[44px] px-5 py-2.5 bg-white border border-[#171717] text-[#171717] hover:bg-[#171717] hover:text-white text-xs font-semibold uppercase tracking-[0.07em] inline-flex items-center gap-2 transition-colors cursor-pointer"
                    >
                      <Share2 className="w-4 h-4" />
                      <span>{lang === 'bn' ? 'শেয়ার করুন' : 'Share Link'}</span>
                    </button>
                  </div>
                </div>

                {/* Referral History Table (Privacy-Masked) */}
                <div className="bg-white border border-[#E5E5E5] p-5 sm:p-6 space-y-4">
                  <h3 className="text-sm font-semibold uppercase tracking-[0.06em] text-[#171717]">
                    {lang === 'bn' ? 'রেফারেল ইতিহাস' : 'REFERRAL HISTORY'}
                  </h3>
                  {referralHistory.length === 0 ? (
                    <p className="text-xs text-[#777777] py-6 text-center bg-[#FAFAFA] border border-[#EEEEEE]">
                      {lang === 'bn'
                        ? 'এখনো কাউকে রেফার করা হয়নি। উপরের লিংক শেয়ার করে শুরু করুন!'
                        : 'No referrals yet. Share your link above to invite your first friend!'}
                    </p>
                  ) : (
                    <div className="overflow-x-auto">
                      <table className="w-full text-left border-collapse text-xs">
                        <thead>
                          <tr className="border-b border-[#E5E5E5] text-[#777777] uppercase tracking-[0.06em]">
                            <th className="py-2.5 pr-4 font-semibold">
                              {lang === 'bn' ? 'বন্ধু' : 'Referred Customer'}
                            </th>
                            <th className="py-2.5 pr-4 font-semibold">
                              {lang === 'bn' ? 'তারিখ' : 'Referral Date'}
                            </th>
                            <th className="py-2.5 pr-4 font-semibold">
                              {lang === 'bn' ? 'অর্ডার স্ট্যাটাস' : 'Order Status'}
                            </th>
                            <th className="py-2.5 font-semibold">
                              {lang === 'bn' ? 'রিওয়ার্ড স্ট্যাটাস' : 'Reward Status'}
                            </th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-[#EEEEEE]">
                          {referralHistory.map((ref) => (
                            <tr key={ref.id}>
                              <td className="py-3 pr-4 font-medium text-[#222222] whitespace-nowrap">
                                {ref.referredDisplayName}
                              </td>
                              <td className="py-3 pr-4 text-[#666666] whitespace-nowrap">
                                {formatShortDate(ref.referralDate, lang)}
                              </td>
                              <td className="py-3 pr-4 whitespace-nowrap">
                                {statusBadge(ref.orderCompletionStatus)}
                              </td>
                              <td className="py-3 whitespace-nowrap">
                                {statusBadge(ref.rewardStatus)}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              </div>
            )}

            {activeTab === 'orders' && (
              <div className="bg-white border border-[#E5E5E5] p-5 sm:p-6 space-y-4">
                <h2 className="font-display text-xl font-semibold text-[#171717] uppercase tracking-[0.03em]">
                  {lang === 'bn' ? 'আমার অর্ডারসমূহ' : 'MY ORDERS'}
                </h2>
                {!customerPush.subscribed &&
                  (customerPush.supported || customerPush.needsIosInstall) &&
                  customerPush.permission !== 'denied' && (
                    <PushAlertControlCard
                      lang={lang}
                      role="customer"
                      variant="compact"
                      supported={customerPush.supported}
                      permission={customerPush.permission}
                      subscribed={customerPush.subscribed}
                      busy={customerPush.busy}
                      error={customerPush.error}
                      notice={customerPush.notice}
                      needsIosInstall={customerPush.needsIosInstall}
                      onEnable={customerPush.enablePush}
                      onDisable={customerPush.disablePush}
                      onSendTest={customerPush.sendTestPush}
                    />
                  )}
                {ordersLoading ? (
                  <div className="py-8 flex justify-center">
                    <Loader2 className="w-5 h-5 animate-spin text-[#555555]" />
                  </div>
                ) : orders.length === 0 ? (
                  <div className="py-10 text-center space-y-3 bg-[#FAFAFA] border border-[#EEEEEE]">
                    <p className="text-xs sm:text-sm text-[#666666]">
                      {lang === 'bn'
                        ? 'আপনার কোনো অর্ডার এখনো পাওয়া যায়নি।'
                        : "You haven't placed any orders yet."}
                    </p>
                    <button
                      type="button"
                      onClick={onOpenFreeDelivery}
                      className="min-h-[40px] px-5 py-2 bg-[#171717] text-white text-xs font-semibold uppercase tracking-[0.07em] cursor-pointer"
                    >
                      {lang === 'bn' ? 'শপিং শুরু করুন' : 'Start Shopping'}
                    </button>
                  </div>
                ) : (
                  <div className="space-y-3">
                    {orders.map((ord) => {
                      const extra = ord as StoreOrder & {
                        originalDeliveryCharge?: number;
                        deliveryRewardDiscount?: number;
                      };
                      const waived = Number(extra.deliveryRewardDiscount || 0);
                      return (
                        <div
                          key={ord.id}
                          className="border border-[#E5E5E5] p-4 space-y-2.5"
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <p className="font-mono text-sm font-bold text-[#171717]">
                              {ord.orderNumber}
                            </p>
                            {statusBadge(ord.status)}
                          </div>
                          <p className="text-xs sm:text-[13px] font-medium text-[#222222]">
                            {ord.itemName}
                          </p>
                          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#666666]">
                            <span>{formatShortDate(ord.createdAt, lang)}</span>
                            <div className="flex items-center gap-2 font-mono tabular-nums">
                              {waived > 0 && (
                                <span className="text-emerald-700 font-semibold">
                                  {lang === 'bn'
                                    ? `ফ্রি ডেলিভারি (-${formatBdt(waived)})`
                                    : `Free Delivery (-${formatBdt(waived)})`}
                                </span>
                              )}
                              <span className="font-bold text-[#171717]">
                                {formatBdt(ord.totalAmount)}
                              </span>
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            )}

            {activeTab === 'profile' && (
              <div className="bg-white border border-[#E5E5E5] p-5 sm:p-6 space-y-4 max-w-xl">
                <h2 className="font-display text-xl font-semibold text-[#171717] uppercase tracking-[0.03em]">
                  {lang === 'bn' ? 'আমার প্রোফাইল' : 'MY PROFILE'}
                </h2>
                <form onSubmit={handleSaveName} className="space-y-3.5">
                  <div className="space-y-1">
                    <label className="block text-xs font-semibold text-[#333333]">
                      {lang === 'bn' ? 'পূর্ণ নাম' : 'Full Name'}
                    </label>
                    <input
                      type="text"
                      value={editName}
                      onChange={(e) => setEditName(e.target.value)}
                      className="w-full min-h-[44px] px-3.5 py-2 text-sm border border-[#D4D4D4] focus:outline-none focus:border-[#171717]"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="block text-xs font-semibold text-[#333333]">
                      {lang === 'bn'
                        ? 'মোবাইল নম্বর (পরিবর্তনযোগ্য নয়)'
                        : 'Verified Mobile Number'}
                    </label>
                    <input
                      type="text"
                      value={customer.phone}
                      readOnly
                      className="w-full min-h-[44px] px-3.5 py-2 text-sm font-mono bg-[#F5F5F5] border border-[#E5E5E5] text-[#666666]"
                    />
                  </div>
                  <div className="text-xs text-[#777777]">
                    {lang === 'bn' ? 'সদস্য হওয়ার তারিখ: ' : 'Member since: '}
                    {formatShortDate(customer.createdAt, lang)}
                  </div>
                  {profileMsg && (
                    <p className="text-xs font-medium text-emerald-700">
                      {profileMsg}
                    </p>
                  )}
                  <button
                    type="submit"
                    disabled={profileBusy}
                    className="min-h-[42px] px-6 bg-[#171717] text-white text-xs font-semibold uppercase tracking-[0.07em] disabled:opacity-60 cursor-pointer"
                  >
                    {lang === 'bn' ? 'সেভ করুন' : 'Save Changes'}
                  </button>
                </form>
              </div>
            )}

            {activeTab === 'support' && (
              <div className="bg-white border border-[#E5E5E5] p-5 sm:p-6 space-y-4 max-w-xl">
                <h2 className="font-display text-xl font-semibold text-[#171717] uppercase tracking-[0.03em]">
                  {lang === 'bn' ? 'কাস্টমার সাপোর্ট' : 'CUSTOMER SUPPORT'}
                </h2>
                <p className="text-xs sm:text-sm text-[#666666] leading-relaxed">
                  {lang === 'bn'
                    ? 'অর্ডার, সাইজ, ডেলিভারি বা রেফারেল রিওয়ার্ড নিয়ে যেকোনো সাহায্যে আমাদের সাথে সরাসরি যোগাযোগ করুন।'
                    : 'Need help with an order, sizing, delivery, or a referral reward? Reach us directly.'}
                </p>
                <div className="flex flex-col sm:flex-row gap-3">
                  <a
                    href={whatsappSupportUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="min-h-[44px] px-5 bg-[#171717] text-white text-xs font-semibold uppercase tracking-[0.07em] inline-flex items-center justify-center gap-2"
                  >
                    <MessageCircle className="w-4 h-4" />
                    <span>
                      {lang === 'bn' ? 'WhatsApp সাপোর্ট' : 'WhatsApp Support'}
                    </span>
                  </a>
                  <button
                    type="button"
                    onClick={onOpenReportIssue}
                    className="min-h-[44px] px-5 border border-[#171717] text-[#171717] text-xs font-semibold uppercase tracking-[0.07em] inline-flex items-center justify-center gap-2 cursor-pointer"
                  >
                    <ShieldCheck className="w-4 h-4" />
                    <span>
                      {lang === 'bn' ? 'অভিযোগ জানান' : 'Report an Issue'}
                    </span>
                  </button>
                </div>
              </div>
            )}

            {activeTab === 'faq' && (
              <div className="bg-white border border-[#E5E5E5] p-5 sm:p-6 space-y-4">
                <h2 className="font-display text-xl font-semibold text-[#171717] uppercase tracking-[0.03em]">
                  {lang === 'bn' ? 'সাহায্য ও FAQ' : 'HELP & FAQ'}
                </h2>
                <div className="divide-y divide-[#EEEEEE] text-xs sm:text-sm">
                  <div className="py-3.5 space-y-1">
                    <p className="font-semibold text-[#171717]">
                      {lang === 'bn'
                        ? 'প্রথম অর্ডারে ফ্রি ডেলিভারি কীভাবে পাব?'
                        : 'How do I get Free Delivery on my first order?'}
                    </p>
                    <p className="text-[#666666] leading-relaxed">
                      {lang === 'bn'
                        ? 'নতুন মোবাইল নম্বর দিয়ে অ্যাকাউন্ট খুললেই কোনো ন্যূনতম অর্ডার ছাড়াই চেকআউটে অটোমেটিক ফ্রি ডেলিভারি প্রযোজ্য হবে।'
                        : 'Create an account with a new mobile number and Free Delivery applies automatically at checkout with no minimum order.'}
                    </p>
                  </div>
                  <div className="py-3.5 space-y-1">
                    <p className="font-semibold text-[#171717]">
                      {lang === 'bn'
                        ? 'রেফারেল রিওয়ার্ড কতবার পাওয়া যাবে?'
                        : 'How many times can I earn referral rewards?'}
                    </p>
                    <p className="text-[#666666] leading-relaxed">
                      {lang === 'bn'
                        ? 'সীমাহীন! প্রতিবার আপনার লিংকে নতুন কোনো বন্ধু এসে প্রথম অর্ডার সম্পন্ন (Delivered) করলে দুজনেই একটি করে ফ্রি ডেলিভারি পাবেন।'
                        : 'Unlimited! Every time a new friend joins via your link and completes their first order (Delivered), you both get Free Delivery.'}
                    </p>
                  </div>
                  <div className="py-3.5 space-y-1">
                    <p className="font-semibold text-[#171717]">
                      {lang === 'bn'
                        ? 'রিওয়ার্ডের মেয়াদ কতদিন?'
                        : 'How long is a referral reward valid?'}
                    </p>
                    <p className="text-[#666666] leading-relaxed">
                      {lang === 'bn'
                        ? 'প্রতিটি অর্জিত রেফারেল রিওয়ার্ড ৩০ দিন পর্যন্ত ব্যবহারযোগ্য এবং প্রতি অর্ডারে ১টি করে প্রযোজ্য।'
                        : 'Each earned referral reward is valid for 30 days and you can apply one reward per order.'}
                    </p>
                  </div>
                  <div className="py-3.5 space-y-1">
                    <p className="font-semibold text-[#171717]">
                      {lang === 'bn'
                        ? 'অর্ডার বাতিল হলে কি রিওয়ার্ড নষ্ট হবে?'
                        : 'What happens if an order is cancelled?'}
                    </p>
                    <p className="text-[#666666] leading-relaxed">
                      {lang === 'bn'
                        ? 'মেয়াদ থাকলে আপনার অব্যবহৃত রিওয়ার্ডটি স্বয়ংক্রিয়ভাবে আবার অ্যাকাউন্টে ফিরিয়ে দেওয়া হয়।'
                        : 'If an order is cancelled and the reward has not expired, it is automatically restored to your account.'}
                    </p>
                  </div>
                </div>
              </div>
            )}

            {activeTab === 'contact' && (
              <div className="bg-white border border-[#E5E5E5] p-5 sm:p-6 space-y-3 text-sm text-[#555555]">
                <h2 className="font-display text-xl font-semibold text-[#171717] uppercase tracking-[0.03em]">
                  {lang === 'bn' ? 'যোগাযোগ করুন' : 'CONTACT US'}
                </h2>
                <p>
                  {lang === 'bn'
                    ? 'ঠিকানা: গাজীপুর, বাংলাদেশ'
                    : 'Location: Gazipur, Bangladesh'}
                </p>
                <div className="flex flex-wrap gap-3 pt-1">
                  <a
                    href={whatsappSupportUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-2 text-xs font-semibold text-[#171717] border border-[#DCDCDC] px-4 py-2.5"
                  >
                    <MessageCircle className="w-4 h-4" />
                    <span>WhatsApp</span>
                  </a>
                  <a
                    href={`mailto:${SUPPORT_EMAIL}`}
                    className="inline-flex items-center gap-2 text-xs font-semibold text-[#171717] border border-[#DCDCDC] px-4 py-2.5"
                  >
                    <Mail className="w-4 h-4" />
                    <span>{SUPPORT_EMAIL}</span>
                  </a>
                  <a
                    href={OFFICIAL_FACEBOOK_URL}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-2 text-xs font-semibold text-[#171717] border border-[#DCDCDC] px-4 py-2.5"
                  >
                    <Facebook className="w-4 h-4" />
                    <span>Facebook</span>
                  </a>
                </div>
              </div>
            )}

            {activeTab === 'settings' && (
              <div className="space-y-5 max-w-xl">
                <PushAlertControlCard
                  lang={lang}
                  role="customer"
                  supported={customerPush.supported}
                  permission={customerPush.permission}
                  subscribed={customerPush.subscribed}
                  busy={customerPush.busy}
                  error={customerPush.error}
                  notice={customerPush.notice}
                  needsIosInstall={customerPush.needsIosInstall}
                  onEnable={customerPush.enablePush}
                  onDisable={customerPush.disablePush}
                  onSendTest={customerPush.sendTestPush}
                />
                <div className="bg-white border border-[#E5E5E5] p-5 sm:p-6 space-y-4">
                  <h2 className="font-display text-xl font-semibold text-[#171717] uppercase tracking-[0.03em]">
                    {lang === 'bn' ? 'অ্যাকাউন্ট সেটিংস' : 'ACCOUNT SETTINGS'}
                  </h2>
                <form onSubmit={handleChangePassword} className="space-y-3.5">
                  <div className="space-y-1">
                    <label className="block text-xs font-semibold text-[#333333]">
                      {lang === 'bn'
                        ? 'বর্তমান পাসওয়ার্ড'
                        : 'Current Password'}
                    </label>
                    <input
                      type="password"
                      required
                      value={currentPassword}
                      onChange={(e) => setCurrentPassword(e.target.value)}
                      className="w-full min-h-[44px] px-3.5 py-2 text-sm border border-[#D4D4D4] focus:outline-none focus:border-[#171717]"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="block text-xs font-semibold text-[#333333]">
                      {lang === 'bn'
                        ? 'নতুন পাসওয়ার্ড (কমপক্ষে ৬ অক্ষর)'
                        : 'New Password (min 6 characters)'}
                    </label>
                    <input
                      type="password"
                      required
                      minLength={6}
                      value={newPassword}
                      onChange={(e) => setNewPassword(e.target.value)}
                      className="w-full min-h-[44px] px-3.5 py-2 text-sm border border-[#D4D4D4] focus:outline-none focus:border-[#171717]"
                    />
                  </div>
                  {pwErr && <p className="text-xs text-red-700">{pwErr}</p>}
                  {pwMsg && (
                    <p className="text-xs text-emerald-700 font-medium">
                      {pwMsg}
                    </p>
                  )}
                  <button
                    type="submit"
                    disabled={pwBusy}
                    className="min-h-[42px] px-6 bg-[#171717] text-white text-xs font-semibold uppercase tracking-[0.07em] disabled:opacity-60 cursor-pointer"
                  >
                    {lang === 'bn'
                      ? 'পাসওয়ার্ড পরিবর্তন করুন'
                      : 'Update Password'}
                  </button>
                </form>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
