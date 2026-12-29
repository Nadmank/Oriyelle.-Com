import {ArrowRight, Gift, Truck} from 'lucide-react';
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
      className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pb-12 sm:pb-16"
    >
      <ScrollReveal>
        <div className="relative overflow-hidden bg-[#F7F3EC] border border-[#E6DDD0] px-5 py-8 sm:px-10 sm:py-11 lg:px-14 lg:py-12">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-7 lg:gap-10 items-center">
            {/* Editorial Copy & CTAs */}
            <div className="lg:col-span-8 space-y-4 text-center lg:text-left">
              <div className="inline-flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.18em] text-[#E05248]">
                <Gift className="w-3.5 h-3.5 shrink-0" strokeWidth={1.8} />
                <span>
                  {lang === 'bn'
                    ? 'অরিয়েল রিওয়ার্ড প্রোগ্রাম'
                    : 'ORIYELLE REWARDS'}
                </span>
              </div>

              <h2 className="font-display text-[22px] sm:text-[30px] lg:text-[34px] font-semibold tracking-[0.02em] leading-[1.15] text-[#222222] uppercase">
                {lang === 'bn'
                  ? 'ফ্রি ডেলিভারি তো কেবল শুরু!'
                  : 'FREE DELIVERY IS JUST THE BEGINNING!'}
              </h2>

              <p className="text-xs sm:text-sm md:text-[15px] text-[#555555] leading-relaxed max-w-2xl mx-auto lg:mx-0">
                {lang === 'bn'
                  ? 'আপনার প্রথম অর্ডারে পাচ্ছেন সম্পূর্ণ ফ্রি ডেলিভারি। বন্ধুকে রেফার করুন — বন্ধু প্রথম অর্ডার সম্পন্ন করলে দুজনেই পাবেন ফ্রি ডেলিভারি! যত খুশি ততবার।'
                  : 'Shop your first order with FREE DELIVERY. Refer a friend — when they complete their first order, you BOTH unlock FREE DELIVERY again! Repeat with every new friend.'}
              </p>

              <div className="pt-1 flex flex-col sm:flex-row items-stretch sm:items-center justify-center lg:justify-start gap-3">
                <button
                  type="button"
                  onClick={onClaimFreeDelivery}
                  className="min-h-[44px] px-6 py-3 bg-[#171717] hover:bg-[#333333] text-white text-[11px] sm:text-xs font-semibold uppercase tracking-[0.09em] transition-colors inline-flex items-center justify-center gap-2 cursor-pointer"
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
                  className="min-h-[44px] px-6 py-3 bg-white hover:bg-[#FAF8F5] text-[#171717] border border-[#171717] text-[11px] sm:text-xs font-semibold uppercase tracking-[0.09em] transition-colors inline-flex items-center justify-center gap-2 cursor-pointer"
                >
                  <Gift className="w-3.5 h-3.5 shrink-0 text-[#E05248]" />
                  <span>
                    {lang === 'bn' ? 'বন্ধুকে রেফার করুন' : 'REFER A FRIEND'}
                  </span>
                </button>
              </div>
            </div>

            {/* Minimal Visual Emblem */}
            <div className="lg:col-span-4 flex flex-col items-center justify-center">
              <div className="w-full max-w-[290px] bg-[#FAF8F5] border border-[#E6DDD0] p-5 sm:p-6 text-center space-y-3">
                <div className="mx-auto w-14 h-14 rounded-full bg-white border border-[#E6DDD0] flex items-center justify-center text-[#222222]">
                  <Truck className="w-6 h-6" strokeWidth={1.5} />
                </div>
                <div className="space-y-1">
                  <p className="font-mono text-lg sm:text-xl font-bold tracking-tight text-[#171717] tabular-nums">
                    {lang === 'bn' ? '৳০ ডেলিভারি' : '৳0 DELIVERY'}
                  </p>
                  <p className="text-[11px] sm:text-xs text-[#666666] leading-snug">
                    {lang === 'bn'
                      ? 'কোনো ন্যূনতম অর্ডার নেই · ৩০ দিন মেয়াদ'
                      : 'No minimum order · 30-day reward validity'}
                  </p>
                </div>
                <div className="pt-2 border-t border-[#EAE3D8] flex items-center justify-center gap-2 text-[10px] font-semibold uppercase tracking-[0.12em] text-[#555555]">
                  <span>{lang === 'bn' ? '১ম অর্ডার' : '1st Order'}</span>
                  <span aria-hidden="true" className="text-[#C8BEB0]">
                    →
                  </span>
                  <span className="text-[#E05248]">
                    {lang === 'bn' ? 'রেফার করুন' : 'Refer'}
                  </span>
                  <span aria-hidden="true" className="text-[#C8BEB0]">
                    →
                  </span>
                  <span>{lang === 'bn' ? 'দুজনেই ফ্রি' : 'Both Free'}</span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </ScrollReveal>
    </section>
  );
}
