const CLOUDINARY_CLOUD_NAME = 'vgwrkect';
const CLOUDINARY_UPLOAD_PRESET = 'varbomne';
const CLOUDINARY_UPLOAD_URL = `https://api.cloudinary.com/v1_1/${CLOUDINARY_CLOUD_NAME}/image/upload`;

/**
 * Resizes an image file via an offscreen HTML5 <canvas> to a maximum width of
 * 800px (preserving aspect ratio) and exports it as a JPEG blob at 0.8 quality.
 */
export async function compressImageToJpegBlob(
  file: File,
  maxWidth = 800,
  quality = 0.8,
): Promise<Blob> {
  if (!file.type.startsWith('image/')) {
    throw new Error('অনুগ্রহ করে একটি সঠিক ছবির ফাইল বেছে নিন।');
  }

  const objectUrl = URL.createObjectURL(file);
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

    // Fill white background so transparent PNGs become clean JPEGs
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, targetWidth, targetHeight);
    ctx.drawImage(img, 0, 0, targetWidth, targetHeight);

    const blob = await new Promise<Blob>((resolve, reject) => {
      canvas.toBlob(
        (result) => {
          if (result) {
            resolve(result);
          } else {
            reject(new Error('ছবি JPEG ফরম্যাটে রূপান্তর করা যায়নি।'));
          }
        },
        'image/jpeg',
        quality,
      );
    });

    return blob;
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

/**
 * Compresses the selected image and uploads it directly to Cloudinary
 * using the unsigned upload preset "varbomne".
 */
export async function uploadProductImageToCloudinary(
  file: File,
  onProgress?: (percent: number) => void,
): Promise<string> {
  if (onProgress) onProgress(10);
  const compressedBlob = await compressImageToJpegBlob(file, 800, 0.8);
  if (onProgress) onProgress(30);
  const safeName = (file.name || 'product').replace(/\.[^/.]+$/, '');
  const formData = new FormData();
  formData.append('file', compressedBlob, `${safeName}.jpg`);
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
      if (xhr.status < 200 || xhr.status >= 300 || typeof data.secure_url !== 'string') {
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
