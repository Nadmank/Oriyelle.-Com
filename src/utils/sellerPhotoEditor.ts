export type BackdropPreset = 'auto' | 'white' | 'gray' | 'cream' | 'original';

export interface SuggestedBackdrop {
  hex: string;
  labelBn: string;
  labelEn: string;
  reasonBn: string;
  reasonEn: string;
}

export const BACKDROP_SWATCHES: Record<
  Exclude<BackdropPreset, 'auto' | 'original'>,
  {hex: string; labelBn: string; labelEn: string}
> = {
  white: {hex: '#FFFFFF', labelBn: 'সাদা', labelEn: 'White'},
  gray: {hex: '#E6E9EE', labelBn: 'হালকা গ্রে', labelEn: 'Light Gray'},
  cream: {hex: '#F4F1EA', labelBn: 'সফট ক্রিম', labelEn: 'Soft Cream'},
};

/**
 * Loads an image Blob/File into an HTMLImageElement cleanly.
 */
export async function loadImageElement(source: Blob | File): Promise<HTMLImageElement> {
  const objectUrl = URL.createObjectURL(source);
  try {
    return await new Promise<HTMLImageElement>((resolve, reject) => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = () =>
        reject(new Error('ছবিটি পড়া যায়নি। অন্য একটি ছবি চেষ্টা করুন।'));
      img.src = objectUrl;
    });
  } finally {
    // Wait a tick? No — onload already decoded the bitmap; safe to keep revoked after draw if needed.
    // To avoid premature revoke in Safari, callers use loadImageBitmapFromUrl when reusing.
  }
}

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
 * Analyzes visible foreground pixels (alpha > 160) to pick the studio backdrop
 * that best reveals the real fabric color and edges without distortion.
 */
export function suggestStudioBackdrop(cutoutCanvas: HTMLCanvasElement): SuggestedBackdrop {
  const ctx = cutoutCanvas.getContext('2d');
  if (!ctx) {
    return {
      hex: '#FFFFFF',
      labelBn: 'সাদা',
      labelEn: 'White',
      reasonBn: 'পণ্যটি স্পষ্টভাবে দেখাতে সাদা ব্যাকগ্রাউন্ড বেছে নেওয়া হয়েছে।',
      reasonEn: 'Clean white backdrop chosen for crisp garment clarity.',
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
      hex: '#FFFFFF',
      labelBn: 'সাদা',
      labelEn: 'White',
      reasonBn: 'পরিষ্কার দেখাতে সাদা ব্যাকগ্রাউন্ড দেওয়া হয়েছে।',
      reasonEn: 'White backdrop chosen for clean presentation.',
    };
  }

  const avgLum = lumSum / count;
  const avgSat = satSum / count;
  const avgWarm = warmSum / count;

  // Very bright / white / ivory garments need soft gray so outer edges stay crisp
  if (avgLum > 195 && avgSat < 0.24) {
    return {
      hex: BACKDROP_SWATCHES.gray.hex,
      labelBn: 'হালকা গ্রে',
      labelEn: 'Light Gray',
      reasonBn: 'পোশাকটি হালকা/সাদা রঙের হওয়ায় বর্ডার স্পষ্ট রাখতে হালকা গ্রে দেওয়া হয়েছে।',
      reasonEn: 'Soft gray backdrop keeps light garment edges clearly visible.',
    };
  }

  // Neutral cool grays or muted silver-white items look crispest on soft cream
  if (avgLum > 155 && avgSat < 0.14 && avgWarm <= 5) {
    return {
      hex: BACKDROP_SWATCHES.cream.hex,
      labelBn: 'সফট ক্রিম',
      labelEn: 'Soft Cream',
      reasonBn: 'হালকা কাপড়ের মান স্পষ্ট দেখাতে সফট ক্রিম ব্যাকগ্রাউন্ড দেওয়া হয়েছে।',
      reasonEn: 'Soft cream backdrop highlights neutral fabric texture.',
    };
  }

  // Dark, vivid, or mid-tone garments look truest and sharpest on pure white
  return {
    hex: BACKDROP_SWATCHES.white.hex,
    labelBn: 'সাদা',
    labelEn: 'White',
    reasonBn: 'পোশাকের আসল রঙ ও ডিজাইন স্পষ্ট দেখাতে সাদা ব্যাকগ্রাউন্ড দেওয়া হয়েছে।',
    reasonEn: 'Pure white backdrop shows rich garment colors clearly.',
  };
}

/**
 * Applies a subtle, color-faithful white balance and soft shadow lift to calm
 * harsh yellow tungsten or fluorescent shop lighting — strictly clamped so
 * fabric hues, patterns, and saturation are NOT artificially altered.
 *
 * @param strength 0..100 (0 = untouched original, ~40 = gentle natural fix)
 */
export function applySubtleShopLightFix(
  sourceCanvas: HTMLCanvasElement,
  strength: number,
  skipTransparent = true,
): HTMLCanvasElement {
  const clampedStrength = Math.max(0, Math.min(100, strength)) / 100;
  const out = document.createElement('canvas');
  out.width = sourceCanvas.width;
  out.height = sourceCanvas.height;
  const ctx = out.getContext('2d');
  if (!ctx) return sourceCanvas;
  ctx.drawImage(sourceCanvas, 0, 0);

  if (clampedStrength <= 0.01) return out;

  const imageData = ctx.getImageData(0, 0, out.width, out.height);
  const d = imageData.data;

  // Step 1: Measure average RGB & luminance of foreground pixels only
  let rSum = 0;
  let gSum = 0;
  let bSum = 0;
  let lumSum = 0;
  let count = 0;
  const stride = Math.max(1, Math.floor((out.width * out.height) / 14000));

  for (let i = 0; i < d.length; i += 4 * stride) {
    const a = d[i + 3];
    if (skipTransparent && a < 180) continue;
    const r = d[i];
    const g = d[i + 1];
    const b = d[i + 2];
    const lum = 0.2126 * r + 0.7152 * g + 0.0722 * b;
    // Ignore pure clipped whites/deep blacks when estimating shop light cast
    if (lum < 28 || lum > 240) continue;
    rSum += r;
    gSum += g;
    bSum += b;
    lumSum += lum;
    count += 1;
  }

  if (count === 0) return out;

  const avgR = rSum / count;
  const avgG = gSum / count;
  const avgB = bSum / count;
  const avgGray = (avgR + avgG + avgB) / 3;
  const avgLum = lumSum / count;

  // Strictly clamped white-balance gains (max ±8% per channel to preserve real color)
  const rawGainR = avgGray / Math.max(1, avgR);
  const rawGainG = avgGray / Math.max(1, avgG);
  const rawGainB = avgGray / Math.max(1, avgB);
  const clampGain = (g: number) => Math.max(0.92, Math.min(1.08, g));
  const wbWeight = 0.45 * clampedStrength; // gentle neutralization only
  const gainR = 1 + (clampGain(rawGainR) - 1) * wbWeight;
  const gainG = 1 + (clampGain(rawGainG) - 1) * wbWeight;
  const gainB = 1 + (clampGain(rawGainB) - 1) * wbWeight;

  // Gentle shadow lift ONLY when the raw shop photo is underexposed
  const targetMid = 136;
  const deficit = avgLum < targetMid ? (targetMid - avgLum) / targetMid : 0;
  const gamma = Math.max(0.84, 1 - deficit * 0.28 * clampedStrength);

  // Subtle brightness lift capped tightly so highlights never clip
  const brightnessOffset = deficit * 12 * clampedStrength;

  // Precompute 256-entry gamma LUT for fast 60fps mobile processing
  const lut = new Uint8Array(256);
  for (let v = 0; v < 256; v += 1) {
    const lifted = Math.pow(v / 255, gamma) * 255 + brightnessOffset;
    lut[v] = Math.max(0, Math.min(255, Math.round(lifted)));
  }

  for (let i = 0; i < d.length; i += 4) {
    const a = d[i + 3];
    if (a < 8) continue;
    const r = lut[d[i]] * gainR;
    const g = lut[d[i + 1]] * gainG;
    const b = lut[d[i + 2]] * gainB;
    d[i] = r < 0 ? 0 : r > 255 ? 255 : r;
    d[i + 1] = g < 0 ? 0 : g > 255 ? 255 : g;
    d[i + 2] = b < 0 ? 0 : b > 255 ? 255 : b;
  }

  ctx.putImageData(imageData, 0, 0);
  return out;
}

/**
 * Composites either the original image or the transparent cutout over the chosen
 * studio backdrop color with optional subtle shop-light correction.
 */
export function renderEditedPhotoCanvas(params: {
  originalCanvas: HTMLCanvasElement;
  cutoutCanvas: HTMLCanvasElement | null;
  backdropHex: string | null;
  fixLight: boolean;
  lightStrength: number;
}): HTMLCanvasElement {
  const {originalCanvas, cutoutCanvas, backdropHex, fixLight, lightStrength} =
    params;
  const useCutout = Boolean(cutoutCanvas && backdropHex !== null);
  const baseCanvas = useCutout ? cutoutCanvas! : originalCanvas;

  const processed = fixLight
    ? applySubtleShopLightFix(baseCanvas, lightStrength, useCutout)
    : baseCanvas;

  const out = document.createElement('canvas');
  out.width = processed.width;
  out.height = processed.height;
  const ctx = out.getContext('2d');
  if (!ctx) return processed;

  if (useCutout && backdropHex) {
    ctx.fillStyle = backdropHex;
    ctx.fillRect(0, 0, out.width, out.height);
  }
  ctx.drawImage(processed, 0, 0);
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

export async function canvasToJpegFile(
  canvas: HTMLCanvasElement,
  originalName = 'product',
  maxWidth = 1000,
  quality = 0.88,
): Promise<File> {
  const scale = canvas.width > maxWidth ? maxWidth / canvas.width : 1;
  const targetWidth = Math.max(1, Math.round(canvas.width * scale));
  const targetHeight = Math.max(1, Math.round(canvas.height * scale));
  const out = document.createElement('canvas');
  out.width = targetWidth;
  out.height = targetHeight;
  const ctx = out.getContext('2d');
  if (!ctx) throw new Error('ছবি সেভ করা যায়নি।');
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, targetWidth, targetHeight);
  ctx.drawImage(canvas, 0, 0, targetWidth, targetHeight);

  const blob = await new Promise<Blob>((resolve, reject) => {
    out.toBlob(
      (res) => {
        if (res) resolve(res);
        else reject(new Error('ছবি JPEG ফরম্যাটে তৈরি করা যায়নি।'));
      },
      'image/jpeg',
      quality,
    );
  });

  const safeName = originalName.replace(/\.[^/.]+$/, '') || 'product';
  return new File([blob], `${safeName}-studio.jpg`, {type: 'image/jpeg'});
}

/**
 * Lazy-loads @imgly/background-removal strictly on demand so storefront (/)
 * bundle stays tiny and Cloudflare Pages' 25 MiB static asset limit is never hit.
 * Returns a transparent-background PNG Blob of the exact untouched garment pixels.
 */
export async function runOnDeviceBackgroundRemoval(
  source: Blob | File,
  onProgress?: (percent: number, stageLabel: string) => void,
): Promise<Blob> {
  const mod = await import('@imgly/background-removal');
  const removeBackground = mod.removeBackground;
  if (typeof removeBackground !== 'function') {
    throw new Error('এই ব্রাউজারে ব্যাকগ্রাউন্ড রিমুভ সাপোর্ট করছে না।');
  }

  return removeBackground(source, {
    model: 'isnet_quint8',
    output: {
      format: 'image/png',
      quality: 0.92,
    },
    progress: (key: string, current: number, total: number) => {
      if (!onProgress || !total) return;
      const pct = Math.min(99, Math.max(5, Math.round((current / total) * 100)));
      const label = key.includes('fetch') ? 'download' : 'process';
      onProgress(pct, label);
    },
  });
}
