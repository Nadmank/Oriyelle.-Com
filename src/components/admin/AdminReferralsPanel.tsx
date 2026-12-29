import {useCallback, useEffect, useState} from 'react';
import {
  Ban,
  CheckCircle2,
  Gift,
  Loader2,
  RefreshCw,
} from 'lucide-react';
import {
  adminDisableReferralApi,
  adminFetchReferralsApi,
  adminResolveReferralApi,
  type AdminReferralsOverview,
  type ReferralEntry,
} from '../../services/customerApi';

type StatusFilter = 'ALL' | 'pending' | 'available' | 'redeemed' | 'cancelled';

export function AdminReferralsPanel() {
  const [data, setData] = useState<AdminReferralsOverview | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [filter, setFilter] = useState<StatusFilter>('ALL');
  const [busyId, setBusyId] = useState<string | null>(null);

  const loadAll = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await adminFetchReferralsApi();
      setData(res);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'রেফারেল তথ্য লোড করা যায়নি। আবার অ্যাডমিন পিন দিয়ে আনলক করুন।',
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const handleResolve = async (ref: ReferralEntry) => {
    setBusyId(ref.id);
    setError(null);
    setNotice(null);
    try {
      await adminResolveReferralApi(ref.id, 'Approved by admin review');
      setNotice('রেফারেল অনুমোদন করা হয়েছে এবং ৩০ দিনের ফ্রি ডেলিভারি রিওয়ার্ড চালু হয়েছে।');
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'অনুমোদন করা যায়নি।');
    } finally {
      setBusyId(null);
    }
  };

  const handleDisable = async (ref: ReferralEntry) => {
    setBusyId(ref.id);
    setError(null);
    setNotice(null);
    try {
      await adminDisableReferralApi(ref.id, 'Disabled during fraud review');
      setNotice('রেফারেল রেকর্ডটি বাতিল/সন্দেহজনক হিসেবে বন্ধ করা হয়েছে।');
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'বন্ধ করা যায়নি।');
    } finally {
      setBusyId(null);
    }
  };

  if (loading && !data) {
    return (
      <div className="py-16 flex justify-center">
        <Loader2 className="w-6 h-6 animate-spin text-[#4A2511]" />
      </div>
    );
  }

  const kpis = data?.kpis ?? {
    totalReferrals: 0,
    successfulReferrals: 0,
    pendingReferrals: 0,
    issuedRewards: 0,
    redeemedRewards: 0,
    cancelledReferrals: 0,
  };

  const filteredReferrals = (data?.referrals ?? []).filter((r) => {
    if (filter === 'ALL') return true;
    return r.rewardStatus === filter;
  });

  const statusPill = (status: string) => {
    if (status === 'available' || status === 'qualified' || status === 'delivered') {
      return 'bg-emerald-50 text-emerald-800 border-emerald-200';
    }
    if (status === 'pending' || status === 'pending_delivery') {
      return 'bg-amber-50 text-amber-800 border-amber-200';
    }
    if (status === 'cancelled' || status === 'expired') {
      return 'bg-rose-50 text-rose-700 border-rose-200';
    }
    return 'bg-stone-100 text-stone-700 border-stone-200';
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <Gift className="w-5 h-5 text-[#E05248]" />
          <h2 className="font-display text-xl font-bold text-[#1A1A1A]">
            রেফারেল ও ফ্রি ডেলিভারি রিওয়ার্ড ব্যবস্থাপনা
          </h2>
        </div>
        <button
          type="button"
          onClick={() => void loadAll()}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold border border-[#E5E7EB] bg-white hover:bg-[#F9FAFB] rounded-lg cursor-pointer"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          <span>রিফ্রেশ</span>
        </button>
      </div>

      {error && (
        <div className="bg-red-50 border border-red-200 text-red-800 text-xs px-4 py-3 rounded-lg">
          {error}
        </div>
      )}
      {notice && (
        <div className="bg-emerald-50 border border-emerald-200 text-emerald-900 text-xs px-4 py-3 rounded-lg">
          {notice}
        </div>
      )}

      {/* 6 KPI Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
        {[
          {label: 'মোট রেফারেল', val: kpis.totalReferrals, color: 'text-[#1A1A1A]'},
          {label: 'সফল রেফারেল', val: kpis.successfulReferrals, color: 'text-emerald-700'},
          {label: 'পেন্ডিং রেফারেল', val: kpis.pendingReferrals, color: 'text-amber-700'},
          {label: 'ইস্যুকৃত রিওয়ার্ড', val: kpis.issuedRewards, color: 'text-indigo-700'},
          {label: 'ব্যবহৃত রিওয়ার্ড', val: kpis.redeemedRewards, color: 'text-slate-700'},
          {label: 'বাতিল / ফ্রড', val: kpis.cancelledReferrals, color: 'text-rose-700'},
        ].map((card) => (
          <div
            key={card.label}
            className="bg-white border border-[#E5E7EB] rounded-lg p-3.5 space-y-1"
          >
            <p className="text-[11px] text-[#6B7280] font-medium">{card.label}</p>
            <p className={`font-mono text-2xl font-bold tabular-nums ${card.color}`}>
              {card.val}
            </p>
          </div>
        ))}
      </div>

      {/* Filter Pills */}
      <div className="flex flex-wrap gap-2">
        {(['ALL', 'pending', 'available', 'redeemed', 'cancelled'] as StatusFilter[]).map(
          (f) => (
            <button
              key={f}
              type="button"
              onClick={() => setFilter(f)}
              className={`px-3 py-1.5 text-xs font-semibold border rounded-lg cursor-pointer ${
                filter === f
                  ? 'bg-[#171717] text-white border-[#171717]'
                  : 'bg-white text-[#555555] border-[#E5E7EB]'
              }`}
            >
              {f === 'ALL' ? 'সব' : f}
            </button>
          ),
        )}
      </div>

      {/* Referrals Table */}
      <div className="bg-white border border-[#E5E7EB] rounded-lg overflow-hidden">
        {filteredReferrals.length === 0 ? (
          <p className="py-10 text-center text-xs text-[#6B7280]">
            এই ফিল্টারে কোনো রেফারেল রেকর্ড পাওয়া যায়নি।
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead className="bg-[#F9FAFB] border-b border-[#E5E7EB] text-[#6B7280] uppercase">
                <tr>
                  <th className="py-2.5 px-3">রেফারেল কোড</th>
                  <th className="py-2.5 px-3">বন্ধু (মাস্কড)</th>
                  <th className="py-2.5 px-3">অর্ডার স্ট্যাটাস</th>
                  <th className="py-2.5 px-3">রিওয়ার্ড স্ট্যাটাস</th>
                  <th className="py-2.5 px-3">তারিখ</th>
                  <th className="py-2.5 px-3 text-right">অ্যাকশন</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EEEEEE]">
                {filteredReferrals.map((ref) => (
                  <tr key={ref.id} className={ref.fraudFlag ? 'bg-rose-50/40' : ''}>
                    <td className="py-3 px-3 font-mono font-semibold whitespace-nowrap">
                      {ref.referralCode}
                    </td>
                    <td className="py-3 px-3 whitespace-nowrap">
                      {ref.referredDisplayName}
                    </td>
                    <td className="py-3 px-3 whitespace-nowrap">
                      <span
                        className={`inline-flex px-2 py-0.5 text-[10px] font-semibold uppercase border rounded ${statusPill(ref.orderCompletionStatus)}`}
                      >
                        {ref.orderCompletionStatus}
                      </span>
                    </td>
                    <td className="py-3 px-3 whitespace-nowrap">
                      <span
                        className={`inline-flex px-2 py-0.5 text-[10px] font-semibold uppercase border rounded ${statusPill(ref.rewardStatus)}`}
                      >
                        {ref.rewardStatus}
                      </span>
                    </td>
                    <td className="py-3 px-3 text-[#6B7280] whitespace-nowrap">
                      {new Date(ref.referralDate).toLocaleDateString('en-GB')}
                    </td>
                    <td className="py-3 px-3 text-right whitespace-nowrap space-x-1.5">
                      {ref.rewardStatus !== 'available' &&
                        ref.rewardStatus !== 'redeemed' && (
                          <button
                            type="button"
                            disabled={busyId === ref.id}
                            onClick={() => void handleResolve(ref)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold bg-emerald-600 hover:bg-emerald-700 text-white rounded disabled:opacity-50 cursor-pointer"
                          >
                            <CheckCircle2 className="w-3 h-3" />
                            <span>অনুমোদন</span>
                          </button>
                        )}
                      {ref.rewardStatus !== 'cancelled' && (
                        <button
                          type="button"
                          disabled={busyId === ref.id}
                          onClick={() => void handleDisable(ref)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold bg-rose-600 hover:bg-rose-700 text-white rounded disabled:opacity-50 cursor-pointer"
                        >
                          <Ban className="w-3 h-3" />
                          <span>বাতিল</span>
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Reward Audit Log */}
      {(data?.recentEvents ?? []).length > 0 && (
        <div className="bg-white border border-[#E5E7EB] rounded-lg p-4 space-y-2.5">
          <h3 className="text-xs font-bold uppercase tracking-wider text-[#555555]">
            সাম্প্রতিক রিওয়ার্ড ট্রানজেকশন লগ
          </h3>
          <div className="max-h-60 overflow-y-auto divide-y divide-[#F3F4F6] text-xs">
            {(data?.recentEvents ?? []).slice(0, 25).map((ev) => (
              <div key={ev.id} className="py-2 flex flex-wrap justify-between gap-2">
                <span className="text-[#222222]">
                  <span className="font-mono font-semibold uppercase text-[10px] px-1.5 py-0.5 bg-[#F3F4F6] rounded mr-2">
                    {ev.type}
                  </span>
                  {ev.note}
                </span>
                <span className="text-[#6B7280] font-mono text-[11px]">
                  {new Date(ev.createdAt).toLocaleString('en-GB')}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
