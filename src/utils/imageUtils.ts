export async function compressImageFile(
  file: File,
  maxWidth = 600,
  quality = 0.7,
): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Failed to read image file.'));
    reader.onload = () => {
      const result = reader.result;
      if (typeof result !== 'string') {
        reject(new Error('Invalid image data.'));
        return;
      }

      const img = new Image();
      img.onerror = () => reject(new Error('Unsupported image format.'));
      img.onload = () => {
        const scale = img.width > maxWidth ? maxWidth / img.width : 1;
        const width = Math.max(1, Math.round(img.width * scale));
        const height = Math.max(1, Math.round(img.height * scale));

        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(result);
          return;
        }
        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(0, 0, width, height);
        ctx.drawImage(img, 0, 0, width, height);
        resolve(canvas.toDataURL('image/jpeg', quality));
      };
      img.src = result;
    };
    reader.readAsDataURL(file);
  });
}

export function formatBdt(amount: number): string {
  return `৳${Math.round(amount).toLocaleString('en-IN')}`;
}

export function getDiscountPercent(
  price: number,
  originalPrice?: number,
): number {
  if (
    typeof originalPrice !== 'number' ||
    !Number.isFinite(originalPrice) ||
    originalPrice <= price ||
    price <= 0
  ) {
    return 0;
  }
  return Math.round(((originalPrice - price) / originalPrice) * 100);
}

export function formatDiscountLabel(percent: number, lang: 'bn' | 'en'): string {
  if (percent <= 0) return '';
  if (lang === 'bn') {
    const bnDigits = String(percent).replace(/\d/g, (d) => '০১২৩৪৫৬৭৮৯'[Number(d)]);
    return `${bnDigits}% ছাড়`;
  }
  return `${percent}% OFF`;
}

export function getMinDeliveryDate(): string {
  const tomorrow = new Date();
  tomorrow.setDate(tomorrow.getDate() + 1);
  const year = tomorrow.getFullYear();
  const month = String(tomorrow.getMonth() + 1).padStart(2, '0');
  const day = String(tomorrow.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function formatReadableDate(dateStr: string): string {
  if (!dateStr) return '—';
  const parts = dateStr.split('-').map(Number);
  if (parts.length !== 3 || parts.some(Number.isNaN)) return dateStr;
  const date = new Date(parts[0], parts[1] - 1, parts[2]);
  return date.toLocaleDateString('en-GB', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

export function optimizeCloudinaryImageUrl(
  url: string,
  maxWidth = 720,
): string {
  if (!url) return url;
  const marker = '/image/upload/';
  if (!url.includes('res.cloudinary.com') || !url.includes(marker)) {
    return url;
  }
  const idx = url.indexOf(marker);
  const prefix = url.slice(0, idx + marker.length);
  const rest = url.slice(idx + marker.length);
  // Skip if a transformation segment is already present before the version or filename
  const firstSegment = rest.split('/')[0] || '';
  if (
    firstSegment.includes('f_auto') ||
    firstSegment.includes('q_auto') ||
    firstSegment.includes('w_') ||
    firstSegment.includes('c_')
  ) {
    return url;
  }
  const safeWidth = Math.max(120, Math.min(1600, Math.round(maxWidth)));
  return `${prefix}f_auto,q_auto,w_${safeWidth},c_limit/${rest}`;
}

