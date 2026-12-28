import React, {useState} from 'react';
import {Check, MessageSquareHeart} from 'lucide-react';
import {CUSTOMER_FEEDBACK_OPTIONS} from '../types';
import {submitHomepageFeedbackApi} from '../services/sellerApi';
import type {Language} from '../i18n/translations';

interface HomepageFeedbackSectionProps {
  lang: Language;
}

export function HomepageFeedbackSection({lang}: HomepageFeedbackSectionProps) {
  const isBn = lang === 'bn';
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [name, setName] = useState('');
  const [note, setNote] = useState('');
  const [saving, setSaving] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const toggleTopic = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id],
    );
    if (error) setError(null);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (selectedIds.length === 0 && !note.trim()) {
      setError(
        isBn
          ? 'অন্তত একটি বিষয় বেছে নিন অথবা আপনার মতামত লিখুন।'
          : 'Please select at least one option or write your feedback.',
      );
      return;
    }

    setSaving(true);
    setError(null);
    try {
      await submitHomepageFeedbackApi({
        topics: selectedIds,
        ...(note.trim() ? {note: note.trim()} : {}),
        ...(name.trim() ? {name: name.trim()} : {}),
      });
      setSubmitted(true);
      setSelectedIds([]);
      setName('');
      setNote('');
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : isBn
            ? 'মতামত পাঠানো যায়নি। আবার চেষ্টা করুন।'
            : 'Could not send your feedback. Please try again.',
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <section
      id="feedback"
      className="w-full bg-white border-t border-[#E5E7EB] scroll-mt-20"
    >
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 sm:py-16">
        <div className="grid grid-cols-1 lg:grid-cols-[1fr_1.15fr] gap-8 lg:gap-12 items-start">
          {/* Left Editorial Intro */}
          <div className="space-y-3 max-w-lg">
            <p className="text-[11px] sm:text-xs font-medium tracking-wide text-[#6B7280]">
              {isBn ? 'আপনার মতামত' : 'Share Your Feedback'}
            </p>
            <h2 className="font-display text-xl sm:text-3xl font-extrabold text-[#1A1A1A] tracking-tight text-balance">
              {isBn
                ? 'Oriyelle.com-এ আপনি আর কী দেখতে চান?'
                : 'What would you like to see next on Oriyelle.com?'}
            </h2>
            <p className="text-sm text-[#4B5563] leading-relaxed">
              {isBn
                ? 'আমাদের সেবা, পণ্যের মান বা নতুন কোন ক্যাটাগরি যোগ করলে আপনার ভালো হবে—নিজের ভাষায় লিখে পাঠান।'
                : 'Tell us how we can improve, or suggest products and services you want added next.'}
            </p>
          </div>

          {/* Right Clean Flat Form */}
          <div className="bg-[#F3F4F6] border border-[#E5E7EB] rounded-[2px] p-5 sm:p-7">
            {submitted ? (
              <div className="py-6 text-center space-y-3">
                <div className="w-10 h-10 rounded-[2px] bg-[#E05248] text-white flex items-center justify-center mx-auto">
                  <Check className="w-5 h-5" />
                </div>
                <div className="space-y-1">
                  <p className="text-base font-bold text-[#1A1A1A]">
                    {isBn
                      ? 'ধন্যবাদ! আপনার মূল্যবান মতামত সংরক্ষিত হয়েছে।'
                      : 'Thank you! Your feedback has been saved.'}
                  </p>
                  <p className="text-xs sm:text-sm text-[#6B7280]">
                    {isBn
                      ? 'আপনার চাহিদা অনুযায়ী খুব শীঘ্রই নতুন পণ্য ও সেবা যুক্ত করার চেষ্টা করব।'
                      : 'We review every suggestion to prioritize what shoppers ask for most.'}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setSubmitted(false)}
                  className="inline-flex items-center justify-center min-h-[40px] px-4 py-2 text-xs font-bold uppercase tracking-wider text-[#1C1E21] bg-white border border-[#1C1E21] hover:bg-[#1C1E21] hover:text-white rounded-[2px] transition-colors mt-1"
                >
                  {isBn ? 'আরেকটি মতামত দিন' : 'Send Another'}
                </button>
              </div>
            ) : (
              <form onSubmit={handleSubmit} className="space-y-4" noValidate>
                <div className="flex items-start gap-2.5">
                  <MessageSquareHeart className="w-5 h-5 text-[#E05248] shrink-0 mt-0.5" />
                  <p className="text-xs sm:text-sm font-semibold text-[#1A1A1A] leading-snug">
                    {isBn
                      ? 'পছন্দের বিষয় বেছে নিন (ঐচ্ছিক)'
                      : 'Select topics you care about (optional)'}
                  </p>
                </div>

                <div className="flex flex-wrap gap-2">
                  {CUSTOMER_FEEDBACK_OPTIONS.map((opt) => {
                    const active = selectedIds.includes(opt.id);
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        aria-pressed={active}
                        onClick={() => toggleTopic(opt.id)}
                        className={`inline-flex items-center gap-1.5 px-3 py-2 min-h-[40px] text-xs font-semibold rounded-[2px] border transition-colors whitespace-nowrap ${
                          active
                            ? 'bg-[#1C1E21] text-white border-[#1C1E21]'
                            : 'bg-white text-[#1A1A1A] border-[#E5E7EB] hover:border-[#1C1E21]'
                        }`}
                      >
                        {active && <Check className="w-3.5 h-3.5 shrink-0" />}
                        <span>{isBn ? opt.labelBn : opt.labelEn}</span>
                      </button>
                    );
                  })}
                </div>

                <div className="space-y-1.5">
                  <label
                    htmlFor="home-feedback-name"
                    className="block text-xs font-semibold text-[#1A1A1A]"
                  >
                    {isBn ? 'আপনার নাম (ঐচ্ছিক)' : 'Your Name (optional)'}
                  </label>
                  <input
                    id="home-feedback-name"
                    type="text"
                    maxLength={80}
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder={isBn ? 'যেমন: রাকিবুল ইসলাম' : 'e.g. Rakibul Islam'}
                    className="w-full px-3.5 py-2.5 min-h-[44px] text-base sm:text-sm bg-white border border-[#E5E7EB] rounded-[2px] focus:border-[#1C1E21] focus:outline-none"
                  />
                </div>

                <div className="space-y-1.5">
                  <label
                    htmlFor="home-feedback-note"
                    className="block text-xs font-semibold text-[#1A1A1A]"
                  >
                    {isBn ? 'মতামত বা পরামর্শ' : 'Your Feedback or Suggestion'}
                  </label>
                  <textarea
                    id="home-feedback-note"
                    rows={3}
                    maxLength={500}
                    value={note}
                    onChange={(e) => {
                      setNote(e.target.value);
                      if (error) setError(null);
                    }}
                    placeholder={
                      isBn
                        ? 'আপনার পছন্দের পণ্য, সাইজ, ডেলিভারি বা যেকোনো পরামর্শ লিখুন...'
                        : 'Share product requests, sizing notes, delivery feedback, or any suggestion...'
                    }
                    className="w-full px-3.5 py-2.5 text-base sm:text-sm bg-white border border-[#E5E7EB] rounded-[2px] focus:border-[#1C1E21] focus:outline-none resize-y"
                  />
                </div>

                {error && (
                  <p role="alert" className="text-xs font-medium text-red-700">
                    {error}
                  </p>
                )}

                <div className="flex items-center justify-between gap-3 pt-1">
                  <span className="text-[11px] text-[#6B7280] font-mono tabular-nums">
                    {note.length}/500
                  </span>
                  <button
                    type="submit"
                    disabled={saving}
                    className="btn-cta-lift inline-flex items-center justify-center min-h-[44px] px-6 py-2.5 text-xs font-bold uppercase tracking-wider text-white bg-[#1C1E21] hover:bg-[#E05248] rounded-[2px] transition-colors disabled:opacity-60 whitespace-nowrap"
                  >
                    {saving
                      ? isBn
                        ? 'পাঠানো হচ্ছে...'
                        : 'Sending...'
                      : isBn
                        ? 'মতামত পাঠান'
                        : 'Send Feedback'}
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
