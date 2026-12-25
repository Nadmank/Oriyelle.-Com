import React, {useState} from 'react';
import {Loader2, Lock, Phone, ShieldCheck, Store, User} from 'lucide-react';
import type {Language} from '../../i18n/translations';
import type {SellerSession} from '../../types';
import {loginSeller, registerSeller} from '../../services/sellerPortalService';
import {isValidBdPhone} from '../../utils/phoneValidation';

interface SellerAuthViewProps {
  lang: Language;
  onToggleLang: () => void;
  onAuthenticated: (session: SellerSession) => void;
}

type AuthTab = 'login' | 'register';

export function SellerAuthView({
  lang,
  onToggleLang,
  onAuthenticated,
}: SellerAuthViewProps) {
  const [tab, setTab] = useState<AuthTab>('login');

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

  const switchTab = (next: AuthTab) => {
    setTab(next);
    setError(null);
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

  return (
    <div className="min-h-screen bg-[#F9FAFB] flex flex-col justify-center px-4 py-8 sm:py-12">
      <div className="w-full max-w-md mx-auto space-y-5">
        {/* Top Brand + Language Toggle */}
        <div className="flex items-center justify-between gap-3">
          <div>
            <p className="font-display text-2xl font-semibold tracking-tight text-[#111827]">
              Oriyelle.com
            </p>
            <p className="text-xs sm:text-sm font-medium text-[#065F46]">
              {isBn ? 'সেলার পোর্টাল' : 'Seller Portal'}
            </p>
          </div>
          <button
            type="button"
            onClick={onToggleLang}
            className="min-h-[44px] px-3.5 rounded-lg bg-white border border-gray-200 text-xs font-semibold text-[#111827] hover:bg-gray-50 transition-colors"
          >
            {isBn ? 'EN / বাং' : 'বাং / EN'}
          </button>
        </div>

        {/* Main Auth Card */}
        <div className="bg-white border border-gray-200 rounded-2xl shadow-sm p-5 sm:p-7 space-y-5">
          {/* 2-Tab Switcher */}
          <div
            role="tablist"
            aria-label={isBn ? 'সেলার অথেনটিকেশন' : 'Seller authentication'}
            className="grid grid-cols-2 gap-1.5 bg-[#F3F4F6] p-1 rounded-xl"
          >
            <button
              type="button"
              role="tab"
              aria-selected={tab === 'login'}
              onClick={() => switchTab('login')}
              className={`min-h-[44px] rounded-lg text-sm font-semibold transition-colors ${
                tab === 'login'
                  ? 'bg-white text-[#065F46] shadow-xs'
                  : 'text-[#4B5563] hover:text-[#111827]'
              }`}
            >
              {isBn ? 'সেলার লগইন' : 'Seller Login'}
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={tab === 'register'}
              onClick={() => switchTab('register')}
              className={`min-h-[44px] rounded-lg text-sm font-semibold transition-colors ${
                tab === 'register'
                  ? 'bg-white text-[#065F46] shadow-xs'
                  : 'text-[#4B5563] hover:text-[#111827]'
              }`}
            >
              {isBn ? 'নতুন রেজিস্ট্রেশন' : 'Register'}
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

          {tab === 'login' ? (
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
