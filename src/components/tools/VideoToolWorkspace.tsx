import React, { useEffect, useRef, useState } from 'react';
import { Camera, Download, Loader2, Play, Volume2 } from 'lucide-react';
import { ToolItem } from '../../types';
import { formatBytes, triggerDownload } from '../../utils/myFiles';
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

export function VideoToolWorkspace({ tool, onFileProduced }: VideoToolWorkspaceProps) {
  const [file, setFile] = useState<File | null>(null);
  const [mediaUrl, setMediaUrl] = useState('');
  const [duration, setDuration] = useState(0);
  const [startSec, setStartSec] = useState(0);
  const [endSec, setEndSec] = useState(10);
  const [speed, setSpeed] = useState(1.5);
  const [scale, setScale] = useState(0.65);
  const [processing, setProcessing] = useState(false);
  const [progressMsg, setProgressMsg] = useState('');
  const [error, setError] = useState('');
  const [result, setResult] = useState<{ blob: Blob; url: string; name: string } | null>(null);
  const [frames, setFrames] = useState<{ time: number; dataUrl: string }[]>([]);

  const videoRef = useRef<HTMLVideoElement>(null);
  const audioRef = useRef<HTMLAudioElement>(null);

  useEffect(() => {
    setFile(null);
    setMediaUrl('');
    setDuration(0);
    setResult(null);
    setFrames([]);
    setError('');
  }, [tool.id]);

  const handleSelected = (files: File[]) => {
    const f = files[0];
    if (!f) return;
    if (mediaUrl) URL.revokeObjectURL(mediaUrl);
    const url = URL.createObjectURL(f);
    setFile(f);
    setMediaUrl(url);
    setResult(null);
    setFrames([]);
    setError('');
  };

  const finishOutput = (blob: Blob, name: string) => {
    if (result) URL.revokeObjectURL(result.url);
    const url = URL.createObjectURL(blob);
    setResult({ blob, url, name });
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
    const video = videoRef.current;
    if (!video || !file) return;
    setProcessing(true);
    setError('');
    setProgressMsg('Recording processed clip...');

    try {
      const clipStart = tool.engine === 'video-trim' || tool.engine === 'video-to-gif' ? startSec : 0;
      const clipEnd =
        tool.engine === 'video-trim' || tool.engine === 'video-to-gif'
          ? Math.min(duration || 10, Math.max(clipStart + 0.5, endSec))
          : duration || 10;
      const rate = tool.engine === 'video-speed' ? speed : 1;
      const dimScale = tool.engine === 'video-compress' ? scale : tool.engine === 'video-to-gif' ? 0.6 : 1;

      const canvas = document.createElement('canvas');
      canvas.width = Math.max(160, Math.round(video.videoWidth * dimScale));
      canvas.height = Math.max(90, Math.round(video.videoHeight * dimScale));
      const ctx = canvas.getContext('2d')!;

      const canvasStream = canvas.captureStream(tool.engine === 'video-to-gif' ? 18 : 30);
      const mimeType = MediaRecorder.isTypeSupported('video/webm;codecs=vp9')
        ? 'video/webm;codecs=vp9'
        : 'video/webm';

      const recorder = new MediaRecorder(canvasStream, {
        mimeType,
        videoBitsPerSecond: tool.engine === 'video-compress' ? 900_000 : 2_400_000,
      });

      const chunks: BlobPart[] = [];
      recorder.ondataavailable = (e) => {
        if (e.data.size > 0) chunks.push(e.data);
      };

      const donePromise = new Promise<Blob>((resolve) => {
        recorder.onstop = () => resolve(new Blob(chunks, { type: 'video/webm' }));
      });

      video.muted = true;
      video.playbackRate = rate;
      video.currentTime = clipStart;

      await new Promise<void>((resolve) => {
        video.onseeked = () => resolve();
      });

      recorder.start();
      await video.play();

      const drawLoop = () => {
        if (video.paused || video.ended || video.currentTime >= clipEnd) {
          video.pause();
          if (recorder.state !== 'inactive') recorder.stop();
          return;
        }
        ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
        const pct = Math.min(
          100,
          Math.round(((video.currentTime - clipStart) / Math.max(0.1, clipEnd - clipStart)) * 100)
        );
        setProgressMsg(`Processing... ${pct}%`);
        requestAnimationFrame(drawLoop);
      };
      requestAnimationFrame(drawLoop);

      const outBlob = await donePromise;
      video.playbackRate = 1;
      const base = file.name.replace(/\.[^.]+$/, '');
      finishOutput(outBlob, `${base}-${tool.id}.webm`);
    } catch {
      setError('Video processing failed in this browser. Try a shorter MP4 or WebM clip.');
    } finally {
      setProcessing(false);
      setProgressMsg('');
    }
  };

  const isAudioTool = tool.engine === 'audio-trim';

  if (!file) {
    return (
      <FileDropZone
        category="video"
        accept={isAudioTool ? 'audio/*' : 'video/*'}
        label={isAudioTool ? 'Upload Audio (MP3, WAV, OGG)' : 'Upload Video (MP4, WebM, MOV)'}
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
          {duration > 0 && ` · ${duration.toFixed(1)}s`}
        </div>
        <button
          type="button"
          onClick={() => {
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
          <div className="lg:col-span-2 rounded-2xl overflow-hidden bg-black flex items-center justify-center">
            <video
              ref={videoRef}
              src={mediaUrl}
              controls
              playsInline
              onLoadedMetadata={(e) => {
                const d = e.currentTarget.duration;
                setDuration(d);
                setStartSec(0);
                setEndSec(Math.min(d, tool.engine === 'video-to-gif' ? 6 : d));
              }}
              className="w-full max-h-[420px]"
            />
          </div>

          <div className="p-5 rounded-2xl bg-slate-50 dark:bg-[#0F141D] border border-slate-200 dark:border-slate-800 space-y-4">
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
              <button
                type="button"
                disabled={processing}
                onClick={
                  tool.engine === 'video-extract-audio'
                    ? processAudioOrExtract
                    : processVideoViaCanvas
                }
                className="w-full inline-flex items-center justify-center gap-2 px-5 py-3 bg-[#E11D48] hover:bg-[#BE123C] disabled:opacity-60 text-white text-sm font-semibold rounded-xl"
              >
                {processing ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>{progressMsg || 'Processing...'}</span>
                  </>
                ) : (
                  <>
                    <Play className="w-4 h-4" />
                    <span>{tool.name}</span>
                  </>
                )}
              </button>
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
