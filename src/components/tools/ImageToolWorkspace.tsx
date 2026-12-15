import React, { useEffect, useRef, useState } from 'react';
import {
  Aperture,
  Check,
  Copy,
  Download,
  Eye,
  FlipHorizontal,
  FlipVertical,
  Loader2,
  Lock,
  Pipette,
  RotateCcw,
  RotateCw,
  Unlock,
} from 'lucide-react';
import { ToolItem } from '../../types';
import { formatBytes, triggerDownload } from '../../utils/myFiles';
import {
  QUALITY_PRESETS,
  QualityPresetId,
  computeEnhancedDimensions,
  renderEnhancedImage,
} from '../../utils/qualityEnhancer';
import { FileDropZone } from './FileDropZone';

interface ImageToolWorkspaceProps {
  tool: ToolItem;
  onFileProduced: (blob: Blob, fileName: string) => void;
}

function rgbToHex(r: number, g: number, b: number) {
  return (
    '#' +
    [r, g, b]
      .map((v) => v.toString(16).padStart(2, '0'))
      .join('')
      .toUpperCase()
  );
}

function rgbToHsl(r: number, g: number, b: number) {
  r /= 255;
  g /= 255;
  b /= 255;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  let h = 0;
  let s = 0;
  const l = (max + min) / 2;
  if (max !== min) {
    const d = max - min;
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    switch (max) {
      case r:
        h = (g - b) / d + (g < b ? 6 : 0);
        break;
      case g:
        h = (b - r) / d + 2;
        break;
      case b:
        h = (r - g) / d + 4;
        break;
    }
    h /= 6;
  }
  return `hsl(${Math.round(h * 360)}, ${Math.round(s * 100)}%, ${Math.round(l * 100)}%)`;
}

export function ImageToolWorkspace({ tool, onFileProduced }: ImageToolWorkspaceProps) {
  const [sourceFile, setSourceFile] = useState<File | null>(null);
  const [imgEl, setImgEl] = useState<HTMLImageElement | null>(null);
  const [origDims, setOrigDims] = useState({ w: 0, h: 0 });
  const [outputUrl, setOutputUrl] = useState('');
  const [outputBlob, setOutputBlob] = useState<Blob | null>(null);
  const [outputSize, setOutputSize] = useState(0);

  // Compress / Convert
  const [quality, setQuality] = useState(78);
  const [format, setFormat] = useState<'jpeg' | 'png' | 'webp'>(
    tool.config?.targetFormat === 'jpeg' || tool.config?.targetFormat === 'webp'
      ? tool.config.targetFormat
      : 'png'
  );
  const [bgFill, setBgFill] = useState('#FFFFFF');

  // Resize
  const [width, setWidth] = useState(800);
  const [height, setHeight] = useState(600);
  const [lockAspect, setLockAspect] = useState(true);

  // Crop (percent)
  const [cropX, setCropX] = useState(10);
  const [cropY, setCropY] = useState(10);
  const [cropW, setCropW] = useState(80);
  const [cropH, setCropH] = useState(80);

  // Remove BG
  const [keyColor, setKeyColor] = useState<[number, number, number]>([255, 255, 255]);
  const [tolerance, setTolerance] = useState(38);
  const [replaceBg, setReplaceBg] = useState<'transparent' | 'white' | 'custom'>('transparent');
  const [customReplaceColor, setCustomReplaceColor] = useState('#F1F5F9');

  // Upscale
  const [scaleFactor, setScaleFactor] = useState<2 | 3 | 4>(2);
  const [sharpen, setSharpen] = useState(true);

  // Quality Enhancer (1080p / 1440p / 2160p / 4K)
  const [enhancePreset, setEnhancePreset] = useState<QualityPresetId>('1080p');
  const [enhanceKeepAspect, setEnhanceKeepAspect] = useState(true);
  const [enhanceSharpness, setEnhanceSharpness] = useState(55);
  const [enhanceClarity, setEnhanceClarity] = useState(20);
  const [enhanceVibrance, setEnhanceVibrance] = useState(15);
  const [enhanceDenoise, setEnhanceDenoise] = useState(true);
  const [enhanceFormat, setEnhanceFormat] = useState<'png' | 'jpeg' | 'webp'>('png');
  const [enhancing, setEnhancing] = useState(false);
  const [compareOriginal, setCompareOriginal] = useState(false);
  const [sourcePreviewUrl, setSourcePreviewUrl] = useState('');
  const [enhancedDims, setEnhancedDims] = useState({ w: 0, h: 0 });

  // Blur / Pixelate
  const [blurMode, setBlurMode] = useState<'blur' | 'pixelate'>('blur');
  const [blurAmount, setBlurAmount] = useState(8);

  // Filters
  const [brightness, setBrightness] = useState(100);
  const [contrast, setContrast] = useState(100);
  const [saturation, setSaturation] = useState(100);
  const [grayscale, setGrayscale] = useState(0);
  const [sepia, setSepia] = useState(0);

  // Flip / Rotate
  const [flipH, setFlipH] = useState(false);
  const [flipV, setFlipV] = useState(false);
  const [rotation, setRotation] = useState(0);

  // Watermark
  const [wmText, setWmText] = useState('© Tool Base');
  const [wmOpacity, setWmOpacity] = useState(0.5);
  const [wmSize, setWmSize] = useState(36);
  const [wmColor, setWmColor] = useState('#FFFFFF');

  // Meme Maker
  const [topText, setTopText] = useState('WHEN THE PDF');
  const [bottomText, setBottomText] = useState('CONVERTS IN 1 SECOND');
  const [memeSize, setMemeSize] = useState(44);

  // Round Corners
  const [roundPercent, setRoundPercent] = useState(25);

  // Color Picker
  const pickerCanvasRef = useRef<HTMLCanvasElement>(null);
  const [pickedColor, setPickedColor] = useState<{ r: number; g: number; b: number } | null>(null);
  const [palette, setPalette] = useState<string[]>([]);
  const [copiedCode, setCopiedCode] = useState('');

  useEffect(() => {
    setSourceFile(null);
    setImgEl(null);
    setOutputUrl('');
    setOutputBlob(null);
    setPickedColor(null);
    setPalette([]);
    setCompareOriginal(false);
    setSourcePreviewUrl('');
    setEnhancedDims({ w: 0, h: 0 });
    if (tool.config?.targetFormat === 'jpeg' || tool.config?.targetFormat === 'webp' || tool.config?.targetFormat === 'png') {
      setFormat(tool.config.targetFormat);
    } else if (tool.engine === 'image-compress') {
      setFormat('jpeg');
    } else {
      setFormat('png');
    }
  }, [tool.id, tool.engine, tool.config?.targetFormat]);

  const handleFile = (files: File[]) => {
    const f = files[0];
    if (!f) return;
    setSourceFile(f);
    setCompareOriginal(false);
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = String(reader.result);
      setSourcePreviewUrl(dataUrl);
      const img = new Image();
      img.onload = () => {
        setImgEl(img);
        setOrigDims({ w: img.naturalWidth, h: img.naturalHeight });
        setWidth(img.naturalWidth);
        setHeight(img.naturalHeight);
        // Auto-sample corner pixel for Remove Background
        const probe = document.createElement('canvas');
        probe.width = Math.min(img.naturalWidth, 200);
        probe.height = Math.min(img.naturalHeight, 200);
        const pctx = probe.getContext('2d');
        if (pctx) {
          pctx.drawImage(img, 0, 0, probe.width, probe.height);
          const corner = pctx.getImageData(2, 2, 1, 1).data;
          setKeyColor([corner[0], corner[1], corner[2]]);
          // Extract simple 6-swatch dominant palette
          const swatches = new Set<string>();
          const stepX = Math.max(1, Math.floor(probe.width / 6));
          const stepY = Math.max(1, Math.floor(probe.height / 6));
          for (let y = stepY; y < probe.height && swatches.size < 6; y += stepY) {
            for (let x = stepX; x < probe.width && swatches.size < 6; x += stepX) {
              const px = pctx.getImageData(x, y, 1, 1).data;
              swatches.add(rgbToHex(px[0], px[1], px[2]));
            }
          }
          setPalette(Array.from(swatches));
        }
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(f);
  };

  // Render live processed output whenever parameters change
  useEffect(() => {
    if (
      !imgEl ||
      tool.engine === 'image-color-picker' ||
      tool.engine === 'image-cleanup' ||
      tool.engine === 'image-enhance'
    ) {
      return;
    }

    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let outMime = `image/${format}`;
    let outQuality = quality / 100;

    if (tool.engine === 'image-compress' || tool.engine === 'image-convert') {
      canvas.width = imgEl.naturalWidth;
      canvas.height = imgEl.naturalHeight;
      if (format === 'jpeg') {
        ctx.fillStyle = bgFill;
        ctx.fillRect(0, 0, canvas.width, canvas.height);
      }
      ctx.drawImage(imgEl, 0, 0);
    } else if (tool.engine === 'image-resize') {
      canvas.width = Math.max(1, width);
      canvas.height = Math.max(1, height);
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(imgEl, 0, 0, canvas.width, canvas.height);
      outMime = 'image/png';
    } else if (tool.engine === 'image-crop') {
      const sx = Math.round((cropX / 100) * imgEl.naturalWidth);
      const sy = Math.round((cropY / 100) * imgEl.naturalHeight);
      const sw = Math.max(1, Math.round((cropW / 100) * imgEl.naturalWidth));
      const sh = Math.max(1, Math.round((cropH / 100) * imgEl.naturalHeight));
      canvas.width = sw;
      canvas.height = sh;
      ctx.drawImage(imgEl, sx, sy, sw, sh, 0, 0, sw, sh);
      outMime = 'image/png';
    } else if (tool.engine === 'image-remove-bg') {
      canvas.width = imgEl.naturalWidth;
      canvas.height = imgEl.naturalHeight;
      ctx.drawImage(imgEl, 0, 0);
      const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
      const data = imageData.data;
      const [kr, kg, kb] = keyColor;
      const maxDist = tolerance * 2.55;
      const feather = 28;
      for (let i = 0; i < data.length; i += 4) {
        const dr = data[i] - kr;
        const dg = data[i + 1] - kg;
        const db = data[i + 2] - kb;
        const dist = Math.sqrt(dr * dr + dg * dg + db * db);
        if (dist <= maxDist) {
          data[i + 3] = 0;
        } else if (dist < maxDist + feather) {
          data[i + 3] = Math.round(((dist - maxDist) / feather) * data[i + 3]);
        }
      }
      ctx.putImageData(imageData, 0, 0);
      if (replaceBg !== 'transparent') {
        const finalCanvas = document.createElement('canvas');
        finalCanvas.width = canvas.width;
        finalCanvas.height = canvas.height;
        const fctx = finalCanvas.getContext('2d')!;
        fctx.fillStyle = replaceBg === 'white' ? '#FFFFFF' : customReplaceColor;
        fctx.fillRect(0, 0, finalCanvas.width, finalCanvas.height);
        fctx.drawImage(canvas, 0, 0);
        ctx.clearRect(0, 0, canvas.width, canvas.height);
        ctx.drawImage(finalCanvas, 0, 0);
      }
      outMime = 'image/png';
    } else if (tool.engine === 'image-upscale') {
      const targetW = Math.min(4096, imgEl.naturalWidth * scaleFactor);
      const targetH = Math.min(4096, imgEl.naturalHeight * scaleFactor);
      canvas.width = targetW;
      canvas.height = targetH;
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
      if (sharpen) {
        ctx.filter = 'contrast(1.06) saturate(1.04)';
      }
      ctx.drawImage(imgEl, 0, 0, targetW, targetH);
      outMime = 'image/png';
    } else if (tool.engine === 'image-blur') {
      canvas.width = imgEl.naturalWidth;
      canvas.height = imgEl.naturalHeight;
      if (blurMode === 'blur') {
        ctx.filter = `blur(${blurAmount}px)`;
        ctx.drawImage(imgEl, 0, 0);
      } else {
        const factor = Math.max(2, blurAmount * 2);
        const smallW = Math.max(1, Math.floor(canvas.width / factor));
        const smallH = Math.max(1, Math.floor(canvas.height / factor));
        const tmp = document.createElement('canvas');
        tmp.width = smallW;
        tmp.height = smallH;
        tmp.getContext('2d')!.drawImage(imgEl, 0, 0, smallW, smallH);
        ctx.imageSmoothingEnabled = false;
        ctx.drawImage(tmp, 0, 0, smallW, smallH, 0, 0, canvas.width, canvas.height);
      }
      outMime = 'image/png';
    } else if (tool.engine === 'image-filters') {
      canvas.width = imgEl.naturalWidth;
      canvas.height = imgEl.naturalHeight;
      ctx.filter = `brightness(${brightness}%) contrast(${contrast}%) saturate(${saturation}%) grayscale(${grayscale}%) sepia(${sepia}%)`;
      ctx.drawImage(imgEl, 0, 0);
      outMime = 'image/png';
    } else if (tool.engine === 'image-flip-rotate') {
      const rad = (rotation * Math.PI) / 180;
      const sin = Math.abs(Math.sin(rad));
      const cos = Math.abs(Math.cos(rad));
      canvas.width = Math.round(imgEl.naturalWidth * cos + imgEl.naturalHeight * sin);
      canvas.height = Math.round(imgEl.naturalWidth * sin + imgEl.naturalHeight * cos);
      ctx.translate(canvas.width / 2, canvas.height / 2);
      ctx.rotate(rad);
      ctx.scale(flipH ? -1 : 1, flipV ? -1 : 1);
      ctx.drawImage(imgEl, -imgEl.naturalWidth / 2, -imgEl.naturalHeight / 2);
      outMime = 'image/png';
    } else if (tool.engine === 'image-watermark') {
      canvas.width = imgEl.naturalWidth;
      canvas.height = imgEl.naturalHeight;
      ctx.drawImage(imgEl, 0, 0);
      ctx.save();
      ctx.globalAlpha = wmOpacity;
      ctx.fillStyle = wmColor;
      ctx.font = `700 ${wmSize}px "Plus Jakarta Sans", sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.translate(canvas.width / 2, canvas.height / 2);
      ctx.rotate(-0.35);
      ctx.fillText(wmText || 'WATERMARK', 0, 0);
      ctx.restore();
      outMime = 'image/png';
    } else if (tool.engine === 'image-meme') {
      canvas.width = imgEl.naturalWidth;
      canvas.height = imgEl.naturalHeight;
      ctx.drawImage(imgEl, 0, 0);
      const scaledSize = Math.max(20, Math.round((memeSize / 600) * canvas.width));
      ctx.font = `900 ${scaledSize}px Impact, "Arial Black", sans-serif`;
      ctx.textAlign = 'center';
      ctx.fillStyle = '#FFFFFF';
      ctx.strokeStyle = '#000000';
      ctx.lineWidth = Math.max(3, scaledSize / 10);
      ctx.lineJoin = 'round';
      if (topText.trim()) {
        ctx.textBaseline = 'top';
        ctx.strokeText(topText.toUpperCase(), canvas.width / 2, scaledSize * 0.35);
        ctx.fillText(topText.toUpperCase(), canvas.width / 2, scaledSize * 0.35);
      }
      if (bottomText.trim()) {
        ctx.textBaseline = 'bottom';
        ctx.strokeText(bottomText.toUpperCase(), canvas.width / 2, canvas.height - scaledSize * 0.35);
        ctx.fillText(bottomText.toUpperCase(), canvas.width / 2, canvas.height - scaledSize * 0.35);
      }
      outMime = 'image/png';
    } else if (tool.engine === 'image-round') {
      canvas.width = imgEl.naturalWidth;
      canvas.height = imgEl.naturalHeight;
      const radius = (Math.min(canvas.width, canvas.height) / 2) * (roundPercent / 50);
      ctx.beginPath();
      ctx.roundRect(0, 0, canvas.width, canvas.height, radius);
      ctx.closePath();
      ctx.clip();
      ctx.drawImage(imgEl, 0, 0);
      outMime = 'image/png';
    }

    canvas.toBlob(
      (blob) => {
        if (!blob) return;
        setOutputBlob(blob);
        setOutputSize(blob.size);
        setOutputUrl((prev) => {
          if (prev) URL.revokeObjectURL(prev);
          return URL.createObjectURL(blob);
        });
      },
      outMime,
      outMime === 'image/png' ? undefined : outQuality
    );
  }, [
    imgEl,
    tool.engine,
    quality,
    format,
    bgFill,
    width,
    height,
    cropX,
    cropY,
    cropW,
    cropH,
    keyColor,
    tolerance,
    replaceBg,
    customReplaceColor,
    scaleFactor,
    sharpen,
    blurMode,
    blurAmount,
    brightness,
    contrast,
    saturation,
    grayscale,
    sepia,
    flipH,
    flipV,
    rotation,
    wmText,
    wmOpacity,
    wmSize,
    wmColor,
    topText,
    bottomText,
    memeSize,
    roundPercent,
  ]);

  // Dedicated debounced high-resolution Quality Enhancer pipeline (1080p / 1440p / 2160p / 4K)
  useEffect(() => {
    if (!imgEl || tool.engine !== 'image-enhance') return;
    let cancelled = false;
    const { width: targetW, height: targetH } = computeEnhancedDimensions(
      imgEl.naturalWidth,
      imgEl.naturalHeight,
      enhancePreset,
      enhanceKeepAspect
    );
    setEnhancedDims({ w: targetW, h: targetH });
    setEnhancing(true);

    const timer = window.setTimeout(() => {
      if (cancelled) return;
      const canvas = document.createElement('canvas');
      renderEnhancedImage(canvas, imgEl, targetW, targetH, {
        sharpness: enhanceSharpness,
        clarity: enhanceClarity,
        vibrance: enhanceVibrance,
        denoise: enhanceDenoise,
      });

      const outMime = `image/${enhanceFormat}`;
      canvas.toBlob(
        (blob) => {
          if (cancelled) return;
          setEnhancing(false);
          if (!blob) return;
          setOutputBlob(blob);
          setOutputSize(blob.size);
          setOutputUrl((prev) => {
            if (prev) URL.revokeObjectURL(prev);
            return URL.createObjectURL(blob);
          });
        },
        outMime,
        outMime === 'image/png' ? undefined : 0.96
      );
    }, 90);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [
    imgEl,
    tool.engine,
    enhancePreset,
    enhanceKeepAspect,
    enhanceSharpness,
    enhanceClarity,
    enhanceVibrance,
    enhanceDenoise,
    enhanceFormat,
  ]);

  // Draw color picker canvas
  useEffect(() => {
    if (tool.engine !== 'image-color-picker' || !imgEl || !pickerCanvasRef.current) return;
    const canvas = pickerCanvasRef.current;
    canvas.width = imgEl.naturalWidth;
    canvas.height = imgEl.naturalHeight;
    const ctx = canvas.getContext('2d');
    ctx?.drawImage(imgEl, 0, 0);
  }, [tool.engine, imgEl]);

  const handleCanvasColorPick = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const canvas = pickerCanvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const x = Math.floor(((e.clientX - rect.left) / rect.width) * canvas.width);
    const y = Math.floor(((e.clientY - rect.top) / rect.height) * canvas.height);
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const px = ctx.getImageData(x, y, 1, 1).data;
    setPickedColor({ r: px[0], g: px[1], b: px[2] });
  };

  const handleDownload = () => {
    if (!outputBlob || !outputUrl) return;
    const base = (sourceFile?.name || 'image').replace(/\.[^.]+$/, '');
    const ext = outputBlob.type.includes('jpeg')
      ? 'jpg'
      : outputBlob.type.includes('webp')
        ? 'webp'
        : 'png';
    const suffix =
      tool.engine === 'image-enhance' ? `enhanced-${enhancePreset}` : tool.id;
    const fileName = `${base}-${suffix}.${ext}`;
    onFileProduced(outputBlob, fileName);
    triggerDownload(outputUrl, fileName);
  };

  if (!sourceFile || !imgEl) {
    return (
      <FileDropZone
        category="image"
        accept="image/*"
        label={
          tool.engine === 'image-enhance'
            ? 'Upload Image to Enhance (1080p / 1440p / 2160p / 4K)'
            : 'Upload Image from PC or Mobile'
        }
        sublabel="Supports JPG, PNG, WEBP, GIF, and BMP"
        onFilesSelected={handleFile}
      />
    );
  }

  // Interactive Photo Cleanup & Watermark Remover (Brush Inpainting)
  if (tool.engine === 'image-cleanup') {
    return (
      <ImageCleanupView
        imgEl={imgEl}
        fileName={sourceFile.name}
        toolId={tool.id}
        onReplace={() => {
          setSourceFile(null);
          setImgEl(null);
        }}
        onFileProduced={onFileProduced}
      />
    );
  }

  // Color Picker special view
  if (tool.engine === 'image-color-picker') {
    const hex = pickedColor ? rgbToHex(pickedColor.r, pickedColor.g, pickedColor.b) : '#FF6B00';
    const rgbStr = pickedColor ? `rgb(${pickedColor.r}, ${pickedColor.g}, ${pickedColor.b})` : 'Click image';
    const hslStr = pickedColor ? rgbToHsl(pickedColor.r, pickedColor.g, pickedColor.b) : '—';

    return (
      <div className="space-y-6">
        <div className="flex items-center justify-between">
          <p className="text-sm font-medium text-slate-600 dark:text-slate-400 flex items-center gap-2">
            <Pipette className="w-4 h-4 text-[#F97316]" />
            <span>Click anywhere on your image to sample exact colors</span>
          </p>
          <button
            type="button"
            onClick={() => {
              setSourceFile(null);
              setImgEl(null);
            }}
            className="text-xs font-semibold text-slate-500 hover:text-red-500"
          >
            Upload different image
          </button>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="lg:col-span-2 rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-100 dark:bg-[#0D1117] p-4 flex items-center justify-center">
            <canvas
              ref={pickerCanvasRef}
              onClick={handleCanvasColorPick}
              className="max-w-full max-h-[420px] rounded-lg cursor-crosshair shadow-sm"
            />
          </div>
          <div className="space-y-4">
            <div className="p-5 rounded-2xl bg-slate-50 dark:bg-[#0F141D] border border-slate-200 dark:border-slate-800 space-y-4">
              <div
                className="w-full h-24 rounded-xl border border-slate-200 dark:border-slate-700"
                style={{ backgroundColor: hex }}
              />
              {[
                ['HEX', hex],
                ['RGB', rgbStr],
                ['HSL', hslStr],
              ].map(([lbl, val]) => (
                <div key={lbl} className="flex items-center justify-between text-sm">
                  <span className="text-slate-500 font-medium">{lbl}</span>
                  <button
                    type="button"
                    onClick={() => {
                      navigator.clipboard.writeText(val);
                      setCopiedCode(lbl);
                      setTimeout(() => setCopiedCode(''), 1500);
                    }}
                    className="inline-flex items-center gap-1.5 font-mono text-xs font-semibold text-slate-800 dark:text-slate-200 hover:text-[#FF6B00]"
                  >
                    <span>{val}</span>
                    {copiedCode === lbl ? <Check className="w-3.5 h-3.5 text-emerald-500" /> : <Copy className="w-3.5 h-3.5 opacity-60" />}
                  </button>
                </div>
              ))}
            </div>

            {palette.length > 0 && (
              <div className="p-5 rounded-2xl bg-slate-50 dark:bg-[#0F141D] border border-slate-200 dark:border-slate-800 space-y-2.5">
                <p className="text-xs font-semibold text-slate-600 dark:text-slate-400">
                  Detected Swatches
                </p>
                <div className="grid grid-cols-3 gap-2">
                  {palette.map((c) => (
                    <button
                      key={c}
                      type="button"
                      onClick={() => {
                        navigator.clipboard.writeText(c);
                        setCopiedCode(c);
                        setTimeout(() => setCopiedCode(''), 1500);
                      }}
                      className="flex flex-col items-center gap-1 p-1.5 rounded-lg bg-white dark:bg-[#161B22] border border-slate-200 dark:border-slate-700"
                    >
                      <span className="w-full h-8 rounded" style={{ backgroundColor: c }} />
                      <span className="text-[11px] font-mono">{copiedCode === c ? 'Copied' : c}</span>
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3 text-sm">
        <div className="text-slate-600 dark:text-slate-400 tabular-nums">
          <span className="font-semibold text-slate-900 dark:text-white">{sourceFile.name}</span>
          {' · '}
          <span>{origDims.w} × {origDims.h}px</span>
          {tool.engine === 'image-enhance' && enhancedDims.w > 0 && (
            <>
              {' → '}
              <span className="font-semibold text-[#FF6B00]">
                {enhancedDims.w} × {enhancedDims.h}px ({enhancePreset.toUpperCase()})
              </span>
            </>
          )}
          {' · '}
          <span>Original {formatBytes(sourceFile.size)}</span>
          {outputSize > 0 && (
            <>
              {' → '}
              <span className="font-semibold text-[#0D9488] dark:text-[#2DD4BF]">
                Output {formatBytes(outputSize)}
              </span>
            </>
          )}
        </div>
        <button
          type="button"
          onClick={() => {
            setSourceFile(null);
            setImgEl(null);
            setOutputUrl('');
          }}
          className="text-xs font-semibold text-slate-500 hover:text-red-500"
        >
          Replace image
        </button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Controls Column */}
        <div className="space-y-4 p-5 rounded-2xl bg-slate-50 dark:bg-[#0F141D] border border-slate-200 dark:border-slate-800">
          {(tool.engine === 'image-compress' || tool.engine === 'image-convert') && (
            <>
              <div>
                <label className="block text-sm font-semibold text-slate-700 dark:text-slate-300 mb-2">
                  Output Format
                </label>
                <div className="grid grid-cols-3 gap-2">
                  {(['jpeg', 'png', 'webp'] as const).map((f) => (
                    <button
                      key={f}
                      type="button"
                      onClick={() => setFormat(f)}
                      className={`py-2 rounded-xl text-xs font-bold uppercase border ${
                        format === f
                          ? 'bg-[#F97316] text-white border-[#F97316]'
                          : 'bg-white dark:bg-[#161B22] text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700'
                      }`}
                    >
                      {f === 'jpeg' ? 'JPG' : f}
                    </button>
                  ))}
                </div>
              </div>

              {format !== 'png' && (
                <div>
                  <label className="block text-sm font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Quality ({quality}%)
                  </label>
                  <input
                    type="range"
                    min={10}
                    max={98}
                    value={quality}
                    onChange={(e) => setQuality(Number(e.target.value))}
                    className="w-full accent-[#F97316]"
                  />
                </div>
              )}

              {format === 'jpeg' && (
                <div>
                  <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1">
                    Transparent Background Fill
                  </label>
                  <input
                    type="color"
                    value={bgFill}
                    onChange={(e) => setBgFill(e.target.value)}
                    className="w-16 h-9 rounded-lg cursor-pointer"
                  />
                </div>
              )}
            </>
          )}

          {tool.engine === 'image-resize' && (
            <>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1">
                    Width (px)
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={8000}
                    value={width}
                    onChange={(e) => {
                      const w = Math.max(1, Number(e.target.value));
                      setWidth(w);
                      if (lockAspect && origDims.w > 0) {
                        setHeight(Math.max(1, Math.round((w / origDims.w) * origDims.h)));
                      }
                    }}
                    className="w-full px-3 py-2 rounded-xl bg-white dark:bg-[#161B22] border border-slate-200 dark:border-slate-700 text-sm font-mono"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1">
                    Height (px)
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={8000}
                    value={height}
                    onChange={(e) => {
                      const h = Math.max(1, Number(e.target.value));
                      setHeight(h);
                      if (lockAspect && origDims.h > 0) {
                        setWidth(Math.max(1, Math.round((h / origDims.h) * origDims.w)));
                      }
                    }}
                    className="w-full px-3 py-2 rounded-xl bg-white dark:bg-[#161B22] border border-slate-200 dark:border-slate-700 text-sm font-mono"
                  />
                </div>
              </div>
              <button
                type="button"
                onClick={() => setLockAspect((v) => !v)}
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 dark:text-slate-300"
              >
                {lockAspect ? <Lock className="w-3.5 h-3.5 text-[#F97316]" /> : <Unlock className="w-3.5 h-3.5" />}
                <span>{lockAspect ? 'Aspect ratio locked' : 'Aspect ratio unlocked'}</span>
              </button>
              <div className="flex flex-wrap gap-2 pt-2">
                {[0.5, 0.75, 1.5].map((mult) => (
                  <button
                    key={mult}
                    type="button"
                    onClick={() => {
                      setWidth(Math.max(1, Math.round(origDims.w * mult)));
                      setHeight(Math.max(1, Math.round(origDims.h * mult)));
                    }}
                    className="px-3 py-1.5 text-xs font-semibold rounded-lg bg-white dark:bg-[#161B22] border border-slate-200 dark:border-slate-700 hover:border-[#F97316]"
                  >
                    {Math.round(mult * 100)}%
                  </button>
                ))}
              </div>
            </>
          )}

          {tool.engine === 'image-crop' && (
            <div className="space-y-3">
              <div className="flex flex-wrap gap-2">
                {[
                  ['Center 1:1', 15, 15, 70, 70],
                  ['Wide 16:9', 0, 20, 100, 60],
                  ['Full', 0, 0, 100, 100],
                ].map(([label, x, y, w, h]) => (
                  <button
                    key={String(label)}
                    type="button"
                    onClick={() => {
                      setCropX(Number(x));
                      setCropY(Number(y));
                      setCropW(Number(w));
                      setCropH(Number(h));
                    }}
                    className="px-3 py-1.5 text-xs font-semibold rounded-lg bg-white dark:bg-[#161B22] border border-slate-200 dark:border-slate-700"
                  >
                    {label}
                  </button>
                ))}
              </div>
              {[
                { lbl: 'Left Offset', val: cropX, setter: setCropX, min: 0, max: 80 },
                { lbl: 'Top Offset', val: cropY, setter: setCropY, min: 0, max: 80 },
                { lbl: 'Crop Width', val: cropW, setter: setCropW, min: 10, max: 100 - cropX },
                { lbl: 'Crop Height', val: cropH, setter: setCropH, min: 10, max: 100 - cropY },
              ].map(({ lbl, val, setter, min, max }) => (
                <div key={lbl}>
                  <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400">
                    {lbl} ({val}%)
                  </label>
                  <input
                    type="range"
                    min={min}
                    max={Math.max(min, max)}
                    value={val}
                    onChange={(e) => setter(Number(e.target.value))}
                    className="w-full accent-[#F97316]"
                  />
                </div>
              ))}
            </div>
          )}

          {tool.engine === 'image-remove-bg' && (
            <div className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1.5">
                  Target Background Color
                </label>
                <div className="flex items-center gap-3">
                  <input
                    type="color"
                    value={rgbToHex(keyColor[0], keyColor[1], keyColor[2])}
                    onChange={(e) => {
                      const hex = e.target.value.replace('#', '');
                      setKeyColor([
                        parseInt(hex.slice(0, 2), 16),
                        parseInt(hex.slice(2, 4), 16),
                        parseInt(hex.slice(4, 6), 16),
                      ]);
                    }}
                    className="w-12 h-9 rounded-lg cursor-pointer"
                  />
                  <span className="text-xs text-slate-500">Auto-detected from image corner</span>
                </div>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1">
                  Edge Tolerance ({tolerance}%)
                </label>
                <input
                  type="range"
                  min={5}
                  max={85}
                  value={tolerance}
                  onChange={(e) => setTolerance(Number(e.target.value))}
                  className="w-full accent-[#F97316]"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1.5">
                  New Backdrop
                </label>
                <div className="grid grid-cols-3 gap-2">
                  {(['transparent', 'white', 'custom'] as const).map((opt) => (
                    <button
                      key={opt}
                      type="button"
                      onClick={() => setReplaceBg(opt)}
                      className={`py-1.5 text-xs font-semibold capitalize rounded-lg border ${
                        replaceBg === opt
                          ? 'bg-[#F97316] text-white border-[#F97316]'
                          : 'bg-white dark:bg-[#161B22] border-slate-200 dark:border-slate-700'
                      }`}
                    >
                      {opt}
                    </button>
                  ))}
                </div>
                {replaceBg === 'custom' && (
                  <input
                    type="color"
                    value={customReplaceColor}
                    onChange={(e) => setCustomReplaceColor(e.target.value)}
                    className="mt-2 w-16 h-8 rounded cursor-pointer"
                  />
                )}
              </div>
            </div>
          )}

          {tool.engine === 'image-upscale' && (
            <div className="space-y-4">
              <div>
                <label className="block text-sm font-semibold text-slate-700 dark:text-slate-300 mb-2">
                  Upscale Factor
                </label>
                <div className="grid grid-cols-3 gap-2">
                  {([2, 3, 4] as const).map((f) => (
                    <button
                      key={f}
                      type="button"
                      onClick={() => setScaleFactor(f)}
                      className={`py-2 rounded-xl text-sm font-bold border ${
                        scaleFactor === f
                          ? 'bg-[#F97316] text-white border-[#F97316]'
                          : 'bg-white dark:bg-[#161B22] border-slate-200 dark:border-slate-700'
                      }`}
                    >
                      {f}x
                    </button>
                  ))}
                </div>
                <p className="mt-2 text-xs text-slate-500 tabular-nums">
                  Target: {Math.min(4096, origDims.w * scaleFactor)} × {Math.min(4096, origDims.h * scaleFactor)}px
                </p>
              </div>
              <label className="flex items-center gap-2 text-sm text-slate-700 dark:text-slate-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={sharpen}
                  onChange={(e) => setSharpen(e.target.checked)}
                  className="accent-[#F97316]"
                />
                <span>Apply clarity &amp; contrast boost</span>
              </label>
            </div>
          )}

          {tool.engine === 'image-enhance' && (
            <div className="space-y-4">
              <div>
                <label className="block text-sm font-semibold text-slate-700 dark:text-slate-300 mb-2">
                  Target Quality Resolution
                </label>
                <div className="grid grid-cols-2 gap-2">
                  {QUALITY_PRESETS.map((preset) => (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() => setEnhancePreset(preset.id)}
                      className={`p-2.5 rounded-xl border text-left transition-all ${
                        enhancePreset === preset.id
                          ? 'bg-[#FF6B00] text-white border-[#FF6B00] shadow-sm'
                          : 'bg-white dark:bg-[#161B22] text-slate-800 dark:text-slate-200 border-slate-200 dark:border-slate-700 hover:border-[#FF6B00]/60'
                      }`}
                    >
                      <div className="flex items-center justify-between">
                        <span className="text-sm font-extrabold">{preset.label}</span>
                        <span
                          className={`text-[10px] font-bold px-1.5 py-0.5 rounded ${
                            enhancePreset === preset.id
                              ? 'bg-white/20 text-white'
                              : 'bg-[#FFF5EB] dark:bg-[#FF6B00]/15 text-[#FF6B00]'
                          }`}
                        >
                          {preset.badge}
                        </span>
                      </div>
                      <p
                        className={`mt-1 text-[11px] font-mono ${
                          enhancePreset === preset.id ? 'text-white/85' : 'text-slate-500 dark:text-slate-400'
                        }`}
                      >
                        {preset.width} × {preset.height}
                      </p>
                    </button>
                  ))}
                </div>
                <p className="mt-2 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                  Output size:{' '}
                  <span className="font-semibold text-slate-800 dark:text-slate-200">
                    {enhancedDims.w} × {enhancedDims.h}px
                  </span>
                </p>
              </div>

              <label className="flex items-center gap-2 text-xs font-semibold text-slate-600 dark:text-slate-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={enhanceKeepAspect}
                  onChange={(e) => setEnhanceKeepAspect(e.target.checked)}
                  className="accent-[#FF6B00]"
                />
                <span>Preserve original aspect ratio (no stretching)</span>
              </label>

              <div className="space-y-3 pt-1 border-t border-slate-200 dark:border-slate-800">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400">
                    Detail &amp; Sharpness ({enhanceSharpness}%)
                  </label>
                  <input
                    type="range"
                    min={0}
                    max={100}
                    value={enhanceSharpness}
                    onChange={(e) => setEnhanceSharpness(Number(e.target.value))}
                    className="w-full accent-[#FF6B00]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400">
                    Clarity &amp; Contrast ({enhanceClarity}%)
                  </label>
                  <input
                    type="range"
                    min={0}
                    max={100}
                    value={enhanceClarity}
                    onChange={(e) => setEnhanceClarity(Number(e.target.value))}
                    className="w-full accent-[#FF6B00]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400">
                    Color Vibrance ({enhanceVibrance}%)
                  </label>
                  <input
                    type="range"
                    min={0}
                    max={100}
                    value={enhanceVibrance}
                    onChange={(e) => setEnhanceVibrance(Number(e.target.value))}
                    className="w-full accent-[#FF6B00]"
                  />
                </div>
                <label className="flex items-center gap-2 text-xs font-semibold text-slate-600 dark:text-slate-300 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={enhanceDenoise}
                    onChange={(e) => setEnhanceDenoise(e.target.checked)}
                    className="accent-[#FF6B00]"
                  />
                  <span>Smart noise reduction before sharpening</span>
                </label>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1.5">
                  Export Format
                </label>
                <div className="grid grid-cols-3 gap-2">
                  {(['png', 'jpeg', 'webp'] as const).map((f) => (
                    <button
                      key={f}
                      type="button"
                      onClick={() => setEnhanceFormat(f)}
                      className={`py-1.5 rounded-lg text-xs font-bold uppercase border ${
                        enhanceFormat === f
                          ? 'bg-[#FF6B00] text-white border-[#FF6B00]'
                          : 'bg-white dark:bg-[#161B22] text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700'
                      }`}
                    >
                      {f === 'jpeg' ? 'JPG' : f}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}

          {tool.engine === 'image-blur' && (
            <div className="space-y-4">
              <div className="grid grid-cols-2 gap-2">
                {(['blur', 'pixelate'] as const).map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => setBlurMode(m)}
                    className={`py-2 text-xs font-bold capitalize rounded-xl border ${
                      blurMode === m
                        ? 'bg-[#F97316] text-white border-[#F97316]'
                        : 'bg-white dark:bg-[#161B22] border-slate-200 dark:border-slate-700'
                    }`}
                  >
                    {m}
                  </button>
                ))}
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400">
                  Intensity ({blurAmount})
                </label>
                <input
                  type="range"
                  min={1}
                  max={30}
                  value={blurAmount}
                  onChange={(e) => setBlurAmount(Number(e.target.value))}
                  className="w-full accent-[#F97316]"
                />
              </div>
            </div>
          )}

          {tool.engine === 'image-filters' && (
            <div className="space-y-3">
              <div className="flex flex-wrap gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    setBrightness(100);
                    setContrast(110);
                    setSaturation(100);
                    setGrayscale(100);
                    setSepia(0);
                  }}
                  className="px-2.5 py-1 text-xs font-semibold rounded-lg bg-white dark:bg-[#161B22] border border-slate-200 dark:border-slate-700"
                >
                  B&amp;W
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setBrightness(105);
                    setContrast(95);
                    setSaturation(85);
                    setGrayscale(0);
                    setSepia(65);
                  }}
                  className="px-2.5 py-1 text-xs font-semibold rounded-lg bg-white dark:bg-[#161B22] border border-slate-200 dark:border-slate-700"
                >
                  Vintage
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setBrightness(100);
                    setContrast(100);
                    setSaturation(100);
                    setGrayscale(0);
                    setSepia(0);
                  }}
                  className="px-2.5 py-1 text-xs font-semibold rounded-lg bg-white dark:bg-[#161B22] border border-slate-200 dark:border-slate-700"
                >
                  Reset
                </button>
              </div>
              {[
                { lbl: 'Brightness', val: brightness, setter: setBrightness, min: 30, max: 200 },
                { lbl: 'Contrast', val: contrast, setter: setContrast, min: 30, max: 200 },
                { lbl: 'Saturation', val: saturation, setter: setSaturation, min: 0, max: 200 },
                { lbl: 'Grayscale', val: grayscale, setter: setGrayscale, min: 0, max: 100 },
                { lbl: 'Sepia', val: sepia, setter: setSepia, min: 0, max: 100 },
              ].map(({ lbl, val, setter, min, max }) => (
                <div key={lbl}>
                  <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400">
                    {lbl} ({val}%)
                  </label>
                  <input
                    type="range"
                    min={min}
                    max={max}
                    value={val}
                    onChange={(e) => setter(Number(e.target.value))}
                    className="w-full accent-[#F97316]"
                  />
                </div>
              ))}
            </div>
          )}

          {tool.engine === 'image-flip-rotate' && (
            <div className="space-y-4">
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setFlipH((v) => !v)}
                  className="flex items-center justify-center gap-1.5 py-2.5 rounded-xl bg-white dark:bg-[#161B22] border border-slate-200 dark:border-slate-700 text-xs font-semibold"
                >
                  <FlipHorizontal className="w-4 h-4" />
                  <span>Flip H</span>
                </button>
                <button
                  type="button"
                  onClick={() => setFlipV((v) => !v)}
                  className="flex items-center justify-center gap-1.5 py-2.5 rounded-xl bg-white dark:bg-[#161B22] border border-slate-200 dark:border-slate-700 text-xs font-semibold"
                >
                  <FlipVertical className="w-4 h-4" />
                  <span>Flip V</span>
                </button>
                <button
                  type="button"
                  onClick={() => setRotation((r) => (r - 90 + 360) % 360)}
                  className="flex items-center justify-center gap-1.5 py-2.5 rounded-xl bg-white dark:bg-[#161B22] border border-slate-200 dark:border-slate-700 text-xs font-semibold"
                >
                  <RotateCcw className="w-4 h-4" />
                  <span>-90°</span>
                </button>
                <button
                  type="button"
                  onClick={() => setRotation((r) => (r + 90) % 360)}
                  className="flex items-center justify-center gap-1.5 py-2.5 rounded-xl bg-white dark:bg-[#161B22] border border-slate-200 dark:border-slate-700 text-xs font-semibold"
                >
                  <RotateCw className="w-4 h-4" />
                  <span>+90°</span>
                </button>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400">
                  Custom Angle ({rotation}°)
                </label>
                <input
                  type="range"
                  min={0}
                  max={360}
                  value={rotation}
                  onChange={(e) => setRotation(Number(e.target.value))}
                  className="w-full accent-[#F97316]"
                />
              </div>
            </div>
          )}

          {tool.engine === 'image-watermark' && (
            <div className="space-y-3">
              <div>
                <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1">
                  Watermark Text
                </label>
                <input
                  type="text"
                  value={wmText}
                  onChange={(e) => setWmText(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-white dark:bg-[#161B22] border border-slate-200 dark:border-slate-700 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400">
                  Font Size ({wmSize}px)
                </label>
                <input
                  type="range"
                  min={16}
                  max={120}
                  value={wmSize}
                  onChange={(e) => setWmSize(Number(e.target.value))}
                  className="w-full accent-[#F97316]"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400">
                  Opacity ({Math.round(wmOpacity * 100)}%)
                </label>
                <input
                  type="range"
                  min={0.1}
                  max={1}
                  step={0.05}
                  value={wmOpacity}
                  onChange={(e) => setWmOpacity(Number(e.target.value))}
                  className="w-full accent-[#F97316]"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1">
                  Text Color
                </label>
                <input
                  type="color"
                  value={wmColor}
                  onChange={(e) => setWmColor(e.target.value)}
                  className="w-16 h-9 rounded-lg cursor-pointer"
                />
              </div>
            </div>
          )}

          {tool.engine === 'image-meme' && (
            <div className="space-y-3">
              <div>
                <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1">
                  Top Caption
                </label>
                <input
                  type="text"
                  value={topText}
                  onChange={(e) => setTopText(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-white dark:bg-[#161B22] border border-slate-200 dark:border-slate-700 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1">
                  Bottom Caption
                </label>
                <input
                  type="text"
                  value={bottomText}
                  onChange={(e) => setBottomText(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-white dark:bg-[#161B22] border border-slate-200 dark:border-slate-700 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400">
                  Text Size ({memeSize})
                </label>
                <input
                  type="range"
                  min={22}
                  max={72}
                  value={memeSize}
                  onChange={(e) => setMemeSize(Number(e.target.value))}
                  className="w-full accent-[#F97316]"
                />
              </div>
            </div>
          )}

          {tool.engine === 'image-round' && (
            <div>
              <label className="block text-sm font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Corner Radius ({roundPercent === 50 ? 'Circle' : `${roundPercent}%`})
              </label>
              <input
                type="range"
                min={0}
                max={50}
                value={roundPercent}
                onChange={(e) => setRoundPercent(Number(e.target.value))}
                className="w-full accent-[#F97316]"
              />
            </div>
          )}

          <button
            type="button"
            disabled={!outputBlob || enhancing}
            onClick={handleDownload}
            className="w-full inline-flex items-center justify-center gap-2 px-5 py-3 bg-[#F97316] hover:bg-[#EA580C] disabled:opacity-50 text-white text-sm font-semibold rounded-xl transition-colors"
          >
            {enhancing ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>Enhancing to {enhancePreset.toUpperCase()}...</span>
              </>
            ) : (
              <>
                <Download className="w-4 h-4" />
                <span>
                  {tool.engine === 'image-enhance'
                    ? `Download ${enhancePreset.toUpperCase()} Image`
                    : 'Download Processed Image'}
                </span>
              </>
            )}
          </button>
        </div>

        {/* Live Preview Column */}
        <div className="lg:col-span-2 flex flex-col rounded-2xl border border-slate-200 dark:border-slate-800 overflow-hidden bg-slate-50 dark:bg-[#0D1117]">
          {tool.engine === 'image-enhance' && (
            <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 bg-white dark:bg-[#161B22] border-b border-slate-200 dark:border-slate-800 text-xs">
              <div className="inline-flex items-center gap-1.5 font-semibold text-slate-700 dark:text-slate-200">
                <Aperture className="w-3.5 h-3.5 text-[#FF6B00]" />
                <span>
                  {compareOriginal
                    ? `Original (${origDims.w}×${origDims.h})`
                    : `Enhanced ${enhancePreset.toUpperCase()} (${enhancedDims.w}×${enhancedDims.h})`}
                </span>
              </div>
              <button
                type="button"
                onClick={() => setCompareOriginal((v) => !v)}
                className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-lg font-semibold border transition-colors ${
                  compareOriginal
                    ? 'bg-slate-800 text-white border-slate-800 dark:bg-slate-200 dark:text-slate-900'
                    : 'bg-[#FFF5EB] dark:bg-[#FF6B00]/15 text-[#FF6B00] border-[#FF6B00]/30'
                }`}
              >
                <Eye className="w-3.5 h-3.5" />
                <span>{compareOriginal ? 'Show Enhanced' : 'Compare Original'}</span>
              </button>
            </div>
          )}

          <div className="relative flex-1 checkerboard-bg p-4 sm:p-6 flex items-center justify-center min-h-[340px]">
            {tool.engine === 'image-enhance' && compareOriginal && sourcePreviewUrl ? (
              <img
                src={sourcePreviewUrl}
                alt="Original preview"
                className="max-w-full max-h-[460px] object-contain rounded-lg shadow-sm"
              />
            ) : outputUrl ? (
              <img
                src={outputUrl}
                alt="Processed preview"
                className="max-w-full max-h-[460px] object-contain rounded-lg shadow-sm"
              />
            ) : (
              <p className="text-sm text-slate-500">Rendering preview...</p>
            )}

            {enhancing && (
              <div className="absolute inset-0 bg-black/30 backdrop-blur-[1px] flex items-center justify-center">
                <div className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-white dark:bg-[#161B22] text-slate-900 dark:text-white text-xs font-semibold shadow-lg">
                  <Loader2 className="w-4 h-4 animate-spin text-[#FF6B00]" />
                  <span>Enhancing to {enhancePreset.toUpperCase()}...</span>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

interface ImageCleanupViewProps {
  imgEl: HTMLImageElement;
  fileName: string;
  toolId: string;
  onReplace: () => void;
  onFileProduced: (blob: Blob, fileName: string) => void;
}

function ImageCleanupView({
  imgEl,
  fileName,
  toolId,
  onReplace,
  onFileProduced,
}: ImageCleanupViewProps) {
  const imageCanvasRef = useRef<HTMLCanvasElement>(null);
  const maskCanvasRef = useRef<HTMLCanvasElement>(null);
  const [brushSize, setBrushSize] = useState(28);
  const [isPainting, setIsPainting] = useState(false);
  const [hasMask, setHasMask] = useState(false);

  const resetCanvas = () => {
    const imgCanvas = imageCanvasRef.current;
    const maskCanvas = maskCanvasRef.current;
    if (!imgCanvas || !maskCanvas) return;
    const maxW = 1200;
    const ratio = imgEl.naturalWidth > maxW ? maxW / imgEl.naturalWidth : 1;
    const w = Math.round(imgEl.naturalWidth * ratio);
    const h = Math.round(imgEl.naturalHeight * ratio);
    imgCanvas.width = w;
    imgCanvas.height = h;
    maskCanvas.width = w;
    maskCanvas.height = h;
    imgCanvas.getContext('2d')?.drawImage(imgEl, 0, 0, w, h);
    maskCanvas.getContext('2d')?.clearRect(0, 0, w, h);
    setHasMask(false);
  };

  useEffect(() => {
    resetCanvas();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [imgEl]);

  const paintAt = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const maskCanvas = maskCanvasRef.current;
    if (!maskCanvas) return;
    const rect = maskCanvas.getBoundingClientRect();
    const scaleX = maskCanvas.width / rect.width;
    const scaleY = maskCanvas.height / rect.height;
    const x = (e.clientX - rect.left) * scaleX;
    const y = (e.clientY - rect.top) * scaleY;
    const ctx = maskCanvas.getContext('2d');
    if (!ctx) return;
    ctx.fillStyle = 'rgba(27, 138, 245, 0.55)';
    ctx.beginPath();
    ctx.arc(x, y, (brushSize * scaleX) / 2, 0, Math.PI * 2);
    ctx.fill();
    setHasMask(true);
  };

  const applyCleanup = () => {
    const imgCanvas = imageCanvasRef.current;
    const maskCanvas = maskCanvasRef.current;
    if (!imgCanvas || !maskCanvas) return;
    const ictx = imgCanvas.getContext('2d');
    const mctx = maskCanvas.getContext('2d');
    if (!ictx || !mctx) return;

    const w = imgCanvas.width;
    const h = imgCanvas.height;
    const imgData = ictx.getImageData(0, 0, w, h);
    const maskData = mctx.getImageData(0, 0, w, h).data;
    const data = imgData.data;

    const masked = new Uint8Array(w * h);
    const coords: number[] = [];
    for (let i = 0; i < w * h; i++) {
      if (maskData[i * 4 + 3] > 20) {
        masked[i] = 1;
        coords.push(i);
      }
    }
    if (coords.length === 0) return;

    // Multi-pass boundary-inward diffusion inpainting
    const resolved = new Uint8Array(w * h);
    for (let i = 0; i < w * h; i++) resolved[i] = masked[i] ? 0 : 1;

    for (let pass = 0; pass < 36; pass++) {
      let remaining = 0;
      const updates: [number, number, number, number][] = [];
      for (const idx of coords) {
        if (resolved[idx]) continue;
        const x = idx % w;
        const y = (idx - x) / w;
        let r = 0;
        let g = 0;
        let b = 0;
        let count = 0;
        for (let dy = -2; dy <= 2; dy++) {
          for (let dx = -2; dx <= 2; dx++) {
            const nx = x + dx;
            const ny = y + dy;
            if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
            const nIdx = ny * w + nx;
            if (resolved[nIdx]) {
              r += data[nIdx * 4];
              g += data[nIdx * 4 + 1];
              b += data[nIdx * 4 + 2];
              count++;
            }
          }
        }
        if (count > 0) {
          updates.push([idx, r / count, g / count, b / count]);
        } else {
          remaining++;
        }
      }
      for (const [idx, r, g, b] of updates) {
        data[idx * 4] = Math.round(r);
        data[idx * 4 + 1] = Math.round(g);
        data[idx * 4 + 2] = Math.round(b);
        resolved[idx] = 1;
      }
      if (remaining === 0) break;
    }

    // Extra smoothing pass inside the masked region
    for (let pass = 0; pass < 4; pass++) {
      const copy = new Uint8ClampedArray(data);
      for (const idx of coords) {
        const x = idx % w;
        const y = (idx - x) / w;
        let r = 0;
        let g = 0;
        let b = 0;
        let count = 0;
        for (let dy = -1; dy <= 1; dy++) {
          for (let dx = -1; dx <= 1; dx++) {
            const nx = x + dx;
            const ny = y + dy;
            if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
            const nIdx = ny * w + nx;
            r += copy[nIdx * 4];
            g += copy[nIdx * 4 + 1];
            b += copy[nIdx * 4 + 2];
            count++;
          }
        }
        if (count > 0) {
          data[idx * 4] = Math.round(r / count);
          data[idx * 4 + 1] = Math.round(g / count);
          data[idx * 4 + 2] = Math.round(b / count);
        }
      }
    }

    ictx.putImageData(imgData, 0, 0);
    mctx.clearRect(0, 0, w, h);
    setHasMask(false);
  };

  const handleDownload = () => {
    const imgCanvas = imageCanvasRef.current;
    if (!imgCanvas) return;
    imgCanvas.toBlob((blob) => {
      if (!blob) return;
      const url = URL.createObjectURL(blob);
      const outName = `${fileName.replace(/\.[^.]+$/, '')}-${toolId}.png`;
      onFileProduced(blob, outName);
      triggerDownload(url, outName);
    }, 'image/png');
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-4 p-4 rounded-xl bg-slate-50 dark:bg-[#0F141D] border border-slate-200 dark:border-slate-800">
        <div className="flex flex-wrap items-center gap-4">
          <div className="flex items-center gap-2.5">
            <span className="text-xs font-semibold text-slate-600 dark:text-slate-400">
              Brush Size ({brushSize}px)
            </span>
            <input
              type="range"
              min={10}
              max={80}
              value={brushSize}
              onChange={(e) => setBrushSize(Number(e.target.value))}
              className="w-36 accent-[#FF6B00]"
            />
          </div>
          <button
            type="button"
            disabled={!hasMask}
            onClick={applyCleanup}
            className="px-5 py-2 bg-[#FF6B00] hover:bg-[#E65A00] disabled:opacity-50 text-white text-xs font-semibold rounded-lg"
          >
            Remove Marked Area
          </button>
          <button
            type="button"
            onClick={resetCanvas}
            className="px-3.5 py-2 bg-white dark:bg-[#161B22] border border-slate-200 dark:border-slate-700 text-xs font-semibold rounded-lg"
          >
            Reset
          </button>
        </div>

        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={handleDownload}
            className="inline-flex items-center gap-1.5 px-5 py-2 bg-[#F95807] hover:bg-[#E04C00] text-white text-xs font-semibold rounded-lg"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Download PNG</span>
          </button>
          <button
            type="button"
            onClick={onReplace}
            className="text-xs font-semibold text-slate-500 hover:text-red-500"
          >
            Replace
          </button>
        </div>
      </div>

      <p className="text-xs text-slate-500 dark:text-slate-400">
        Paint over the watermark or unwanted object directly on the image below, then click <strong>Remove Marked Area</strong>.
      </p>

      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-100 dark:bg-[#0D1117] p-4 flex items-center justify-center overflow-auto">
        <div className="relative inline-block max-w-full">
          <canvas
            ref={imageCanvasRef}
            className="max-w-full max-h-[480px] rounded-lg block shadow-sm"
          />
          <canvas
            ref={maskCanvasRef}
            onPointerDown={(e) => {
              setIsPainting(true);
              paintAt(e);
            }}
            onPointerMove={(e) => {
              if (isPainting) paintAt(e);
            }}
            onPointerUp={() => setIsPainting(false)}
            onPointerLeave={() => setIsPainting(false)}
            className="absolute inset-0 w-full h-full cursor-crosshair touch-none rounded-lg"
          />
        </div>
      </div>
    </div>
  );
}

