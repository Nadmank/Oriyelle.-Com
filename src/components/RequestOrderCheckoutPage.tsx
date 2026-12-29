import React, {useEffect, useMemo, useRef, useState} from 'react';
import {
  ArrowLeft,
  Camera,
  CheckCircle2,
  ImagePlus,
  Loader2,
  PhoneCall,
  RefreshCw,
  ShieldCheck,
  Trash2,
} from 'lucide-react';
import type {CustomOrderRequest} from '../types';
import type {Language} from '../i18n/translations';
import {useCart} from '../context/CartContext';
import {useCustomer} from '../context/CustomerContext';
import {submitCustomOrderRequestApi} from '../services/customerApi';
import {uploadProductImageToCloudinary} from '../utils/cloudinaryUpload';
import {resolveDeliveryChargeByAddress} from '../utils/deliveryRuleMatcher';
import {formatBdt} from '../utils/imageUtils';
import {isValidBdPhone, normalizeBdPhone} from '../utils/phoneValidation';
import {DeliveryLocationSelector} from './DeliveryLocationSelector';

interface RequestOrderCheckoutPageProps {
  lang: Language;
  onBackHome: () => void;
}

export function RequestOrderCheckoutPage({
  lang,
  onBackHome,
}: RequestOrderCheckoutPageProps) {
  const isBn = lang === 'bn';
  const {deliveryZones, defaultDeliveryCharge} = useCart();
  const {customer} = useCustomer();

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [imageUrl, setImageUrl] = useState('');
  const [localPreview, setLocalPreview] = useState('');
  const [uploading, setUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [uploadError, setUploadError] = useState<string | null>(null);

  const [customerName, setCustomerName] = useState(() => customer?.name || '');
  const [phoneNumber, setPhoneNumber] = useState(() => customer?.phone || '');
  const [fullAddress, setFullAddress] = useState('');
  const [note, setNote] = useState('');

  const [submitting, setSubmitting] = useState(false);
  const [phoneError, setPhoneError] = useState<string | null>(null);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [confirmedRequest, setConfirmedRequest] =
    useState<CustomOrderRequest | null>(null);

  useEffect(() => {
    if (!customer) return;
    setCustomerName((prev) => prev || customer.name);
    setPhoneNumber((prev) => prev || customer.phone);
  }, [customer]);

  useEffect(() => {
    return () => {
      if (localPreview && localPreview.startsWith('blob:')) {
        URL.revokeObjectURL(localPreview);
      }
    };
  }, [localPreview]);

  const addressDelivery = useMemo(
    () =>
      resolveDeliveryChargeByAddress({
        address: fullAddress,
        rules: deliveryZones,
        defaultCharge: defaultDeliveryCharge,
      }),
    [fullAddress, deliveryZones, defaultDeliveryCharge],
  );

  const handleFileSelected = async (
    event: React.ChangeEvent<HTMLInputElement>,
  ) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;

    if (localPreview && localPreview.startsWith('blob:')) {
      URL.revokeObjectURL(localPreview);
    }
    const previewUrl = URL.createObjectURL(file);
    setLocalPreview(previewUrl);
    setUploadError(null);
    setSubmitError(null);
    setUploading(true);
    setUploadProgress(5);

    try {
      const uploadedUrl = await uploadProductImageToCloudinary(
        file,
        (pct) => setUploadProgress(pct),
        'custom-request',
      );
      setImageUrl(uploadedUrl);
    } catch (err) {
      setImageUrl('');
      setUploadError(
        err instanceof Error
          ? err.message
          : isBn
            ? 'ছবি আপলোড করা যায়নি। আবার চেষ্টা করুন।'
            : 'Could not upload photo. Please try again.',
      );
    } finally {
      setUploading(false);
    }
  };

  const handleClearPhoto = () => {
    if (localPreview && localPreview.startsWith('blob:')) {
      URL.revokeObjectURL(localPreview);
    }
    setLocalPreview('');
    setImageUrl('');
    setUploadProgress(0);
    setUploadError(null);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitError(null);
    setPhoneError(null);

    if (uploading) {
      setSubmitError(
        isBn
          ? 'ছবি আপলোড শেষ হওয়া পর্যন্ত একটু অপেক্ষা করুন।'
          : 'Please wait for the photo upload to finish.',
      );
      return;
    }

    if (!imageUrl) {
      setSubmitError(
        isBn
          ? 'অনুগ্রহ করে পণ্যের একটি স্পষ্ট ছবি আপলোড করুন।'
          : 'Please upload a clear photo of the product.',
      );
      return;
    }

    if (customerName.trim().length < 2) {
      setSubmitError(
        isBn ? 'আপনার নাম লিখুন।' : 'Please enter your full name.',
      );
      return;
    }

    const normalizedPhone = normalizeBdPhone(phoneNumber);
    if (!isValidBdPhone(normalizedPhone)) {
      setPhoneError(
        isBn
          ? 'সঠিক ১১ সংখ্যার বাংলাদেশি মোবাইল নম্বর দিন (01XXXXXXXXX)।'
          : 'Enter a valid 11-digit Bangladeshi mobile number (01XXXXXXXXX).',
      );
      return;
    }

    if (fullAddress.trim().length < 5) {
      setSubmitError(
        isBn
          ? 'ডেলিভারির সম্পূর্ণ ঠিকানা লিখুন।'
          : 'Please enter your complete delivery address.',
      );
      return;
    }

    setSubmitting(true);
    try {
      const created = await submitCustomOrderRequestApi({
        imageUrl,
        customerName: customerName.trim(),
        phoneNumber: normalizedPhone,
        fullAddress: fullAddress.trim(),
        note: note.trim() || undefined,
      });
      setConfirmedRequest(created);
      window.scrollTo({top: 0, behavior: 'smooth'});
    } catch (err) {
      setSubmitError(
        err instanceof Error
          ? err.message
          : isBn
            ? 'অর্ডার রিকোয়েস্ট পাঠানো যায়নি। আবার চেষ্টা করুন।'
            : 'Could not submit request. Please try again.',
      );
    } finally {
      setSubmitting(false);
    }
  };

  const resetForAnother = () => {
    handleClearPhoto();
    setNote('');
    setSubmitError(null);
    setPhoneError(null);
    setConfirmedRequest(null);
  };

  if (confirmedRequest) {
    return (
      <div className="max-w-2xl mx-auto py-4 sm:py-8">
        <div className="bg-white border border-[#E5E7EB] rounded-[2px] p-6 sm:p-8 space-y-6">
          <div className="flex flex-col items-center text-center space-y-3">
            <div className="w-12 h-12 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-700 flex items-center justify-center">
              <CheckCircle2 className="w-6 h-6" />
            </div>
            <div className="space-y-1">
              <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#6B7280] font-mono tabular-nums">
                {confirmedRequest.requestNumber}
              </p>
              <h1 className="font-display text-2xl sm:text-3xl font-bold text-[#111111] text-balance">
                {isBn
                  ? 'আপনার অর্ডার রিকোয়েস্ট সফলভাবে জমা হয়েছে!'
                  : 'Your Order Request Has Been Received!'}
              </h1>
              <p className="text-sm text-[#4B5563] max-w-md mx-auto leading-relaxed">
                {isBn
                  ? 'আমাদের টিম আপনার ছবিটি যাচাই করে খুব শীঘ্রই ফোনে বা হোয়াটসঅ্যাপে পণ্যের দাম ও ডেলিভারির সময় জানিয়ে দেবে।'
                  : 'Our team will verify availability from your photo and call you shortly to confirm the product price before shipping.'}
              </p>
            </div>
          </div>

          <div className="border-t border-b border-[#E5E7EB] py-5 grid grid-cols-1 sm:grid-cols-[120px_1fr] gap-4 items-start">
            <div className="w-full sm:w-[120px] aspect-square bg-[#F9FAFB] border border-[#E5E7EB] rounded-[2px] overflow-hidden">
              <img
                src={confirmedRequest.imageUrl}
                alt={isBn ? 'রিকোয়েস্ট করা পণ্যের ছবি' : 'Requested item photo'}
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover"
              />
            </div>
            <div className="space-y-2 text-xs sm:text-sm">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[#6B7280]">
                  {isBn ? 'গ্রাহকের নাম' : 'Name'}
                </span>
                <span className="font-semibold text-[#111111]">
                  {confirmedRequest.customerName}
                </span>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-[#6B7280]">
                  {isBn ? 'মোবাইল নম্বর' : 'Phone'}
                </span>
                <span className="font-mono tabular-nums font-semibold text-[#111111]">
                  {confirmedRequest.phoneNumber}
                </span>
              </div>
              <div className="flex items-start justify-between gap-4">
                <span className="text-[#6B7280] shrink-0">
                  {isBn ? 'ঠিকানা' : 'Address'}
                </span>
                <span className="text-right text-[#111111]">
                  {confirmedRequest.fullAddress}
                </span>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-[#6B7280]">
                  {isBn ? 'সম্ভাব্য ডেলিভারি চার্জ' : 'Est. Delivery'}
                </span>
                <span className="font-mono tabular-nums font-semibold text-[#111111]">
                  {formatBdt(confirmedRequest.estimatedDeliveryCharge)}
                </span>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-[#6B7280]">
                  {isBn ? 'পণ্যের দাম' : 'Product Price'}
                </span>
                <span className="font-semibold text-[#E05344]">
                  {isBn
                    ? 'যাচাই করে ফোনে জানানো হবে'
                    : 'Confirmed by phone'}
                </span>
              </div>
              {confirmedRequest.note && (
                <div className="pt-1 text-xs text-[#4B5563]">
                  <span className="font-semibold text-[#111111]">
                    {isBn ? 'বিবরণ: ' : 'Note: '}
                  </span>
                  {confirmedRequest.note}
                </div>
              )}
            </div>
          </div>

          <div className="flex flex-col sm:flex-row gap-3">
            <button
              type="button"
              onClick={resetForAnother}
              className="flex-1 min-h-[44px] px-5 py-2.5 text-xs font-bold uppercase tracking-wider bg-white border border-[#18181B] text-[#18181B] hover:bg-[#18181B] hover:text-white rounded-[2px] transition-colors cursor-pointer whitespace-nowrap"
            >
              {isBn ? 'আরেকটি পণ্যের ছবি দিন' : 'Request Another Item'}
            </button>
            <button
              type="button"
              onClick={onBackHome}
              className="flex-1 min-h-[44px] px-5 py-2.5 text-xs font-bold uppercase tracking-wider bg-[#E05344] hover:bg-[#C9433A] text-white rounded-[2px] transition-colors cursor-pointer whitespace-nowrap"
            >
              {isBn ? 'হোমপেজে ফিরে যান' : 'Back to Storefront'}
            </button>
          </div>
        </div>
      </div>
    );
  }

  const displayImage = imageUrl || localPreview;

  return (
    <div className="max-w-5xl mx-auto py-3 sm:py-6 space-y-6">
      <div className="flex items-center justify-between gap-4">
        <button
          type="button"
          onClick={onBackHome}
          className="inline-flex items-center gap-2 text-xs font-semibold text-[#52525B] hover:text-[#111111] transition-colors min-h-[40px] cursor-pointer whitespace-nowrap"
        >
          <ArrowLeft className="w-4 h-4 shrink-0" />
          <span>{isBn ? 'হোমপেজে ফিরে যান' : 'Back to Home'}</span>
        </button>
      </div>

      <div className="space-y-1.5 border-b border-[#E5E7EB] pb-5">
        <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#E05344]">
          {isBn ? 'স্পেশাল অর্ডার সার্ভিস' : 'Custom Sourcing Checkout'}
        </p>
        <h1 className="font-display text-2xl sm:text-3xl font-bold text-[#111111] tracking-tight text-balance">
          {isBn
            ? 'Request for an order — ছবি দিয়ে অর্ডার করুন'
            : 'Request for an order — Upload Product Photo'}
        </h1>
        <p className="text-sm text-[#52525B] max-w-2xl leading-relaxed">
          {isBn
            ? 'আপনার পছন্দের পণ্যের ছবি, নাম ও ঠিকানা দিন। আমাদের টিম দাম ও প্রাপ্যতা যাচাই করে ফোনে আপনাকে জানিয়ে দেবে।'
            : 'Upload a photo of the item you want along with your name and delivery address. We will check availability and confirm the price by phone.'}
        </p>
      </div>

      <form
        onSubmit={handleSubmit}
        noValidate
        className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8 items-start"
      >
        {/* Left Column: Photo Upload + Customer Details */}
        <div className="lg:col-span-7 space-y-6">
          {/* 1. Photo Upload Card */}
          <div className="bg-white border border-[#E5E7EB] rounded-[2px] p-5 sm:p-6 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-sm font-bold text-[#111111]">
                {isBn ? '১. পণ্যের ছবি আপলোড করুন *' : '1. Upload Product Photo *'}
              </h2>
              {imageUrl && !uploading && (
                <span className="text-[11px] font-semibold text-emerald-700 inline-flex items-center gap-1">
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  <span>{isBn ? 'আপলোড সম্পন্ন' : 'Uploaded'}</span>
                </span>
              )}
            </div>

            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              onChange={handleFileSelected}
              className="hidden"
            />

            {displayImage ? (
              <div className="space-y-3">
                <div className="relative w-full max-w-sm aspect-[4/3] bg-[#F8FAFC] border border-[#E5E7EB] rounded-[2px] overflow-hidden">
                  <img
                    src={displayImage}
                    alt={isBn ? 'আপলোড করা পণ্যের ছবি' : 'Uploaded product'}
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-contain"
                  />
                  {uploading && (
                    <div className="absolute inset-0 bg-white/85 flex flex-col items-center justify-center gap-2 p-4">
                      <Loader2 className="w-6 h-6 animate-spin text-[#E05344]" />
                      <p className="text-xs font-semibold text-[#111111] font-mono tabular-nums">
                        {isBn
                          ? `ছবি আপলোড হচ্ছে... ${uploadProgress}%`
                          : `Uploading photo... ${uploadProgress}%`}
                      </p>
                      <div className="w-40 h-1.5 bg-[#E5E7EB] rounded-full overflow-hidden">
                        <div
                          className="h-full bg-[#E05344] transition-all duration-150"
                          style={{width: `${uploadProgress}%`}}
                        />
                      </div>
                    </div>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-2.5">
                  <button
                    type="button"
                    disabled={uploading}
                    onClick={() => fileInputRef.current?.click()}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[40px] text-xs font-semibold text-[#111111] bg-white border border-[#D4D4D4] hover:border-[#111111] rounded-[2px] transition-colors cursor-pointer disabled:opacity-50 whitespace-nowrap"
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                    <span>{isBn ? 'ছবি পরিবর্তন করুন' : 'Change Photo'}</span>
                  </button>
                  <button
                    type="button"
                    disabled={uploading}
                    onClick={handleClearPhoto}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[40px] text-xs font-semibold text-rose-700 bg-white border border-rose-200 hover:bg-rose-50 rounded-[2px] transition-colors cursor-pointer disabled:opacity-50 whitespace-nowrap"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>{isBn ? 'মুছুন' : 'Remove'}</span>
                  </button>
                </div>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="w-full border border-dashed border-[#CBD5E1] hover:border-[#111111] bg-[#FAFAFA] hover:bg-[#F3F4F6] rounded-[2px] px-4 py-8 text-center transition-colors cursor-pointer flex flex-col items-center justify-center gap-2.5"
              >
                <div className="w-11 h-11 rounded-full bg-white border border-[#E5E7EB] flex items-center justify-center text-[#111111]">
                  <ImagePlus className="w-5 h-5" />
                </div>
                <div className="space-y-1">
                  <p className="text-sm font-semibold text-[#111111]">
                    {isBn
                      ? 'গ্যালারি থেকে ছবি বাছাই করুন বা ছবি তুলুন'
                      : 'Choose a photo from gallery or take a picture'}
                  </p>
                  <p className="text-xs text-[#6B7280]">
                    {isBn
                      ? 'স্ক্রিনশট বা যেকোনো স্পষ্ট পণ্যের ছবি দেওয়া যাবে (JPG, PNG, WebP)'
                      : 'Screenshots or clear photos supported (JPG, PNG, WebP)'}
                  </p>
                </div>
                <span className="inline-flex items-center gap-1.5 mt-1 px-4 py-2 min-h-[40px] bg-[#111111] text-white text-xs font-semibold rounded-[2px]">
                  <Camera className="w-3.5 h-3.5" />
                  <span>{isBn ? 'ছবি আপলোড করুন' : 'Upload Photo'}</span>
                </span>
              </button>
            )}

            {uploadError && (
              <p role="alert" className="text-xs font-medium text-rose-700">
                {uploadError}
              </p>
            )}
          </div>

          {/* 2. Customer Information & Delivery Address */}
          <div className="bg-white border border-[#E5E7EB] rounded-[2px] p-5 sm:p-6 space-y-4">
            <h2 className="text-sm font-bold text-[#111111]">
              {isBn ? '২. আপনার নাম, ফোন ও ঠিকানা' : '2. Contact & Delivery Details'}
            </h2>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <label
                  htmlFor="req-customer-name"
                  className="block text-xs font-semibold text-[#1A1A1A]"
                >
                  {isBn ? 'আপনার নাম *' : 'Full Name *'}
                </label>
                <input
                  id="req-customer-name"
                  type="text"
                  required
                  maxLength={80}
                  value={customerName}
                  onChange={(e) => setCustomerName(e.target.value)}
                  placeholder={isBn ? 'যেমন: নাফিসা রহমান' : 'e.g. Nafisa Rahman'}
                  className="w-full px-3.5 py-2.5 min-h-[44px] text-base sm:text-sm bg-white border border-[#E5E7EB] rounded-[2px] text-[#1A1A1A] placeholder:text-gray-400 focus:border-[#1C1E21] focus:outline-none"
                />
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="req-customer-phone"
                  className="block text-xs font-semibold text-[#1A1A1A]"
                >
                  {isBn ? 'মোবাইল নম্বর *' : 'Mobile Number *'}
                </label>
                <input
                  id="req-customer-phone"
                  type="tel"
                  required
                  inputMode="tel"
                  value={phoneNumber}
                  onChange={(e) => {
                    setPhoneNumber(e.target.value);
                    if (phoneError) setPhoneError(null);
                  }}
                  placeholder="01XXXXXXXXX"
                  className="w-full px-3.5 py-2.5 min-h-[44px] text-base sm:text-sm font-mono bg-white border border-[#E5E7EB] rounded-[2px] text-[#1A1A1A] placeholder:text-gray-400 focus:border-[#1C1E21] focus:outline-none"
                />
                {phoneError && (
                  <p role="alert" className="text-xs font-medium text-rose-700">
                    {phoneError}
                  </p>
                )}
              </div>
            </div>

            <DeliveryLocationSelector
              lang={lang}
              fullAddress={fullAddress}
              addressDelivery={addressDelivery}
              onAddressChange={setFullAddress}
            />

            <div className="space-y-1.5">
              <label
                htmlFor="req-product-note"
                className="block text-xs font-semibold text-[#1A1A1A]"
              >
                {isBn
                  ? 'পণ্যের সাইজ, রং, পরিমাণ বা অতিরিক্ত তথ্য (ঐচ্ছিক)'
                  : 'Size, color, quantity, or extra details (optional)'}
              </label>
              <textarea
                id="req-product-note"
                rows={3}
                maxLength={500}
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder={
                  isBn
                    ? 'যেমন: কালো রঙের ৪২ সাইজ জুতা, ২ পিস লাগবে বা নির্দিষ্ট কোনো ব্র্যান্ড হলে লিখুন...'
                    : 'e.g. Black color, size 42, quantity 2, or preferred brand...'
                }
                className="w-full px-3.5 py-2.5 text-base sm:text-sm bg-white border border-[#E5E7EB] rounded-[2px] text-[#1A1A1A] placeholder:text-gray-400 focus:border-[#1C1E21] focus:outline-none resize-y"
              />
            </div>
          </div>
        </div>

        {/* Right Column: Price Confirmation & Submit Summary */}
        <div className="lg:col-span-5 bg-white border border-[#E5E7EB] rounded-[2px] p-5 sm:p-6 space-y-5 lg:sticky lg:top-24">
          <h2 className="text-sm font-bold text-[#111111] border-b border-[#E5E7EB] pb-3">
            {isBn ? 'অর্ডার রিকোয়েস্ট সারসংক্ষেপ' : 'Order Request Summary'}
          </h2>

          <div className="bg-[#FAFAFA] border border-[#E5E7EB] rounded-[2px] p-4 space-y-2">
            <div className="flex items-start gap-2.5">
              <PhoneCall className="w-4 h-4 text-[#E05344] shrink-0 mt-0.5" />
              <div className="space-y-1">
                <p className="text-xs font-bold text-[#111111]">
                  {isBn
                    ? 'দাম যাচাই করে পরে ফোনে জানানো হবে'
                    : 'Price confirmed by phone after review'}
                </p>
                <p className="text-xs text-[#52525B] leading-relaxed">
                  {isBn
                    ? 'আপনার পাঠানো ছবি অনুযায়ী পণ্যের আসল দাম ও স্টক যাচাই করে আমরা ফোন করব। আপনার সম্মতি পেলেই অর্ডার কনফার্ম করা হবে।'
                    : 'After checking availability and market pricing for your uploaded photo, our team will call to confirm the final price before shipping.'}
                </p>
              </div>
            </div>
          </div>

          <div className="space-y-2.5 text-xs sm:text-sm">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[#52525B]">
                {isBn ? 'পণ্যের দাম' : 'Product Price'}
              </span>
              <span className="font-semibold text-[#111111]">
                {isBn ? 'যাচাইয়ের পর ফোনে জানানো হবে' : 'TBD (Confirmed via call)'}
              </span>
            </div>
            <div className="flex items-center justify-between gap-2">
              <span className="text-[#52525B]">
                {isBn ? 'সম্ভাব্য ডেলিভারি চার্জ' : 'Est. Delivery Charge'}
              </span>
              <span className="font-mono tabular-nums font-bold text-[#111111]">
                {fullAddress.trim()
                  ? formatBdt(addressDelivery.charge)
                  : isBn
                    ? 'ঠিকানা দিন'
                    : 'Enter address'}
              </span>
            </div>
            <div className="flex items-center justify-between gap-2 pt-2 border-t border-[#E5E7EB]">
              <span className="text-[#52525B]">
                {isBn ? 'পেমেন্ট পদ্ধতি' : 'Payment'}
              </span>
              <span className="font-semibold text-[#111111]">
                {isBn ? 'ক্যাশ অন ডেলিভারি (COD)' : 'Cash on Delivery'}
              </span>
            </div>
          </div>

          {submitError && (
            <div
              role="alert"
              className="bg-rose-50 border border-rose-200 text-rose-800 text-xs px-3.5 py-2.5 rounded-[2px]"
            >
              {submitError}
            </div>
          )}

          <button
            type="submit"
            disabled={submitting || uploading}
            className="w-full min-h-[46px] px-5 py-3 bg-[#E05344] hover:bg-[#C9433A] text-white text-xs sm:text-sm font-bold uppercase tracking-wider rounded-[2px] transition-colors cursor-pointer disabled:opacity-60 flex items-center justify-center gap-2 whitespace-nowrap"
          >
            {submitting && <Loader2 className="w-4 h-4 animate-spin" />}
            <span>
              {submitting
                ? isBn
                  ? 'রিকোয়েস্ট পাঠানো হচ্ছে...'
                  : 'Submitting...'
                : isBn
                  ? 'অর্ডার রিকোয়েস্ট পাঠান'
                  : 'Submit Order Request'}
            </span>
          </button>

          <p className="text-[11px] text-[#6B7280] flex items-center justify-center gap-1.5 text-center">
            <ShieldCheck className="w-3.5 h-3.5 text-[#111111] shrink-0" />
            <span>
              {isBn
                ? 'আগে থেকে কোনো টাকা দিতে হবে না — পণ্য হাতে পেয়ে পরিশোধ করুন।'
                : 'No advance payment required — pay after price confirmation & delivery.'}
            </span>
          </p>
        </div>
      </form>
    </div>
  );
}
