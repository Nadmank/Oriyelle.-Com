const CLOUDINARY_CLOUD_NAME = 'vgwrkect';
const CLOUDINARY_UPLOAD_PRESET = 'varbomne';
const CLOUDINARY_VIDEO_UPLOAD_URL = `https://api.cloudinary.com/v1_1/${CLOUDINARY_CLOUD_NAME}/video/upload`;

export const MAX_VIDEO_DURATION_SEC = 45;
export const RECOMMENDED_MIN_DURATION_SEC = 15;
export const MAX_RAW_FALLBACK_BYTES = 24 * 1024 * 1024; // 24 MB safe cap

export interface VideoMetadataInfo {
  durationSec: number;
  width: number;
  height: number;
}

export async function readVideoMetadata(file: File): Promise<VideoMetadataInfo> {
  if (!file.type.startsWith('video/')) {
    throw new Error('অনুগ্রহ করে একটি সঠিক ভিডিও ফাইল বেছে নিন (MP4/MOV/WebM)।');
  }
  const objectUrl = URL.createObjectURL(file);
  try {
    return await new Promise<VideoMetadataInfo>((resolve, reject) => {
      const video = document.createElement('video');
      video.preload = 'metadata';
      video.muted = true;
      video.playsInline = true;
      const timer = window.setTimeout(() => {
        reject(new Error('ভিডিওর সময় পড়া যায়নি। অন্য একটি ভিডিও চেষ্টা করুন।'));
      }, 12000);
      video.onloadedmetadata = () => {
        window.clearTimeout(timer);
        const durationSec = Number(video.duration) || 0;
        if (!Number.isFinite(durationSec) || durationSec <= 0) {
          reject(new Error('ভিডিওর দৈর্ঘ্য শনাক্ত করা যায়নি।'));
          return;
        }
        resolve({
          durationSec,
          width: video.videoWidth || 720,
          height: video.videoHeight || 1280,
        });
      };
      video.onerror = () => {
        window.clearTimeout(timer);
        reject(new Error('ভিডিও ফরম্যাটটি এই ব্রাউজারে পড়া যাচ্ছে না। MP4 ব্যবহার করুন।'));
      };
      video.src = objectUrl;
    });
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

export function formatBytesMb(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 MB';
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function pickSupportedRecorderMime(): string | null {
  if (typeof MediaRecorder === 'undefined') return null;
  const candidates = [
    'video/webm;codecs=vp9,opus',
    'video/webm;codecs=vp8,opus',
    'video/webm;codecs=vp9',
    'video/webm;codecs=vp8',
    'video/webm',
    'video/mp4',
  ];
  for (const mime of candidates) {
    if (MediaRecorder.isTypeSupported(mime)) return mime;
  }
  return null;
}

/**
 * Attempts lightweight client-side 720p compression via canvas + MediaRecorder
 * targeting ~1.1 Mbps (~5–8 MB for 45 seconds).
 * Falls back cleanly to the original file if already light (<= 8 MB) or if the
 * browser doesn't support live canvas capture recording.
 */
export async function compressVideoTo720p(
  file: File,
  metadata: VideoMetadataInfo,
  onProgress?: (percent: number) => void,
): Promise<{blob: Blob; fileName: string; compressed: boolean}> {
  const safeBase = (file.name || 'product-video').replace(/\.[^/.]+$/, '');

  // Already lightweight & within 720p: skip slow real-time re-encode to save phone battery!
  const longestSide = Math.max(metadata.width, metadata.height);
  if (file.size <= 6 * 1024 * 1024 && longestSide <= 1280) {
    if (onProgress) onProgress(100);
    return {
      blob: file,
      fileName: file.name || `${safeBase}.mp4`,
      compressed: false,
    };
  }

  const mimeType = pickSupportedRecorderMime();
  if (!mimeType || typeof HTMLCanvasElement === 'undefined') {
    if (file.size > MAX_RAW_FALLBACK_BYTES) {
      throw new Error(
        `ভিডিওটি অনেক বড় (${formatBytesMb(file.size)})। ফোনে ৭২০p বা ২৪ MB-এর নিচে করে আপলোড করুন।`,
      );
    }
    return {blob: file, fileName: file.name || `${safeBase}.mp4`, compressed: false};
  }

  const objectUrl = URL.createObjectURL(file);
  const video = document.createElement('video');
  video.src = objectUrl;
  video.muted = true;
  video.playsInline = true;
  video.preload = 'auto';

  try {
    await new Promise<void>((resolve, reject) => {
      video.onloadeddata = () => resolve();
      video.onerror = () => reject(new Error('ভিডিও কম্প্রেস করা যায়নি।'));
      video.load();
    });

    // Preserve aspect ratio, clamp longest side to 1280 (720p landscape or 720×1280 portrait)
    const srcW = video.videoWidth || metadata.width || 720;
    const srcH = video.videoHeight || metadata.height || 1280;
    const maxLong = 1280;
    const maxShort = 720;
    let scale = 1;
    if (srcW >= srcH) {
      scale = Math.min(1, maxLong / srcW, maxShort / srcH);
    } else {
      scale = Math.min(1, maxShort / srcW, maxLong / srcH);
    }
    // Keep dimensions even for encoder compatibility
    const targetW = Math.max(2, Math.round((srcW * scale) / 2) * 2);
    const targetH = Math.max(2, Math.round((srcH * scale) / 2) * 2);

    const canvas = document.createElement('canvas');
    canvas.width = targetW;
    canvas.height = targetH;
    const ctx = canvas.getContext('2d');
    if (!ctx || typeof canvas.captureStream !== 'function') {
      if (file.size > MAX_RAW_FALLBACK_BYTES) {
        throw new Error(
          `ভিডিওটি অনেক বড় (${formatBytesMb(file.size)})। ২৪ MB-এর নিচে করে আপলোড করুন।`,
        );
      }
      return {blob: file, fileName: file.name || `${safeBase}.mp4`, compressed: false};
    }

    const canvasStream = canvas.captureStream(24);

    // Preserve audio track when browser supports captureStream on video
    try {
      const mediaEl = video as HTMLVideoElement & {
        captureStream?: () => MediaStream;
        mozCaptureStream?: () => MediaStream;
      };
      const audioSource = mediaEl.captureStream?.() || mediaEl.mozCaptureStream?.();
      if (audioSource) {
        for (const track of audioSource.getAudioTracks()) {
          canvasStream.addTrack(track);
        }
      }
    } catch {
      // Proceed silently with video-only if audio capture blocked
    }

    // Target ~820 kbps video bitrate -> ~4.6 MB for 45 seconds (3–6 MB range)!
    const recorder = new MediaRecorder(canvasStream, {
      mimeType,
      videoBitsPerSecond: 820_000,
    });

    const chunks: BlobPart[] = [];
    recorder.ondataavailable = (ev) => {
      if (ev.data && ev.data.size > 0) chunks.push(ev.data);
    };

    const donePromise = new Promise<Blob>((resolve, reject) => {
      recorder.onstop = () => {
        const result = new Blob(chunks, {
          type: mimeType.startsWith('video/mp4') ? 'video/mp4' : 'video/webm',
        });
        if (result.size === 0) {
          reject(new Error('কম্প্রেস করা ভিডিও খালি এসেছে।'));
        } else {
          resolve(result);
        }
      };
      recorder.onerror = () => reject(new Error('ভিডিও রেকর্ডিং ব্যর্থ হয়েছে।'));
    });

    const duration = Math.max(0.5, Math.min(MAX_VIDEO_DURATION_SEC, metadata.durationSec));
    let rafId = 0;

    const drawFrame = () => {
      if (video.paused || video.ended) return;
      ctx.drawImage(video, 0, 0, targetW, targetH);
      if (onProgress) {
        const pct = Math.min(98, Math.round((video.currentTime / duration) * 98));
        onProgress(pct);
      }
      rafId = window.requestAnimationFrame(drawFrame);
    };

    recorder.start(250);
    await video.play();
    drawFrame();

    await new Promise<void>((resolve) => {
      const finish = () => {
        window.cancelAnimationFrame(rafId);
        if (recorder.state !== 'inactive') recorder.stop();
        resolve();
      };
      video.onended = finish;
      window.setTimeout(finish, (duration + 1.5) * 1000);
    });

    const compressedBlob = await donePromise;
    if (onProgress) onProgress(100);

    // Only keep compressed output if it actually reduced file size
    if (compressedBlob.size < file.size) {
      const ext = compressedBlob.type.includes('mp4') ? 'mp4' : 'webm';
      return {
        blob: compressedBlob,
        fileName: `${safeBase}-720p.${ext}`,
        compressed: true,
      };
    }

    if (file.size > MAX_RAW_FALLBACK_BYTES) {
      throw new Error(
        `ভিডিওটি অনেক বড় (${formatBytesMb(file.size)})। ২৪ MB-এর ছোট ভিডিও বেছে নিন।`,
      );
    }

    return {
      blob: file,
      fileName: file.name || `${safeBase}.mp4`,
      compressed: false,
    };
  } finally {
    video.pause();
    video.src = '';
    URL.revokeObjectURL(objectUrl);
  }
}

/**
 * Generates an optimized lightweight delivery URL for Cloudinary videos so
 * mobile visitors always stream compact H.264/MP4 <= 720p.
 */
export function toOptimizedCloudinaryVideoUrl(url: string): string {
  const trimmed = url.trim();
  if (!trimmed.includes('res.cloudinary.com') || !trimmed.includes('/video/upload/')) {
    return trimmed;
  }
  if (
    trimmed.includes('/video/upload/f_mp4,q_auto') ||
    trimmed.includes('/video/upload/q_auto')
  ) {
    return trimmed;
  }
  return trimmed.replace(
    '/video/upload/',
    '/video/upload/f_mp4,q_auto:eco,w_720,c_limit/',
  );
}

/**
 * Uploads the compressed product video directly to Cloudinary unsigned preset.
 */
export async function uploadProductVideoToCloudinary(
  blob: Blob,
  fileName: string,
  onProgress?: (percent: number) => void,
): Promise<string> {
  const formData = new FormData();
  formData.append('file', blob, fileName);
  formData.append('upload_preset', CLOUDINARY_UPLOAD_PRESET);

  return new Promise<string>((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('POST', CLOUDINARY_VIDEO_UPLOAD_URL, true);

    xhr.upload.onprogress = (event) => {
      if (event.lengthComputable && onProgress) {
        const pct = Math.min(99, Math.round((event.loaded / event.total) * 99));
        onProgress(pct);
      }
    };

    xhr.onerror = () => {
      reject(
        new Error(
          'ইন্টারনেট সংযোগের সমস্যা হয়েছে। ভিডিও আপলোড করা যায়নি, আবার চেষ্টা করুন।',
        ),
      );
    };

    xhr.onload = () => {
      let data: Record<string, unknown> = {};
      try {
        data = JSON.parse(xhr.responseText || '{}') as Record<string, unknown>;
      } catch {
        // Non-JSON response fallback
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
              ? `ভিডিও আপলোড ব্যর্থ হয়েছে: ${apiErr}`
              : 'Cloudinary-তে ভিডিও আপলোড করা যায়নি। আবার চেষ্টা করুন।',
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
