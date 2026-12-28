const CLOUDINARY_CLOUD_NAME = 'vgwrkect';
const CLOUDINARY_UPLOAD_PRESET = 'varbomne';
const CLOUDINARY_UPLOAD_URL = `https://api.cloudinary.com/v1_1/${CLOUDINARY_CLOUD_NAME}/image/upload`;

export interface CompressedImageResult {
  blob: Blob;
  mimeType: 'image/webp' | 'image/jpeg';
  extension: 'webp' | 'jpg';
  width: number;
  height: number;
}

/**
 * Checks whether the current browser canvas supports WebP encoding cleanly.
 * Some older iOS Safari versions silently fall back to PNG when given 'image/webp'.
 */
function encodeCanvasSmart(
  canvas: HTMLCanvasElement,
  quality: number,
): Promise<{blob: Blob; mimeType: 'image/webp' | 'image/jpeg'; extension: 'webp' | 'jpg'}> {
  return new Promise((resolve, reject) => {
    const fallbackToJpeg = () => {
      canvas.toBlob(
        (jpgBlob) => {
          if (jpgBlob) {
            resolve({blob: jpgBlob, mimeType: 'image/jpeg', extension: 'jpg'});
          } else {
            reject(new Error('ছবি কম্প্রেস করা সম্ভব হয়নি।'));
          }
        },
        'image/jpeg',
        quality,
      );
    };

    try {
      canvas.toBlob(
        (webpBlob) => {
          if (webpBlob && webpBlob.type === 'image/webp' && webpBlob.size > 0) {
            resolve({blob: webpBlob, mimeType: 'image/webp', extension: 'webp'});
          } else {
            fallbackToJpeg();
          }
        },
        'image/webp',
        quality,
      );
    } catch {
      fallbackToJpeg();
    }
  });
}

/**
 * Resizes an image File or Blob proportionally to maxWidth (default 1200px)
 * and exports a crisp WebP (with JPEG fallback) at 0.82 quality.
 * Typically shrinks 3–5 MB phone photos to < 250 KB with lossless-looking clarity.
 */
export async function compressImageSmartBlob(
  source: File | Blob,
  maxWidth = 1200,
  quality = 0.82,
): Promise<CompressedImageResult> {
  if (source.type && !source.type.startsWith('image/')) {
    throw new Error('অনুগ্রহ করে একটি সঠিক ছবির ফাইল বেছে নিন।');
  }

  const objectUrl = URL.createObjectURL(source);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const image = new Image();
      image.onload = () => resolve(image);
      image.onerror = () =>
        reject(new Error('ছবিটি পড়া যায়নি। অন্য একটি ছবি চেষ্টা করুন।'));
      image.src = objectUrl;
    });

    const naturalWidth = img.naturalWidth || img.width;
    const naturalHeight = img.naturalHeight || img.height;
    if (!naturalWidth || !naturalHeight) {
      throw new Error('ছবির সাইজ শনাক্ত করা যায়নি।');
    }

    const scale = naturalWidth > maxWidth ? maxWidth / naturalWidth : 1;
    const targetWidth = Math.max(1, Math.round(naturalWidth * scale));
    const targetHeight = Math.max(1, Math.round(naturalHeight * scale));

    const canvas = document.createElement('canvas');
    canvas.width = targetWidth;
    canvas.height = targetHeight;

    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('ছবি কম্প্রেস করা সম্ভব হয়নি।');
    }

    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, targetWidth, targetHeight);
    ctx.drawImage(img, 0, 0, targetWidth, targetHeight);

    const encoded = await encodeCanvasSmart(canvas, quality);
    return {
      ...encoded,
      width: targetWidth,
      height: targetHeight,
    };
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

/**
 * Backward-compatible alias preserved for callers importing compressImageToJpegBlob.
 */
export async function compressImageToJpegBlob(
  file: File,
  maxWidth = 1200,
  quality = 0.82,
): Promise<Blob> {
  const result = await compressImageSmartBlob(file, maxWidth, quality);
  return result.blob;
}

/**
 * Compresses the selected image/blob (maxWidth: 1200px, WebP @ 0.82 with JPEG fallback)
 * and uploads it directly to Cloudinary (vgwrkect) using unsigned preset "varbomne".
 */
export async function uploadProductImageToCloudinary(
  source: File | Blob,
  onProgress?: (percent: number) => void,
  fileNameHint = 'product',
): Promise<string> {
  if (onProgress) onProgress(10);
  const compressed = await compressImageSmartBlob(source, 1200, 0.82);
  if (onProgress) onProgress(30);

  const rawName = source instanceof File && source.name ? source.name : fileNameHint;
  const safeName = rawName.replace(/\.[^/.]+$/, '') || 'product';
  const formData = new FormData();
  formData.append('file', compressed.blob, `${safeName}.${compressed.extension}`);
  formData.append('upload_preset', CLOUDINARY_UPLOAD_PRESET);

  return new Promise<string>((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('POST', CLOUDINARY_UPLOAD_URL, true);

    xhr.upload.onprogress = (event) => {
      if (event.lengthComputable && onProgress) {
        const ratio = event.loaded / event.total;
        onProgress(Math.min(98, Math.round(30 + ratio * 68)));
      }
    };

    xhr.onerror = () => {
      reject(
        new Error(
          'ইন্টারনেট সংযোগের সমস্যা হয়েছে। ছবি আপলোড করা যায়নি, আবার চেষ্টা করুন।',
        ),
      );
    };

    xhr.onload = () => {
      let data: Record<string, unknown> = {};
      try {
        data = JSON.parse(xhr.responseText || '{}') as Record<string, unknown>;
      } catch {
        // Non-JSON error body handled below
      }
      if (
        xhr.status < 200 ||
        xhr.status >= 300 ||
        typeof data.secure_url !== 'string'
      ) {
        const apiErr =
          typeof data.error === 'object' &&
          data.error !== null &&
          typeof (data.error as Record<string, unknown>).message === 'string'
            ? String((data.error as Record<string, unknown>).message)
            : '';
        reject(
          new Error(
            apiErr
              ? `ছবি আপলোড ব্যর্থ হয়েছে: ${apiErr}`
              : 'Cloudinary-তে ছবি আপলোড করা যায়নি। আবার চেষ্টা করুন।',
          ),
        );
        return;
      }
      if (onProgress) onProgress(100);
      resolve(data.secure_url);
    };

    xhr.send(formData);
  });
}
