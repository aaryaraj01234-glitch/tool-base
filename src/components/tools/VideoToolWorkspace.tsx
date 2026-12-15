import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Camera,
  CheckCircle2,
  Download,
  Eye,
  Loader2,
  MonitorUp,
  Play,
  SlidersHorizontal,
  Square,
  Volume2,
} from 'lucide-react';
import { ToolItem } from '../../types';
import { formatBytes, triggerDownload } from '../../utils/myFiles';
import {
  QUALITY_PRESETS,
  QualityPresetId,
  buildVideoEnhanceFilterCss,
  buildVideoSharpenKernel,
  computeEnhancedDimensions,
  getQualityPreset,
} from '../../utils/qualityEnhancer';
import { FileDropZone } from './FileDropZone';

interface VideoToolWorkspaceProps {
  tool: ToolItem;
  onFileProduced: (blob: Blob, fileName: string) => void;
}

function encodeAudioBufferToWav(buffer: AudioBuffer, startSec = 0, endSec?: number): Blob {
  const sampleRate = buffer.sampleRate;
  const numChannels = Math.min(2, buffer.numberOfChannels);
  const startSample = Math.max(0, Math.floor(startSec * sampleRate));
  const endSample = Math.min(
    buffer.length,
    endSec !== undefined ? Math.floor(endSec * sampleRate) : buffer.length
  );
  const frameCount = Math.max(1, endSample - startSample);
  const dataBytes = frameCount * numChannels * 2;
  const wav = new ArrayBuffer(44 + dataBytes);
  const view = new DataView(wav);

  const writeStr = (offset: number, str: string) => {
    for (let i = 0; i < str.length; i++) view.setUint8(offset + i, str.charCodeAt(i));
  };

  writeStr(0, 'RIFF');
  view.setUint32(4, 36 + dataBytes, true);
  writeStr(8, 'WAVE');
  writeStr(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, numChannels, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * numChannels * 2, true);
  view.setUint16(32, numChannels * 2, true);
  view.setUint16(34, 16, true);
  writeStr(36, 'data');
  view.setUint32(40, dataBytes, true);

  const channels = Array.from({ length: numChannels }, (_, i) => buffer.getChannelData(i));
  let offset = 44;
  for (let i = startSample; i < startSample + frameCount; i++) {
    for (let ch = 0; ch < numChannels; ch++) {
      const sample = Math.max(-1, Math.min(1, channels[ch][i] ?? 0));
      view.setInt16(offset, sample < 0 ? sample * 0x8000 : sample * 0x7fff, true);
      offset += 2;
    }
  }
  return new Blob([wav], { type: 'audio/wav' });
}

function pickBestVideoMime(withAudio: boolean): { mimeType: string; ext: 'mp4' | 'webm' } {
  const candidates: Array<{ mime: string; ext: 'mp4' | 'webm' }> = withAudio
    ? [
        { mime: 'video/mp4;codecs=avc1.42E01E,mp4a.40.2', ext: 'mp4' },
        { mime: 'video/webm;codecs=vp9,opus', ext: 'webm' },
        { mime: 'video/webm;codecs=vp8,opus', ext: 'webm' },
        { mime: 'video/webm', ext: 'webm' },
      ]
    : [
        { mime: 'video/mp4;codecs=avc1.42E01E', ext: 'mp4' },
        { mime: 'video/webm;codecs=vp9', ext: 'webm' },
        { mime: 'video/webm;codecs=vp8', ext: 'webm' },
        { mime: 'video/webm', ext: 'webm' },
      ];

  for (const c of candidates) {
    if (typeof MediaRecorder !== 'undefined' && MediaRecorder.isTypeSupported(c.mime)) {
      return { mimeType: c.mime, ext: c.ext };
    }
  }
  return { mimeType: 'video/webm', ext: 'webm' };
}

export function VideoToolWorkspace({ tool, onFileProduced }: VideoToolWorkspaceProps) {
  const [file, setFile] = useState<File | null>(null);
  const [mediaUrl, setMediaUrl] = useState('');
  const [duration, setDuration] = useState(0);
  const [videoDims, setVideoDims] = useState({ w: 0, h: 0 });
  const [startSec, setStartSec] = useState(0);
  const [endSec, setEndSec] = useState(10);
  const [speed, setSpeed] = useState(1.5);
  const [scale, setScale] = useState(0.65);

  // Video Quality Enhancer (1080p / 1440p / 2160p / 4K)
  const [enhancePreset, setEnhancePreset] = useState<QualityPresetId>('1080p');
  const [enhanceKeepAspect, setEnhanceKeepAspect] = useState(true);
  const [enhanceSharpness, setEnhanceSharpness] = useState(50);
  const [enhanceClarity, setEnhanceClarity] = useState(20);
  const [enhanceVibrance, setEnhanceVibrance] = useState(15);
  const [preserveAudio, setPreserveAudio] = useState(true);
  const [compareOriginal, setCompareOriginal] = useState(false);

  const [processing, setProcessing] = useState(false);
  const [progressPct, setProgressPct] = useState(0);
  const [progressMsg, setProgressMsg] = useState('');
  const [error, setError] = useState('');
  const [result, setResult] = useState<{
    blob: Blob;
    url: string;
    name: string;
    resolutionLabel?: string;
  } | null>(null);
  const [frames, setFrames] = useState<{ time: number; dataUrl: string }[]>([]);

  const videoRef = useRef<HTMLVideoElement>(null);
  const audioRef = useRef<HTMLAudioElement>(null);
  const cancelRef = useRef(false);

  const sharpenFilterId = 'toolbase-video-sharpen-filter';

  const sharpenKernel = useMemo(
    () => buildVideoSharpenKernel(enhanceSharpness),
    [enhanceSharpness]
  );

  const enhanceFilterCss = useMemo(
    () =>
      buildVideoEnhanceFilterCss(
        enhanceClarity,
        enhanceVibrance,
        enhanceSharpness,
        sharpenFilterId
      ),
    [enhanceClarity, enhanceVibrance, enhanceSharpness]
  );

  const targetEnhancedDims = useMemo(
    () => computeEnhancedDimensions(videoDims.w, videoDims.h, enhancePreset, enhanceKeepAspect),
    [videoDims.w, videoDims.h, enhancePreset, enhanceKeepAspect]
  );

  useEffect(() => {
    setFile(null);
    setMediaUrl('');
    setDuration(0);
    setVideoDims({ w: 0, h: 0 });
    setResult(null);
    setFrames([]);
    setError('');
    setCompareOriginal(false);
    setProgressPct(0);
    cancelRef.current = false;
  }, [tool.id]);

  const handleSelected = (files: File[]) => {
    const f = files[0];
    if (!f) return;
    if (mediaUrl) URL.revokeObjectURL(mediaUrl);
    const url = URL.createObjectURL(f);
    setFile(f);
    setMediaUrl(url);
    setVideoDims({ w: 0, h: 0 });
    setResult(null);
    setFrames([]);
    setError('');
    setCompareOriginal(false);
    setProgressPct(0);
  };

  const finishOutput = (blob: Blob, name: string, resolutionLabel?: string) => {
    if (result) URL.revokeObjectURL(result.url);
    const url = URL.createObjectURL(blob);
    setResult({ blob, url, name, resolutionLabel });
    onFileProduced(blob, name);
  };

  const captureCurrentFrame = () => {
    const video = videoRef.current;
    if (!video || video.videoWidth === 0) return;
    const canvas = document.createElement('canvas');
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    canvas.getContext('2d')?.drawImage(video, 0, 0);
    const dataUrl = canvas.toDataURL('image/png');
    setFrames((prev) => [{ time: video.currentTime, dataUrl }, ...prev]);
  };

  const processAudioOrExtract = async () => {
    if (!file) return;
    setProcessing(true);
    setError('');
    setProgressMsg('Decoding audio track...');
    try {
      const arr = await file.arrayBuffer();
      const ctx = new AudioContext();
      const decoded = await ctx.decodeAudioData(arr);
      const start = tool.engine === 'audio-trim' ? startSec : 0;
      const end = tool.engine === 'audio-trim' ? endSec : decoded.duration;
      const wavBlob = encodeAudioBufferToWav(decoded, start, end);
      await ctx.close();
      const base = file.name.replace(/\.[^.]+$/, '');
      finishOutput(wavBlob, `${base}-${tool.engine === 'audio-trim' ? 'trimmed' : 'audio'}.wav`);
    } catch {
      setError('Could not decode an audio track from this file. Make sure the file contains standard audio.');
    } finally {
      setProcessing(false);
      setProgressMsg('');
    }
  };

  const processVideoViaCanvas = async () => {
    const previewVideo = videoRef.current;
    if (!previewVideo || !file || !mediaUrl) return;
    setProcessing(true);
    setError('');
    setProgressPct(0);
    cancelRef.current = false;

    const isEnhance = tool.engine === 'video-enhance';
    const presetMeta = getQualityPreset(enhancePreset);
    setProgressMsg(
      isEnhance ? `Preparing ${presetMeta.label} enhancement...` : 'Recording processed clip...'
    );

    let audioCtx: AudioContext | null = null;
    let workVideo: HTMLVideoElement | null = null;

    try {
      // Use a dedicated detached video element for clean, repeatable rendering + silent audio capture
      workVideo = document.createElement('video');
      workVideo.src = mediaUrl;
      workVideo.playsInline = true;
      workVideo.preload = 'auto';
      workVideo.crossOrigin = 'anonymous';

      await new Promise<void>((resolve, reject) => {
        if (!workVideo) return reject(new Error('Missing video element'));
        workVideo.onloadedmetadata = () => resolve();
        workVideo.onerror = () => reject(new Error('Failed to load video for processing'));
      });

      const srcW = workVideo.videoWidth || previewVideo.videoWidth;
      const srcH = workVideo.videoHeight || previewVideo.videoHeight;
      const vidDuration = workVideo.duration || duration || 10;

      const clipStart = tool.engine === 'video-trim' || tool.engine === 'video-to-gif' ? startSec : 0;
      const clipEnd =
        tool.engine === 'video-trim' || tool.engine === 'video-to-gif'
          ? Math.min(vidDuration, Math.max(clipStart + 0.5, endSec))
          : vidDuration;
      const rate = tool.engine === 'video-speed' ? speed : 1;

      let outW: number;
      let outH: number;
      if (isEnhance) {
        const dims = computeEnhancedDimensions(srcW, srcH, enhancePreset, enhanceKeepAspect);
        outW = dims.width;
        outH = dims.height;
      } else {
        const dimScale =
          tool.engine === 'video-compress' ? scale : tool.engine === 'video-to-gif' ? 0.6 : 1;
        outW = Math.max(160, Math.round((srcW * dimScale) / 2) * 2);
        outH = Math.max(90, Math.round((srcH * dimScale) / 2) * 2);
      }

      const canvas = document.createElement('canvas');
      canvas.width = outW;
      canvas.height = outH;
      const ctx = canvas.getContext('2d')!;
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';

      const fps = tool.engine === 'video-to-gif' ? 18 : 30;
      const canvasStream = canvas.captureStream(fps);
      const tracks: MediaStreamTrack[] = [...canvasStream.getVideoTracks()];

      let hasAudioTrack = false;
      const shouldKeepAudio =
        (isEnhance && preserveAudio) ||
        tool.engine === 'video-trim' ||
        tool.engine === 'video-compress';

      if (shouldKeepAudio) {
        try {
          audioCtx = new AudioContext();
          const sourceNode = audioCtx.createMediaElementSource(workVideo);
          const destNode = audioCtx.createMediaStreamDestination();
          sourceNode.connect(destNode);
          const audioTracks = destNode.stream.getAudioTracks();
          if (audioTracks.length > 0) {
            tracks.push(...audioTracks);
            hasAudioTrack = true;
          }
          workVideo.muted = false;
          workVideo.volume = 1;
        } catch {
          workVideo.muted = true;
        }
      } else {
        workVideo.muted = true;
      }

      const combinedStream = new MediaStream(tracks);
      const { mimeType, ext } = pickBestVideoMime(hasAudioTrack);
      const targetBitrate = isEnhance
        ? presetMeta.bitrate
        : tool.engine === 'video-compress'
          ? 900_000
          : 2_800_000;

      const recorder = new MediaRecorder(combinedStream, {
        mimeType,
        videoBitsPerSecond: targetBitrate,
      });

      const chunks: BlobPart[] = [];
      recorder.ondataavailable = (e) => {
        if (e.data.size > 0) chunks.push(e.data);
      };

      const donePromise = new Promise<Blob>((resolve) => {
        recorder.onstop = () =>
          resolve(new Blob(chunks, { type: ext === 'mp4' ? 'video/mp4' : 'video/webm' }));
      });

      workVideo.playbackRate = rate;
      workVideo.currentTime = clipStart;

      await new Promise<void>((resolve) => {
        if (!workVideo) return resolve();
        workVideo.onseeked = () => resolve();
      });

      if (audioCtx && audioCtx.state === 'suspended') {
        await audioCtx.resume().catch(() => {});
      }

      recorder.start(250);
      await workVideo.play();

      const activeFilter = isEnhance ? enhanceFilterCss : 'none';

      const drawFrame = () => {
        if (!workVideo) return;
        if (
          cancelRef.current ||
          workVideo.paused ||
          workVideo.ended ||
          workVideo.currentTime >= clipEnd
        ) {
          workVideo.pause();
          if (recorder.state !== 'inactive') recorder.stop();
          return;
        }

        ctx.filter = activeFilter;
        ctx.drawImage(workVideo, 0, 0, outW, outH);
        ctx.filter = 'none';

        const pct = Math.min(
          100,
          Math.round(((workVideo.currentTime - clipStart) / Math.max(0.1, clipEnd - clipStart)) * 100)
        );
        setProgressPct(pct);
        setProgressMsg(
          isEnhance ? `Enhancing to ${presetMeta.label}... ${pct}%` : `Processing... ${pct}%`
        );

        const rvfc = (
          workVideo as HTMLVideoElement & {
            requestVideoFrameCallback?: (cb: () => void) => number;
          }
        ).requestVideoFrameCallback;

        if (typeof rvfc === 'function') {
          rvfc.call(workVideo, drawFrame);
        } else {
          requestAnimationFrame(drawFrame);
        }
      };

      requestAnimationFrame(drawFrame);

      const outBlob = await donePromise;
      if (cancelRef.current) {
        setProgressMsg('');
        setProgressPct(0);
        return;
      }

      const base = file.name.replace(/\.[^.]+$/, '');
      const suffix = isEnhance ? `enhanced-${enhancePreset}` : tool.id;
      const resLabel = isEnhance ? `${presetMeta.label} (${outW}×${outH})` : undefined;
      finishOutput(outBlob, `${base}-${suffix}.${ext}`, resLabel);
    } catch {
      setError(
        'Video enhancement could not complete in this browser. Try a shorter clip or a lower preset like 1080p or 1440p.'
      );
    } finally {
      if (workVideo) {
        workVideo.pause();
        workVideo.removeAttribute('src');
        workVideo.load();
      }
      if (audioCtx) {
        audioCtx.close().catch(() => {});
      }
      setProcessing(false);
      setProgressMsg('');
    }
  };

  const isAudioTool = tool.engine === 'audio-trim';
  const isEnhanceTool = tool.engine === 'video-enhance';

  if (!file) {
    return (
      <FileDropZone
        category="video"
        accept={isAudioTool ? 'audio/*' : 'video/*'}
        label={
          isAudioTool
            ? 'Upload Audio (MP3, WAV, OGG)'
            : isEnhanceTool
              ? 'Upload Video to Enhance (1080p / 1440p / 2160p / 4K)'
              : 'Upload Video (MP4, WebM, MOV)'
        }
        sublabel="Processed privately right inside your browser"
        onFilesSelected={handleSelected}
      />
    );
  }

  return (
    <div className="space-y-6">
      {/* Hidden GPU SVG Sharpening Filter for Video Quality Enhancer */}
      {isEnhanceTool && (
        <svg className="w-0 h-0 absolute pointer-events-none" aria-hidden="true">
          <defs>
            <filter id={sharpenFilterId} colorInterpolationFilters="sRGB">
              <feConvolveMatrix
                order="3"
                preserveAlpha="true"
                kernelMatrix={sharpenKernel}
              />
            </filter>
          </defs>
        </svg>
      )}

      <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
        <div className="text-slate-600 dark:text-slate-400 tabular-nums">
          <span className="font-semibold text-slate-900 dark:text-white">{file.name}</span>
          {' · '}
          <span>{formatBytes(file.size)}</span>
          {videoDims.w > 0 && ` · ${videoDims.w}×${videoDims.h}`}
          {isEnhanceTool && videoDims.w > 0 && (
            <>
              {' → '}
              <span className="font-semibold text-[#FF6B00]">
                {targetEnhancedDims.width}×{targetEnhancedDims.height} ({enhancePreset.toUpperCase()})
              </span>
            </>
          )}
          {duration > 0 && ` · ${duration.toFixed(1)}s`}
        </div>
        <button
          type="button"
          onClick={() => {
            cancelRef.current = true;
            setFile(null);
            setMediaUrl('');
            setResult(null);
          }}
          className="text-xs font-semibold text-slate-500 hover:text-red-500"
        >
          Upload another file
        </button>
      </div>

      {isAudioTool ? (
        <div className="p-6 rounded-2xl bg-slate-50 dark:bg-[#0F141D] border border-slate-200 dark:border-slate-800 space-y-5">
          <div className="flex items-center gap-3">
            <Volume2 className="w-5 h-5 text-[#E11D48]" />
            <audio
              ref={audioRef}
              src={mediaUrl}
              controls
              onLoadedMetadata={(e) => {
                const d = e.currentTarget.duration;
                setDuration(d);
                setStartSec(0);
                setEndSec(Number(d.toFixed(1)));
              }}
              className="w-full"
            />
          </div>
          {duration > 0 && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400">
                  Start Time ({startSec.toFixed(1)}s)
                </label>
                <input
                  type="range"
                  min={0}
                  max={Math.max(0.5, endSec - 0.5)}
                  step={0.1}
                  value={startSec}
                  onChange={(e) => setStartSec(Number(e.target.value))}
                  className="w-full accent-[#E11D48]"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400">
                  End Time ({endSec.toFixed(1)}s)
                </label>
                <input
                  type="range"
                  min={Math.min(duration, startSec + 0.5)}
                  max={duration}
                  step={0.1}
                  value={endSec}
                  onChange={(e) => setEndSec(Number(e.target.value))}
                  className="w-full accent-[#E11D48]"
                />
              </div>
            </div>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="lg:col-span-2 flex flex-col rounded-2xl overflow-hidden border border-slate-200 dark:border-slate-800 bg-black">
            {isEnhanceTool && (
              <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 bg-white dark:bg-[#161B22] border-b border-slate-200 dark:border-slate-800 text-xs">
                <div className="inline-flex items-center gap-1.5 font-semibold text-slate-700 dark:text-slate-200">
                  <SlidersHorizontal className="w-3.5 h-3.5 text-[#FF6B00]" />
                  <span>
                    {compareOriginal
                      ? `Original Preview (${videoDims.w || '—'}×${videoDims.h || '—'})`
                      : `Live Enhanced Preview (${enhancePreset.toUpperCase()} Target)`}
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

            <div className="flex-1 flex items-center justify-center bg-black">
              <video
                ref={videoRef}
                src={mediaUrl}
                controls
                playsInline
                style={
                  isEnhanceTool
                    ? { filter: compareOriginal ? 'none' : enhanceFilterCss }
                    : undefined
                }
                onLoadedMetadata={(e) => {
                  const v = e.currentTarget;
                  setDuration(v.duration);
                  setVideoDims({ w: v.videoWidth, h: v.videoHeight });
                  setStartSec(0);
                  setEndSec(Math.min(v.duration, tool.engine === 'video-to-gif' ? 6 : v.duration));
                }}
                className="w-full max-h-[420px]"
              />
            </div>
          </div>

          <div className="p-5 rounded-2xl bg-slate-50 dark:bg-[#0F141D] border border-slate-200 dark:border-slate-800 space-y-4">
            {isEnhanceTool && (
              <div className="space-y-4">
                <div>
                  <label className="block text-sm font-semibold text-slate-700 dark:text-slate-300 mb-2">
                    Target Video Quality
                  </label>
                  <div className="grid grid-cols-2 gap-2">
                    {QUALITY_PRESETS.map((preset) => (
                      <button
                        key={preset.id}
                        type="button"
                        disabled={processing}
                        onClick={() => setEnhancePreset(preset.id)}
                        className={`p-2.5 rounded-xl border text-left transition-all disabled:opacity-60 ${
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
                          {preset.width}×{preset.height} · {preset.bitrateLabel}
                        </p>
                      </button>
                    ))}
                  </div>
                  {videoDims.w > 0 && (
                    <p className="mt-2 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                      Output:{' '}
                      <span className="font-semibold text-slate-800 dark:text-slate-200">
                        {targetEnhancedDims.width} × {targetEnhancedDims.height}px
                      </span>
                    </p>
                  )}
                </div>

                <div className="space-y-2.5 pt-2 border-t border-slate-200 dark:border-slate-800">
                  <div>
                    <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400">
                      Sharpness &amp; Detail ({enhanceSharpness}%)
                    </label>
                    <input
                      type="range"
                      min={0}
                      max={100}
                      disabled={processing}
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
                      disabled={processing}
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
                      disabled={processing}
                      value={enhanceVibrance}
                      onChange={(e) => setEnhanceVibrance(Number(e.target.value))}
                      className="w-full accent-[#FF6B00]"
                    />
                  </div>

                  <label className="flex items-center gap-2 text-xs font-semibold text-slate-600 dark:text-slate-300 cursor-pointer pt-1">
                    <input
                      type="checkbox"
                      disabled={processing}
                      checked={enhanceKeepAspect}
                      onChange={(e) => setEnhanceKeepAspect(e.target.checked)}
                      className="accent-[#FF6B00]"
                    />
                    <span>Keep original aspect ratio</span>
                  </label>

                  <label className="flex items-center gap-2 text-xs font-semibold text-slate-600 dark:text-slate-300 cursor-pointer">
                    <input
                      type="checkbox"
                      disabled={processing}
                      checked={preserveAudio}
                      onChange={(e) => setPreserveAudio(e.target.checked)}
                      className="accent-[#FF6B00]"
                    />
                    <span>Keep original audio track</span>
                  </label>
                </div>
              </div>
            )}

            {(tool.engine === 'video-trim' || tool.engine === 'video-to-gif') && duration > 0 && (
              <>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400">
                    Start ({startSec.toFixed(1)}s)
                  </label>
                  <input
                    type="range"
                    min={0}
                    max={Math.max(0.5, endSec - 0.5)}
                    step={0.1}
                    value={startSec}
                    onChange={(e) => {
                      const v = Number(e.target.value);
                      setStartSec(v);
                      if (videoRef.current) videoRef.current.currentTime = v;
                    }}
                    className="w-full accent-[#E11D48]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400">
                    End ({endSec.toFixed(1)}s)
                  </label>
                  <input
                    type="range"
                    min={Math.min(duration, startSec + 0.5)}
                    max={duration}
                    step={0.1}
                    value={endSec}
                    onChange={(e) => setEndSec(Number(e.target.value))}
                    className="w-full accent-[#E11D48]"
                  />
                </div>
              </>
            )}

            {tool.engine === 'video-speed' && (
              <div>
                <label className="block text-sm font-semibold text-slate-700 dark:text-slate-300 mb-2">
                  Playback Speed ({speed}x)
                </label>
                <div className="grid grid-cols-4 gap-2">
                  {[0.5, 1.25, 1.5, 2].map((s) => (
                    <button
                      key={s}
                      type="button"
                      onClick={() => setSpeed(s)}
                      className={`py-2 text-xs font-bold rounded-xl border ${
                        speed === s
                          ? 'bg-[#E11D48] text-white border-[#E11D48]'
                          : 'bg-white dark:bg-[#161B22] border-slate-200 dark:border-slate-700'
                      }`}
                    >
                      {s}x
                    </button>
                  ))}
                </div>
              </div>
            )}

            {tool.engine === 'video-compress' && (
              <div>
                <label className="block text-sm font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Resolution Scale ({Math.round(scale * 100)}%)
                </label>
                <input
                  type="range"
                  min={0.35}
                  max={0.9}
                  step={0.05}
                  value={scale}
                  onChange={(e) => setScale(Number(e.target.value))}
                  className="w-full accent-[#E11D48]"
                />
              </div>
            )}

            {tool.engine === 'video-mute' && (
              <p className="text-sm text-slate-600 dark:text-slate-400">
                Strips the audio track completely while keeping your visual video stream intact.
              </p>
            )}

            {tool.engine === 'video-extract-audio' && (
              <p className="text-sm text-slate-600 dark:text-slate-400">
                Extracts the full stereo audio track from your video as an uncompressed WAV file.
              </p>
            )}

            {processing && progressPct > 0 && (
              <div className="space-y-1.5">
                <div className="w-full h-2 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
                  <div
                    className={`h-full transition-all duration-150 ${
                      isEnhanceTool ? 'bg-[#FF6B00]' : 'bg-[#E11D48]'
                    }`}
                    style={{ width: `${progressPct}%` }}
                  />
                </div>
                <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400 text-right tabular-nums">
                  {progressPct}%
                </p>
              </div>
            )}

            {tool.engine === 'video-thumbnail' ? (
              <button
                type="button"
                onClick={captureCurrentFrame}
                className="w-full inline-flex items-center justify-center gap-2 px-5 py-3 bg-[#E11D48] hover:bg-[#BE123C] text-white text-sm font-semibold rounded-xl"
              >
                <Camera className="w-4 h-4" />
                <span>Capture Current Frame</span>
              </button>
            ) : (
              <div className="flex gap-2">
                <button
                  type="button"
                  disabled={processing}
                  onClick={
                    tool.engine === 'video-extract-audio'
                      ? processAudioOrExtract
                      : processVideoViaCanvas
                  }
                  className={`flex-1 inline-flex items-center justify-center gap-2 px-5 py-3 disabled:opacity-60 text-white text-sm font-semibold rounded-xl transition-colors ${
                    isEnhanceTool
                      ? 'bg-[#FF6B00] hover:bg-[#E65A00]'
                      : 'bg-[#E11D48] hover:bg-[#BE123C]'
                  }`}
                >
                  {processing ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      <span>{progressMsg || 'Processing...'}</span>
                    </>
                  ) : isEnhanceTool ? (
                    <>
                      <MonitorUp className="w-4 h-4" />
                      <span>Enhance to {enhancePreset.toUpperCase()}</span>
                    </>
                  ) : (
                    <>
                      <Play className="w-4 h-4" />
                      <span>{tool.name}</span>
                    </>
                  )}
                </button>
                {processing && (
                  <button
                    type="button"
                    onClick={() => {
                      cancelRef.current = true;
                    }}
                    title="Stop processing"
                    className="px-3.5 py-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#161B22] text-slate-700 dark:text-slate-300 hover:text-red-500"
                  >
                    <Square className="w-4 h-4" />
                  </button>
                )}
              </div>
            )}

            {result && (
              <button
                type="button"
                onClick={() => triggerDownload(result.url, result.name)}
                className="w-full inline-flex items-center justify-center gap-2 px-5 py-3 bg-[#0D9488] hover:bg-[#0F766E] text-white text-sm font-semibold rounded-xl"
              >
                <Download className="w-4 h-4" />
                <span>Download ({formatBytes(result.blob.size)})</span>
              </button>
            )}
          </div>
        </div>
      )}

      {!isAudioTool && result && isEnhanceTool && (
        <div className="p-4 sm:p-5 rounded-2xl bg-slate-50 dark:bg-[#0F141D] border border-slate-200 dark:border-slate-800 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="inline-flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-white">
              <CheckCircle2 className="w-4 h-4 text-[#0D9488]" />
              <span>Enhanced Video Ready</span>
              {result.resolutionLabel && (
                <span className="text-xs font-semibold px-2 py-0.5 rounded-md bg-[#FFF5EB] dark:bg-[#FF6B00]/15 text-[#FF6B00]">
                  {result.resolutionLabel}
                </span>
              )}
            </div>
            <button
              type="button"
              onClick={() => triggerDownload(result.url, result.name)}
              className="inline-flex items-center gap-1.5 text-xs font-bold text-[#0D9488] hover:underline"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Save {result.name}</span>
            </button>
          </div>
          <div className="rounded-xl overflow-hidden bg-black">
            <video src={result.url} controls playsInline className="w-full max-h-[360px]" />
          </div>
        </div>
      )}

      {isAudioTool && (
        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            disabled={processing}
            onClick={processAudioOrExtract}
            className="inline-flex items-center gap-2 px-6 py-3 bg-[#E11D48] hover:bg-[#BE123C] disabled:opacity-60 text-white text-sm font-semibold rounded-xl"
          >
            {processing ? <Loader2 className="w-4 h-4 animate-spin" /> : <Play className="w-4 h-4" />}
            <span>Trim &amp; Export WAV</span>
          </button>
          {result && (
            <button
              type="button"
              onClick={() => triggerDownload(result.url, result.name)}
              className="inline-flex items-center gap-2 px-6 py-3 bg-[#0D9488] hover:bg-[#0F766E] text-white text-sm font-semibold rounded-xl"
            >
              <Download className="w-4 h-4" />
              <span>Download {result.name}</span>
            </button>
          )}
        </div>
      )}

      {error && (
        <p className="text-sm text-red-600 dark:text-red-400 bg-red-50 dark:bg-red-950/30 px-4 py-3 rounded-xl">
          {error}
        </p>
      )}

      {frames.length > 0 && (
        <div className="space-y-3">
          <p className="text-sm font-semibold text-slate-700 dark:text-slate-300">
            Captured Frames ({frames.length})
          </p>
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-4">
            {frames.map((fr, idx) => (
              <div
                key={idx}
                className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F141D] p-2.5 space-y-2"
              >
                <img src={fr.dataUrl} alt={`Frame at ${fr.time.toFixed(2)}s`} className="w-full h-28 object-cover rounded-lg" />
                <div className="flex items-center justify-between text-xs">
                  <span className="font-mono text-slate-500">{fr.time.toFixed(2)}s</span>
                  <button
                    type="button"
                    onClick={() => triggerDownload(fr.dataUrl, `frame-${fr.time.toFixed(2)}s.png`)}
                    className="font-semibold text-[#E11D48] hover:underline"
                  >
                    Save PNG
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
