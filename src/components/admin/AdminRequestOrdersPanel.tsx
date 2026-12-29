import React, {useMemo, useState} from 'react';
import {
  Camera,
  Check,
  ExternalLink,
  Loader2,
  MapPin,
  Phone,
  Search,
  X,
} from 'lucide-react';
import {
  CUSTOM_ORDER_REQUEST_STATUSES,
  type CustomOrderRequest,
  type CustomOrderRequestStatus,
} from '../../types';
import {adminUpdateOrderRequestApi} from '../../services/adminApi';
import {formatBdt} from '../../utils/imageUtils';
import {t, type AdminLang} from './adminI18n';
import {
  EmptyState,
  SkeletonRows,
  StatusBadge,
  formatDateTime,
  type BadgeTone,
} from './adminUi';

interface AdminRequestOrdersPanelProps {
  lang: AdminLang;
  requests: CustomOrderRequest[];
  loading: boolean;
  onChanged: () => Promise<void>;
}

const REQUEST_STATUS_TONE: Record<CustomOrderRequestStatus, BadgeTone> = {
  'Pending Review': 'amber',
  'Price Quoted': 'slate',
  Confirmed: 'emerald',
  Sourcing: 'amber',
  Delivered: 'emerald',
  Cancelled: 'crimson',
};

export function AdminRequestOrdersPanel({
  lang,
  requests,
  loading,
  onChanged,
}: AdminRequestOrdersPanelProps) {
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [search, setSearch] = useState('');
  const [zoomImageUrl, setZoomImageUrl] = useState<string | null>(null);
  const [editingQuotes, setEditingQuotes] = useState<Record<string, string>>({});
  const [editingNotes, setEditingNotes] = useState<Record<string, string>>({});
  const [savingId, setSavingId] = useState<string | null>(null);
  const [savedNoticeId, setSavedNoticeId] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return requests.filter((req) => {
      if (statusFilter !== 'all' && req.status !== statusFilter) {
        return false;
      }
      if (!q) return true;
      return (
        req.requestNumber.toLowerCase().includes(q) ||
        req.customerName.toLowerCase().includes(q) ||
        req.phoneNumber.toLowerCase().includes(q) ||
        req.fullAddress.toLowerCase().includes(q) ||
        (req.note || '').toLowerCase().includes(q)
      );
    });
  }, [requests, statusFilter, search]);

  const handleSavePatch = async (
    reqItem: CustomOrderRequest,
    nextStatus?: CustomOrderRequestStatus,
  ) => {
    setSavingId(reqItem.id);
    setErrorMsg(null);
    setSavedNoticeId(null);
    try {
      const quoteStr =
        editingQuotes[reqItem.id] !== undefined
          ? editingQuotes[reqItem.id].trim()
          : reqItem.quotedPrice !== null && reqItem.quotedPrice !== undefined
            ? String(reqItem.quotedPrice)
            : '';
      const adminNoteVal =
        editingNotes[reqItem.id] !== undefined
          ? editingNotes[reqItem.id]
          : reqItem.adminNote || '';

      await adminUpdateOrderRequestApi(reqItem.id, {
        status: nextStatus || reqItem.status,
        quotedPrice: quoteStr === '' ? null : Number(quoteStr),
        adminNote: adminNoteVal,
      });
      await onChanged();
      setSavedNoticeId(reqItem.id);
      window.setTimeout(() => {
        setSavedNoticeId((prev) => (prev === reqItem.id ? null : prev));
      }, 2200);
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : t(
              lang,
              'রিকোয়েস্ট আপডেট করা যায়নি।',
              'Could not update request.',
            ),
      );
    } finally {
      setSavingId(null);
    }
  };

  if (loading && requests.length === 0) {
    return <SkeletonRows rows={5} />;
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-white border border-slate-200 rounded-lg p-3.5">
        <div className="relative flex-1 max-w-sm">
          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={t(
              lang,
              'রিকোয়েস্ট নং, নাম, ফোন বা ঠিকানা দিয়ে খুঁজুন...',
              'Search by ID, name, phone, or address...',
            )}
            className="w-full pl-8 pr-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-md focus:bg-white focus:border-slate-400 focus:outline-none"
          />
        </div>

        <div className="flex items-center gap-2 overflow-x-auto no-scrollbar">
          <button
            type="button"
            onClick={() => setStatusFilter('all')}
            className={`px-3 py-1.5 text-[11px] font-semibold rounded-md border whitespace-nowrap cursor-pointer ${
              statusFilter === 'all'
                ? 'bg-slate-900 text-white border-slate-900'
                : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
            }`}
          >
            {t(lang, `সব (${requests.length})`, `All (${requests.length})`)}
          </button>
          {CUSTOM_ORDER_REQUEST_STATUSES.map((st) => (
            <button
              key={st}
              type="button"
              onClick={() => setStatusFilter(st)}
              className={`px-3 py-1.5 text-[11px] font-semibold rounded-md border whitespace-nowrap cursor-pointer ${
                statusFilter === st
                  ? 'bg-slate-900 text-white border-slate-900'
                  : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
              }`}
            >
              {st}
            </button>
          ))}
        </div>
      </div>

      {errorMsg && (
        <div className="bg-rose-50 border border-rose-200 text-rose-800 text-xs px-4 py-2.5 rounded-lg">
          {errorMsg}
        </div>
      )}

      {filtered.length === 0 ? (
        <EmptyState
          title={t(
            lang,
            'কোনো ছবিসহ অর্ডার রিকোয়েস্ট পাওয়া যায়নি',
            'No photo order requests found',
          )}
          description={t(
            lang,
            'গ্রাহকরা হোমপেজের Request for an order থেকে ছবি পাঠালে তা এখানে দেখাবে।',
            'Requests submitted by shoppers from the homepage Request for an order flow will appear here.',
          )}
        />
      ) : (
        <div className="grid grid-cols-1 gap-3.5">
          {filtered.map((item) => {
            const quoteVal =
              editingQuotes[item.id] !== undefined
                ? editingQuotes[item.id]
                : item.quotedPrice !== null && item.quotedPrice !== undefined
                  ? String(item.quotedPrice)
                  : '';
            const noteVal =
              editingNotes[item.id] !== undefined
                ? editingNotes[item.id]
                : item.adminNote || '';
            const isSaving = savingId === item.id;

            return (
              <div
                key={item.id}
                className="bg-white border border-slate-200 rounded-lg p-4 sm:p-5 grid grid-cols-1 md:grid-cols-[140px_1fr] gap-4 items-start"
              >
                {/* Uploaded Customer Photo */}
                <div className="space-y-2">
                  <button
                    type="button"
                    onClick={() => setZoomImageUrl(item.imageUrl)}
                    className="group relative w-full md:w-[140px] aspect-square bg-slate-50 border border-slate-200 rounded-md overflow-hidden cursor-pointer block"
                    title={t(lang, 'বড় করে দেখুন', 'Click to enlarge')}
                  >
                    {item.imageUrl ? (
                      <img
                        src={item.imageUrl}
                        alt={item.customerName}
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover group-hover:scale-105 transition-transform"
                      />
                    ) : (
                      <div className="w-full h-full flex items-center justify-center text-slate-400">
                        <Camera className="w-6 h-6" />
                      </div>
                    )}
                    <span className="absolute bottom-1.5 right-1.5 px-1.5 py-0.5 bg-slate-900/75 text-white text-[10px] font-semibold rounded inline-flex items-center gap-1">
                      <ExternalLink className="w-2.5 h-2.5" />
                      <span>{t(lang, 'জুম', 'Zoom')}</span>
                    </span>
                  </button>
                </div>

                {/* Request Info & Admin Actions */}
                <div className="space-y-3 min-w-0">
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-2.5">
                    <div className="flex items-center gap-2.5 flex-wrap">
                      <span className="font-mono text-xs font-bold text-slate-900 tabular-nums">
                        {item.requestNumber}
                      </span>
                      <StatusBadge tone={REQUEST_STATUS_TONE[item.status]}>
                        {item.status}
                      </StatusBadge>
                      <span className="text-[11px] text-slate-500">
                        {formatDateTime(item.createdAt)}
                      </span>
                    </div>

                    <select
                      aria-label="Request status"
                      disabled={isSaving}
                      value={item.status}
                      onChange={(e) =>
                        void handleSavePatch(
                          item,
                          e.target.value as CustomOrderRequestStatus,
                        )
                      }
                      className="text-xs font-semibold bg-slate-50 border border-slate-200 rounded-md px-2.5 py-1.5 cursor-pointer"
                    >
                      {CUSTOM_ORDER_REQUEST_STATUSES.map((st) => (
                        <option key={st} value={st}>
                          {st}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                    <div className="space-y-1">
                      <p className="font-bold text-slate-900 text-sm">
                        {item.customerName}
                      </p>
                      <a
                        href={`tel:${item.phoneNumber}`}
                        className="inline-flex items-center gap-1.5 font-mono font-semibold text-emerald-800 hover:underline tabular-nums"
                      >
                        <Phone className="w-3.5 h-3.5" />
                        <span>{item.phoneNumber}</span>
                      </a>
                      <p className="text-slate-600 flex items-start gap-1.5 pt-0.5">
                        <MapPin className="w-3.5 h-3.5 text-slate-400 shrink-0 mt-0.5" />
                        <span>{item.fullAddress}</span>
                      </p>
                      <p className="text-[11px] text-slate-500">
                        {t(lang, 'সম্ভাব্য ডেলিভারি: ', 'Est. Delivery: ')}
                        <span className="font-mono font-semibold text-slate-800 tabular-nums">
                          {formatBdt(item.estimatedDeliveryCharge)}
                        </span>
                        {item.deliveryArea ? ` (${item.deliveryArea})` : ''}
                      </p>
                    </div>

                    <div className="space-y-2">
                      {item.note && (
                        <div className="bg-slate-50 border border-slate-200 rounded-md p-2.5">
                          <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-500 mb-0.5">
                            {t(lang, 'গ্রাহকের নোট', 'Customer Note')}
                          </p>
                          <p className="text-xs text-slate-800 leading-relaxed">
                            {item.note}
                          </p>
                        </div>
                      )}

                      <div className="grid grid-cols-1 sm:grid-cols-[120px_1fr_auto] gap-2 items-end">
                        <div>
                          <label className="block text-[10px] font-semibold text-slate-500 mb-1">
                            {t(lang, 'নির্ধারিত দাম (৳)', 'Quoted Price (৳)')}
                          </label>
                          <input
                            type="number"
                            min={0}
                            value={quoteVal}
                            onChange={(e) =>
                              setEditingQuotes((prev) => ({
                                ...prev,
                                [item.id]: e.target.value,
                              }))
                            }
                            placeholder="0"
                            className="w-full px-2.5 py-1.5 text-xs font-mono tabular-nums border border-slate-200 rounded-md focus:border-slate-500 focus:outline-none"
                          />
                        </div>
                        <div>
                          <label className="block text-[10px] font-semibold text-slate-500 mb-1">
                            {t(lang, 'অ্যাডমিন নোট', 'Admin Note')}
                          </label>
                          <input
                            type="text"
                            maxLength={400}
                            value={noteVal}
                            onChange={(e) =>
                              setEditingNotes((prev) => ({
                                ...prev,
                                [item.id]: e.target.value,
                              }))
                            }
                            placeholder={t(
                              lang,
                              'কল করে জানানো হয়েছে...',
                              'Called customer with quote...',
                            )}
                            className="w-full px-2.5 py-1.5 text-xs border border-slate-200 rounded-md focus:border-slate-500 focus:outline-none"
                          />
                        </div>
                        <button
                          type="button"
                          disabled={isSaving}
                          onClick={() => void handleSavePatch(item)}
                          className="inline-flex items-center justify-center gap-1.5 px-3 py-1.5 min-h-[32px] text-xs font-semibold bg-slate-900 hover:bg-slate-800 text-white rounded-md cursor-pointer disabled:opacity-50 whitespace-nowrap"
                        >
                          {isSaving ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          ) : savedNoticeId === item.id ? (
                            <Check className="w-3.5 h-3.5 text-emerald-400" />
                          ) : null}
                          <span>
                            {savedNoticeId === item.id
                              ? t(lang, 'সেভ হয়েছে', 'Saved')
                              : t(lang, 'সেভ করুন', 'Save')}
                          </span>
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Zoom Image Lightbox */}
      {zoomImageUrl && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/80 flex items-center justify-center p-4"
          onClick={() => setZoomImageUrl(null)}
        >
          <div
            className="relative max-w-2xl w-full bg-white rounded-lg p-3"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              onClick={() => setZoomImageUrl(null)}
              aria-label="Close"
              className="absolute top-3 right-3 w-8 h-8 rounded-full bg-slate-900 text-white flex items-center justify-center cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
            <img
              src={zoomImageUrl}
              alt="Requested item zoom"
              referrerPolicy="no-referrer"
              className="w-full max-h-[80vh] object-contain rounded"
            />
          </div>
        </div>
      )}
    </div>
  );
}
