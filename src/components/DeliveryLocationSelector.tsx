import {useState} from 'react';
import {AlertCircle, CheckCircle2, Loader2, LocateFixed} from 'lucide-react';
import {
  DELIVERY_DISTRICTS,
  resolveGazipurLocation,
  type ResolvedLocationSelection,
  type SellerLocationsMap,
} from '../config/gazipurLocations';
import {
  calculateGpsDelivery,
  toBengaliDigits,
  type GpsDeliveryResult,
  type RouteDeliveryResult,
} from '../utils/deliveryCalculator';
import {formatBdt} from '../utils/imageUtils';
import type {Language} from '../i18n/translations';

interface DeliveryLocationSelectorProps {
  lang: Language;
  sellerName?: string;
  sellerLocations?: SellerLocationsMap;
  routeSummary?: RouteDeliveryResult | null;
  locationSelection: ResolvedLocationSelection;
  isGpsActive: boolean;
  gpsResult: GpsDeliveryResult | null;
  fullAddress: string;
  onLocationChange: (next: ResolvedLocationSelection) => void;
  onGpsResolved: (result: GpsDeliveryResult) => void;
  onAddressChange: (value: string) => void;
}

export function DeliveryLocationSelector({
  lang,
  sellerName,
  sellerLocations,
  routeSummary,
  locationSelection,
  isGpsActive,
  gpsResult,
  fullAddress,
  onLocationChange,
  onGpsResolved,
  onAddressChange,
}: DeliveryLocationSelectorProps) {
  const [locating, setLocating] = useState(false);
  const [geoError, setGeoError] = useState<string | null>(null);

  const {district, thana, union} = resolveGazipurLocation(locationSelection);

  const handleUseGps = () => {
    setGeoError(null);

    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      setGeoError(
        lang === 'bn'
          ? 'আপনার ব্রাউজারে GPS লোকেশন সাপোর্ট নেই। অনুগ্রহ করে নিচের জেলা, থানা ও ইউনিয়ন বেছে নিন।'
          : 'GPS location is not supported in this browser. Please select your district, thana, and union below.',
      );
      return;
    }

    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (position) => {
        const result = calculateGpsDelivery(
          {
            lat: position.coords.latitude,
            lng: position.coords.longitude,
          },
          sellerName,
          sellerLocations,
        );
        onGpsResolved(result);
        setLocating(false);
      },
      (err) => {
        setLocating(false);
        if (err.code === err.PERMISSION_DENIED) {
          setGeoError(
            lang === 'bn'
              ? 'লোকেশন অনুমতি দেওয়া হয়নি। নিচে জেলা, থানা ও ইউনিয়ন বেছে নিন।'
              : 'Location permission was denied. Please pick your district, thana, and union below.',
          );
        } else {
          setGeoError(
            lang === 'bn'
              ? 'এই মুহূর্তে লোকেশন পাওয়া যায়নি। নিচে জেলা, থানা ও ইউনিয়ন বেছে নিন।'
              : 'Could not detect your location right now. Please select below.',
          );
        }
      },
      {enableHighAccuracy: false, timeout: 10000, maximumAge: 60000},
    );
  };

  const handleDistrictChange = (nextDistrictId: string) => {
    setGeoError(null);
    const nextDistrict =
      DELIVERY_DISTRICTS.find((d) => d.id === nextDistrictId) ??
      DELIVERY_DISTRICTS[0];
    const firstThana = nextDistrict.thanas[0];
    const firstUnion = firstThana.unions[0];
    onLocationChange({
      districtId: nextDistrict.id,
      thanaId: firstThana.id,
      unionId: firstUnion.id,
    });
  };

  const handleThanaChange = (nextThanaId: string) => {
    setGeoError(null);
    const nextThana =
      district.thanas.find((t) => t.id === nextThanaId) ?? district.thanas[0];
    const firstUnion = nextThana.unions[0];
    onLocationChange({
      districtId: district.id,
      thanaId: nextThana.id,
      unionId: firstUnion.id,
    });
  };

  const handleUnionChange = (nextUnionId: string) => {
    setGeoError(null);
    onLocationChange({
      districtId: district.id,
      thanaId: thana.id,
      unionId: nextUnionId,
    });
  };

  const renderRouteBadge = () => {
    if (!routeSummary) return null;
    const kmTextBn = toBengaliDigits(routeSummary.roadKm.toFixed(1));
    const kmTextEn = routeSummary.roadKm.toFixed(1);

    return (
      <div className="flex items-center justify-between gap-2 bg-[#F3F4F6] border border-[#1C1E21] rounded-[2px] px-3 py-2 text-xs font-semibold text-[#1A1A1A]">
        <span className="inline-flex items-center gap-1.5 min-w-0">
          <CheckCircle2 className="w-3.5 h-3.5 text-[#E05248] shrink-0" />
          <span className="truncate">
            {isGpsActive
              ? lang === 'bn'
                ? `আনুমানিক দূরত্ব: প্রায় ${kmTextBn} কিমি`
                : `Estimated distance: ~${kmTextEn} km`
              : routeSummary.isSameArea
                ? lang === 'bn'
                  ? 'একই এলাকা · বেস ডেলিভারি চার্জ'
                  : 'Same area · Base delivery fee'
                : lang === 'bn'
                  ? 'ডেলিভারি চার্জ'
                  : 'Delivery charge'}
          </span>
        </span>
        <span className="font-mono font-bold text-[#E05248] shrink-0">
          {formatBdt(routeSummary.charge)}
        </span>
      </div>
    );
  };

  return (
    <div className="space-y-3.5">
      {/* Primary Option: Free Browser GPS Location */}
      <div className="space-y-2">
        <button
          type="button"
          onClick={handleUseGps}
          disabled={locating}
          className="w-full min-h-[44px] inline-flex items-center justify-center gap-2 px-3 sm:px-4 py-2.5 text-xs sm:text-sm font-bold text-[#1A1A1A] bg-[#F3F4F6] border border-[#1C1E21] hover:bg-[#1C1E21] hover:text-white rounded-[2px] transition-colors disabled:opacity-60"
        >
          {locating ? (
            <Loader2 className="w-4 h-4 animate-spin shrink-0" />
          ) : (
            <LocateFixed className="w-4 h-4 shrink-0" />
          )}
          <span>
            {locating
              ? lang === 'bn'
                ? 'লোকেশন যাচাই হচ্ছে...'
                : 'Detecting location...'
              : lang === 'bn'
                ? '📍 বর্তমান লোকেশন দিন (Use Current GPS Location)'
                : '📍 Use Current GPS Location'}
          </span>
        </button>

        {gpsResult && isGpsActive && renderRouteBadge()}

        {geoError && (
          <div className="flex items-start gap-2 bg-amber-50 border border-amber-200 rounded-[2px] px-3 py-2 text-xs text-amber-800">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{geoError}</span>
          </div>
        )}
      </div>

      {/* 3 Compact Side-by-Side Dropdowns: জেলা / থানা / ইউনিয়ন */}
      <div className="space-y-1.5">
        <p className="text-xs font-semibold text-[#1A1A1A]">
          {lang === 'bn'
            ? 'অথবা ঠিকানা বেছে নিন (শুধুমাত্র গাজীপুর)'
            : 'Or select area (Gazipur only)'}
        </p>

        <div className="grid grid-cols-3 gap-1.5 sm:gap-2">
          <div className="min-w-0">
            <label className="block text-[10px] sm:text-[11px] font-medium text-[#6B7280] mb-1 truncate">
              {lang === 'bn' ? 'জেলা' : 'District'}
            </label>
            <select
              value={district.id}
              onChange={(e) => handleDistrictChange(e.target.value)}
              aria-label={lang === 'bn' ? 'জেলা' : 'District'}
              className="w-full min-h-[40px] px-1.5 sm:px-2 py-2 text-[11px] sm:text-sm bg-white border border-[#E5E7EB] rounded-[2px] text-[#1A1A1A] focus:border-[#1C1E21] focus:outline-none truncate"
            >
              {DELIVERY_DISTRICTS.map((d) => (
                <option key={d.id} value={d.id}>
                  {lang === 'bn' ? d.nameBn : d.nameEn}
                </option>
              ))}
            </select>
          </div>

          <div className="min-w-0">
            <label className="block text-[10px] sm:text-[11px] font-medium text-[#6B7280] mb-1 truncate">
              {lang === 'bn' ? 'থানা' : 'Thana'}
            </label>
            <select
              value={thana.id}
              onChange={(e) => handleThanaChange(e.target.value)}
              aria-label={lang === 'bn' ? 'থানা' : 'Thana'}
              className="w-full min-h-[40px] px-1.5 sm:px-2 py-2 text-[11px] sm:text-sm bg-white border border-[#E5E7EB] rounded-[2px] text-[#1A1A1A] focus:border-[#1C1E21] focus:outline-none truncate"
            >
              {district.thanas.map((t) => (
                <option key={t.id} value={t.id}>
                  {lang === 'bn' ? t.nameBn : t.nameEn}
                </option>
              ))}
            </select>
          </div>

          <div className="min-w-0">
            <label className="block text-[10px] sm:text-[11px] font-medium text-[#6B7280] mb-1 truncate">
              {lang === 'bn' ? 'ইউনিয়ন / এলাকা' : 'Union / Area'}
            </label>
            <select
              value={union.id}
              onChange={(e) => handleUnionChange(e.target.value)}
              aria-label={lang === 'bn' ? 'ইউনিয়ন বা এলাকা' : 'Union or Area'}
              className="w-full min-h-[40px] px-1.5 sm:px-2 py-2 text-[11px] sm:text-sm bg-white border border-[#E5E7EB] rounded-[2px] text-[#1A1A1A] focus:border-[#1C1E21] focus:outline-none truncate"
            >
              {thana.unions.map((u) => (
                <option key={u.id} value={u.id}>
                  {lang === 'bn' ? u.nameBn : u.nameEn}
                </option>
              ))}
            </select>
          </div>
        </div>

        {!isGpsActive && renderRouteBadge()}
      </div>

      {/* House Address Input directly below the 3 compact dropdowns */}
      <div>
        <label className="block text-xs font-semibold text-[#1A1A1A] mb-1.5">
          {lang === 'bn'
            ? 'বাসার ঠিকানা (বাসা নং, রোড, বাজার বা ল্যান্ডমার্ক) *'
            : 'House Address (House No., Road, Bazar or Landmark) *'}
        </label>
        <textarea
          required
          rows={2}
          value={fullAddress}
          onChange={(e) => onAddressChange(e.target.value)}
          placeholder={
            lang === 'bn'
              ? 'যেমন: বাসা ১২, রোড ৪, বড় বাজারের পাশে'
              : 'e.g. House 12, Road 4, beside main bazar'
          }
          className="w-full px-3.5 py-2.5 text-base sm:text-sm bg-white border border-[#E5E7EB] rounded-[2px] text-[#1A1A1A] placeholder:text-gray-400 focus:border-[#1C1E21] focus:outline-none resize-none"
        />
      </div>
    </div>
  );
}
