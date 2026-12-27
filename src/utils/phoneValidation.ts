const BN_TO_EN_DIGITS: Record<string, string> = {
  '০': '0',
  '১': '1',
  '২': '2',
  '৩': '3',
  '৪': '4',
  '৫': '5',
  '৬': '6',
  '৭': '7',
  '৮': '8',
  '৯': '9',
};

export function toEnglishDigits(raw: string): string {
  return raw.replace(/[০-৯]/g, (d) => BN_TO_EN_DIGITS[d] ?? d);
}

export function normalizeBdPhone(raw: string): string {
  return toEnglishDigits(raw).replace(/[\s-]/g, '');
}

export function isValidBdPhone(raw: string): boolean {
  return /^01[0-9]{9}$/.test(normalizeBdPhone(raw));
}
