export type QualityPresetId = '1080p' | '1440p' | '2160p' | '4k';

export interface QualityPreset {
  id: QualityPresetId;
  label: string;
  badge: string;
  width: number;
  height: number;
  bitrate: number;
  bitrateLabel: string;
}

export const QUALITY_PRESETS: QualityPreset[] = [
  {
    id: '1080p',
    label: '1080p',
    badge: 'Full HD',
    width: 1920,
    height: 1080,
    bitrate: 8_000_000,
    bitrateLabel: '8 Mbps',
  },
  {
    id: '1440p',
    label: '1440p',
    badge: '2K QHD',
    width: 2560,
    height: 1440,
    bitrate: 14_000_000,
    bitrateLabel: '14 Mbps',
  },
  {
    id: '2160p',
    label: '2160p',
    badge: 'Ultra HD',
    width: 3840,
    height: 2160,
    bitrate: 24_000_000,
    bitrateLabel: '24 Mbps',
  },
  {
    id: '4k',
    label: '4K',
    badge: '4K Cinema',
    width: 4096,
    height: 2160,
    bitrate: 32_000_000,
    bitrateLabel: '32 Mbps',
  },
];

export function getQualityPreset(id: QualityPresetId): QualityPreset {
  return QUALITY_PRESETS.find((p) => p.id === id) || QUALITY_PRESETS[0];
}

/**
 * Computes aspect-ratio-safe even output dimensions for 1080p, 1440p, 2160p, and 4K.
 */
export function computeEnhancedDimensions(
  srcW: number,
  srcH: number,
  presetId: QualityPresetId,
  keepAspect = true
): { width: number; height: number } {
  const preset = getQualityPreset(presetId);
  if (srcW <= 0 || srcH <= 0 || !keepAspect) {
    return { width: preset.width, height: preset.height };
  }

  const MAX_CANVAS_EDGE = 4096;
  let targetW: number;
  let targetH: number;

  if (srcH > srcW) {
    // Portrait orientation (e.g. 9:16 mobile photo / reel)
    const shortEdge = preset.height;
    targetW = shortEdge;
    targetH = Math.round((srcH / srcW) * targetW);
    if (targetH > MAX_CANVAS_EDGE) {
      targetH = MAX_CANVAS_EDGE;
      targetW = Math.round((srcW / srcH) * targetH);
    }
  } else {
    // Landscape or square
    targetW = preset.width;
    targetH = Math.round((srcH / srcW) * targetW);
    if (targetH > MAX_CANVAS_EDGE) {
      targetH = MAX_CANVAS_EDGE;
      targetW = Math.round((srcW / srcH) * targetH);
    }
  }

  // Video codecs require even pixel dimensions
  return {
    width: Math.max(2, Math.round(targetW / 2) * 2),
    height: Math.max(2, Math.round(targetH / 2) * 2),
  };
}

export interface ImageEnhanceOptions {
  sharpness: number; // 0..100
  clarity: number; // 0..100
  vibrance: number; // 0..100
  denoise: boolean;
}

/**
 * Progressive high-quality upscaling + tonal clarity + edge-aware unsharp mask sharpening.
 */
export function renderEnhancedImage(
  canvas: HTMLCanvasElement,
  img: HTMLImageElement,
  targetW: number,
  targetH: number,
  options: ImageEnhanceOptions
): void {
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) return;

  // Step 1: Progressive multi-step upscale when enlarging > 1.75x to reduce aliasing
  let currentSource: HTMLImageElement | HTMLCanvasElement = img;
  let curW = img.naturalWidth;
  let curH = img.naturalHeight;

  while (curW * 1.75 < targetW && curH * 1.75 < targetH) {
    const nextW = Math.min(targetW, Math.round(curW * 1.65));
    const nextH = Math.min(targetH, Math.round(curH * 1.65));
    const stepCanvas = document.createElement('canvas');
    stepCanvas.width = nextW;
    stepCanvas.height = nextH;
    const sctx = stepCanvas.getContext('2d');
    if (!sctx) break;
    sctx.imageSmoothingEnabled = true;
    sctx.imageSmoothingQuality = 'high';
    sctx.drawImage(currentSource, 0, 0, nextW, nextH);
    currentSource = stepCanvas;
    curW = nextW;
    curH = nextH;
  }

  // Step 2: Final draw onto target resolution with optional pre-denoise + tonal clarity
  canvas.width = targetW;
  canvas.height = targetH;
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';

  const contrastPct = 100 + Math.round(options.clarity * 0.24);
  const saturatePct = 100 + Math.round(options.vibrance * 0.32);
  const brightnessPct = 100 + Math.round(options.clarity * 0.04);
  const filterParts = [
    `contrast(${contrastPct}%)`,
    `saturate(${saturatePct}%)`,
    `brightness(${brightnessPct}%)`,
  ];
  if (options.denoise) {
    filterParts.unshift('blur(0.45px)');
  }
  ctx.filter = filterParts.join(' ');
  ctx.drawImage(currentSource, 0, 0, targetW, targetH);
  ctx.filter = 'none';

  // Step 3: Fast 3x3 edge-aware unsharp mask sharpening directly on pixel buffer
  if (options.sharpness > 0) {
    const amount = (options.sharpness / 100) * 0.85;
    const threshold = options.denoise ? 6 : 3;
    const imgData = ctx.getImageData(0, 0, targetW, targetH);
    const src = new Uint8ClampedArray(imgData.data);
    const dst = imgData.data;
    const stride = targetW * 4;

    for (let y = 1; y < targetH - 1; y++) {
      let rowOffset = y * stride + 4;
      for (let x = 1; x < targetW - 1; x++) {
        for (let c = 0; c < 3; c++) {
          const idx = rowOffset + c;
          const center = src[idx];
          const avgNeighbors =
            (src[idx - 4] + src[idx + 4] + src[idx - stride] + src[idx + stride]) * 0.25;
          const diff = center - avgNeighbors;
          if (diff > threshold || diff < -threshold) {
            const val = center + diff * amount * 3.2;
            dst[idx] = val < 0 ? 0 : val > 255 ? 255 : val;
          }
        }
        rowOffset += 4;
      }
    }

    ctx.putImageData(imgData, 0, 0);
  }
}

/**
 * Generates a normalized 3x3 SVG feConvolveMatrix kernel string for GPU-accelerated video sharpening.
 */
export function buildVideoSharpenKernel(sharpnessPct: number): string {
  const k = Number(((Math.max(0, Math.min(100, sharpnessPct)) / 100) * 0.65).toFixed(3));
  const center = Number((1 + 4 * k).toFixed(3));
  return `0 ${-k} 0 ${-k} ${center} ${-k} 0 ${-k} 0`;
}

export function buildVideoEnhanceFilterCss(
  clarity: number,
  vibrance: number,
  sharpness: number,
  svgFilterId?: string
): string {
  const contrastPct = 100 + Math.round(clarity * 0.22);
  const saturatePct = 100 + Math.round(vibrance * 0.3);
  const brightnessPct = 100 + Math.round(clarity * 0.04);
  const parts: string[] = [];
  if (svgFilterId && sharpness > 0) {
    parts.push(`url(#${svgFilterId})`);
  }
  parts.push(`contrast(${contrastPct}%)`);
  parts.push(`saturate(${saturatePct}%)`);
  parts.push(`brightness(${brightnessPct}%)`);
  return parts.join(' ');
}
