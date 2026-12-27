import React, {useState} from 'react';
import {
  Eye,
  EyeOff,
  Languages,
  Loader2,
  Lock,
  MapPin,
  Phone,
  ShieldCheck,
  Store,
  User,
} from 'lucide-react';
import type {Language} from '../../i18n/translations';
import type {SellerProfile} from '../../types';
import {OFFICIAL_LOGO_URL} from '../../config/storeConfig';
import {
  DEFAULT_DISTRICT_ID,
  DEFAULT_THANA_ID,
  DEFAULT_UNION_ID,
  DELIVERY_DISTRICTS,
  formatLocationLabel,
  resolveGazipurLocation,
} from '../../config/gazipurLocations';
import {sellerLoginApi, sellerRegisterApi} from '../../services/sellerApi';
import {isValidBdPhone, normalizeBdPhone} from '../../utils/phoneValidation';
import {SellerPWAInstallButton} from './SellerPWAInstallButton';

interface SellerAuthViewProps {
  mode: 'login' | 'register';
  lang: Language;
  onToggleLang: () => void;
  onSwitchMode: (mode: 'login' | 'register') => void;
  onAuthenticated: (seller: SellerProfile) => void;
}

export function SellerAuthView({
  mode,
  lang,
  onToggleLang,
  onSwitchMode,
  onAuthenticated,
}: SellerAuthViewProps) {
  const isBn = lang === 'bn';

  // Login state
  const [loginPhone, setLoginPhone] = useState('');
  const [loginPassword, setLoginPassword] = useState('');
  const [showLoginPw, setShowLoginPw] = useState(false);

  // Registration state
  const [shopName, setShopName] = useState('');
  const [ownerName, setOwnerName] = useState('');
  const [regPhone, setRegPhone] = useState('');
  const [pickupAddress, setPickupAddress] = useState('');
  const [thanaId, setThanaId] = useState(DEFAULT_THANA_ID);
  const [unionId, setUnionId] = useState(DEFAULT_UNION_ID);
  const [regPassword, setRegPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showRegPw, setShowRegPw] = useState(false);

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const district = DELIVERY_DISTRICTS[0];
  const selectedThana =
    district.thanas.find((t) => t.id === thanaId) ?? district.thanas[0];
  const selectedUnion =
    selectedThana.unions.find((u) => u.id === unionId) ??
    selectedThana.unions[0];

  const handleThanaChange = (nextThanaId: string) => {
    setThanaId(nextThanaId);
    const matched = district.thanas.find((t) => t.id === nextThanaId);
    if (matched && matched.unions[0]) {
      setUnionId(matched.unions[0].id);
    }
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!isValidBdPhone(loginPhone)) {
      setError(
        isBn
          ? 'সঠিক ১১ ডিজিটের WhatsApp মোবাইল নম্বর দিন (01XXXXXXXXX)।'
          : 'Please enter a valid 11-digit BD mobile number (01XXXXXXXXX).',
      );
      return;
    }
    if (!loginPassword) {
      setError(
        isBn ? 'আপনার পাসওয়ার্ড লিখুন।' : 'Please enter your password.',
      );
      return;
    }

    setSubmitting(true);
    try {
      const seller = await sellerLoginApi({
        phone: normalizeBdPhone(loginPhone),
        password: loginPassword,
      });
      onAuthenticated(seller);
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

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!shopName.trim()) {
      setError(isBn ? 'শপের নাম লিখুন।' : 'Please enter your shop name.');
      return;
    }
    if (!ownerName.trim()) {
      setError(isBn ? 'মালিকের নাম লিখুন।' : 'Please enter the owner name.');
      return;
    }
    if (!isValidBdPhone(regPhone)) {
      setError(
        isBn
          ? 'সঠিক ১১ ডিজিটের WhatsApp মোবাইল নম্বর দিন (01XXXXXXXXX)।'
          : 'Please enter a valid 11-digit BD WhatsApp number.',
      );
      return;
    }
    if (!pickupAddress.trim()) {
      setError(
        isBn
          ? 'শপ পিকআপ লোকেশন (দোকানের ঠিকানা/বাজার) লিখুন।'
          : 'Please enter your shop pickup address or market.',
      );
      return;
    }
    if (regPassword.length < 6) {
      setError(
        isBn
          ? 'পাসওয়ার্ড কমপক্ষে ৬ অক্ষরের হতে হবে।'
          : 'Password must be at least 6 characters.',
      );
      return;
    }
    if (regPassword !== confirmPassword) {
      setError(
        isBn
          ? 'পাসওয়ার্ড এবং কনফার্ম পাসওয়ার্ড মেলেনি।'
          : 'Password and confirm password do not match.',
      );
      return;
    }

    const selection = {
      districtId: DEFAULT_DISTRICT_ID,
      thanaId: selectedThana.id,
      unionId: selectedUnion.id,
    };
    const resolved = resolveGazipurLocation(selection);
    const fullPickupLabel = `${pickupAddress.trim()}, ${formatLocationLabel(selection, 'en')}`;

    setSubmitting(true);
    try {
      const seller = await sellerRegisterApi({
        shopName: shopName.trim(),
        ownerName: ownerName.trim(),
        phone: normalizeBdPhone(regPhone),
        pickupLocationLabel: fullPickupLabel,
        pickupCoords: resolved.union.coords,
        pickupLocationSelection: selection,
        password: regPassword,
        confirmPassword,
      });
      onAuthenticated(seller);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : isBn
            ? 'রেজিস্ট্রেশন ব্যর্থ হয়েছে। আবার চেষ্টা করুন।'
            : 'Registration failed. Please try again.',
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F6F7F8] flex flex-col">
      {/* Independent Seller Header */}
      <header className="sticky top-0 z-20 bg-[#1C1E21] text-white border-b border-white/10">
        <div className="max-w-lg mx-auto px-4 h-14 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <img
              src={OFFICIAL_LOGO_URL}
              alt="Oriyelle Seller"
              className="w-8 h-8 rounded-full object-cover bg-white shrink-0"
            />
            <div className="min-w-0">
              <p className="text-sm font-bold leading-tight truncate">
                Oriyelle Seller
              </p>
              <p className="text-[11px] text-gray-300 leading-tight truncate">
                {isBn ? 'নিরাপদ সেলার পোর্টাল' : 'Isolated Seller Portal'}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onToggleLang}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 min-h-[36px] rounded-lg bg-white/10 hover:bg-white/20 text-xs font-semibold shrink-0 transition-colors"
          >
            <Languages className="w-3.5 h-3.5" />
            <span>{isBn ? 'EN' : 'বাং'}</span>
          </button>
        </div>
      </header>

      <main className="flex-1 w-full max-w-lg mx-auto px-4 py-6 sm:py-10 space-y-5">
        <div className="bg-white border border-gray-200 rounded-2xl shadow-sm overflow-hidden">
          {/* Strict Login / Register Segmented Control */}
          <div className="grid grid-cols-2 border-b border-gray-200 bg-[#F6F7F8] p-1.5 gap-1.5">
            <button
              type="button"
              onClick={() => {
                setError(null);
                onSwitchMode('login');
              }}
              className={`min-h-[42px] rounded-xl text-sm font-semibold transition-all ${
                mode === 'login'
                  ? 'bg-[#1C1E21] text-white shadow-sm'
                  : 'text-gray-600 hover:text-[#1C1E21]'
              }`}
            >
              {isBn ? 'লগইন করুন' : 'Seller Login'}
            </button>
            <button
              type="button"
              onClick={() => {
                setError(null);
                onSwitchMode('register');
              }}
              className={`min-h-[42px] rounded-xl text-sm font-semibold transition-all ${
                mode === 'register'
                  ? 'bg-[#1C1E21] text-white shadow-sm'
                  : 'text-gray-600 hover:text-[#1C1E21]'
              }`}
            >
              {isBn ? 'নতুন সেলার' : 'New Seller'}
            </button>
          </div>

          <div className="p-5 sm:p-6 space-y-5">
            <div className="space-y-1">
              <h1 className="text-xl font-bold text-[#1C1E21]">
                {mode === 'login'
                  ? isBn
                    ? 'আপনার শপে লগইন করুন'
                    : 'Sign in to your shop'
                  : isBn
                    ? 'নতুন সেলার অ্যাকাউন্ট খুলুন'
                    : 'Create your seller account'}
              </h1>
              <p className="text-xs text-gray-500 flex items-center gap-1.5">
                <ShieldCheck className="w-3.5 h-3.5 text-[#059669] shrink-0" />
                <span>
                  {isBn
                    ? 'প্রতিটি সেলারের পণ্য, অর্ডার ও আয় সম্পূর্ণ আলাদা ও নিরাপদ।'
                    : 'Your catalog, orders, and payouts are strictly private to your shop.'}
                </span>
              </p>
            </div>

            {error && (
              <div
                role="alert"
                className="text-xs font-medium text-red-700 bg-red-50 border border-red-200 rounded-xl px-3.5 py-2.5"
              >
                {error}
              </div>
            )}

            {mode === 'login' ? (
              <form onSubmit={handleLogin} className="space-y-4">
                <div className="space-y-1.5">
                  <label
                    htmlFor="seller-login-phone"
                    className="block text-xs font-semibold text-[#1C1E21]"
                  >
                    {isBn ? 'WhatsApp মোবাইল নম্বর' : 'WhatsApp Mobile Number'}
                  </label>
                  <div className="relative">
                    <Phone className="w-4 h-4 text-gray-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      id="seller-login-phone"
                      type="tel"
                      inputMode="tel"
                      autoComplete="tel"
                      required
                      value={loginPhone}
                      onChange={(e) => setLoginPhone(e.target.value)}
                      placeholder="01XXXXXXXXX"
                      className="w-full min-h-[46px] pl-10 pr-3.5 text-sm bg-white border border-gray-300 rounded-xl focus:border-[#059669] focus:outline-none"
                    />
                  </div>
                </div>

                <div className="space-y-1.5">
                  <label
                    htmlFor="seller-login-password"
                    className="block text-xs font-semibold text-[#1C1E21]"
                  >
                    {isBn ? 'পাসওয়ার্ড' : 'Password'}
                  </label>
                  <div className="relative">
                    <Lock className="w-4 h-4 text-gray-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      id="seller-login-password"
                      type={showLoginPw ? 'text' : 'password'}
                      autoComplete="current-password"
                      required
                      value={loginPassword}
                      onChange={(e) => setLoginPassword(e.target.value)}
                      placeholder={isBn ? 'পাসওয়ার্ড লিখুন' : 'Enter password'}
                      className="w-full min-h-[46px] pl-10 pr-11 text-sm bg-white border border-gray-300 rounded-xl focus:border-[#059669] focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={() => setShowLoginPw((v) => !v)}
                      aria-label={showLoginPw ? 'Hide password' : 'Show password'}
                      className="absolute right-2 top-1/2 -translate-y-1/2 p-2 text-gray-500 hover:text-[#1C1E21]"
                    >
                      {showLoginPw ? (
                        <EyeOff className="w-4 h-4" />
                      ) : (
                        <Eye className="w-4 h-4" />
                      )}
                    </button>
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={submitting}
                  className="w-full min-h-[48px] bg-[#059669] hover:bg-[#047857] text-white text-sm font-bold rounded-xl inline-flex items-center justify-center gap-2 transition-colors disabled:opacity-60"
                >
                  {submitting && <Loader2 className="w-4 h-4 animate-spin" />}
                  <span>{isBn ? 'ড্যাশবোর্ডে প্রবেশ করুন' : 'Sign In'}</span>
                </button>
              </form>
            ) : (
              <form onSubmit={handleRegister} className="space-y-3.5">
                <div className="space-y-1.5">
                  <label
                    htmlFor="reg-shop-name"
                    className="block text-xs font-semibold text-[#1C1E21]"
                  >
                    {isBn ? '১. শপের নাম (দোকানের পাবলিক নাম)' : '1. Shop Name'}
                  </label>
                  <div className="relative">
                    <Store className="w-4 h-4 text-gray-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      id="reg-shop-name"
                      type="text"
                      required
                      value={shopName}
                      onChange={(e) => setShopName(e.target.value)}
                      placeholder={isBn ? 'যেমন: নূর ফ্যাশন হাউস' : 'e.g. Noor Fashion House'}
                      className="w-full min-h-[44px] pl-10 pr-3.5 text-sm bg-white border border-gray-300 rounded-xl focus:border-[#059669] focus:outline-none"
                    />
                  </div>
                </div>

                <div className="space-y-1.5">
                  <label
                    htmlFor="reg-owner-name"
                    className="block text-xs font-semibold text-[#1C1E21]"
                  >
                    {isBn ? '২. মালিকের নাম' : '2. Owner Name'}
                  </label>
                  <div className="relative">
                    <User className="w-4 h-4 text-gray-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      id="reg-owner-name"
                      type="text"
                      required
                      value={ownerName}
                      onChange={(e) => setOwnerName(e.target.value)}
                      placeholder={isBn ? 'আপনার পূর্ণ নাম' : 'Full name'}
                      className="w-full min-h-[44px] pl-10 pr-3.5 text-sm bg-white border border-gray-300 rounded-xl focus:border-[#059669] focus:outline-none"
                    />
                  </div>
                </div>

                <div className="space-y-1.5">
                  <label
                    htmlFor="reg-phone"
                    className="block text-xs font-semibold text-[#1C1E21]"
                  >
                    {isBn ? '৩. WhatsApp মোবাইল নম্বর' : '3. WhatsApp Mobile Number'}
                  </label>
                  <div className="relative">
                    <Phone className="w-4 h-4 text-gray-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      id="reg-phone"
                      type="tel"
                      inputMode="tel"
                      required
                      value={regPhone}
                      onChange={(e) => setRegPhone(e.target.value)}
                      placeholder="01XXXXXXXXX"
                      className="w-full min-h-[44px] pl-10 pr-3.5 text-sm bg-white border border-gray-300 rounded-xl focus:border-[#059669] focus:outline-none"
                    />
                  </div>
                </div>

                <div className="space-y-2">
                  <label className="block text-xs font-semibold text-[#1C1E21]">
                    {isBn ? '৪. শপ পিকআপ লোকেশন (গাজীপুর)' : '4. Shop Pickup Location'}
                  </label>
                  <div className="grid grid-cols-2 gap-2">
                    <select
                      aria-label="Thana"
                      value={thanaId}
                      onChange={(e) => handleThanaChange(e.target.value)}
                      className="min-h-[42px] px-2.5 text-xs bg-white border border-gray-300 rounded-xl focus:border-[#059669] focus:outline-none"
                    >
                      {district.thanas.map((t) => (
                        <option key={t.id} value={t.id}>
                          {isBn ? t.nameBn : t.nameEn}
                        </option>
                      ))}
                    </select>
                    <select
                      aria-label="Area"
                      value={unionId}
                      onChange={(e) => setUnionId(e.target.value)}
                      className="min-h-[42px] px-2.5 text-xs bg-white border border-gray-300 rounded-xl focus:border-[#059669] focus:outline-none"
                    >
                      {selectedThana.unions.map((u) => (
                        <option key={u.id} value={u.id}>
                          {isBn ? u.nameBn : u.nameEn}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="relative">
                    <MapPin className="w-4 h-4 text-gray-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      id="reg-pickup"
                      type="text"
                      required
                      value={pickupAddress}
                      onChange={(e) => setPickupAddress(e.target.value)}
                      placeholder={
                        isBn
                          ? 'মার্কেট/রোড/দোকান নম্বর'
                          : 'Market, road, or shop number'
                      }
                      className="w-full min-h-[44px] pl-10 pr-3.5 text-sm bg-white border border-gray-300 rounded-xl focus:border-[#059669] focus:outline-none"
                    />
                  </div>
                </div>

                <div className="space-y-1.5">
                  <label
                    htmlFor="reg-password"
                    className="block text-xs font-semibold text-[#1C1E21]"
                  >
                    {isBn ? '৫. পাসওয়ার্ড (কমপক্ষে ৬ অক্ষর)' : '5. Password (min 6 chars)'}
                  </label>
                  <div className="relative">
                    <Lock className="w-4 h-4 text-gray-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      id="reg-password"
                      type={showRegPw ? 'text' : 'password'}
                      autoComplete="new-password"
                      required
                      minLength={6}
                      value={regPassword}
                      onChange={(e) => setRegPassword(e.target.value)}
                      placeholder="••••••"
                      className="w-full min-h-[44px] pl-10 pr-11 text-sm bg-white border border-gray-300 rounded-xl focus:border-[#059669] focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={() => setShowRegPw((v) => !v)}
                      aria-label={showRegPw ? 'Hide password' : 'Show password'}
                      className="absolute right-2 top-1/2 -translate-y-1/2 p-2 text-gray-500 hover:text-[#1C1E21]"
                    >
                      {showRegPw ? (
                        <EyeOff className="w-4 h-4" />
                      ) : (
                        <Eye className="w-4 h-4" />
                      )}
                    </button>
                  </div>
                </div>

                <div className="space-y-1.5">
                  <label
                    htmlFor="reg-confirm-password"
                    className="block text-xs font-semibold text-[#1C1E21]"
                  >
                    {isBn ? '৬. কনফার্ম পাসওয়ার্ড' : '6. Confirm Password'}
                  </label>
                  <div className="relative">
                    <Lock className="w-4 h-4 text-gray-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      id="reg-confirm-password"
                      type={showRegPw ? 'text' : 'password'}
                      autoComplete="new-password"
                      required
                      minLength={6}
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      placeholder="••••••"
                      className="w-full min-h-[44px] pl-10 pr-3.5 text-sm bg-white border border-gray-300 rounded-xl focus:border-[#059669] focus:outline-none"
                    />
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={submitting}
                  className="w-full min-h-[48px] bg-[#059669] hover:bg-[#047857] text-white text-sm font-bold rounded-xl inline-flex items-center justify-center gap-2 transition-colors disabled:opacity-60 mt-1"
                >
                  {submitting && <Loader2 className="w-4 h-4 animate-spin" />}
                  <span>
                    {isBn
                      ? 'রেজিস্ট্রেশন করে শুরু করুন'
                      : 'Register & Start Selling'}
                  </span>
                </button>
              </form>
            )}
          </div>
        </div>

        <SellerPWAInstallButton lang={lang} />
      </main>
    </div>
  );
}
