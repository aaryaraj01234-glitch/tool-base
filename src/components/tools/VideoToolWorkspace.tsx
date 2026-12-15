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
  buildVideoPreviewCss,
  computeEnhancedDimensions,
  createWebGLVideoEnhancer,
  getQualityPreset,
  type WebGLVideoEnhancer,
} from '../../utils/qualityEnhancer';
import { encodePhoneCompatibleMp4 } from '../../utils/mp4Encoder';
import { FileDropZone, MAX_UPLOAD_SIZE_BYTES, MAX_UPLOAD_SIZE_MB } from './FileDropZone';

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

interface RecorderPick {
  recorder: MediaRecorder;
  ext: 'mp4' | 'webm';
  blobMime: string;
}

/**
 * Safely creates a MediaRecorder across desktop & mobile (Android Chrome + iOS Safari)
 * without using restrictive H.264 level caps that fail at 1080p/1440p/2160p/4K.
 */
function createSafeMediaRecorder(
  stream: MediaStream,
  targetBitrate: number,
  hasAudio: boolean
): RecorderPick {
  if (typeof MediaRecorder === 'undefined') {
    throw new Error('MediaRecorder is not supported in this browser.');
  }

  const candidates: Array<{ mime?: string; ext: 'mp4' | 'webm'; blobMime: string }> = hasAudio
    ? [
        { mime: 'video/mp4;codecs=avc1.640033,mp4a.40.2', ext: 'mp4', blobMime: 'video/mp4' },
        { mime: 'video/mp4;codecs=avc1.4d4033,mp4a.40.2', ext: 'mp4', blobMime: 'video/mp4' },
        { mime: 'video/mp4;codecs=avc1.42E028,mp4a.40.2', ext: 'mp4', blobMime: 'video/mp4' },
        { mime: 'video/mp4;codecs=avc1,mp4a.40.2', ext: 'mp4', blobMime: 'video/mp4' },
        { mime: 'video/mp4', ext: 'mp4', blobMime: 'video/mp4' },
        { mime: 'video/webm;codecs=vp8,opus', ext: 'webm', blobMime: 'video/webm' },
        { mime: 'video/webm;codecs=vp9,opus', ext: 'webm', blobMime: 'video/webm' },
        { mime: 'video/webm', ext: 'webm', blobMime: 'video/webm' },
        { mime: undefined, ext: 'webm', blobMime: 'video/webm' },
      ]
    : [
        { mime: 'video/mp4;codecs=avc1.640033', ext: 'mp4', blobMime: 'video/mp4' },
        { mime: 'video/mp4;codecs=avc1.4d4033', ext: 'mp4', blobMime: 'video/mp4' },
        { mime: 'video/mp4;codecs=avc1.42E028', ext: 'mp4', blobMime: 'video/mp4' },
        { mime: 'video/mp4;codecs=avc1', ext: 'mp4', blobMime: 'video/mp4' },
        { mime: 'video/mp4', ext: 'mp4', blobMime: 'video/mp4' },
        { mime: 'video/webm;codecs=vp8', ext: 'webm', blobMime: 'video/webm' },
        { mime: 'video/webm;codecs=vp9', ext: 'webm', blobMime: 'video/webm' },
        { mime: 'video/webm', ext: 'webm', blobMime: 'video/webm' },
        { mime: undefined, ext: 'webm', blobMime: 'video/webm' },
      ];

  // Try preferred codec + target bitrate first, then lower bitrate, then browser default
  const bitrateTries = [targetBitrate, Math.min(targetBitrate, 8_000_000), undefined];

  for (const cand of candidates) {
    if (cand.mime && !MediaRecorder.isTypeSupported(cand.mime)) continue;
    for (const bps of bitrateTries) {
      try {
        const options: MediaRecorderOptions = {};
        if (cand.mime) options.mimeType = cand.mime;
        if (bps) options.videoBitsPerSecond = bps;
        const recorder = new MediaRecorder(stream, options);
        const actualMime = recorder.mimeType || cand.blobMime;
        const isMp4 = actualMime.includes('mp4');
        return {
          recorder,
          ext: isMp4 ? 'mp4' : cand.ext,
          blobMime: isMp4 ? 'video/mp4' : 'video/webm',
        };
      } catch {
        // Try next bitrate / codec combination
      }
    }
  }

  const fallback = new MediaRecorder(stream);
  const actualMime = fallback.mimeType || 'video/webm';
  const isMp4 = actualMime.includes('mp4');
  return {
    recorder: fallback,
    ext: isMp4 ? 'mp4' : 'webm',
    blobMime: isMp4 ? 'video/mp4' : 'video/webm',
  };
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

  const previewFilterCss = useMemo(
    () => buildVideoPreviewCss(enhanceClarity, enhanceVibrance, enhanceSharpness),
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
    if (f.size > MAX_UPLOAD_SIZE_BYTES) {
      setError(
        `"${f.name}" is ${formatBytes(f.size)}. Maximum upload size limit is ${MAX_UPLOAD_SIZE_MB} MB.`
      );
      return;
    }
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
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      const ctx = new AudioCtx();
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

    // Pause visible preview player during processing
    try {
      previewVideo.pause();
    } catch {
      // ignore
    }

    let audioCtx: AudioContext | null = null;
    let workVideo: HTMLVideoElement | null = null;
    let glEnhancer: WebGLVideoEnhancer | null = null;
    let hiddenHost: HTMLDivElement | null = null;

    const shouldKeepAudio =
      (isEnhance && preserveAudio) ||
      tool.engine === 'video-trim' ||
      tool.engine === 'video-compress';

    try {
      // Create AudioContext synchronously inside user click gesture for mobile Safari/Chrome
      if (shouldKeepAudio) {
        try {
          const AudioCtx =
            window.AudioContext ||
            (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
          if (AudioCtx) {
            audioCtx = new AudioCtx();
          }
        } catch {
          audioCtx = null;
        }
      }

      // Mount hidden working video inside DOM (required on iOS Safari & Android Chrome so frames actually decode!)
      hiddenHost = document.createElement('div');
      hiddenHost.style.position = 'fixed';
      hiddenHost.style.left = '-9999px';
      hiddenHost.style.top = '0';
      hiddenHost.style.width = '2px';
      hiddenHost.style.height = '2px';
      hiddenHost.style.opacity = '0.001';
      hiddenHost.style.pointerEvents = 'none';
      hiddenHost.style.overflow = 'hidden';

      workVideo = document.createElement('video');
      workVideo.playsInline = true;
      workVideo.setAttribute('playsinline', '');
      workVideo.setAttribute('webkit-playsinline', '');
      workVideo.preload = 'auto';
      workVideo.muted = true; // Start muted so mobile autoplay policy never blocks initial play
      workVideo.src = mediaUrl;

      hiddenHost.appendChild(workVideo);
      document.body.appendChild(hiddenHost);

      await new Promise<void>((resolve, reject) => {
        if (!workVideo) return reject(new Error('Missing video element'));
        if (workVideo.readyState >= 1) {
          resolve();
          return;
        }
        const onLoaded = () => {
          cleanup();
          resolve();
        };
        const onErr = () => {
          cleanup();
          reject(new Error('This video codec cannot be decoded by your browser.'));
        };
        const cleanup = () => {
          workVideo?.removeEventListener('loadedmetadata', onLoaded);
          workVideo?.removeEventListener('error', onErr);
        };
        workVideo.addEventListener('loadedmetadata', onLoaded);
        workVideo.addEventListener('error', onErr);
        workVideo.load();
      });

      const srcW = workVideo.videoWidth || previewVideo.videoWidth || 1280;
      const srcH = workVideo.videoHeight || previewVideo.videoHeight || 720;
      const vidDuration = Number.isFinite(workVideo.duration) && workVideo.duration > 0
        ? workVideo.duration
        : duration || 10;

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

      // Create rendering canvas (WebGL GPU shader for Quality Enhancer, Canvas 2D fallback if unavailable)
      const canvas = document.createElement('canvas');
      canvas.width = outW;
      canvas.height = outH;

      let ctx2d: CanvasRenderingContext2D | null = null;
      if (isEnhance) {
        glEnhancer = createWebGLVideoEnhancer(canvas);
      }
      if (!glEnhancer) {
        ctx2d = canvas.getContext('2d');
        if (!ctx2d) {
          throw new Error('Canvas rendering context is unavailable on this device.');
        }
        ctx2d.imageSmoothingEnabled = true;
        ctx2d.imageSmoothingQuality = 'high';
      }

      const renderCurrentFrame = () => {
        if (!workVideo || workVideo.readyState < 2) return;
        if (glEnhancer) {
          glEnhancer.renderFrame(workVideo, {
            sharpness: enhanceSharpness,
            clarity: enhanceClarity,
            vibrance: enhanceVibrance,
          });
        } else if (ctx2d) {
          if (isEnhance && 'filter' in ctx2d) {
            try {
              ctx2d.filter = previewFilterCss;
            } catch {
              // ignore unsupported filter on Safari
            }
          }
          ctx2d.drawImage(workVideo, 0, 0, outW, outH);
          if (isEnhance && 'filter' in ctx2d) {
            try {
              ctx2d.filter = 'none';
            } catch {
              // ignore
            }
          }
        }
      };

      const targetBitrate = isEnhance
        ? presetMeta.bitrate
        : tool.engine === 'video-compress'
          ? 900_000
          : 2_800_000;

      // Primary path: encode standard Fast-Start MP4 (H.264 + AAC) via WebCodecs + mp4-muxer
      // so the downloaded video plays natively in every Android & iPhone Gallery / Video Player.
      const mp4Blob = await encodePhoneCompatibleMp4({
        file,
        workVideo,
        canvas,
        outW,
        outH,
        bitrate: targetBitrate,
        clipStart,
        clipEnd,
        rate,
        preserveAudio: shouldKeepAudio,
        renderCurrentFrame,
        onProgress: (pct) => {
          setProgressPct(pct);
          setProgressMsg(
            isEnhance
              ? `Enhancing to ${presetMeta.label} MP4... ${pct}%`
              : `Encoding MP4... ${pct}%`
          );
        },
        isCancelled: () => cancelRef.current,
      });

      if (cancelRef.current) {
        setProgressMsg('');
        setProgressPct(0);
        return;
      }

      if (mp4Blob && mp4Blob.size > 0) {
        const base = file.name.replace(/\.[^.]+$/, '');
        const suffix = isEnhance ? `enhanced-${enhancePreset}` : tool.id;
        const resLabel = isEnhance ? `MP4 · ${presetMeta.label} (${outW}×${outH})` : 'MP4';
        finishOutput(mp4Blob, `${base}-${suffix}.mp4`, resLabel);
        return;
      }

      // Fallback path (browsers without WebCodecs H.264): MediaRecorder prioritizing H.264 MP4
      if (typeof canvas.captureStream !== 'function') {
        throw new Error('Your browser does not support video stream recording.');
      }

      const fps = tool.engine === 'video-to-gif' ? 18 : 30;
      const canvasStream = canvas.captureStream(fps);
      const tracks: MediaStreamTrack[] = [...canvasStream.getVideoTracks()];

      let hasAudioTrack = false;
      if (shouldKeepAudio && audioCtx) {
        try {
          if (audioCtx.state === 'suspended') {
            await audioCtx.resume();
          }
          workVideo.muted = false;
          workVideo.volume = 1;
          const sourceNode = audioCtx.createMediaElementSource(workVideo);
          const destNode = audioCtx.createMediaStreamDestination();
          sourceNode.connect(destNode);
          const audioTracks = destNode.stream.getAudioTracks();
          if (audioTracks.length > 0) {
            tracks.push(...audioTracks);
            hasAudioTrack = true;
          }
        } catch {
          workVideo.muted = true;
        }
      }

      const combinedStream = new MediaStream(tracks);

      let { recorder, ext, blobMime } = createSafeMediaRecorder(
        combinedStream,
        targetBitrate,
        hasAudioTrack
      );

      const chunks: BlobPart[] = [];
      let recorderError: Error | null = null;
      let resolveDone!: (blob: Blob) => void;
      let rejectDone!: (err: Error) => void;
      const donePromise = new Promise<Blob>((resolve, reject) => {
        resolveDone = resolve;
        rejectDone = reject;
      });

      const attachRecorderHandlers = (rec: MediaRecorder, mimeForBlob: string) => {
        rec.ondataavailable = (e) => {
          if (e.data && e.data.size > 0) chunks.push(e.data);
        };
        rec.onerror = () => {
          recorderError = new Error(
            'Your phone encoder could not handle this resolution. Try 1080p or 1440p preset.'
          );
        };
        rec.onstop = () => {
          if (recorderError) {
            rejectDone(recorderError);
            return;
          }
          const blob = new Blob(chunks, { type: mimeForBlob });
          if (blob.size === 0 && !cancelRef.current) {
            rejectDone(new Error('No video frames were recorded. Please try 1080p preset.'));
            return;
          }
          resolveDone(blob);
        };
      };

      attachRecorderHandlers(recorder, blobMime);

      workVideo.playbackRate = rate;
      workVideo.currentTime = clipStart;
      await new Promise<void>((resolve) => {
        if (!workVideo) return resolve();
        const done = () => resolve();
        workVideo.addEventListener('seeked', done, { once: true });
        window.setTimeout(done, 800);
      });

      try {
        await workVideo.play();
      } catch {
        workVideo.muted = true;
        await workVideo.play();
      }

      if (workVideo.readyState < 2) {
        await new Promise<void>((resolve) => {
          if (!workVideo) return resolve();
          const done = () => resolve();
          workVideo.addEventListener('loadeddata', done, { once: true });
          window.setTimeout(done, 1500);
        });
      }

      renderCurrentFrame();

      try {
        recorder.start(250);
      } catch {
        const videoOnlyStream = new MediaStream(canvasStream.getVideoTracks());
        const retryPick = createSafeMediaRecorder(
          videoOnlyStream,
          Math.min(targetBitrate, 8_000_000),
          false
        );
        recorder = retryPick.recorder;
        ext = retryPick.ext;
        blobMime = retryPick.blobMime;
        attachRecorderHandlers(recorder, blobMime);
        recorder.start(250);
      }

      const stopRecordingSafely = () => {
        if (workVideo) workVideo.pause();
        if (recorder.state !== 'inactive') {
          try {
            recorder.stop();
          } catch {
            // ignore
          }
        }
      };

      workVideo.onended = () => {
        stopRecordingSafely();
      };

      const drawLoop = () => {
        if (!workVideo) return;
        if (
          cancelRef.current ||
          recorderError ||
          workVideo.paused ||
          workVideo.ended ||
          workVideo.currentTime >= clipEnd
        ) {
          stopRecordingSafely();
          return;
        }

        renderCurrentFrame();

        const pct = Math.min(
          100,
          Math.round(((workVideo.currentTime - clipStart) / Math.max(0.1, clipEnd - clipStart)) * 100)
        );
        setProgressPct(pct);
        setProgressMsg(
          isEnhance ? `Enhancing to ${presetMeta.label}... ${pct}%` : `Processing... ${pct}%`
        );

        requestAnimationFrame(drawLoop);
      };

      requestAnimationFrame(drawLoop);

      const outBlob = await donePromise;
      if (cancelRef.current) {
        setProgressMsg('');
        setProgressPct(0);
        return;
      }

      const base = file.name.replace(/\.[^.]+$/, '');
      const suffix = isEnhance ? `enhanced-${enhancePreset}` : tool.id;
      const resLabel = isEnhance
        ? `${ext.toUpperCase()} · ${presetMeta.label} (${outW}×${outH})`
        : ext.toUpperCase();
      finishOutput(outBlob, `${base}-${suffix}.${ext}`, resLabel);
    } catch (err: unknown) {
      const msg =
        err instanceof Error && err.message
          ? err.message
          : 'Video enhancement could not complete in this browser. Try a shorter clip or 1080p preset.';
      setError(msg);
    } finally {
      if (glEnhancer) {
        glEnhancer.dispose();
      }
      if (workVideo) {
        workVideo.pause();
        workVideo.removeAttribute('src');
        workVideo.load();
      }
      if (hiddenHost && hiddenHost.parentNode) {
        hiddenHost.parentNode.removeChild(hiddenHost);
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
        accept={isAudioTool ? 'audio/*' : 'video/*,.mp4,.mov,.webm,.m4v,.3gp'}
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

            <div className="flex-1 flex items-center justify-center bg-black min-h-[220px]">
              <video
                ref={videoRef}
                key={mediaUrl}
                src={mediaUrl}
                controls
                playsInline
                preload="metadata"
                style={
                  isEnhanceTool && !compareOriginal
                    ? { filter: previewFilterCss }
                    : undefined
                }
                onLoadedMetadata={(e) => {
                  const v = e.currentTarget;
                  setDuration(v.duration);
                  setVideoDims({ w: v.videoWidth, h: v.videoHeight });
                  setStartSec(0);
                  setEndSec(Math.min(v.duration, tool.engine === 'video-to-gif' ? 6 : v.duration));
                }}
                onError={() => {
                  setError(
                    'This video format could not be played directly in your browser. Please upload a standard MP4 or WebM video.'
                  );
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
            <video
              key={result.url}
              src={result.url}
              controls
              playsInline
              preload="metadata"
              className="w-full max-h-[360px]"
            />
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
