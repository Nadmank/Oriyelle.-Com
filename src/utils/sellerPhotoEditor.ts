export type BackdropPreset = 'auto' | 'studio' | 'white' | 'gray' | 'cream' | 'original';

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
  centered: boolean;
  rotationAppliedDeg: number;
  warningBn?: string;
  warningEn?: string;
}

export interface StudioCleanOptions {
  removeBackground?: boolean;
  preferredBackdrop?: BackdropPreset;
  autoFrame?: boolean;
}

export const IMGLY_PUBLIC_PATH =
  'https://staticimgly.com/@imgly/background-removal-data/1.7.0/dist/';

/** Conservative studio lighting: gentle lift, neutral balance, zero oversaturation */
export const STUDIO_LIGHT_FILTER =
  'brightness(1.03) contrast(1.04) saturate(1.01)';

export const BACKDROP_SWATCHES: Record<
  Exclude<BackdropPreset, 'auto' | 'original'>,
  {hex: string; labelBn: string; labelEn: string}
> = {
  studio: {hex: '#F8FAFC', labelBn: 'স্টুডিও গ্রে', labelEn: 'Studio #F8FAFC'},
  white: {hex: '#FFFFFF', labelBn: 'সাদা', labelEn: 'White'},
  gray: {hex: '#E2E8F0', labelBn: 'হালকা স্লেট', labelEn: 'Soft Slate'},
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
 * (Studio #F8FAFC default, Soft Slate #E2E8F0 for bright white garments, Soft Cream for cool neutrals).
 */
export function suggestStudioBackdrop(
  cutoutCanvas: HTMLCanvasElement,
): SuggestedBackdrop {
  const ctx = cutoutCanvas.getContext('2d');
  if (!ctx) {
    return {
      hex: BACKDROP_SWATCHES.studio.hex,
      labelBn: 'স্টুডিও গ্রে',
      labelEn: 'Studio #F8FAFC',
      reasonBn: 'পোশাকের আসল রঙ ও বর্ডার স্পষ্ট রাখতে #F8FAFC স্টুডিও ব্যাকগ্রাউন্ড দেওয়া হয়েছে।',
      reasonEn: 'Clean #F8FAFC studio backdrop selected for natural clarity.',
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
      hex: BACKDROP_SWATCHES.studio.hex,
      labelBn: 'স্টুডিও গ্রে',
      labelEn: 'Studio #F8FAFC',
      reasonBn: 'পরিষ্কার দেখাতে #F8FAFC স্টুডিও ব্যাকগ্রাউন্ড দেওয়া হয়েছে।',
      reasonEn: 'Clean #F8FAFC studio backdrop chosen.',
    };
  }

  const avgLum = lumSum / count;
  const avgSat = satSum / count;
  const avgWarm = warmSum / count;

  // Very bright / white / ivory garments need soft slate so outer edges remain sharp
  if (avgLum > 205 && avgSat < 0.2) {
    return {
      hex: BACKDROP_SWATCHES.gray.hex,
      labelBn: 'হালকা স্লেট',
      labelEn: 'Soft Slate',
      reasonBn: 'সাদা/হালকা পোশাকের কিনারা স্পষ্ট রাখতে হালকা স্লেট ব্যাকগ্রাউন্ড দেওয়া হয়েছে।',
      reasonEn: 'Soft slate backdrop keeps white garment borders crisp.',
    };
  }

  // Neutral cool grays or muted silver-white items read clearest on soft cream
  if (avgLum > 165 && avgSat < 0.12 && avgWarm <= 4) {
    return {
      hex: BACKDROP_SWATCHES.cream.hex,
      labelBn: 'সফট ক্রিম',
      labelEn: 'Soft Cream',
      reasonBn: 'কাপড়ের মান ও ভাঁজ স্পষ্ট দেখাতে সফট ক্রিম ব্যাকগ্রাউন্ড দেওয়া হয়েছে।',
      reasonEn: 'Soft cream backdrop preserves neutral fabric texture.',
    };
  }

  // Primary enterprise studio neutral (#F8FAFC)
  return {
    hex: BACKDROP_SWATCHES.studio.hex,
    labelBn: 'স্টুডিও',
    labelEn: 'Studio',
    reasonBn: 'পরিষ্কার #F8FAFC স্টুডিও ব্যাকগ্রাউন্ড দেওয়া হয়েছে।',
    reasonEn: 'Clean #F8FAFC studio backdrop preserves garment colors faithfully.',
  };
}

/**
 * Estimates gentle garment tilt angle ONLY when the alpha mask has a strong,
 * unambiguous vertical axis (high eccentricity). Returns 0 when uncertain so
 * garments are never wrongly rotated.
 */
function estimateReliableTiltDeg(cutoutCanvas: HTMLCanvasElement): number {
  const ctx = cutoutCanvas.getContext('2d');
  if (!ctx) return 0;

  const {width, height} = cutoutCanvas;
  const step = Math.max(2, Math.floor(Math.max(width, height) / 140));
  const data = ctx.getImageData(0, 0, width, height).data;

  let m00 = 0;
  let m10 = 0;
  let m01 = 0;

  for (let y = 0; y < height; y += step) {
    for (let x = 0; x < width; x += step) {
      const a = data[(y * width + x) * 4 + 3];
      if (a >= 120) {
        m00 += 1;
        m10 += x;
        m01 += y;
      }
    }
  }

  if (m00 < 200) return 0;
  const cx = m10 / m00;
  const cy = m01 / m00;

  let mu20 = 0;
  let mu02 = 0;
  let mu11 = 0;

  for (let y = 0; y < height; y += step) {
    for (let x = 0; x < width; x += step) {
      const a = data[(y * width + x) * 4 + 3];
      if (a >= 120) {
        const dx = x - cx;
        const dy = y - cy;
        mu20 += dx * dx;
        mu02 += dy * dy;
        mu11 += dx * dy;
      }
    }
  }

  const diff = mu20 - mu02;
  const term = Math.sqrt(diff * diff + 4 * mu11 * mu11);
  const lambda1 = (mu20 + mu02 + term) / 2;
  const lambda2 = Math.max(1e-6, (mu20 + mu02 - term) / 2);
  const elongation = Math.sqrt(lambda1 / lambda2);

  // Only straighten clearly vertical/tall garments (e.g., panjabi, dress, kurta, shirt on hanger)
  if (elongation < 1.55) return 0;

  const angleRad = 0.5 * Math.atan2(2 * mu11, mu20 - mu02);
  let angleDeg = (angleRad * 180) / Math.PI;

  // Measure deviation from vertical axis (±90°)
  if (angleDeg > 45) angleDeg -= 90;
  else if (angleDeg < -45) angleDeg += 90;
  else return 0; // Horizontal / flat-lay shapes left untouched to prevent bad rotations

  // Apply only small, safe corrections between 1.2° and 6°
  const correction = -angleDeg;
  if (Math.abs(correction) < 1.2 || Math.abs(correction) > 6) {
    return 0;
  }

  return Math.round(correction * 10) / 10;
}

/**
 * Safely finds the tight visible garment bounding box (alpha >= 48) and centers it
 * inside a balanced studio frame with proportional padding (~8% each side).
 * Never stretches, compresses, or clips garment edges.
 */
function autoFrameAndCenterCanvas(
  cutoutCanvas: HTMLCanvasElement,
  rotationDeg: number,
): {canvas: HTMLCanvasElement; centered: boolean} {
  let working = cutoutCanvas;

  if (rotationDeg !== 0) {
    const rad = (rotationDeg * Math.PI) / 180;
    const rotated = document.createElement('canvas');
    rotated.width = cutoutCanvas.width;
    rotated.height = cutoutCanvas.height;
    const rCtx = rotated.getContext('2d');
    if (rCtx) {
      rCtx.translate(rotated.width / 2, rotated.height / 2);
      rCtx.rotate(rad);
      rCtx.drawImage(
        cutoutCanvas,
        -cutoutCanvas.width / 2,
        -cutoutCanvas.height / 2,
      );
      working = rotated;
    }
  }

  const ctx = working.getContext('2d');
  if (!ctx) return {canvas: working, centered: false};

  const {width, height} = working;
  const imgData = ctx.getImageData(0, 0, width, height).data;

  let minX = width;
  let minY = height;
  let maxX = 0;
  let maxY = 0;
  let found = 0;

  for (let y = 0; y < height; y += 2) {
    for (let x = 0; x < width; x += 2) {
      const a = imgData[(y * width + x) * 4 + 3];
      if (a >= 48) {
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
        found += 1;
      }
    }
  }

  const boxW = maxX - minX;
  const boxH = maxY - minY;
  // Bail out safely if mask is empty or tiny
  if (found < 60 || boxW < width * 0.12 || boxH < height * 0.12) {
    return {canvas: working, centered: false};
  }

  // Slight safety margin so lace/embroidery fringes are never clipped
  const padX = Math.max(4, Math.round(boxW * 0.02));
  const padY = Math.max(4, Math.round(boxH * 0.02));
  const sx = Math.max(0, minX - padX);
  const sy = Math.max(0, minY - padY);
  const sw = Math.min(width - sx, boxW + padX * 2);
  const sh = Math.min(height - sy, boxH + padY * 2);

  // Target canvas preserves original dimensions (square-balanced minimum ratio only when very tight)
  const targetSize = Math.min(1200, Math.max(width, height));
  const aspect = width / height;
  const outW = aspect >= 0.78 && aspect <= 1.28 ? targetSize : width;
  const outH = aspect >= 0.78 && aspect <= 1.28 ? targetSize : height;

  const usableW = outW * 0.84;
  const usableH = outH * 0.84;
  const fitScale = Math.min(usableW / sw, usableH / sh);
  const dw = Math.max(1, Math.round(sw * fitScale));
  const dh = Math.max(1, Math.round(sh * fitScale));
  const dx = Math.round((outW - dw) / 2);
  const dy = Math.round((outH - dh) / 2);

  const framed = document.createElement('canvas');
  framed.width = outW;
  framed.height = outH;
  const fCtx = framed.getContext('2d');
  if (!fCtx) return {canvas: working, centered: false};

  fCtx.imageSmoothingEnabled = true;
  fCtx.imageSmoothingQuality = 'high';
  fCtx.drawImage(working, sx, sy, sw, sh, dx, dy, dw, dh);
  return {canvas: framed, centered: true};
}

/**
 * Conservative pixel-level studio lighting correction:
 * - Capped mild white-balance normalization (max ±3.5% per channel so beige never yellows, navy stays navy)
 * - Subtle shadow lifting on dark folds only (keeps black fabrics deep and natural)
 * - Gentle exposure/contrast/saturation (equivalent to brightness 1.03, contrast 1.04, saturate 1.01)
 */
function applyConservativeLightingPixels(canvas: HTMLCanvasElement): void {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
  const d = imageData.data;

  // Measure very mild scene illuminant on bright neutral highlights only
  let rSum = 0;
  let gSum = 0;
  let bSum = 0;
  let nCount = 0;
  const step = Math.max(1, Math.floor(d.length / (4 * 8000)));

  for (let i = 0; i < d.length; i += 4 * step) {
    if (d[i + 3] < 200) continue;
    const r = d[i];
    const g = d[i + 1];
    const b = d[i + 2];
    const max = Math.max(r, g, b);
    const min = Math.min(r, g, b);
    const sat = max === 0 ? 0 : (max - min) / max;
    // Sample only near-neutral bright areas (e.g. room wall, white threads, collars)
    if (max >= 175 && sat <= 0.14) {
      rSum += r;
      gSum += g;
      bSum += b;
      nCount += 1;
    }
  }

  let rGain = 1;
  let gGain = 1;
  let bGain = 1;
  if (nCount >= 40) {
    const rAvg = rSum / nCount;
    const gAvg = gSum / nCount;
    const bAvg = bSum / nCount;
    const grayAvg = (rAvg + gAvg + bAvg) / 3;
    const clampGain = (val: number) => Math.max(0.965, Math.min(1.035, val));
    rGain = clampGain(grayAvg / Math.max(1, rAvg));
    gGain = clampGain(grayAvg / Math.max(1, gAvg));
    bGain = clampGain(grayAvg / Math.max(1, bAvg));
  }

  for (let i = 0; i < d.length; i += 4) {
    if (d[i + 3] < 8) continue;

    // Gentle exposure + capped neutral white-balance
    let r = (d[i] / 255) * rGain * 1.02;
    let g = (d[i + 1] / 255) * gGain * 1.02;
    let b = (d[i + 2] / 255) * bGain * 1.02;

    // Subtle shadow lift affecting only deep shadow folds (never washes out black)
    const lum0 = 0.2126 * r + 0.7152 * g + 0.0722 * b;
    if (lum0 > 0.04 && lum0 < 0.42) {
      const lift = (0.42 - lum0) * 0.045;
      r += lift;
      g += lift;
      b += lift;
    }

    // Mild contrast 1.04 around mid-gray
    r = (r - 0.5) * 1.04 + 0.5;
    g = (g - 0.5) * 1.04 + 0.5;
    b = (b - 0.5) * 1.04 + 0.5;

    // Ultra-conservative saturation 1.01
    const lum = 0.2126 * r + 0.7152 * g + 0.0722 * b;
    r = lum + (r - lum) * 1.01;
    g = lum + (g - lum) * 1.01;
    b = lum + (b - lum) * 1.01;

    d[i] = r <= 0 ? 0 : r >= 1 ? 255 : Math.round(r * 255);
    d[i + 1] = g <= 0 ? 0 : g >= 1 ? 255 : Math.round(g * 255);
    d[i + 2] = b <= 0 ? 0 : b >= 1 ? 255 : Math.round(b * 255);
  }

  ctx.putImageData(imageData, 0, 0);
}

/**
 * Composites garment onto studio backdrop with conservative natural lighting correction.
 */
function compositeWithStudioLight(
  sourceCanvas: HTMLCanvasElement,
  backdropHex: string | null,
): HTMLCanvasElement {
  const tmp = document.createElement('canvas');
  tmp.width = sourceCanvas.width;
  tmp.height = sourceCanvas.height;
  const tCtx = tmp.getContext('2d');
  if (!tCtx) return sourceCanvas;

  tCtx.drawImage(sourceCanvas, 0, 0);
  applyConservativeLightingPixels(tmp);

  const out = document.createElement('canvas');
  out.width = sourceCanvas.width;
  out.height = sourceCanvas.height;
  const ctx = out.getContext('2d');
  if (!ctx) return tmp;

  if (backdropHex) {
    ctx.fillStyle = backdropHex;
    ctx.fillRect(0, 0, out.width, out.height);
  }

  ctx.drawImage(tmp, 0, 0);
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
 * Smart Photo Studio pipeline:
 * 1. Extracts ONLY the garment alpha mask on-device (never redraws colors/prints/lace/embroidery).
 * 2. Applies reliable subtle straighten (only when unambiguous vertical tilt 1.2°–6°) and centers garment.
 * 3. Places garment on crisp neutral studio backdrop (#F8FAFC default, Soft Slate for white items).
 * 4. Applies conservative natural lighting correction (capped white balance + mild shadow lift).
 * 5. Gracefully falls back to original + conservative lighting if background removal fails on device.
 */
export async function runStudioCleanPipeline(
  source: File | Blob,
  onStage?: (stageTextBn: string, stageTextEn: string, percent: number) => void,
  options?: StudioCleanOptions,
): Promise<StudioCleanResult> {
  const originalCanvas = await fileToWorkingCanvas(source, 1200);
  const shouldRemoveBg = options?.removeBackground !== false;
  const shouldAutoFrame = options?.autoFrame !== false;

  if (!shouldRemoveBg) {
    onStage?.(
      'স্টুডিও লাইট ও রঙ ব্যালেন্স হচ্ছে...',
      'Applying natural studio lighting...',
      60,
    );
    const lightOnlyCanvas = compositeWithStudioLight(originalCanvas, null);
    const blob = await canvasToSmartBlob(lightOnlyCanvas, 0.88);
    onStage?.(
      'সম্পন্ন',
      'Studio lighting applied',
      100,
    );
    return {
      blob,
      backdrop: {
        hex: BACKDROP_SWATCHES.studio.hex,
        labelBn: 'লাইট ফিক্স',
        labelEn: 'Natural Light',
        reasonBn: 'আসল ব্যাকগ্রাউন্ড রেখে হালকা স্টুডিও লাইট ঠিক করা হয়েছে।',
        reasonEn: 'Original background kept with natural studio lighting.',
      },
      usedFallbackLightOnly: true,
      centered: false,
      rotationAppliedDeg: 0,
    };
  }

  try {
    onStage?.(
      'ব্যাকগ্রাউন্ড ক্লিনআপ মডেল প্রস্তুত হচ্ছে...',
      'Preparing background cleanup...',
      10,
    );

    const cutoutBlob = await runOnDeviceBackgroundRemoval(
      source,
      (pct, stage) => {
        if (stage === 'download') {
          onStage?.(
            'ব্যাকগ্রাউন্ড ক্লিনআপ মডেল প্রস্তুত হচ্ছে...',
            'Preparing background cleanup...',
            Math.min(58, pct),
          );
        } else {
          onStage?.(
            'পোশাকের ব্যাকগ্রাউন্ড ও কিনারা আলাদা হচ্ছে...',
            'Separating garment edges...',
            Math.max(58, Math.min(84, pct)),
          );
        }
      },
    );

    onStage?.(
      'ফ্রেমিং ও ন্যাচারাল লাইটিং ঠিক হচ্ছে...',
      'Framing & balancing studio light...',
      88,
    );

    const cutoutCanvas = await fileToWorkingCanvas(cutoutBlob, 1200);
    const rotationDeg = shouldAutoFrame
      ? estimateReliableTiltDeg(cutoutCanvas)
      : 0;
    const {canvas: framedCanvas, centered} = shouldAutoFrame
      ? autoFrameAndCenterCanvas(cutoutCanvas, rotationDeg)
      : {canvas: cutoutCanvas, centered: false};

    const preferred = options?.preferredBackdrop;
    const backdrop: SuggestedBackdrop =
      preferred && preferred !== 'auto' && preferred !== 'original'
        ? {
            hex: BACKDROP_SWATCHES[preferred].hex,
            labelBn: BACKDROP_SWATCHES[preferred].labelBn,
            labelEn: BACKDROP_SWATCHES[preferred].labelEn,
            reasonBn: `${BACKDROP_SWATCHES[preferred].labelBn} ব্যাকগ্রাউন্ড নির্বাচিত।`,
            reasonEn: `${BACKDROP_SWATCHES[preferred].labelEn} backdrop selected.`,
          }
        : suggestStudioBackdrop(framedCanvas);

    const composited = compositeWithStudioLight(framedCanvas, backdrop.hex);
    const blob = await canvasToSmartBlob(composited, 0.88);

    onStage?.(
      'স্টুডিও প্রিভিউ প্রস্তুত',
      'Studio preview ready',
      100,
    );

    return {
      blob,
      backdrop,
      usedFallbackLightOnly: false,
      centered,
      rotationAppliedDeg: rotationDeg,
    };
  } catch {
    // Graceful non-destructive fallback: keep original intact with conservative lighting fix only
    const lightOnlyCanvas = compositeWithStudioLight(originalCanvas, null);
    const blob = await canvasToSmartBlob(lightOnlyCanvas, 0.88);
    return {
      blob,
      backdrop: {
        hex: BACKDROP_SWATCHES.studio.hex,
        labelBn: 'আসল + লাইট',
        labelEn: 'Original + Light',
        reasonBn: 'এই ডিভাইসে ব্যাকগ্রাউন্ড ক্লিনআপ হয়নি; আসল ছবি নিরাপদ রেখে হালকা লাইট ঠিক করা হয়েছে।',
        reasonEn: 'Background cleanup unavailable; original kept with gentle lighting.',
      },
      usedFallbackLightOnly: true,
      centered: false,
      rotationAppliedDeg: 0,
      warningBn:
        'এই ডিভাইসে ব্যাকগ্রাউন্ড রিমুভ হয়নি; আসল ছবি নিরাপদ রেখে শুধু হালকা স্টুডিও লাইট ঠিক করা হয়েছে।',
      warningEn:
        'Background removal unavailable on this device; original preserved with gentle light balance.',
    };
  }
}
