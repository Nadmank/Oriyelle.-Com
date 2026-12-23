import {useState} from 'react';
import {AlertCircle, CheckCircle2, Loader2, LocateFixed} from 'lucide-react';
import {DELIVERY_AREAS, type DeliveryAreaId} from '../types';
import {
  calculateGpsDelivery,
  formatDistanceLabel,
  type GpsDeliveryResult,
} from '../utils/deliveryCalculator';
import type {Language} from '../i18n/translations';

interface DeliveryLocationSelectorProps {
  lang: Language;
  sellerName?: string;
  deliveryAreaId: DeliveryAreaId;
  gpsResult: GpsDeliveryResult | null;
  fullAddress: string;
  onSelectArea: (areaId: DeliveryAreaId) => void;
  onGpsResolved: (result: GpsDeliveryResult) => void;
  onAddressChange: (value: string) => void;
}

export function DeliveryLocationSelector({
  lang,
  sellerName,
  deliveryAreaId,
  gpsResult,
  fullAddress,
  onSelectArea,
  onGpsResolved,
  onAddressChange,
}: DeliveryLocationSelectorProps) {
  const [locating, setLocating] = useState(false);
  const [geoError, setGeoError] = useState<string | null>(null);

  const handleUseGps = () => {
    setGeoError(null);

    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      setGeoError(
        lang === 'bn'
          ? 'আপনার ব্রাউজারে GPS লোকেশন সাপোর্ট নেই। অনুগ্রহ করে নিচের ড্রপডাউন থেকে এলাকা বেছে নিন।'
          : 'GPS location is not supported in this browser. Please select your area from the dropdown below.',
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
        );
        onGpsResolved(result);
        setLocating(false);
      },
      (err) => {
        setLocating(false);
        if (err.code === err.PERMISSION_DENIED) {
          setGeoError(
            lang === 'bn'
              ? 'লোকেশন অনুমতি দেওয়া হয়নি। নিচের তালিকা থেকে আপনার এলাকা বেছে নিন।'
              : 'Location permission was denied. Please pick your area from the dropdown below.',
          );
        } else {
          setGeoError(
            lang === 'bn'
              ? 'এই মুহূর্তে লোকেশন পাওয়া যায়নি। নিচের তালিকা থেকে এলাকা বেছে নিন।'
              : 'Could not detect your location right now. Please select an area below.',
          );
        }
      },
      {enableHighAccuracy: false, timeout: 10000, maximumAge: 60000},
    );
  };

  const selectedDropdownValue =
    deliveryAreaId === 'gps_distance'
      ? ''
      : DELIVERY_AREAS.some((a) => a.id === deliveryAreaId)
        ? deliveryAreaId
        : DELIVERY_AREAS[1].id;

  return (
    <div className="space-y-3.5">
      {/* Primary Option: Free Browser GPS Location */}
      <div className="space-y-2">
        <button
          type="button"
          onClick={handleUseGps}
          disabled={locating}
          className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs sm:text-sm font-semibold text-[#065F46] bg-[#ECFDF5] border border-[#065F46]/30 hover:bg-[#D1FAE5] rounded-lg transition-colors disabled:opacity-60"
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

        {gpsResult && deliveryAreaId === 'gps_distance' && (
          <div className="flex items-center gap-2 bg-[#ECFDF5] border border-[#065F46]/25 rounded-lg px-3 py-2 text-xs font-medium text-[#065F46]">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>
              {formatDistanceLabel(gpsResult.roadKm, lang)}
            </span>
          </div>
        )}

        {geoError && (
          <div className="flex items-start gap-2 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2 text-xs text-amber-800">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{geoError}</span>
          </div>
        )}
      </div>

      {/* Backup Option: Gazipur Area Dropdown */}
      <div>
        <label className="block text-xs font-medium text-[#111827] mb-1.5">
          {lang === 'bn'
            ? 'অথবা আপনার এলাকা বেছে নিন (গাজীপুর ও সারা বাংলাদেশ)'
            : 'Or select your area (Gazipur & Nationwide)'}
        </label>
        <select
          value={selectedDropdownValue}
          onChange={(e) => {
            if (e.target.value) {
              setGeoError(null);
              onSelectArea(e.target.value as DeliveryAreaId);
            }
          }}
          className="w-full px-3.5 py-2.5 text-sm bg-white border border-gray-200 rounded-lg text-[#111827] focus:border-[#065F46] focus:outline-none"
        >
          {deliveryAreaId === 'gps_distance' && (
            <option value="">
              {lang === 'bn'
                ? 'GPS লোকেশন নির্বাচিত (পরিবর্তন করতে এলাকা বাছুন)'
                : 'GPS location active (choose area to override)'}
            </option>
          )}
          {DELIVERY_AREAS.map((area) => (
            <option key={area.id} value={area.id}>
              {lang === 'bn' ? area.labelBn : area.labelEn}
            </option>
          ))}
        </select>
      </div>

      {/* Required Full Address Input */}
      <div>
        <label className="block text-xs font-medium text-[#111827] mb-1.5">
          {lang === 'bn'
            ? 'বিস্তারিত ঠিকানা (বাসা নং, রোড, বাজার বা ল্যান্ডমার্ক) *'
            : 'Full Address (House No., Road, Bazar or Landmark) *'}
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
          className="w-full px-3.5 py-2.5 text-sm bg-white border border-gray-200 rounded-lg text-[#111827] placeholder:text-gray-400 focus:border-[#065F46] focus:outline-none resize-none"
        />
      </div>
    </div>
  );
}
