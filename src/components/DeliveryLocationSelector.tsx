import {CheckCircle2} from 'lucide-react';
import {
  DELIVERY_DISTRICTS,
  type ResolvedLocationSelection,
  type SellerLocationsMap,
} from '../config/gazipurLocations';
import {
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
  isGpsActive?: boolean;
  gpsResult?: GpsDeliveryResult | null;
  fullAddress: string;
  onLocationChange: (next: ResolvedLocationSelection) => void;
  onGpsResolved?: (result: GpsDeliveryResult) => void;
  onAddressChange: (value: string) => void;
}

export function DeliveryLocationSelector({
  lang,
  routeSummary,
  locationSelection,
  fullAddress,
  onLocationChange,
  onAddressChange,
}: DeliveryLocationSelectorProps) {
  const selectedDistrict = locationSelection.districtId
    ? DELIVERY_DISTRICTS.find((d) => d.id === locationSelection.districtId) ??
      null
    : null;
  const selectedThana =
    selectedDistrict && locationSelection.thanaId
      ? selectedDistrict.thanas.find(
          (t) => t.id === locationSelection.thanaId,
        ) ?? null
      : null;

  const isAreaComplete = Boolean(
    locationSelection.districtId &&
      locationSelection.thanaId &&
      locationSelection.unionId,
  );

  const handleDistrictChange = (nextDistrictId: string) => {
    onLocationChange({
      districtId: nextDistrictId,
      thanaId: '',
      unionId: '',
    });
  };

  const handleThanaChange = (nextThanaId: string) => {
    if (!selectedDistrict) return;
    onLocationChange({
      districtId: selectedDistrict.id,
      thanaId: nextThanaId,
      unionId: '',
    });
  };

  const handleUnionChange = (nextUnionId: string) => {
    if (!selectedDistrict || !selectedThana) return;
    onLocationChange({
      districtId: selectedDistrict.id,
      thanaId: selectedThana.id,
      unionId: nextUnionId,
    });
  };

  const renderRouteBadge = () => {
    if (!routeSummary || !isAreaComplete) return null;
    const kmTextBn = toBengaliDigits(routeSummary.roadKm.toFixed(1));
    const kmTextEn = routeSummary.roadKm.toFixed(1);

    return (
      <div className="flex items-center justify-between gap-2 bg-[#F3F4F6] border border-[#1C1E21] rounded-[2px] px-3 py-2 text-xs font-semibold text-[#1A1A1A]">
        <span className="inline-flex items-center gap-1.5 min-w-0">
          <CheckCircle2 className="w-3.5 h-3.5 text-[#E05248] shrink-0" />
          <span className="truncate">
            {routeSummary.isSameArea
              ? lang === 'bn'
                ? 'একই এলাকা · বেস ডেলিভারি চার্জ'
                : 'Same area · Base delivery fee'
              : lang === 'bn'
                ? `ডেলিভারি চার্জ · প্রায় ${kmTextBn} কিমি`
                : `Delivery charge · ~${kmTextEn} km`}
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
      {/* 3 Compact Side-by-Side Dropdowns: জেলা / থানা / ইউনিয়ন */}
      <div className="space-y-1.5">
        <p className="text-xs font-semibold text-[#1A1A1A]">
          {lang === 'bn'
            ? 'ঠিকানা বেছে নিন (শুধুমাত্র গাজীপুর) *'
            : 'Select delivery area (Gazipur only) *'}
        </p>

        <div className="grid grid-cols-3 gap-1.5 sm:gap-2">
          <div className="min-w-0">
            <label className="block text-[10px] sm:text-[11px] font-medium text-[#6B7280] mb-1 truncate">
              {lang === 'bn' ? 'জেলা' : 'District'}
            </label>
            <select
              required
              value={locationSelection.districtId}
              onChange={(e) => handleDistrictChange(e.target.value)}
              aria-label={lang === 'bn' ? 'জেলা' : 'District'}
              className={`w-full min-h-[40px] px-1.5 sm:px-2 py-2 text-[11px] sm:text-sm bg-white border border-[#E5E7EB] rounded-[2px] focus:border-[#1C1E21] focus:outline-none truncate ${
                locationSelection.districtId
                  ? 'text-[#1A1A1A]'
                  : 'text-gray-400'
              }`}
            >
              <option value="" disabled>
                {lang === 'bn' ? 'জেলা বেছে নিন' : 'Select District'}
              </option>
              {DELIVERY_DISTRICTS.map((d) => (
                <option key={d.id} value={d.id} className="text-[#1A1A1A]">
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
              required
              disabled={!selectedDistrict}
              value={locationSelection.thanaId}
              onChange={(e) => handleThanaChange(e.target.value)}
              aria-label={lang === 'bn' ? 'থানা' : 'Thana'}
              className={`w-full min-h-[40px] px-1.5 sm:px-2 py-2 text-[11px] sm:text-sm border border-[#E5E7EB] rounded-[2px] focus:border-[#1C1E21] focus:outline-none truncate disabled:bg-[#F3F4F6] disabled:text-gray-400 disabled:cursor-not-allowed ${
                locationSelection.thanaId
                  ? 'bg-white text-[#1A1A1A]'
                  : 'bg-white text-gray-400'
              }`}
            >
              <option value="" disabled>
                {lang === 'bn' ? 'থানা বেছে নিন' : 'Select Thana'}
              </option>
              {(selectedDistrict?.thanas ?? []).map((t) => (
                <option key={t.id} value={t.id} className="text-[#1A1A1A]">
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
              required
              disabled={!selectedThana}
              value={locationSelection.unionId}
              onChange={(e) => handleUnionChange(e.target.value)}
              aria-label={lang === 'bn' ? 'ইউনিয়ন বা এলাকা' : 'Union or Area'}
              className={`w-full min-h-[40px] px-1.5 sm:px-2 py-2 text-[11px] sm:text-sm border border-[#E5E7EB] rounded-[2px] focus:border-[#1C1E21] focus:outline-none truncate disabled:bg-[#F3F4F6] disabled:text-gray-400 disabled:cursor-not-allowed ${
                locationSelection.unionId
                  ? 'bg-white text-[#1A1A1A]'
                  : 'bg-white text-gray-400'
              }`}
            >
              <option value="" disabled>
                {lang === 'bn' ? 'এলাকা বেছে নিন' : 'Select Area'}
              </option>
              {(selectedThana?.unions ?? []).map((u) => (
                <option key={u.id} value={u.id} className="text-[#1A1A1A]">
                  {lang === 'bn' ? u.nameBn : u.nameEn}
                </option>
              ))}
            </select>
          </div>
        </div>

        {renderRouteBadge()}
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
