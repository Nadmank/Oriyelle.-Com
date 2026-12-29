import React, {useEffect, useMemo, useState} from 'react';
import {CheckCircle2, MapPin, Plus, ShieldCheck, Trash2} from 'lucide-react';
import {
  DEFAULT_OFFER_SETTINGS,
  type AdminAuditLogRecord,
  type ClothingItem,
  type DeliveryZoneConfig,
  type MarketplaceSettings,
  type OfferMode,
  type OfferSettings,
} from '../../types';
import type {SellerLocationsMap} from '../../config/gazipurLocations';
import {adminSaveDeliverySettingsApi} from '../../services/adminApi';
import {adminUpdateSettingsApi} from '../../services/sellerApi';
import {saveOfferSettingsToFirestore} from '../../services/firestoreService';
import {
  DEFAULT_FALLBACK_DELIVERY_CHARGE,
  resolveDeliveryChargeByAddress,
} from '../../utils/deliveryRuleMatcher';
import {SellerLocationsCard} from '../SellerLocationsCard';
import {t, type AdminLang} from './adminI18n';
import {formatDateTime} from './adminUi';
import {AdminPushBroadcastCard} from './AdminPushBroadcastCard';

interface AdminSettingsPanelProps {
  lang: AdminLang;
  clothing: ClothingItem[];
  settings: MarketplaceSettings | null;
  offerSettings: OfferSettings;
  sellerLocations: SellerLocationsMap;
  auditLogs: AdminAuditLogRecord[];
  onSettingsChanged: () => Promise<void>;
  onOfferSettingsChanged: (next: OfferSettings) => void;
  onSellerLocationsChanged: (next: SellerLocationsMap) => void;
  pushControl?: React.ReactNode;
}

export function AdminSettingsPanel({
  lang,
  clothing,
  settings,
  offerSettings,
  sellerLocations,
  auditLogs,
  onSettingsChanged,
  onOfferSettingsChanged,
  onSellerLocationsChanged,
  pushControl,
}: AdminSettingsPanelProps) {
  const [commissionPct, setCommissionPct] = useState('10');
  const [newCategory, setNewCategory] = useState('');
  const [deliveryZones, setDeliveryZones] = useState<DeliveryZoneConfig[]>([]);
  const [defaultDeliveryCharge, setDefaultDeliveryCharge] = useState(
    String(DEFAULT_FALLBACK_DELIVERY_CHARGE),
  );
  const [freeThreshold, setFreeThreshold] = useState('0');
  const [testAddress, setTestAddress] = useState('');

  const [offerEnabled, setOfferEnabled] = useState(offerSettings.enabled);
  const [offerMinItems, setOfferMinItems] = useState(String(offerSettings.minItems || 2));
  const [offerMode, setOfferMode] = useState<OfferMode>(offerSettings.mode);
  const [offerValue, setOfferValue] = useState(String(offerSettings.value || 0));
  const [offerNoteBn, setOfferNoteBn] = useState(
    offerSettings.noteBn || DEFAULT_OFFER_SETTINGS.noteBn || '',
  );

  const [busy, setBusy] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!settings) return;
    setCommissionPct(String(Math.round(settings.commissionRate * 1000) / 10));
    setDeliveryZones(settings.deliveryZones || []);
    setDefaultDeliveryCharge(
      String(
        typeof settings.defaultDeliveryCharge === 'number'
          ? settings.defaultDeliveryCharge
          : DEFAULT_FALLBACK_DELIVERY_CHARGE,
      ),
    );
    setFreeThreshold(String(settings.freeDeliveryThreshold || 0));
  }, [settings]);

  const testMatch = useMemo(
    () =>
      resolveDeliveryChargeByAddress({
        address: testAddress,
        rules: deliveryZones,
        defaultCharge: Math.max(0, Number(defaultDeliveryCharge) || 0),
      }),
    [testAddress, deliveryZones, defaultDeliveryCharge],
  );

  const handleSaveCommission = async (e: React.FormEvent) => {
    e.preventDefault();
    const num = Number(commissionPct);
    if (!Number.isFinite(num) || num < 10 || num > 15) {
      setError(t(lang, 'কমিশন রেট ১০% থেকে ১৫%-এর মধ্যে হতে হবে।', 'Commission must be between 10% and 15%.'));
      return;
    }
    setBusy('commission');
    setError(null);
    setNotice(null);
    try {
      await adminUpdateSettingsApi({commissionRate: num / 100});
      setNotice(t(lang, 'কমিশন রেট সেভ হয়েছে।', 'Commission rate saved.'));
      await onSettingsChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save commission.');
    } finally {
      setBusy(null);
    }
  };

  const handleAddCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newCategory.trim()) return;
    setBusy('cat');
    setError(null);
    try {
      await adminUpdateSettingsApi({addCategory: newCategory.trim()});
      setNewCategory('');
      setNotice(t(lang, 'নতুন ক্যাটাগরি যুক্ত হয়েছে।', 'Category added.'));
      await onSettingsChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to add category.');
    } finally {
      setBusy(null);
    }
  };

  const handleRemoveCategory = async (cat: string) => {
    setBusy(`rm:${cat}`);
    try {
      await adminUpdateSettingsApi({removeCategory: cat});
      await onSettingsChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not remove category.');
    } finally {
      setBusy(null);
    }
  };

  const handleAddDeliveryRule = () => {
    const id = `rule_${Date.now()}`;
    setDeliveryZones((prev) => [
      ...prev,
      {
        id,
        labelBn: '',
        labelEn: '',
        keywords: '',
        charge: Math.max(0, Number(defaultDeliveryCharge) || DEFAULT_FALLBACK_DELIVERY_CHARGE),
        etaBn: '',
        etaEn: '',
        active: true,
      },
    ]);
  };

  const handleSaveDelivery = async () => {
    const cleanedZones = deliveryZones
      .filter((z) => z.labelBn.trim() || (z.keywords && z.keywords.trim()))
      .map((z, idx) => {
        const label = z.labelBn.trim() || (z.keywords || '').trim() || `এলাকা ${idx + 1}`;
        return {
          ...z,
          labelBn: label,
          labelEn: z.labelEn?.trim() || label,
          keywords: z.keywords?.trim() || '',
          etaBn: z.etaBn?.trim() || '',
          etaEn: z.etaEn?.trim() || z.etaBn?.trim() || '',
          charge: Math.max(0, Math.round(Number(z.charge) || 0)),
        };
      });
    setBusy('delivery');
    setError(null);
    setNotice(null);
    try {
      const updated = await adminSaveDeliverySettingsApi({
        deliveryZones: cleanedZones,
        defaultDeliveryCharge: Math.max(
          0,
          Math.round(Number(defaultDeliveryCharge) || 0),
        ),
        freeDeliveryThreshold: Math.max(0, Number(freeThreshold) || 0),
      });
      setDeliveryZones(updated.deliveryZones || cleanedZones);
      setNotice(
        t(
          lang,
          'এলাকা, রাস্তা ও গলির ডেলিভারি চার্জ সেভ হয়েছে।',
          'Area, road & lane delivery rates saved.',
        ),
      );
      await onSettingsChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save delivery settings.');
    } finally {
      setBusy(null);
    }
  };

  const handleSaveOffer = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy('offer');
    setError(null);
    setNotice(null);
    try {
      const saved = await saveOfferSettingsToFirestore({
        enabled: offerEnabled,
        minItems: Math.max(1, Math.round(Number(offerMinItems) || 2)),
        mode: offerMode,
        value: offerMode === 'fixed' || offerMode === 'percent' ? Math.max(0, Number(offerValue) || 0) : 0,
        noteBn: offerNoteBn,
      });
      onOfferSettingsChanged(saved);
      setNotice(t(lang, 'অফার সেটিংস সেভ হয়েছে।', 'Offer settings saved.'));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save offer.');
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="space-y-5">
      {error && (
        <div className="bg-rose-50 border border-rose-200 text-rose-800 text-xs px-4 py-2.5 rounded-lg">
          {error}
        </div>
      )}
      {notice && (
        <div className="bg-emerald-50 border border-emerald-200 text-emerald-900 text-xs px-4 py-2.5 rounded-lg flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{notice}</span>
        </div>
      )}

      {pushControl}
      <AdminPushBroadcastCard lang={lang} />

      {/* Commission & Categories */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <form
          onSubmit={handleSaveCommission}
          className="bg-white border border-slate-200 rounded-lg p-4 space-y-3"
        >
          <h3 className="text-xs font-bold uppercase tracking-wide text-slate-700">
            {t(lang, 'প্ল্যাটফর্ম কমিশন (১০%–১৫%)', 'Platform Commission (10%–15%)')}
          </h3>
          <div className="flex items-center gap-2">
            <input
              type="number"
              step="0.5"
              min={10}
              max={15}
              value={commissionPct}
              onChange={(e) => setCommissionPct(e.target.value)}
              className="w-28 px-3 py-2 text-xs font-mono tabular-nums border border-slate-200 rounded-lg"
            />
            <span className="text-xs text-slate-600">%</span>
            <button
              type="submit"
              disabled={busy === 'commission'}
              className="ml-auto px-3.5 py-2 text-xs font-semibold bg-emerald-800 text-white rounded-lg hover:bg-emerald-900 cursor-pointer disabled:opacity-50"
            >
              {t(lang, 'সেভ করুন', 'Save Rate')}
            </button>
          </div>
          <p className="text-[11px] text-slate-500">
            {t(lang, 'নতুন অর্ডারের ক্ষেত্রে এই কমিশন হার স্ন্যাপশট হিসেবে সংরক্ষিত হবে।', 'Applied as a snapshot on all new orders.')}
          </p>
        </form>

        <div className="bg-white border border-slate-200 rounded-lg p-4 space-y-3">
          <h3 className="text-xs font-bold uppercase tracking-wide text-slate-700">
            {t(lang, 'কাস্টম ক্যাটাগরি', 'Custom Categories')}
          </h3>
          <form onSubmit={handleAddCategory} className="flex gap-2">
            <input
              type="text"
              value={newCategory}
              onChange={(e) => setNewCategory(e.target.value)}
              placeholder={t(lang, 'নতুন ক্যাটাগরির নাম...', 'New category name...')}
              className="flex-1 px-3 py-2 text-xs border border-slate-200 rounded-lg"
            />
            <button
              type="submit"
              disabled={busy === 'cat'}
              className="inline-flex items-center gap-1 px-3 py-2 text-xs font-semibold bg-slate-900 text-white rounded-lg cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>{t(lang, 'যোগ', 'Add')}</span>
            </button>
          </form>
          <div className="flex flex-wrap gap-1.5">
            {(settings?.customCategories || []).map((cat) => (
              <span
                key={cat}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 text-[11px] bg-slate-100 text-slate-800 border border-slate-200 rounded"
              >
                {cat}
                <button
                  type="button"
                  onClick={() => void handleRemoveCategory(cat)}
                  className="text-slate-400 hover:text-rose-700 cursor-pointer"
                >
                  <Trash2 className="w-3 h-3" />
                </button>
              </span>
            ))}
          </div>
        </div>
      </div>

      {/* Configurable Free-Text Area / Road / Lane Delivery Rules */}
      <div className="bg-white border border-slate-200 rounded-lg p-4 space-y-4">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-xs font-bold uppercase tracking-wide text-slate-800 inline-flex items-center gap-1.5">
              <MapPin className="w-3.5 h-3.5 text-emerald-800" />
              {t(
                lang,
                'এলাকা, রাস্তা ও গলি অনুযায়ী ডেলিভারি চার্জ',
                'Delivery Charges by Area, Road & Lane',
              )}
            </h3>
            <span className="text-[11px] font-mono text-slate-500">
              {deliveryZones.length} {t(lang, 'টি নিয়ম', 'rules')}
            </span>
          </div>
          <p className="text-[11px] text-slate-500 leading-relaxed">
            {t(
              lang,
              'কোনো ড্রপডাউন ছাড়াই ইচ্ছামতো এলাকা, রাস্তার নাম বা গলির নাম লিখে চার্জ নির্ধারণ করুন। ক্রেতা চেকআউটে ঠিকানা লিখলে সবচেয়ে নির্দিষ্ট (বড়) মিল অনুযায়ী চার্জ নিজে থেকেই বসে যাবে।',
              'Type any area, road, or lane name and set its charge (no dropdowns). At checkout, the most specific matching phrase in the customer address wins automatically.',
            )}
          </p>
        </div>

        {/* Default fallback charge & Free delivery threshold */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 bg-slate-50 border border-slate-200 rounded-lg p-3">
          <label className="space-y-1 block">
            <span className="block text-[11px] font-semibold text-slate-700">
              {t(
                lang,
                'সাধারণ / ডিফল্ট চার্জ (৳) — কোনো নিয়ম না মিললে',
                'Default Charge (৳) — when no rule matches',
              )}
            </span>
            <input
              type="number"
              min={0}
              value={defaultDeliveryCharge}
              onChange={(e) => setDefaultDeliveryCharge(e.target.value)}
              className="w-full px-3 py-2 text-xs font-mono tabular-nums bg-white border border-slate-200 rounded-lg"
            />
          </label>
          <label className="space-y-1 block">
            <span className="block text-[11px] font-semibold text-slate-700">
              {t(
                lang,
                'ফ্রি ডেলিভারি সীমা (৳) — ০ দিলে বন্ধ',
                'Free Delivery Threshold (৳) — 0 to disable',
              )}
            </span>
            <input
              type="number"
              min={0}
              value={freeThreshold}
              onChange={(e) => setFreeThreshold(e.target.value)}
              className="w-full px-3 py-2 text-xs font-mono tabular-nums bg-white border border-slate-200 rounded-lg"
            />
          </label>
        </div>

        {/* Free-text Rules List */}
        <div className="space-y-2.5">
          {deliveryZones.length === 0 ? (
            <p className="text-center text-xs text-slate-500 border border-dashed border-slate-200 rounded-lg py-6">
              {t(
                lang,
                'এখনো কোনো নির্দিষ্ট এলাকা/রাস্তা/গলি যোগ করা হয়নি। সব ঠিকানায় ডিফল্ট চার্জ প্রযোজ্য হবে।',
                'No specific rules yet. Default delivery charge applies to all addresses.',
              )}
            </p>
          ) : (
            deliveryZones.map((zone, idx) => (
              <div
                key={zone.id}
                className="border border-slate-200 rounded-lg p-3 space-y-2.5 bg-white"
              >
                <div className="grid grid-cols-1 md:grid-cols-12 gap-2 items-center text-xs">
                  <div className="md:col-span-5">
                    <label className="block text-[10px] font-semibold text-slate-500 mb-1">
                      {t(
                        lang,
                        'এলাকা / রাস্তা / গলির নাম',
                        'Area / Road / Lane',
                      )}
                    </label>
                    <input
                      type="text"
                      value={zone.labelBn}
                      onChange={(e) => {
                        const next = [...deliveryZones];
                        next[idx] = {...zone, labelBn: e.target.value};
                        setDeliveryZones(next);
                      }}
                      placeholder={t(
                        lang,
                        'যেমন: চৌরাস্তা রোড ৪, গলি ২',
                        'e.g. Chowrasta Road 4, Lane 2',
                      )}
                      className="w-full px-2.5 py-2 border border-slate-200 rounded-lg"
                    />
                  </div>
                  <div className="md:col-span-2">
                    <label className="block text-[10px] font-semibold text-slate-500 mb-1">
                      {t(lang, 'চার্জ (৳)', 'Charge (৳)')}
                    </label>
                    <input
                      type="number"
                      min={0}
                      value={zone.charge}
                      onChange={(e) => {
                        const next = [...deliveryZones];
                        next[idx] = {...zone, charge: Math.max(0, Number(e.target.value) || 0)};
                        setDeliveryZones(next);
                      }}
                      className="w-full px-2.5 py-2 font-mono tabular-nums border border-slate-200 rounded-lg"
                    />
                  </div>
                  <div className="md:col-span-3">
                    <label className="block text-[10px] font-semibold text-slate-500 mb-1">
                      {t(lang, 'সময় (ঐচ্ছিক)', 'ETA (Optional)')}
                    </label>
                    <input
                      type="text"
                      value={zone.etaBn}
                      onChange={(e) => {
                        const next = [...deliveryZones];
                        next[idx] = {...zone, etaBn: e.target.value};
                        setDeliveryZones(next);
                      }}
                      placeholder={t(lang, 'যেমন: একই দিনে / ২৪ ঘন্টা', 'e.g. Same day / 24h')}
                      className="w-full px-2.5 py-2 border border-slate-200 rounded-lg"
                    />
                  </div>
                  <div className="md:col-span-2 flex items-center justify-between md:justify-end gap-3 pt-1 md:pt-4">
                    <label className="inline-flex items-center gap-1.5 text-[11px] font-medium cursor-pointer">
                      <input
                        type="checkbox"
                        checked={zone.active}
                        onChange={(e) => {
                          const next = [...deliveryZones];
                          next[idx] = {...zone, active: e.target.checked};
                          setDeliveryZones(next);
                        }}
                      />
                      <span>{t(lang, 'চালু', 'Active')}</span>
                    </label>
                    <button
                      type="button"
                      onClick={() =>
                        setDeliveryZones((prev) => prev.filter((_, i) => i !== idx))
                      }
                      aria-label={t(lang, 'মুছুন', 'Delete')}
                      className="p-1.5 text-slate-400 hover:text-rose-700 hover:bg-rose-50 rounded-lg cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
                <div>
                  <label className="block text-[10px] font-medium text-slate-500 mb-1">
                    {t(
                      lang,
                      'ম্যাচ করার শব্দ / অন্য বানান (কমা দিয়ে, ঐচ্ছিক)',
                      'Extra match keywords / spellings (comma-separated, optional)',
                    )}
                  </label>
                  <input
                    type="text"
                    value={zone.keywords || ''}
                    onChange={(e) => {
                      const next = [...deliveryZones];
                      next[idx] = {...zone, keywords: e.target.value};
                      setDeliveryZones(next);
                    }}
                    placeholder={t(
                      lang,
                      'যেমন: কলমেশ্বর গলি, কলমেশ্বর, road 4, lane 2, chowrasta',
                      'e.g. kolmeshwar, road 4, lane 2, chowrasta',
                    )}
                    className="w-full px-2.5 py-1.5 text-[11px] bg-slate-50 border border-slate-200 rounded-lg"
                  />
                </div>
              </div>
            ))
          )}
        </div>

        {/* Live Address Matcher Preview */}
        <div className="bg-emerald-50/60 border border-emerald-200 rounded-lg p-3 space-y-2">
          <label className="block text-[11px] font-semibold text-emerald-950">
            {t(
              lang,
              'টেস্ট করে দেখুন: যেকোনো ঠিকানা লিখুন',
              'Test matcher: type a sample address',
            )}
          </label>
          <input
            type="text"
            value={testAddress}
            onChange={(e) => setTestAddress(e.target.value)}
            placeholder={t(
              lang,
              'যেমন: গাজীপুর চৌরাস্তা রোড ৪ গলি ২ বাসা ১২',
              'e.g. Gazipur Chowrasta Road 4 Lane 2 House 12',
            )}
            className="w-full px-3 py-2 text-xs bg-white border border-emerald-200 rounded-lg"
          />
          {testAddress.trim() && (
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs pt-0.5">
              <span className="text-emerald-900">
                {testMatch.isFallback
                  ? t(
                      lang,
                      'কোনো নির্দিষ্ট নিয়ম মেলেনি → সাধারণ ডিফল্ট চার্জ প্রযোজ্য',
                      'No specific rule matched → default charge applies',
                    )
                  : `${t(lang, 'মিলেছে:', 'Matched:')} ${testMatch.labelBn}${
                      testMatch.matchedKeyword ? ` ("${testMatch.matchedKeyword}")` : ''
                    }`}
              </span>
              <span className="font-mono font-bold text-emerald-900">
                ৳{testMatch.charge}
              </span>
            </div>
          )}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
          <button
            type="button"
            onClick={handleAddDeliveryRule}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold bg-slate-100 text-slate-900 border border-slate-200 rounded-lg hover:bg-slate-200 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>
              {t(
                lang,
                'নতুন এলাকা / রাস্তা / গলি যোগ করুন',
                'Add Area / Road / Lane',
              )}
            </span>
          </button>
          <button
            type="button"
            disabled={busy === 'delivery'}
            onClick={() => void handleSaveDelivery()}
            className="px-4 py-2 text-xs font-semibold bg-emerald-800 text-white rounded-lg hover:bg-emerald-900 cursor-pointer disabled:opacity-50"
          >
            {t(lang, 'ডেলিভারি সেটিংস সেভ', 'Save Delivery Rates')}
          </button>
        </div>
      </div>

      {/* Winter Offer Settings */}
      <form
        onSubmit={handleSaveOffer}
        className="bg-white border border-slate-200 rounded-lg p-4 space-y-3"
      >
        <div className="flex items-center justify-between">
          <h3 className="text-xs font-bold uppercase tracking-wide text-slate-700">
            {t(lang, 'মৌসুমি অফার সেটিংস', 'Seasonal Offer Settings')}
          </h3>
          <label className="inline-flex items-center gap-2 text-xs font-semibold cursor-pointer">
            <input
              type="checkbox"
              checked={offerEnabled}
              onChange={(e) => setOfferEnabled(e.target.checked)}
            />
            <span>{offerEnabled ? t(lang, 'চালু', 'Enabled') : t(lang, 'বন্ধ', 'Disabled')}</span>
          </label>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5 text-xs">
          <input
            type="number"
            min={1}
            value={offerMinItems}
            onChange={(e) => setOfferMinItems(e.target.value)}
            placeholder={t(lang, 'ন্যূনতম পণ্য সংখ্যা', 'Min items')}
            className="px-3 py-2 font-mono border border-slate-200 rounded-lg"
          />
          <select
            value={offerMode}
            onChange={(e) => setOfferMode(e.target.value as OfferMode)}
            className="px-3 py-2 border border-slate-200 rounded-lg bg-white"
          >
            <option value="manual">{t(lang, 'ফ্রি ডেলিভারি', 'Free Delivery')}</option>
            <option value="fixed">{t(lang, 'নির্দিষ্ট ছাড় (৳)', 'Fixed Discount (৳)')}</option>
            <option value="percent">{t(lang, 'শতাংশ ছাড় (%)', 'Percent Discount (%)')}</option>
          </select>
          <input
            type="number"
            min={0}
            value={offerValue}
            onChange={(e) => setOfferValue(e.target.value)}
            disabled={offerMode === 'manual'}
            placeholder={t(lang, 'ছাড়ের মান', 'Discount value')}
            className="px-3 py-2 font-mono border border-slate-200 rounded-lg disabled:bg-slate-50"
          />
        </div>
        <input
          type="text"
          value={offerNoteBn}
          onChange={(e) => setOfferNoteBn(e.target.value)}
          className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg"
        />
        <div className="flex justify-end">
          <button
            type="submit"
            disabled={busy === 'offer'}
            className="px-4 py-2 text-xs font-semibold bg-slate-900 text-white rounded-lg cursor-pointer disabled:opacity-50"
          >
            {t(lang, 'অফার সেভ করুন', 'Save Offer')}
          </button>
        </div>
      </form>

      {/* Existing Seller Pickup Locations Tool */}
      <SellerLocationsCard
        clothing={clothing}
        sellerLocations={sellerLocations}
        onSellerLocationsChanged={onSellerLocationsChanged}
      />

      {/* Admin Audit Log */}
      <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        <div className="px-4 py-3 border-b border-slate-200 flex items-center gap-2">
          <ShieldCheck className="w-4 h-4 text-emerald-800" />
          <h3 className="text-xs font-bold uppercase tracking-wide text-slate-700">
            {t(lang, 'অ্যাডমিন অ্যাক্টিভিটি অডিট লগ', 'Admin Audit Log')} ({auditLogs.length})
          </h3>
        </div>
        {auditLogs.length === 0 ? (
          <p className="p-6 text-center text-xs text-slate-500">
            {t(lang, 'এখনো কোনো অ্যাকশন রেকর্ড হয়নি।', 'No admin actions logged yet.')}
          </p>
        ) : (
          <div className="divide-y divide-slate-100 max-h-80 overflow-y-auto">
            {auditLogs.slice(0, 40).map((log) => (
              <div
                key={log.id}
                className="px-4 py-2.5 flex items-center justify-between gap-3 text-xs"
              >
                <div className="min-w-0">
                  <span className="font-mono text-[11px] font-semibold text-emerald-800 mr-2">
                    {log.action}
                  </span>
                  <span className="text-slate-700">{log.summary}</span>
                </div>
                <span className="text-[11px] font-mono tabular-nums text-slate-400 whitespace-nowrap shrink-0">
                  {formatDateTime(log.createdAt)}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
