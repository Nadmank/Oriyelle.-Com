import {ArrowRight, Gift} from 'lucide-react';
import type {Language} from '../i18n/translations';
import {ScrollReveal} from './ScrollReveal';

interface FreeDeliveryPromoBannerProps {
  lang: Language;
  onClaimFreeDelivery: () => void;
  onReferFriend: () => void;
}

export function FreeDeliveryPromoBanner({
  lang,
  onClaimFreeDelivery,
  onReferFriend,
}: FreeDeliveryPromoBannerProps) {
  return (
    <section
      id="free-delivery-referral"
      className="w-full bg-[#F7F3EC] border-y border-[#E6DDD0]"
    >
      <ScrollReveal>
        <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-10 text-center space-y-3 sm:space-y-4">
          <div className="space-y-1.5">
            <p className="inline-flex items-center justify-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.16em] text-[#E05344]">
              <Gift className="w-3.5 h-3.5 shrink-0" strokeWidth={1.8} />
              <span>
                {lang === 'bn'
                  ? 'অরিয়েলে রিওয়ার্ড প্রোগ্রাম'
                  : 'ORIYELLE REWARDS'}
              </span>
            </p>

            <h2 className="font-display text-[20px] sm:text-[26px] lg:text-[28px] font-bold tracking-[0.02em] leading-snug text-[#18181B] uppercase text-balance">
              {lang === 'bn'
                ? 'ফ্রি ডেলিভারি তো কেবল শুরু!'
                : 'FREE DELIVERY IS JUST THE BEGINNING!'}
            </h2>

            <p className="text-xs sm:text-[13.5px] text-[#52525B] leading-relaxed max-w-xl mx-auto">
              {lang === 'bn'
                ? 'প্রথম অর্ডারে ফ্রি ডেলিভারি। বন্ধুকে রেফার করলে ও বন্ধু প্রথম অর্ডার করলে দুজনেই আবার ফ্রি ডেলিভারি পাবেন।'
                : 'First order ships FREE. Refer a friend — when they complete their first order, you both unlock FREE delivery again.'}
            </p>
          </div>

          <div className="flex flex-wrap items-center justify-center gap-2.5 sm:gap-3 pt-1">
            <button
              type="button"
              onClick={onClaimFreeDelivery}
              className="min-h-[40px] px-5 py-2.5 bg-[#111111] hover:bg-[#27272A] text-white text-[11px] font-semibold uppercase tracking-[0.08em] rounded-md transition-colors inline-flex items-center justify-center gap-1.5 whitespace-nowrap cursor-pointer"
            >
              <span>
                {lang === 'bn'
                  ? 'ফ্রি ডেলিভারি নিন'
                  : 'CLAIM FREE DELIVERY'}
              </span>
              <ArrowRight className="w-3.5 h-3.5 shrink-0" />
            </button>

            <button
              type="button"
              onClick={onReferFriend}
              className="min-h-[40px] px-5 py-2.5 bg-white hover:bg-[#FAF8F5] text-[#111111] border border-[#111111]/80 text-[11px] font-semibold uppercase tracking-[0.08em] rounded-md transition-colors inline-flex items-center justify-center gap-1.5 whitespace-nowrap cursor-pointer"
            >
              <Gift className="w-3.5 h-3.5 shrink-0 text-[#E05344]" />
              <span>
                {lang === 'bn' ? 'বন্ধুকে রেফার করুন' : 'REFER A FRIEND'}
              </span>
            </button>
          </div>
        </div>
      </ScrollReveal>
    </section>
  );
}
