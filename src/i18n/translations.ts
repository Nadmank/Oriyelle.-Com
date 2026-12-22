export type Language = 'en' | 'bn';

export interface StoreTranslations {
  brandName: string;
  nav: {
    backToStorefront: string;
    footerTagline: string;
  };
  clothingCatalog: {
    heroKicker: string;
    heroHeadline: string;
    heroSubcopy: string;
    heroPrimaryCta: string;
    heroSecondaryCta: string;
    sectionTitle: string;
    sectionSubtitle: string;
    paymentBanner: string;
    searchPlaceholder: string;
    resetFilters: string;
    emptyTitle: string;
    emptyBody: string;
    loadErrorTitle: string;
    retryBtn: string;
    availableLabel: string;
    outOfStockLabel: string;
    perYardSuffix: string;
    selectedYardsTotalLabel: string;
    widthLabel: string;
    fabricTypeLabel: string;
    shrinkageNoteLabel: string;
    ageRangeLabel: string;
    kidsSizeNote: string;
    sizesPrefix: string;
    colorsPrefix: string;
    orderBtn: string;
    trustCodTitle: string;
    trustCodBody: string;
    trustYardageTitle: string;
    trustYardageBody: string;
    trustDeliveryTitle: string;
    trustDeliveryBody: string;
  };
  orderModal: {
    clothingHeading: string;
    byPrefix: string;
    sizeLabel: string;
    colorLabel: string;
    quantityLabel: string;
    deliveryAreaLabel: string;
    customerNameLabel: string;
    customerNamePlaceholder: string;
    phoneLabel: string;
    phonePlaceholder: string;
    addressLabel: string;
    addressPlaceholder: string;
    clothingNotesLabel: string;
    clothingNotesPlaceholder: string;
    subtotalLabel: string;
    deliveryChargeLabel: string;
    totalAmountLabel: string;
    advanceHeading: string;
    advanceInstructionPrefix: string;
    advanceInstructionSuffix: string;
    advanceDueLabel: string;
    remainingOnDeliveryLabel: string;
    trxIdLabel: string;
    trxIdPlaceholder: string;
    codBannerTitle: string;
    codBannerBody: string;
    placeCodOrderBtn: string;
    submittingBtn: string;
    receiptTitle: string;
    receiptSubtitleClothing: string;
    orderNumberLabel: string;
    paymentSummaryLabel: string;
    closeBtn: string;
  };
}

export const TRANSLATIONS: Record<Language, StoreTranslations> = {
  bn: {
    brandName: 'Oriyelle.com',
    nav: {
      backToStorefront: 'দোকানে ফিরে যান',
      footerTagline: 'বাছাইকৃত পোশাক ও থান/গজ কাপড় · গাজীপুর ও ঢাকা',
    },
    clothingCatalog: {
      heroKicker: 'বাছাইকৃত ক্যাপসুল কালেকশন · গাজীপুর ও ঢাকা',
      heroHeadline: 'নিত্যদিনের আরাম ও রুচিশীল পোশাকের ঠিকানা।',
      heroSubcopy:
        'স্থানীয় শপ থেকে বাছাইকৃত রেডিমেড বোরকা, ওড়না, থ্রি-পিস, পাঞ্জাবি, বাচ্চাদের পোশাক এবং খাঁটি সুতি থান/গজ কাপড় এক জায়গায়।',
      heroPrimaryCta: 'কালেকশন দেখুন',
      heroSecondaryCta: 'থান/গজ কাপড়',
      sectionTitle: 'পোশাক ও থান/গজ কাপড় কালেকশন',
      sectionSubtitle:
        'থান/গজ কাপড়, রেডিমেড বোরকা ও ওড়না, মেয়েদের, ছেলেদের এবং বাচ্চাদের আরামদায়ক পোশাক।',
      paymentBanner:
        'রেডিমেড ও সাধারণ পোশাকে ক্যাশ অন ডেলিভারি (COD) · থান/গজ কাপড়ে ২৫% অগ্রিম',
      searchPlaceholder: 'পোশাক, কাপড় বা শপের নাম খুঁজুন...',
      resetFilters: 'ফিল্টার রিসেট করুন',
      emptyTitle: 'এই ক্যাটাগরিতে কোনো পণ্য পাওয়া যায়নি',
      emptyBody: 'অন্য ক্যাটাগরি বেছে নিন অথবা সার্চ পরিষ্কার করুন।',
      loadErrorTitle: 'পণ্য লোড করা যায়নি',
      retryBtn: 'আবার চেষ্টা করুন',
      availableLabel: 'স্টকে আছে',
      outOfStockLabel: 'স্টক শেষ',
      perYardSuffix: '/গজ',
      selectedYardsTotalLabel: 'বাছাইকৃত গজের মোট দাম',
      widthLabel: 'বহর',
      fabricTypeLabel: 'কাপড়ের ধরন',
      shrinkageNoteLabel: 'রঙ ও সঙ্কোচন নোট',
      ageRangeLabel: 'বয়স রেঞ্জ',
      kidsSizeNote: 'বাচ্চার গড়ন বড় হলে ১ ধাপ বড় মাপ নিন।',
      sizesPrefix: 'মাপ',
      colorsPrefix: 'রং',
      orderBtn: 'অর্ডার করুন',
      trustCodTitle: 'ক্যাশ অন ডেলিভারি (COD)',
      trustCodBody:
        'রেডিমেড ও সাধারণ পোশাকে কোনো অগ্রিম লাগবে না—হাতে পেয়ে মূল্য পরিশোধ করুন।',
      trustYardageTitle: 'পছন্দমতো গজ কাটিং',
      trustYardageBody:
        '২ থেকে ৩.৫ গজ পর্যন্ত বেছে নিন; ২৫% অগ্রিমে কাটিং নিশ্চিত ও পাশে কাছাকাছি দর্জির ঠিকানা।',
      trustDeliveryTitle: 'সহজ ডেলিভারি চার্জ',
      trustDeliveryBody:
        'গাজীপুরের ভেতরে ৳৬০ এবং গাজীপুরের বাইরে ৳১০০ ফ্ল্যাট ডেলিভারি চার্জ।',
    },
    orderModal: {
      clothingHeading: 'অর্ডার করুন',
      byPrefix: 'শপ:',
      sizeLabel: 'মাপ বেছে নিন',
      colorLabel: 'রং বেছে নিন',
      quantityLabel: 'পরিমাণ',
      deliveryAreaLabel: 'ডেলিভারি এলাকা',
      customerNameLabel: 'গ্রাহকের নাম',
      customerNamePlaceholder: 'আপনার পূর্ণ নাম লিখুন',
      phoneLabel: 'মোবাইল নম্বর',
      phonePlaceholder: '01XXXXXXXXX',
      addressLabel: 'পূর্ণ ডেলিভারি ঠিকানা',
      addressPlaceholder: 'বাসা, রোড, এলাকা / থানা',
      clothingNotesLabel: 'ডেলিভারি নোট / বিশেষ নির্দেশনা (ঐচ্ছিক)',
      clothingNotesPlaceholder: 'বাসার পরিচিতি বা মাপ সংক্রান্ত কোনো নোট',
      subtotalLabel: 'পণ্যের দাম',
      deliveryChargeLabel: 'ডেলিভারি চার্জ',
      totalAmountLabel: 'মোট দাম',
      advanceHeading: '২৫% অগ্রিম পেমেন্ট প্রয়োজন (বিকাশ / নগদ)',
      advanceInstructionPrefix: 'মোট বিলের ২৫% অগ্রিম টাকা',
      advanceInstructionSuffix: 'নম্বরে Send Money করে নিচে TrxID দিন।',
      advanceDueLabel: '২৫% অগ্রিম পরিশোধযোগ্য',
      remainingOnDeliveryLabel: 'ডেলিভারির সময় বাকি ৭৫%',
      trxIdLabel: 'বিকাশ / নগদ TrxID',
      trxIdPlaceholder: 'যেমন: BKH84A92XY',
      codBannerTitle: 'ক্যাশ অন ডেলিভারি (COD)',
      codBannerBody:
        'কোনো অগ্রিম টাকা লাগবে না। হাতে পণ্য পাওয়ার পর ডেলিভারি চার্জসহ সম্পূর্ণ বিল পরিশোধ করবেন।',
      placeCodOrderBtn: 'সরাসরি ওয়েবসাইটে COD অর্ডার দিন',
      submittingBtn: 'অর্ডার জমা হচ্ছে...',
      receiptTitle: 'অর্ডার নিশ্চিত হয়েছে',
      receiptSubtitleClothing:
        'ধন্যবাদ! আপনার অর্ডারটি সফলভাবে গৃহীত হয়েছে।',
      orderNumberLabel: 'অর্ডার নম্বর',
      paymentSummaryLabel: 'পেমেন্ট পদ্ধতি',
      closeBtn: 'সম্পন্ন',
    },
  },
  en: {
    brandName: 'Oriyelle.com',
    nav: {
      backToStorefront: 'Back to Storefront',
      footerTagline: 'Curated Clothing & Yardage Fabrics · Gazipur & Dhaka',
    },
    clothingCatalog: {
      heroKicker: 'Curated Capsule Collection · Gazipur & Dhaka',
      heroHeadline: 'Refined everyday apparel and pure yardage fabrics.',
      heroSubcopy:
        'Discover readymade borka, orna, three-piece sets, panjabis, kids wear, and breathable cotton yardage sourced from trusted local shops.',
      heroPrimaryCta: 'Explore Collection',
      heroSecondaryCta: 'Yardage Fabrics',
      sectionTitle: 'Clothing & Yardage Fabric Collection',
      sectionSubtitle:
        'Unstitched yardage fabrics, readymade borka/orna/three-piece sets, and apparel for women, men, and kids.',
      paymentBanner:
        'Cash on Delivery (COD) for readymade apparel · 25% advance for Yardage Fabric',
      searchPlaceholder: 'Search clothing, fabric, or shop...',
      resetFilters: 'Reset filters',
      emptyTitle: 'No items match this category',
      emptyBody: 'Try another category or clear your search.',
      loadErrorTitle: 'Could not load storefront items',
      retryBtn: 'Try again',
      availableLabel: 'In Stock',
      outOfStockLabel: 'Out of Stock',
      perYardSuffix: '/yd',
      selectedYardsTotalLabel: 'Selected Yardage Total',
      widthLabel: 'Width',
      fabricTypeLabel: 'Fabric',
      shrinkageNoteLabel: 'Color & Shrinkage',
      ageRangeLabel: 'Age Range',
      kidsSizeNote: 'Choose 1 size up if the child has a larger build.',
      sizesPrefix: 'Sizes',
      colorsPrefix: 'Colors',
      orderBtn: 'Order Now',
      trustCodTitle: 'Cash on Delivery (COD)',
      trustCodBody:
        'Pay zero advance on readymade clothing—settle the bill when your parcel arrives.',
      trustYardageTitle: 'Custom Yardage Cuts',
      trustYardageBody:
        'Select 2 to 3.5 yards with a 25% advance and nearby tailor addresses included.',
      trustDeliveryTitle: 'Flat Delivery Rates',
      trustDeliveryBody:
        '৳60 inside Gazipur and ৳100 outside Gazipur with direct confirmation.',
    },
    orderModal: {
      clothingHeading: 'Place Order',
      byPrefix: 'Shop:',
      sizeLabel: 'Select Size',
      colorLabel: 'Select Color',
      quantityLabel: 'Quantity',
      deliveryAreaLabel: 'Delivery Area',
      customerNameLabel: 'Full Name',
      customerNamePlaceholder: 'Enter recipient name',
      phoneLabel: 'Phone Number',
      phonePlaceholder: '01XXXXXXXXX',
      addressLabel: 'Full Delivery Address',
      addressPlaceholder: 'House, Road, Area / Thana',
      clothingNotesLabel: 'Delivery Note / Instructions (Optional)',
      clothingNotesPlaceholder: 'Landmark near address or sizing note',
      subtotalLabel: 'Item Subtotal',
      deliveryChargeLabel: 'Delivery Charge',
      totalAmountLabel: 'Total Amount',
      advanceHeading: '25% Advance Payment Required (bKash / Nagad)',
      advanceInstructionPrefix: 'Please Send Money (25% advance) to',
      advanceInstructionSuffix: 'and enter your Transaction ID below.',
      advanceDueLabel: '25% Advance Now',
      remainingOnDeliveryLabel: 'Remaining 75% on Delivery',
      trxIdLabel: 'bKash / Nagad TrxID',
      trxIdPlaceholder: 'e.g., BKH84A92XY',
      codBannerTitle: 'Cash on Delivery (COD)',
      codBannerBody:
        'No advance payment needed. Pay the full total in cash upon receiving your parcel.',
      placeCodOrderBtn: 'Confirm Website COD Order',
      submittingBtn: 'Placing Order...',
      receiptTitle: 'Order Confirmed',
      receiptSubtitleClothing:
        'Thank you! Your Cash on Delivery order is confirmed.',
      orderNumberLabel: 'Order ID',
      paymentSummaryLabel: 'Payment Method',
      closeBtn: 'Done',
    },
  },
};
