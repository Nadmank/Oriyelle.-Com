import React from 'react';
import {Bell, BellOff, BellRing, CheckCircle2, Loader2, Send} from 'lucide-react';
import type {ClientPushRole} from '../hooks/usePushNotifications';

interface PushAlertControlCardProps {
  lang: 'bn' | 'en';
  role: ClientPushRole;
  supported: boolean;
  permission: NotificationPermission;
  subscribed: boolean;
  busy: boolean;
  error: string | null;
  notice: string | null;
  needsIosInstall?: boolean;
  onEnable: () => Promise<boolean> | void;
  onDisable?: () => Promise<void> | void;
  onSendTest?: () => Promise<void> | void;
  variant?: 'card' | 'compact';
}

export function PushAlertControlCard({
  lang,
  role,
  supported,
  permission,
  subscribed,
  busy,
  error,
  notice,
  needsIosInstall = false,
  onEnable,
  onDisable,
  onSendTest,
  variant = 'card',
}: PushAlertControlCardProps) {
  const isBn = lang === 'bn';

  const copy =
    role === 'admin'
      ? {
          titleBn: 'অ্যাডমিন ফোন নোটিফিকেশন',
          titleEn: 'Admin Phone Push Alerts',
          descBn:
            'নতুন অর্ডার, ছবি দিয়ে রিকোয়েস্ট অর্ডার, নতুন মার্চেন্ট বা পণ্য এলে অ্যাপ বন্ধ থাকলেও ফোনে সাথে সাথে অ্যালার্ট পাবেন।',
          descEn:
            'Get instant lock-screen alerts for new orders, photo requests, merchant signups, and feedback even when the app is closed.',
        }
      : role === 'seller'
        ? {
            titleBn: 'শপের ফোন নোটিফিকেশন',
            titleEn: 'Merchant Phone Push Alerts',
            descBn:
              'নতুন অর্ডার এলে বা পণ্যের অনুমোদন আপডেট হলে ব্রাউজার বন্ধ থাকলেও ডাটা অন করলেই ফোনে নোটিফিকেশন পাবেন।',
            descEn:
              'Receive instant phone alerts when a new order arrives or your product status changes, even when the browser is closed.',
          }
        : {
            titleBn: 'অর্ডার ও স্টোর নোটিফিকেশন',
            titleEn: 'Order & Store Phone Alerts',
            descBn:
              'আপনার অর্ডারের স্ট্যাটাস ও Oriyelle.com-এর নতুন আপডেট ফোনের নোটিফিকেশন বারে সরাসরি পান।',
            descEn:
              'Get live order updates and new collection announcements directly on your phone.',
          };

  if (!supported && !needsIosInstall) {
    return null;
  }

  if (variant === 'compact') {
    return (
      <div className="bg-white border border-[#E5E7EB] rounded-lg px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-start gap-3 min-w-0">
          <span
            className={`w-9 h-9 rounded-lg flex items-center justify-center shrink-0 ${
              subscribed
                ? 'bg-emerald-50 text-emerald-700'
                : 'bg-amber-50 text-amber-700'
            }`}
          >
            {subscribed ? (
              <BellRing className="w-4 h-4" />
            ) : (
              <Bell className="w-4 h-4" />
            )}
          </span>
          <div className="min-w-0 space-y-0.5">
            <p className="text-xs sm:text-sm font-bold text-[#171717]">
              {isBn ? copy.titleBn : copy.titleEn}
            </p>
            <p className="text-[11px] sm:text-xs text-[#52525B] leading-snug">
              {needsIosInstall
                ? isBn
                  ? 'iPhone-এ নোটিফিকেশন পেতে Share > Add to Home Screen করে অ্যাপ খুলুন।'
                  : 'On iPhone, tap Share > Add to Home Screen and open the app to enable alerts.'
                : subscribed
                  ? isBn
                    ? 'ফোন নোটিফিকেশন চালু আছে — ডাটা অন থাকলেই অ্যালার্ট আসবে।'
                    : 'Phone alerts are active on this device.'
                  : isBn
                    ? copy.descBn
                    : copy.descEn}
            </p>
            {error && <p className="text-[11px] text-rose-700 pt-0.5">{error}</p>}
            {notice && <p className="text-[11px] text-emerald-700 pt-0.5">{notice}</p>}
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {!subscribed ? (
            <button
              type="button"
              disabled={busy}
              onClick={() => void onEnable()}
              className="min-h-[40px] px-4 rounded-lg bg-[#171717] hover:bg-[#2E2E2E] text-white text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer disabled:opacity-50"
            >
              {busy ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Bell className="w-3.5 h-3.5" />
              )}
              <span>{isBn ? 'নোটিফিকেশন চালু করুন' : 'Enable Alerts'}</span>
            </button>
          ) : (
            <>
              {onSendTest && (
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void onSendTest()}
                  className="min-h-[38px] px-3 rounded-lg border border-[#E5E7EB] hover:border-[#171717] text-xs font-semibold text-[#171717] inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer disabled:opacity-50"
                >
                  <Send className="w-3.5 h-3.5" />
                  <span>{isBn ? 'টেস্ট অ্যালার্ট' : 'Test Alert'}</span>
                </button>
              )}
            </>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="bg-white border border-slate-200 rounded-xl p-4 sm:p-5 space-y-3">
      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
        <div className="flex items-start gap-3">
          <span
            className={`w-10 h-10 rounded-lg flex items-center justify-center shrink-0 ${
              subscribed
                ? 'bg-emerald-50 text-emerald-700'
                : 'bg-slate-100 text-slate-800'
            }`}
          >
            {subscribed ? (
              <BellRing className="w-5 h-5" />
            ) : (
              <Bell className="w-5 h-5" />
            )}
          </span>
          <div className="space-y-1">
            <div className="flex items-center gap-2 flex-wrap">
              <h3 className="text-sm font-bold text-slate-900">
                {isBn ? copy.titleBn : copy.titleEn}
              </h3>
              <span
                className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-semibold ${
                  subscribed
                    ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                    : permission === 'denied'
                      ? 'bg-rose-50 text-rose-800 border border-rose-200'
                      : 'bg-slate-100 text-slate-700 border border-slate-200'
                }`}
              >
                {subscribed
                  ? isBn
                    ? 'চালু আছে'
                    : 'Active'
                  : permission === 'denied'
                    ? isBn
                      ? 'ব্লক করা'
                      : 'Blocked'
                    : isBn
                      ? 'বন্ধ আছে'
                      : 'Off'}
              </span>
            </div>
            <p className="text-xs text-slate-600 leading-relaxed max-w-2xl">
              {needsIosInstall
                ? isBn
                  ? 'iPhone ব্যবহারকারীরা Safari-র Share আইকন থেকে "Add to Home Screen" করে অ্যাপটি ইনস্টল করুন এবং সেখান থেকে নোটিফিকেশন চালু করুন।'
                  : 'On iPhone, add this app to your Home Screen via Safari Share menu, then tap Enable Alerts.'
                : isBn
                  ? copy.descBn
                  : copy.descEn}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {!subscribed ? (
            <button
              type="button"
              disabled={busy}
              onClick={() => void onEnable()}
              className="min-h-[42px] px-4 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold inline-flex items-center gap-2 whitespace-nowrap cursor-pointer disabled:opacity-50"
            >
              {busy ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Bell className="w-4 h-4" />
              )}
              <span>
                {isBn ? 'ফোন নোটিফিকেশন চালু করুন' : 'Enable Phone Alerts'}
              </span>
            </button>
          ) : (
            <>
              {onSendTest && (
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void onSendTest()}
                  className="min-h-[40px] px-3.5 rounded-lg bg-emerald-800 hover:bg-emerald-900 text-white text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer disabled:opacity-50"
                >
                  {busy ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Send className="w-3.5 h-3.5" />
                  )}
                  <span>
                    {isBn ? 'টেস্ট নোটিফিকেশন পাঠান' : 'Send Test Alert'}
                  </span>
                </button>
              )}
              {onDisable && (
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void onDisable()}
                  className="min-h-[40px] px-3.5 rounded-lg border border-slate-200 hover:border-slate-400 text-slate-700 text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer disabled:opacity-50"
                >
                  <BellOff className="w-3.5 h-3.5" />
                  <span>{isBn ? 'বন্ধ করুন' : 'Turn Off'}</span>
                </button>
              )}
            </>
          )}
        </div>
      </div>

      {notice && (
        <div className="bg-emerald-50 border border-emerald-200 text-emerald-900 text-xs px-3 py-2 rounded-lg flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{notice}</span>
        </div>
      )}
      {error && (
        <div className="bg-rose-50 border border-rose-200 text-rose-800 text-xs px-3 py-2 rounded-lg">
          {error}
        </div>
      )}
    </div>
  );
}
