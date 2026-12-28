export type BackdropPreset = 'auto' | 'white' | 'gray' | 'cream' | 'original';

export interface SuggestedBackdrop {
  hex: string;
  labelBn: string;
  labelEn: string;
  reasonBn: string;
  reasonEn: string;
}

export interface StudioCleanResult {
  blob: Blob;
  backdrop: SuggestedBackdrop;
  usedFallbackLightOnly: boolean;
  warningBn?: string;
  warningEn?: string;
}

export const IMGLY_PUBLIC_PATH =
  'https://staticimgly.com/@imgly/background-removal-data/1.7.0/dist/';

export const STUDIO_LIGHT_FILTER =
  'brightness(1.04) contrast(1.05) saturate(1.02)';

export const BACKDROP_SWATCHES: Record<
  Exclude<BackdropPreset, 'auto' | 'original'>,
  {hex: string; labelBn: string; labelEn: string}
> = {
  white: {hex: '#FFFFFF', labelBn: 'সাদা', labelEn: 'White'},
  gray: {hex: '#E6E9EE', labelBn: 'হালকা গ্রে', labelEn: 'Light Gray'},
  cream: {hex: '#F4F1EA', labelBn: 'সফট ক্রিম', labelEn: 'Soft Cream'},
};

function drawToSizedCanvas(
  img: HTMLImageElement,
  maxDimension = 1200,
): HTMLCanvasElement {
  const naturalWidth = img.naturalWidth || img.width;
  const naturalHeight = img.naturalHeight || img.height;
  const longest = Math.max(naturalWidth, naturalHeight);
  const scale = longest > maxDimension ? maxDimension / longest : 1;
  const width = Math.max(1, Math.round(naturalWidth * scale));
  const height = Math.max(1, Math.round(naturalHeight * scale));
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('ক্যানভাস চালু করা যায়নি।');
  ctx.drawImage(img, 0, 0, width, height);
  return canvas;
}

/**
 * Analyzes visible foreground pixels (alpha >= 180) to pick the studio backdrop
 * (white, light gray, or soft cream) that keeps the garment's edges and real color clearest.
 */
export function suggestStudioBackdrop(
  cutoutCanvas: HTMLCanvasElement,
): SuggestedBackdrop {
  const ctx = cutoutCanvas.getContext('2d');
  if (!ctx) {
    return {
      hex: BACKDROP_SWATCHES.white.hex,
      labelBn: 'সাদা',
      labelEn: 'White',
      reasonBn: 'পোশাকের আসল রঙ স্পষ্ট দেখাতে সাদা ব্যাকগ্রাউন্ড দেওয়া হয়েছে।',
      reasonEn: 'White backdrop chosen for crisp garment clarity.',
    };
  }

  const {width, height} = cutoutCanvas;
  const sampleStep = Math.max(1, Math.floor((width * height) / 16000));
  const imgData = ctx.getImageData(0, 0, width, height).data;

  let lumSum = 0;
  let warmSum = 0;
  let satSum = 0;
  let count = 0;

  for (let i = 0; i < imgData.length; i += 4 * sampleStep) {
    const a = imgData[i + 3];
    if (a < 180) continue;
    const r = imgData[i];
    const g = imgData[i + 1];
    const b = imgData[i + 2];
    const max = Math.max(r, g, b);
    const min = Math.min(r, g, b);
    const lum = 0.2126 * r + 0.7152 * g + 0.0722 * b;
    const sat = max === 0 ? 0 : (max - min) / max;
    lumSum += lum;
    satSum += sat;
    warmSum += r - b;
    count += 1;
  }

  if (count === 0) {
    return {
      hex: BACKDROP_SWATCHES.white.hex,
      labelBn: 'সাদা',
      labelEn: 'White',
      reasonBn: 'পরিষ্কার দেখাতে সাদা ব্যাকগ্রাউন্ড দেওয়া হয়েছে।',
      reasonEn: 'White backdrop chosen for clean presentation.',
    };
  }

  const avgLum = lumSum / count;
  const avgSat = satSum / count;
  const avgWarm = warmSum / count;

  // Bright / white / ivory garments need soft gray so outer borders remain crisp
  if (avgLum > 195 && avgSat < 0.24) {
    return {
      hex: BACKDROP_SWATCHES.gray.hex,
      labelBn: 'হালকা গ্রে',
      labelEn: 'Light Gray',
      reasonBn: 'হালকা/সাদা পোশাকের বর্ডার স্পষ্ট রাখতে হালকা গ্রে ব্যাকগ্রাউন্ড দেওয়া হয়েছে।',
      reasonEn: 'Light gray backdrop keeps bright garment edges clearly visible.',
    };
  }

  // Neutral cool grays or muted silver-white items read clearest on soft cream
  if (avgLum > 155 && avgSat < 0.14 && avgWarm <= 5) {
    return {
      hex: BACKDROP_SWATCHES.cream.hex,
      labelBn: 'সফট ক্রিম',
      labelEn: 'Soft Cream',
      reasonBn: 'কাপড়ের মান ও ভাঁজ স্পষ্ট দেখাতে সফট ক্রিম ব্যাকগ্রাউন্ড দেওয়া হয়েছে।',
      reasonEn: 'Soft cream backdrop highlights neutral fabric texture.',
    };
  }

  // Dark, vivid, or mid-tone garments look truest and sharpest on pure white
  return {
    hex: BACKDROP_SWATCHES.white.hex,
    labelBn: 'সাদা',
    labelEn: 'White',
    reasonBn: 'পোশাকের আসল রঙ ও ডিজাইন স্পষ্ট দেখাতে সাদা ব্যাকগ্রাউন্ড দেওয়া হয়েছে।',
    reasonEn: 'White backdrop shows rich garment colors clearly.',
  };
}

/**
 * Fallback pixel-level light correction (for browsers without ctx.filter support).
 * Equivalent to brightness(1.04) contrast(1.05) saturate(1.02) without hue shifts.
 */
function applyManualStudioLightPixels(canvas: HTMLCanvasElement): void {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
  const d = imageData.data;

  for (let i = 0; i < d.length; i += 4) {
    if (d[i + 3] < 8) continue;
    let r = (d[i] / 255) * 1.04;
    let g = (d[i + 1] / 255) * 1.04;
    let b = (d[i + 2] / 255) * 1.04;

    // Gentle contrast 1.05 around mid-gray
    r = (r - 0.5) * 1.05 + 0.5;
    g = (g - 0.5) * 1.05 + 0.5;
    b = (b - 0.5) * 1.05 + 0.5;

    // Gentle saturate 1.02
    const lum = 0.2126 * r + 0.7152 * g + 0.0722 * b;
    r = lum + (r - lum) * 1.02;
    g = lum + (g - lum) * 1.02;
    b = lum + (b - lum) * 1.02;

    d[i] = r <= 0 ? 0 : r >= 1 ? 255 : Math.round(r * 255);
    d[i + 1] = g <= 0 ? 0 : g >= 1 ? 255 : Math.round(g * 255);
    d[i + 2] = b <= 0 ? 0 : b >= 1 ? 255 : Math.round(b * 255);
  }

  ctx.putImageData(imageData, 0, 0);
}

/**
 * Draws sourceCanvas onto an output canvas with optional studio backdrop and
 * the gentle shop-light white-balance filter (brightness 1.04, contrast 1.05, saturate 1.02).
 */
function compositeWithStudioLight(
  sourceCanvas: HTMLCanvasElement,
  backdropHex: string | null,
): HTMLCanvasElement {
  const out = document.createElement('canvas');
  out.width = sourceCanvas.width;
  out.height = sourceCanvas.height;
  const ctx = out.getContext('2d');
  if (!ctx) return sourceCanvas;

  if (backdropHex) {
    ctx.fillStyle = backdropHex;
    ctx.fillRect(0, 0, out.width, out.height);
  }

  // Prefer native GPU-accelerated ctx.filter; fall back to pixel math on legacy Safari
  const supportsFilter = typeof ctx.filter === 'string';
  if (supportsFilter) {
    ctx.filter = STUDIO_LIGHT_FILTER;
    ctx.drawImage(sourceCanvas, 0, 0);
    ctx.filter = 'none';
  } else {
    const tmp = document.createElement('canvas');
    tmp.width = sourceCanvas.width;
    tmp.height = sourceCanvas.height;
    const tCtx = tmp.getContext('2d');
    if (tCtx) {
      tCtx.drawImage(sourceCanvas, 0, 0);
      applyManualStudioLightPixels(tmp);
      ctx.drawImage(tmp, 0, 0);
    } else {
      ctx.drawImage(sourceCanvas, 0, 0);
    }
  }
  return out;
}

export async function fileToWorkingCanvas(
  file: Blob | File,
  maxDimension = 1200,
): Promise<HTMLCanvasElement> {
  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const image = new Image();
      image.onload = () => resolve(image);
      image.onerror = () =>
        reject(new Error('ছবিটি পড়া যায়নি। অন্য একটি ছবি চেষ্টা করুন।'));
      image.src = objectUrl;
    });
    return drawToSizedCanvas(img, maxDimension);
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

async function canvasToSmartBlob(
  canvas: HTMLCanvasElement,
  quality = 0.88,
): Promise<Blob> {
  return new Promise<Blob>((resolve, reject) => {
    const jpegFallback = () => {
      canvas.toBlob(
        (res) => {
          if (res) resolve(res);
          else reject(new Error('ছবি তৈরি করা যায়নি।'));
        },
        'image/jpeg',
        quality,
      );
    };

    try {
      canvas.toBlob(
        (res) => {
          if (res && res.type === 'image/webp' && res.size > 0) {
            resolve(res);
          } else {
            jpegFallback();
          }
        },
        'image/webp',
        quality,
      );
    } catch {
      jpegFallback();
    }
  });
}

/**
 * Lazy-loads @imgly/background-removal strictly on demand with explicit versioned
 * staticimgly.com CDN publicPath so storefront (/) stays tiny and model fetches succeed.
 */
export async function runOnDeviceBackgroundRemoval(
  source: Blob | File,
  onProgress?: (percent: number, stage: 'download' | 'process') => void,
): Promise<Blob> {
  const mod = await import('@imgly/background-removal');
  const removeBackground = mod.removeBackground;
  if (typeof removeBackground !== 'function') {
    throw new Error('এই ব্রাউজারে ব্যাকগ্রাউন্ড রিমুভ সাপোর্ট করছে না।');
  }

  return removeBackground(source, {
    publicPath: IMGLY_PUBLIC_PATH,
    model: 'isnet_quint8',
    output: {
      format: 'image/png',
      quality: 0.92,
    },
    progress: (key: string, current: number, total: number) => {
      if (!onProgress || !total) return;
      const pct = Math.min(99, Math.max(5, Math.round((current / total) * 100)));
      const stage = key.includes('fetch') ? 'download' : 'process';
      onProgress(pct, stage);
    },
  });
}

/**
 * One-tap "Studio Clean (BG + Light)" pipeline:
 * 1. Extracts ONLY the garment alpha mask on-device (never redraws colors/prints/tags).
 * 2. Picks an adaptive neutral studio backdrop (white / light gray / soft cream).
 * 3. Applies subtle shop-light white-balance filter (brightness 1.04, contrast 1.05, saturate 1.02).
 * 4. Gracefully falls back to gentle light-fix only on older devices lacking WASM/WebGL.
 */
export async function runStudioCleanPipeline(
  source: File | Blob,
  onStage?: (stageTextBn: string, stageTextEn: string, percent: number) => void,
): Promise<StudioCleanResult> {
  const originalCanvas = await fileToWorkingCanvas(source, 1200);

  try {
    onStage?.(
      'ফ্রি AI মডেল প্রস্তুত হচ্ছে...',
      'Preparing free AI model...',
      10,
    );

    const cutoutBlob = await runOnDeviceBackgroundRemoval(
      source,
      (pct, stage) => {
        if (stage === 'download') {
          onStage?.(
            'ফ্রি AI মডেল প্রস্তুত হচ্ছে...',
            'Preparing free AI model...',
            Math.min(60, pct),
          );
        } else {
          onStage?.(
            'স্টুডিও ব্যাকগ্রাউন্ড ও লাইট ঠিক হচ্ছে...',
            'Cleaning studio background & lighting...',
            Math.max(60, Math.min(95, pct)),
          );
        }
      },
    );

    onStage?.(
      'স্টুডিও ব্যাকগ্রাউন্ড ও লাইট ঠিক হচ্ছে...',
      'Cleaning studio background & lighting...',
      92,
    );

    const cutoutCanvas = await fileToWorkingCanvas(cutoutBlob, 1200);
    const backdrop = suggestStudioBackdrop(cutoutCanvas);
    const composited = compositeWithStudioLight(cutoutCanvas, backdrop.hex);
    const blob = await canvasToSmartBlob(composited, 0.88);

    onStage?.(
      'স্টুডিও ব্যাকগ্রাউন্ড ও লাইট ঠিক হচ্ছে...',
      'Studio clean complete',
      100,
    );

    return {
      blob,
      backdrop,
      usedFallbackLightOnly: false,
    };
  } catch {
    // Graceful fallback: keep original intact and apply only the gentle shop-light fix
    const lightOnlyCanvas = compositeWithStudioLight(originalCanvas, null);
    const blob = await canvasToSmartBlob(lightOnlyCanvas, 0.88);
    return {
      blob,
      backdrop: {
        hex: BACKDROP_SWATCHES.white.hex,
        labelBn: 'আসল + হালকা লাইট',
        labelEn: 'Original + Light Fix',
        reasonBn: 'এই ডিভাইসে শুধু হালকা লাইট ঠিক করা হয়েছে।',
        reasonEn: 'Gentle light correction applied on this device.',
      },
      usedFallbackLightOnly: true,
      warningBn:
        'এই ফোনে ব্যাকগ্রাউন্ড রিমুভ হয়নি; আসল ছবি নিরাপদ রেখে শুধু হালকা লাইট ঠিক করা হয়েছে।',
      warningEn:
        'Background removal unavailable on this device; kept original with gentle light fix.',
    };
  }
}
