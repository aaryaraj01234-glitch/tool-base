import { ArrayBufferTarget, Muxer } from 'mp4-muxer';

export interface Mp4EncodeParams {
  file: File;
  workVideo: HTMLVideoElement;
  canvas: HTMLCanvasElement;
  outW: number;
  outH: number;
  bitrate: number;
  clipStart: number;
  clipEnd: number;
  rate: number;
  preserveAudio: boolean;
  renderCurrentFrame: () => void;
  onProgress: (pct: number) => void;
  isCancelled: () => boolean;
}

/**
 * Picks a hardware-supported H.264 (AVC) codec string for the exact target resolution (up to 4K 4096x2160).
 */
async function findSupportedAvcConfig(
  width: number,
  height: number,
  bitrate: number
): Promise<VideoEncoderConfig | null> {
  if (typeof VideoEncoder === 'undefined' || typeof VideoFrame === 'undefined') {
    return null;
  }

  // Order from highest compatible H.264 profile/level (L5.2 / L5.1 supports 4K) down to Baseline
  const codecs = [
    'avc1.640034', // High Profile Level 5.2 (4K 60fps)
    'avc1.640033', // High Profile Level 5.1 (4K UHD)
    'avc1.4d4033', // Main Profile Level 5.1 (4K UHD)
    'avc1.420033', // Baseline Profile Level 5.1 (4K UHD)
    'avc1.640032', // High Profile Level 5.0 (1440p/2K)
    'avc1.64002a', // High Profile Level 4.2 (1080p 60fps)
    'avc1.640028', // High Profile Level 4.0 (1080p)
    'avc1.4d4028', // Main Profile Level 4.0 (1080p)
    'avc1.42E028', // Constrained Baseline Level 4.0 (1080p)
    'avc1.42001f', // Baseline Level 3.1
  ];

  const bitrateOptions = [bitrate, Math.min(bitrate, 10_000_000), Math.min(bitrate, 6_000_000)];
  const accelerations: HardwareAcceleration[] = ['prefer-hardware', 'no-preference', 'prefer-software'];

  for (const hardwareAcceleration of accelerations) {
    for (const codec of codecs) {
      for (const bps of bitrateOptions) {
        const config: VideoEncoderConfig = {
          codec,
          width,
          height,
          bitrate: bps,
          framerate: 30,
          avc: { format: 'avc' },
          hardwareAcceleration,
        };
        try {
          const support = await VideoEncoder.isConfigSupported(config);
          if (support.supported) {
            return support.config || config;
          }
        } catch {
          // Try next codec
        }
      }
    }
  }

  return null;
}

/**
 * Decodes source file audio (if present) and checks whether WebCodecs AAC AudioEncoder is available.
 */
async function prepareAudioForMp4(
  file: File,
  clipStart: number,
  clipEnd: number,
  rate: number
): Promise<{
  buffer: AudioBuffer;
  numberOfChannels: number;
  sampleRate: number;
  startSample: number;
  frameCount: number;
} | null> {
  if (
    typeof AudioEncoder === 'undefined' ||
    typeof AudioData === 'undefined' ||
    Math.abs(rate - 1) > 0.01
  ) {
    return null;
  }

  let audioCtx: AudioContext | null = null;
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return null;

    const rawBytes = await file.arrayBuffer();
    audioCtx = new AudioCtx();
    const decoded = await audioCtx.decodeAudioData(rawBytes);

    const numberOfChannels = Math.min(2, Math.max(1, decoded.numberOfChannels));
    const sampleRate = decoded.sampleRate;

    const support = await AudioEncoder.isConfigSupported({
      codec: 'mp4a.40.2',
      numberOfChannels,
      sampleRate,
      bitrate: 128_000,
    });
    if (!support.supported) {
      return null;
    }

    const startSample = Math.max(0, Math.floor(clipStart * sampleRate));
    const endSample = Math.min(decoded.length, Math.floor(clipEnd * sampleRate));
    const frameCount = endSample - startSample;
    if (frameCount <= 0) return null;

    return { buffer: decoded, numberOfChannels, sampleRate, startSample, frameCount };
  } catch {
    return null;
  } finally {
    if (audioCtx) {
      audioCtx.close().catch(() => {});
    }
  }
}

/**
 * Encodes a universally mobile-playable Fast-Start MP4 (H.264 + AAC) using WebCodecs + mp4-muxer.
 * Returns null if WebCodecs H.264 is unsupported on the current browser/resolution so caller can fall back.
 */
export async function encodePhoneCompatibleMp4(params: Mp4EncodeParams): Promise<Blob | null> {
  const {
    file,
    workVideo,
    canvas,
    outW,
    outH,
    bitrate,
    clipStart,
    clipEnd,
    rate,
    preserveAudio,
    renderCurrentFrame,
    onProgress,
    isCancelled,
  } = params;

  const videoConfig = await findSupportedAvcConfig(outW, outH, bitrate);
  if (!videoConfig) {
    return null;
  }

  const audioPrep = preserveAudio
    ? await prepareAudioForMp4(file, clipStart, clipEnd, rate)
    : null;

  const muxer = new Muxer({
    target: new ArrayBufferTarget(),
    video: {
      codec: 'avc',
      width: outW,
      height: outH,
    },
    ...(audioPrep
      ? {
          audio: {
            codec: 'aac',
            numberOfChannels: audioPrep.numberOfChannels,
            sampleRate: audioPrep.sampleRate,
          },
        }
      : {}),
    fastStart: 'in-memory',
    firstTimestampBehavior: 'offset',
  });

  let encodeError: Error | null = null;

  const videoEncoder = new VideoEncoder({
    output: (chunk, meta) => {
      try {
        muxer.addVideoChunk(chunk, meta);
      } catch (e) {
        encodeError = e instanceof Error ? e : new Error('MP4 video muxing failed.');
      }
    },
    error: (e) => {
      encodeError = e instanceof Error ? e : new Error('H.264 video encoding failed.');
    },
  });

  try {
    videoEncoder.configure(videoConfig);
  } catch {
    try {
      videoEncoder.close();
    } catch {
      // ignore
    }
    return null;
  }

  let audioEncoder: AudioEncoder | null = null;
  if (audioPrep) {
    try {
      audioEncoder = new AudioEncoder({
        output: (chunk, meta) => {
          try {
            muxer.addAudioChunk(chunk, meta);
          } catch {
            // ignore minor audio mux warning
          }
        },
        error: () => {
          // keep video encoding alive if audio encoder hits a snag
        },
      });
      audioEncoder.configure({
        codec: 'mp4a.40.2',
        numberOfChannels: audioPrep.numberOfChannels,
        sampleRate: audioPrep.sampleRate,
        bitrate: 128_000,
      });

      // Encode full clip audio track cleanly into AAC frames
      const { buffer, numberOfChannels, sampleRate, startSample, frameCount } = audioPrep;
      const chunkFrames = 4096;
      const channels = Array.from({ length: numberOfChannels }, (_, ch) =>
        buffer.getChannelData(ch)
      );

      for (let offset = 0; offset < frameCount; offset += chunkFrames) {
        if (isCancelled()) break;
        const size = Math.min(chunkFrames, frameCount - offset);
        const planar = new Float32Array(size * numberOfChannels);
        for (let ch = 0; ch < numberOfChannels; ch++) {
          planar.set(
            channels[ch].subarray(startSample + offset, startSample + offset + size),
            ch * size
          );
        }
        const audioData = new AudioData({
          format: 'f32-planar',
          sampleRate,
          numberOfFrames: size,
          numberOfChannels,
          timestamp: Math.round((offset / sampleRate) * 1_000_000),
          data: planar,
        });
        audioEncoder.encode(audioData);
        audioData.close();
      }
    } catch {
      audioEncoder = null;
    }
  }

  // Keep muted so mobile browsers NEVER block playback with autoplay restrictions
  workVideo.muted = true;
  workVideo.playbackRate = rate;

  if (clipStart > 0) {
    workVideo.currentTime = clipStart;
    await new Promise<void>((resolve) => {
      const done = () => resolve();
      workVideo.addEventListener('seeked', done, { once: true });
      window.setTimeout(done, 800);
    });
  } else {
    workVideo.currentTime = 0;
  }

  await workVideo.play();

  if (workVideo.readyState < 2) {
    await new Promise<void>((resolve) => {
      const done = () => resolve();
      workVideo.addEventListener('loadeddata', done, { once: true });
      window.setTimeout(done, 1500);
    });
  }

  let frameIndex = 0;
  let lastTimestampUs = -1;

  const encodeCurrentCanvasFrame = () => {
    if (encodeError || videoEncoder.state !== 'configured') return;
    if (videoEncoder.encodeQueueSize > 6) return; // Backpressure protection for mobile RAM

    renderCurrentFrame();

    const elapsedSec = Math.max(0, (workVideo.currentTime - clipStart) / Math.max(0.1, rate));
    let tsUs = Math.round(elapsedSec * 1_000_000);
    if (tsUs <= lastTimestampUs) {
      tsUs = lastTimestampUs + 16_667;
    }
    lastTimestampUs = tsUs;

    const frame = new VideoFrame(canvas, { timestamp: tsUs });
    try {
      videoEncoder.encode(frame, { keyFrame: frameIndex % 60 === 0 });
      frameIndex++;
    } finally {
      frame.close();
    }
  };

  // Encode initial frame immediately
  encodeCurrentCanvasFrame();

  await new Promise<void>((resolve) => {
    let finished = false;
    const finish = () => {
      if (finished) return;
      finished = true;
      workVideo.onended = null;
      workVideo.pause();
      resolve();
    };

    workVideo.onended = finish;

    const tick = () => {
      if (finished) return;
      if (
        isCancelled() ||
        encodeError ||
        workVideo.paused ||
        workVideo.ended ||
        workVideo.currentTime >= clipEnd
      ) {
        finish();
        return;
      }

      encodeCurrentCanvasFrame();

      const pct = Math.min(
        99,
        Math.round(((workVideo.currentTime - clipStart) / Math.max(0.1, clipEnd - clipStart)) * 100)
      );
      onProgress(pct);
      requestAnimationFrame(tick);
    };

    requestAnimationFrame(tick);
  });

  if (isCancelled()) {
    try {
      videoEncoder.close();
    } catch {
      // ignore
    }
    if (audioEncoder) {
      try {
        audioEncoder.close();
      } catch {
        // ignore
      }
    }
    return null;
  }

  if (encodeError) {
    try {
      videoEncoder.close();
    } catch {
      // ignore
    }
    if (audioEncoder) {
      try {
        audioEncoder.close();
      } catch {
        // ignore
      }
    }
    // Let caller fall back cleanly if hardware H.264 rejected this resolution
    return null;
  }

  await videoEncoder.flush();
  videoEncoder.close();

  if (audioEncoder && audioEncoder.state === 'configured') {
    await audioEncoder.flush();
    audioEncoder.close();
  }

  if (frameIndex === 0) {
    return null;
  }

  muxer.finalize();
  onProgress(100);
  return new Blob([muxer.target.buffer], { type: 'video/mp4' });
}
