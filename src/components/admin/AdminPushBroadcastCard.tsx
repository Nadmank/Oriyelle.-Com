import React, {useCallback, useEffect, useState} from 'react';
import {CheckCircle2, Loader2, Megaphone, RefreshCw, Send} from 'lucide-react';
import {t, type AdminLang} from './adminI18n';

interface PushStats {
  total: number;
  admin: number;
  seller: number;
  customer: number;
}

interface AdminPushBroadcastCardProps {
  lang: AdminLang;
}

export function AdminPushBroadcastCard({lang}: AdminPushBroadcastCardProps) {
  const [stats, setStats] = useState<PushStats | null>(null);
  const [loadingStats, setLoadingStats] = useState(false);

  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [url, setUrl] = useState('/');
  const [target, setTarget] = useState<'customer' | 'seller' | 'all'>('customer');

  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const loadStats = useCallback(async () => {
    setLoadingStats(true);
    try {
      const res = await fetch('/api/admin/push/stats', {
        credentials: 'include',
      });
      if (res.ok) {
        const data = (await res.json()) as PushStats;
        setStats(data);
      }
    } catch {
      // Ignore transient error
    } finally {
      setLoadingStats(false);
    }
  }, []);

  useEffect(() => {
    void loadStats();
  }, [loadStats]);

  const handleBroadcast = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !body.trim()) {
      setError(t(lang, 'শিরোনাম ও বার্তা লিখুন।', 'Enter a title and message.'));
      return;
    }
    setSending(true);
    setError(null);
    setNotice(null);
    try {
      const res = await fetch('/api/admin/push/broadcast', {
        method: 'POST',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json',
          'X-Requested-With': 'OriyellePortal',
        },
        body: JSON.stringify({
          title: title.trim(),
          body: body.trim(),
          url: url.trim() || '/',
          target,
        }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        sent?: number;
        total?: number;
        error?: string;
      };
      if (!res.ok) {
        throw new Error(data.error || 'ব্রডকাস্ট পাঠানো যায়নি।');
      }
      setTitle('');
      setBody('');
      setNotice(
        t(
          lang,
          `আপডেট পাঠানো হয়েছে (${data.sent || 0}/${data.total || 0}টি ডিভাইস)।`,
          `Broadcast delivered (${data.sent || 0}/${data.total || 0} devices).`,
        ),
      );
      void loadStats();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'ব্রডকাস্ট পাঠানো যায়নি।',
      );
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="bg-white border border-slate-200 rounded-xl p-4 sm:p-5 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <span className="w-9 h-9 rounded-lg bg-emerald-50 text-emerald-800 flex items-center justify-center shrink-0">
            <Megaphone className="w-4 h-4" />
          </span>
          <div>
            <h3 className="text-xs sm:text-sm font-bold text-slate-900">
              {t(
                lang,
                'Oriyelle.com আপডেট ব্রডকাস্ট (ফোন নোটিফিকেশন)',
                'Oriyelle.com Push Broadcast',
              )}
            </h3>
            <p className="text-[11px] text-slate-500">
              {t(
                lang,
                'নতুন অফার, নতুন পণ্য বা সাইট আপডেট সরাসরি গ্রাহক ও মার্চেন্টদের ফোনে পাঠান।',
                'Send store updates, new arrivals, or announcements straight to subscribed phones.',
              )}
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => void loadStats()}
          disabled={loadingStats}
          className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md border border-slate-200 text-[11px] font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
        >
          <RefreshCw
            className={`w-3.5 h-3.5 ${loadingStats ? 'animate-spin' : ''}`}
          />
          <span>{t(lang, 'সংখ্যা দেখুন', 'Refresh')}</span>
        </button>
      </div>

      {stats && (
        <div className="grid grid-cols-3 gap-2.5 text-center bg-slate-50 border border-slate-200 rounded-lg p-3">
          <div>
            <p className="text-[11px] text-slate-500">
              {t(lang, 'গ্রাহক ডিভাইস', 'Customers')}
            </p>
            <p className="font-mono text-base font-bold text-slate-900 tabular-nums">
              {stats.customer}
            </p>
          </div>
          <div>
            <p className="text-[11px] text-slate-500">
              {t(lang, 'মার্চেন্ট ডিভাইস', 'Merchants')}
            </p>
            <p className="font-mono text-base font-bold text-slate-900 tabular-nums">
              {stats.seller}
            </p>
          </div>
          <div>
            <p className="text-[11px] text-slate-500">
              {t(lang, 'অ্যাডমিন ডিভাইস', 'Admins')}
            </p>
            <p className="font-mono text-base font-bold text-emerald-800 tabular-nums">
              {stats.admin}
            </p>
          </div>
        </div>
      )}

      <form onSubmit={handleBroadcast} className="space-y-3">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div className="space-y-1">
            <label className="block text-[11px] font-semibold text-slate-700">
              {t(lang, 'কাদের পাঠাবেন?', 'Recipients')}
            </label>
            <select
              value={target}
              onChange={(e) =>
                setTarget(e.target.value as 'customer' | 'seller' | 'all')
              }
              className="w-full min-h-[40px] px-3 text-xs border border-slate-200 rounded-lg bg-white"
            >
              <option value="customer">
                {t(lang, 'শুধু কাস্টমার (Oriyelle.com)', 'Customers Only')}
              </option>
              <option value="seller">
                {t(lang, 'শুধু মার্চেন্ট (Seller)', 'Merchants Only')}
              </option>
              <option value="all">
                {t(lang, 'সবাই (কাস্টমার + মার্চেন্ট)', 'All Users')}
              </option>
            </select>
          </div>

          <div className="space-y-1">
            <label className="block text-[11px] font-semibold text-slate-700">
              {t(lang, 'ক্লিক করলে কোন পেজে যাবে?', 'Target Path')}
            </label>
            <input
              type="text"
              value={url}
              onChange={(e) => setUrl(e.target.value)}
              placeholder="/"
              className="w-full min-h-[40px] px-3 text-xs font-mono border border-slate-200 rounded-lg"
            />
          </div>
        </div>

        <div className="space-y-1">
          <label className="block text-[11px] font-semibold text-slate-700">
            {t(lang, 'নোটিফিকেশন শিরোনাম', 'Notification Title')}
          </label>
          <input
            type="text"
            maxLength={80}
            required
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder={t(
              lang,
              'যেমন: ঈদের নতুন কালেকশন এসেছে!',
              'e.g. New Collection Just Dropped!',
            )}
            className="w-full min-h-[40px] px-3 text-xs border border-slate-200 rounded-lg"
          />
        </div>

        <div className="space-y-1">
          <label className="block text-[11px] font-semibold text-slate-700">
            {t(lang, 'বিস্তারিত বার্তা', 'Message')}
          </label>
          <textarea
            rows={2}
            maxLength={240}
            required
            value={body}
            onChange={(e) => setBody(e.target.value)}
            placeholder={t(
              lang,
              'যেমন: এখনই Oriyelle.com-এ ভিজিট করুন এবং পছন্দের পণ্য অর্ডার করুন।',
              'e.g. Visit Oriyelle.com now to explore our latest arrivals.',
            )}
            className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg resize-none"
          />
        </div>

        {error && (
          <p className="text-xs text-rose-700 bg-rose-50 border border-rose-200 px-3 py-2 rounded-lg">
            {error}
          </p>
        )}
        {notice && (
          <p className="text-xs text-emerald-800 bg-emerald-50 border border-emerald-200 px-3 py-2 rounded-lg flex items-center gap-1.5">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{notice}</span>
          </p>
        )}

        <div className="flex justify-end">
          <button
            type="submit"
            disabled={sending}
            className="min-h-[42px] px-5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold inline-flex items-center gap-2 cursor-pointer disabled:opacity-50"
          >
            {sending ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <Send className="w-4 h-4" />
            )}
            <span>
              {t(lang, 'সব ফোনে আপডেট পাঠান', 'Send Push Broadcast')}
            </span>
          </button>
        </div>
      </form>
    </div>
  );
}
