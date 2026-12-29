import React, {useEffect, useMemo, useState} from 'react';
import {
  Check,
  Loader2,
  LocateFixed,
  MapPin,
  Plus,
  X,
} from 'lucide-react';
import {
  DEFAULT_DISTRICT_ID,
  DEFAULT_THANA_ID,
  DEFAULT_UNION_ID,
  DELIVERY_DISTRICTS,
  resolveGazipurLocation,
  type SellerLocationsMap,
  type SellerShopLocation,
} from '../config/gazipurLocations';
import {saveSellerLocationsToFirestore} from '../services/firestoreService';
import type {ClothingItem} from '../types';

interface SellerLocationsCardProps {
  clothing: ClothingItem[];
  sellerLocations: SellerLocationsMap;
  onSellerLocationsChanged: (next: SellerLocationsMap) => void;
}

const DEFAULT_SHOP_LOCATION: SellerShopLocation = {
  districtId: DEFAULT_DISTRICT_ID,
  thanaId: DEFAULT_THANA_ID,
  unionId: DEFAULT_UNION_ID,
};

export function SellerLocationsCard({
  clothing,
  sellerLocations,
  onSellerLocationsChanged,
}: SellerLocationsCardProps) {
  const [draft, setDraft] = useState<SellerLocationsMap>(sellerLocations);
  const [newShopName, setNewShopName] = useState('');
  const [locatingShop, setLocatingShop] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    setDraft(sellerLocations);
  }, [sellerLocations]);

  const sellerNames = useMemo(() => {
    const names = new Set<string>();
    for (const item of clothing) {
      if (item.sellerName?.trim()) names.add(item.sellerName.trim());
    }
    for (const name of Object.keys(draft)) {
      if (name.trim()) names.add(name.trim());
    }
    return Array.from(names).sort((a, b) => a.localeCompare(b));
  }, [clothing, draft]);

  const updateShopLocation = (shopName: string, next: SellerShopLocation) => {
    setDraft((prev) => ({
      ...prev,
      [shopName]: next,
    }));
    setStatusMsg(null);
    setErrorMsg(null);
  };

  const handleAddShop = () => {
    const trimmed = newShopName.trim();
    if (!trimmed) return;
    if (!draft[trimmed]) {
      setDraft((prev) => ({
        ...prev,
        [trimmed]: {...DEFAULT_SHOP_LOCATION},
      }));
    }
    setNewShopName('');
    setStatusMsg(null);
  };

  const handleCaptureShopGps = (shopName: string) => {
    setErrorMsg(null);
    setStatusMsg(null);
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      setErrorMsg('এই ব্রাউজারে GPS লোকেশন সাপোর্ট নেই।');
      return;
    }
    setLocatingShop(shopName);
    navigator.geolocation.getCurrentPosition(
      (position) => {
        const current = draft[shopName] ?? DEFAULT_SHOP_LOCATION;
        updateShopLocation(shopName, {
          ...current,
          gpsCoords: {
            lat: position.coords.latitude,
            lng: position.coords.longitude,
          },
        });
        setLocatingShop(null);
      },
      () => {
        setErrorMsg(`"${shopName}" শপের GPS লোকেশন পাওয়া যায়নি। এলাকা ড্রপডাউন ব্যবহার করুন।`);
        setLocatingShop(null);
      },
      {enableHighAccuracy: true, timeout: 10000, maximumAge: 30000},
    );
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setStatusMsg(null);
    setErrorMsg(null);
    try {
      const saved = await saveSellerLocationsToFirestore(draft);
      onSellerLocationsChanged(saved);
      setStatusMsg('সকল মার্চেন্ট শপের লোকেশন সফলভাবে সেভ হয়েছে।');
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'মার্চেন্ট লোকেশন সেভ করা যায়নি। আবার চেষ্টা করুন।',
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <form
      onSubmit={handleSave}
      className="bg-white border border-zinc-200 rounded-2xl p-4 sm:p-6 space-y-4"
    >
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="space-y-1">
          <div className="flex items-center gap-2 text-sm font-semibold text-[#18181B]">
            <MapPin className="w-4 h-4 text-[#065F46] shrink-0" />
            <span>মার্চেন্ট শপ লোকেশন (শপ → ক্রেতা দূরত্বভিত্তিক চার্জ)</span>
          </div>
          <p className="text-xs text-[#52525B]">
            প্রতিটি মার্চেন্ট শপের এলাকা একবার সেট করুন। একই এলাকায় অর্ডার হলে ৳৪০,
            আর দূরের এলাকায় ১০ টাকা ধাপে (৳৪০–৳১০০) ডেলিভারি চার্জ অটো নির্ধারিত হবে।
          </p>
        </div>

        <div className="flex items-center gap-2 w-full sm:w-auto sm:shrink-0">
          <input
            type="text"
            value={newShopName}
            onChange={(e) => setNewShopName(e.target.value)}
            placeholder="নতুন শপের নাম"
            className="flex-1 min-w-0 sm:w-44 min-h-[40px] px-3 py-1.5 text-base sm:text-xs bg-white border border-zinc-200 rounded-lg focus:border-[#065F46] focus:outline-none"
          />
          <button
            type="button"
            onClick={handleAddShop}
            className="min-h-[40px] inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium text-[#065F46] bg-emerald-50 border border-emerald-200 hover:bg-emerald-100 rounded-lg whitespace-nowrap shrink-0"
          >
            <Plus className="w-3.5 h-3.5" />
            যোগ
          </button>
        </div>
      </div>

      {sellerNames.length === 0 ? (
        <p className="text-xs text-[#52525B] bg-zinc-50 border border-zinc-200 rounded-xl p-4">
          এখনো কোনো মার্চেন্ট শপ নেই। নতুন পণ্য যোগ করলে বা উপরে শপের নাম লিখলে এখানে দেখা যাবে।
        </p>
      ) : (
        <div className="space-y-3">
          {sellerNames.map((shopName) => {
            const loc = draft[shopName] ?? DEFAULT_SHOP_LOCATION;
            const resolved = resolveGazipurLocation(loc);
            const isSaved = Boolean(sellerLocations[shopName]);
            const isLocating = locatingShop === shopName;

            return (
              <div
                key={shopName}
                className="bg-[#FAFAFA] border border-zinc-200 rounded-xl p-3.5 space-y-2.5"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2 min-w-0">
                    <span className="text-sm font-semibold text-[#18181B] truncate">
                      {shopName}
                    </span>
                    <span
                      className={`text-[11px] font-medium px-2 py-0.5 rounded-full ${
                        isSaved
                          ? 'bg-emerald-50 text-[#065F46] border border-emerald-200'
                          : 'bg-amber-50 text-amber-800 border border-amber-200'
                      }`}
                    >
                      {isSaved ? 'সেট করা আছে' : 'ডিফল্ট: চৌরাস্তা'}
                    </span>
                  </div>

                  <div className="flex items-center gap-1.5">
                    {loc.gpsCoords && (
                      <button
                        type="button"
                        onClick={() =>
                          updateShopLocation(shopName, {
                            districtId: loc.districtId,
                            thanaId: loc.thanaId,
                            unionId: loc.unionId,
                          })
                        }
                        title="GPS পিন সরান"
                        className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-mono text-[#065F46] bg-emerald-50 border border-emerald-200 rounded-md hover:bg-emerald-100"
                      >
                        GPS ✓
                        <X className="w-3 h-3" />
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => handleCaptureShopGps(shopName)}
                      disabled={isLocating}
                      className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium text-[#065F46] bg-white border border-zinc-200 hover:border-[#065F46]/40 rounded-md disabled:opacity-60 whitespace-nowrap"
                    >
                      {isLocating ? (
                        <Loader2 className="w-3 h-3 animate-spin" />
                      ) : (
                        <LocateFixed className="w-3 h-3" />
                      )}
                      {loc.gpsCoords ? 'GPS আপডেট' : 'GPS পিন (ঐচ্ছিক)'}
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-3 gap-1.5 sm:gap-2">
                  <select
                    value={resolved.district.id}
                    aria-label={`${shopName} জেলা`}
                    onChange={(e) => {
                      const nextDistrict =
                        DELIVERY_DISTRICTS.find(
                          (d) => d.id === e.target.value,
                        ) ?? DELIVERY_DISTRICTS[0];
                      const firstThana = nextDistrict.thanas[0];
                      updateShopLocation(shopName, {
                        districtId: nextDistrict.id,
                        thanaId: firstThana.id,
                        unionId: firstThana.unions[0].id,
                        gpsCoords: loc.gpsCoords,
                      });
                    }}
                    className="w-full min-h-[38px] px-1.5 sm:px-2 py-1.5 text-[11px] sm:text-xs bg-white border border-zinc-200 rounded-lg focus:border-[#065F46] focus:outline-none truncate"
                  >
                    {DELIVERY_DISTRICTS.map((d) => (
                      <option key={d.id} value={d.id}>
                        {d.nameBn}
                      </option>
                    ))}
                  </select>

                  <select
                    value={resolved.thana.id}
                    aria-label={`${shopName} থানা`}
                    onChange={(e) => {
                      const nextThana =
                        resolved.district.thanas.find(
                          (t) => t.id === e.target.value,
                        ) ?? resolved.district.thanas[0];
                      updateShopLocation(shopName, {
                        districtId: resolved.district.id,
                        thanaId: nextThana.id,
                        unionId: nextThana.unions[0].id,
                        gpsCoords: loc.gpsCoords,
                      });
                    }}
                    className="w-full min-h-[38px] px-1.5 sm:px-2 py-1.5 text-[11px] sm:text-xs bg-white border border-zinc-200 rounded-lg focus:border-[#065F46] focus:outline-none truncate"
                  >
                    {resolved.district.thanas.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.nameBn}
                      </option>
                    ))}
                  </select>

                  <select
                    value={resolved.union.id}
                    aria-label={`${shopName} ইউনিয়ন`}
                    onChange={(e) =>
                      updateShopLocation(shopName, {
                        districtId: resolved.district.id,
                        thanaId: resolved.thana.id,
                        unionId: e.target.value,
                        gpsCoords: loc.gpsCoords,
                      })
                    }
                    className="w-full min-h-[38px] px-1.5 sm:px-2 py-1.5 text-[11px] sm:text-xs bg-white border border-zinc-200 rounded-lg focus:border-[#065F46] focus:outline-none truncate"
                  >
                    {resolved.thana.unions.map((u) => (
                      <option key={u.id} value={u.id}>
                        {u.nameBn}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            );
          })}
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
        <div className="text-xs">
          {errorMsg && (
            <span className="font-medium text-red-700">{errorMsg}</span>
          )}
          {statusMsg && (
            <span className="font-medium text-emerald-800 inline-flex items-center gap-1">
              <Check className="w-3.5 h-3.5" />
              {statusMsg}
            </span>
          )}
        </div>
        <button
          type="submit"
          disabled={saving || sellerNames.length === 0}
          className="min-h-[44px] w-full sm:w-auto px-4 py-2.5 text-xs sm:text-sm font-medium text-white bg-[#065F46] hover:bg-[#064E3B] rounded-lg transition-colors disabled:opacity-60 whitespace-nowrap"
        >
          {saving ? 'সেভ হচ্ছে...' : 'মার্চেন্ট লোকেশন সেভ করুন'}
        </button>
      </div>
    </form>
  );
}
