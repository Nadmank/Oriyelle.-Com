import {CheckCircle2, MapPin} from 'lucide-react';
import {formatBdt} from '../utils/imageUtils';
import type {ResolvedAddressDelivery} from '../utils/deliveryRuleMatcher';
import type {Language} from '../i18n/translations';

interface DeliveryLocationSelectorProps {
  lang: Language;
  fullAddress: string;
  addressDelivery: ResolvedAddressDelivery;
  onAddressChange: (value: string) => void;
}

export function DeliveryLocationSelector({
  lang,
  fullAddress,
  addressDelivery,
  onAddressChange,
}: DeliveryLocationSelectorProps) {
  const hasAddress = fullAddress.trim().length > 0;
  const etaText =
    lang === 'bn' ? addressDelivery.etaBn : addressDelivery.etaEn;

  return (
    <div className="space-y-2.5">
      <div>
        <label className="block text-xs font-semibold text-[#1A1A1A] mb-1.5">
          {lang === 'bn'
            ? 'ডেলিভারি ঠিকানা (এলাকা, রাস্তা, গলি ও বাসা নং) *'
            : 'Delivery Address (Area, Road, Lane & House No.) *'}
        </label>
        <textarea
          required
          rows={3}
          value={fullAddress}
          onChange={(e) => onAddressChange(e.target.value)}
          placeholder={
            lang === 'bn'
              ? 'যেমন: জয়দেবপুর, রোড ৪, কলমেশ্বর গলি, বাসা ১২ (বড় বাজারের পাশে)'
              : 'e.g. Joydebpur, Road 4, Kolmeshwar Lane, House 12 (beside main bazar)'
          }
          className="w-full px-3.5 py-2.5 text-base sm:text-sm bg-white border border-[#E5E7EB] rounded-[2px] text-[#1A1A1A] placeholder:text-gray-400 focus:border-[#1C1E21] focus:outline-none resize-none"
        />
      </div>

      {hasAddress && (
        <div className="flex items-start justify-between gap-2 bg-[#F3F4F6] border border-[#1C1E21] rounded-[2px] px-3 py-2 text-xs font-semibold text-[#1A1A1A]">
          <span className="inline-flex items-start gap-1.5 min-w-0">
            {addressDelivery.isFallback ? (
              <MapPin className="w-3.5 h-3.5 text-[#E05248] shrink-0 mt-0.5" />
            ) : (
              <CheckCircle2 className="w-3.5 h-3.5 text-[#E05248] shrink-0 mt-0.5" />
            )}
            <span className="min-w-0">
              <span className="block truncate">
                {lang === 'bn'
                  ? addressDelivery.isFallback
                    ? 'সাধারণ ডেলিভারি চার্জ'
                    : addressDelivery.labelBn
                  : addressDelivery.isFallback
                    ? 'Standard delivery charge'
                    : addressDelivery.labelEn}
              </span>
              {etaText && (
                <span className="block text-[10px] font-normal text-[#6B7280] mt-0.5">
                  {lang === 'bn' ? `সময়: ${etaText}` : `ETA: ${etaText}`}
                </span>
              )}
            </span>
          </span>
          <span className="font-mono font-bold text-[#E05248] shrink-0">
            {formatBdt(addressDelivery.charge)}
          </span>
        </div>
      )}
    </div>
  );
}
