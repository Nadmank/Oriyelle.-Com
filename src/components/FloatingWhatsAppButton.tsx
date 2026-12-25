import {MessageCircle} from 'lucide-react';
import {ORDER_PHONE} from '../types';
import type {Language} from '../i18n/translations';

interface FloatingWhatsAppButtonProps {
  lang: Language;
}

export function FloatingWhatsAppButton({lang}: FloatingWhatsAppButtonProps) {
  const cleanPhone = ORDER_PHONE.replace(/[^0-9]/g, '');
  const whatsappPhone = cleanPhone.startsWith('880')
    ? cleanPhone
    : cleanPhone.startsWith('0')
      ? `88${cleanPhone}`
      : `880${cleanPhone}`;

  const prefill =
    lang === 'bn'
      ? 'হ্যালো Oriyelle.com! আমার একটি প্রশ্ন বা মতামত আছে।'
      : 'Hello Oriyelle.com! I have a question or feedback.';
  const href = `https://wa.me/${whatsappPhone}?text=${encodeURIComponent(prefill)}`;

  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      aria-label={
        lang === 'bn'
          ? 'WhatsApp-এ সরাসরি প্রশ্ন বা মতামত পাঠান'
          : 'Send a question or feedback on WhatsApp'
      }
      title={
        lang === 'bn'
          ? 'WhatsApp-এ মেসেজ বা ভয়েস পাঠান'
          : 'Message or voice note on WhatsApp'
      }
      className="fixed bottom-4 right-4 z-40 w-12 h-12 hidden md:inline-flex items-center justify-center rounded-full bg-emerald-600 hover:bg-emerald-700 text-white shadow-lg transition-transform duration-150 hover:scale-105"
    >
      <MessageCircle className="w-5 h-5 shrink-0" />
    </a>
  );
}
