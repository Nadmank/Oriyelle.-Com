import {useState} from 'react';
import {AlertCircle, CheckCircle2, Loader2, Tag, X} from 'lucide-react';
import type {Language} from '../i18n/translations';
import type {CouponPricingSummary} from '../types';
import {formatBdt} from '../utils/imageUtils';

export interface AppliedCouponState {
  canonicalCode: 'NADMAN' | 'MISTER' | 'RONI' | 'RIDOY';
  owner: 'Nadman' | 'Mister' | 'Roni' | 'Ridoy';
  rawInput: string;
  breakdown: CouponPricingSummary;
}

interface CouponDiscountBoxProps {
  lang: Language;
  appliedCoupon: AppliedCouponState | null;
  validating: boolean;
  errorMessage: string | null;
  removedNotice: boolean;
  onApplyCoupon: (code: string) => Promise<void>;
  onRemoveCoupon: () => void;
  onClearFeedback: () => void;
}

export function CouponDiscountBox({
  lang,
  appliedCoupon,
  validating,
  errorMessage,
  removedNotice,
  onApplyCoupon,
  onRemoveCoupon,
  onClearFeedback,
}: CouponDiscountBoxProps) {
  const [inputCode, setInputCode] = useState('');

  const handleApplyClick = () => {
    const trimmed = inputCode.trim();
    if (!trimmed || validating || appliedCoupon) return;
    void onApplyCoupon(trimmed);
  };

  return (
    <div className="bg-white border border-gray-200 rounded-md p-3.5 sm:p-4 space-y-2.5">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <Tag className="w-4 h-4 text-[#E05344] shrink-0" />
          <span className="text-xs sm:text-sm font-semibold text-[#18181B]">
            {lang === 'bn' ? 'কুপন কোড ব্যবহার করুন' : 'Have a Coupon Code?'}
          </span>
        </div>
        <span className="text-[11px] font-semibold text-[#E05344] whitespace-nowrap shrink-0">
          {lang === 'bn' ? 'অতিরিক্ত ২% ছাড়' : 'Extra 2% Off'}
        </span>
      </div>

      {appliedCoupon ? (
        <div className="flex items-center justify-between gap-2.5 bg-[#ECFDF5] border border-[#059669]/30 rounded-md px-3 py-2.5">
          <div className="flex items-start gap-2 min-w-0">
            <CheckCircle2 className="w-4 h-4 text-[#065F46] shrink-0 mt-0.5" />
            <div className="min-w-0 text-xs">
              <p className="font-semibold text-[#065F46] leading-snug">
                {lang === 'bn'
                  ? `কুপন "${appliedCoupon.canonicalCode}" প্রয়োগ হয়েছে (+২% অতিরিক্ত ছাড়)`
                  : `Coupon "${appliedCoupon.canonicalCode}" applied (+2% Extra Off)`}
              </p>
              <p className="text-[11px] text-[#065F46]/85 font-mono tabular-nums mt-0.5">
                {lang === 'bn'
                  ? `কুপন সাশ্রয়: -${formatBdt(appliedCoupon.breakdown.couponDiscountAmount)}`
                  : `Coupon savings: -${formatBdt(appliedCoupon.breakdown.couponDiscountAmount)}`}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => {
              setInputCode('');
              onRemoveCoupon();
            }}
            aria-label={lang === 'bn' ? 'কুপন সরান' : 'Remove coupon'}
            className="min-h-[36px] inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold text-[#18181B] bg-white border border-gray-300 hover:border-[#111111] rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <X className="w-3.5 h-3.5 shrink-0" />
            <span>{lang === 'bn' ? 'সরান' : 'Remove'}</span>
          </button>
        </div>
      ) : (
        <div className="flex items-stretch gap-2">
          <input
            type="text"
            value={inputCode}
            onChange={(e) => {
              setInputCode(e.target.value);
              onClearFeedback();
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                handleApplyClick();
              }
            }}
            placeholder={
              lang === 'bn'
                ? 'কুপন কোড লিখুন'
                : 'Enter coupon code'
            }
            aria-label={lang === 'bn' ? 'কুপন কোড' : 'Coupon Code'}
            className="flex-1 min-w-0 px-3 py-2 min-h-[44px] text-base sm:text-sm bg-[#F7F5F2] border border-gray-200 rounded-md focus:bg-white focus:border-[#111111] focus:outline-none"
          />
          <button
            type="button"
            disabled={validating || !inputCode.trim()}
            onClick={handleApplyClick}
            className="min-h-[44px] px-4 py-2 text-xs font-semibold uppercase tracking-wider text-white bg-[#111111] hover:bg-[#27272A] rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed inline-flex items-center justify-center gap-1.5"
          >
            {validating && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
            <span>
              {lang === 'bn' ? 'প্রয়োগ করুন' : 'Apply Coupon'}
            </span>
          </button>
        </div>
      )}

      {errorMessage && (
        <div
          role="alert"
          className="flex items-start gap-1.5 text-xs font-medium text-red-700 bg-red-50 border border-red-200 rounded-md px-3 py-2"
        >
          <AlertCircle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
          <span>{errorMessage}</span>
        </div>
      )}

      {removedNotice && !appliedCoupon && !errorMessage && (
        <p className="text-[11px] font-medium text-[#52525B]">
          {lang === 'bn'
            ? 'কুপন কোডটি সরানো হয়েছে।'
            : 'Coupon has been removed.'}
        </p>
      )}
    </div>
  );
}
