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
    bitrate: 6_000_000,
    bitrateLabel: '6 Mbps',
  },
  {
    id: '1440p',
    label: '1440p',
    badge: '2K QHD',
    width: 2560,
    height: 1440,
    bitrate: 10_000_000,
    bitrateLabel: '10 Mbps',
  },
  {
    id: '2160p',
    label: '2160p',
    badge: 'Ultra HD',
    width: 3840,
    height: 2160,
    bitrate: 16_000_000,
    bitrateLabel: '16 Mbps',
  },
  {
    id: '4k',
    label: '4K',
    badge: '4K Cinema',
    width: 4096,
    height: 2160,
    bitrate: 20_000_000,
    bitrateLabel: '20 Mbps',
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
 * Safe CSS filter for live <video> preview (never uses SVG url() filters which break mobile GPUs).
 */
export function buildVideoPreviewCss(clarity: number, vibrance: number, sharpness: number): string {
  const contrastPct = 100 + Math.round(clarity * 0.24 + sharpness * 0.08);
  const saturatePct = 100 + Math.round(vibrance * 0.3);
  const brightnessPct = 100 + Math.round(clarity * 0.04);
  return `contrast(${contrastPct}%) saturate(${saturatePct}%) brightness(${brightnessPct}%)`;
}

export interface VideoShaderEnhanceOptions {
  sharpness: number; // 0..100
  clarity: number; // 0..100
  vibrance: number; // 0..100
}

export interface WebGLVideoEnhancer {
  renderFrame: (video: HTMLVideoElement, opts: VideoShaderEnhanceOptions) => void;
  dispose: () => void;
}

/**
 * GPU-accelerated WebGL1 video enhancer for mobile & desktop browsers.
 * Runs edge-aware unsharp mask sharpening + contrast/clarity + natural vibrance at full framerate.
 */
export function createWebGLVideoEnhancer(canvas: HTMLCanvasElement): WebGLVideoEnhancer | null {
  const gl =
    (canvas.getContext('webgl', {
      alpha: false,
      antialias: false,
      depth: false,
      preserveDrawingBuffer: false,
      powerPreference: 'high-performance',
    }) as WebGLRenderingContext | null) ||
    (canvas.getContext('experimental-webgl') as WebGLRenderingContext | null);

  if (!gl) return null;

  const vertSrc = `
    attribute vec2 a_pos;
    varying vec2 v_uv;
    void main() {
      v_uv = vec2(a_pos.x * 0.5 + 0.5, 1.0 - (a_pos.y * 0.5 + 0.5));
      gl_Position = vec4(a_pos, 0.0, 1.0);
    }
  `;

  const fragSrc = `
    precision mediump float;
    uniform sampler2D u_tex;
    uniform vec2 u_texel;
    uniform float u_sharpness;
    uniform float u_contrast;
    uniform float u_vibrance;
    uniform float u_brightness;
    varying vec2 v_uv;

    void main() {
      vec3 center = texture2D(u_tex, v_uv).rgb;

      // Edge-aware 4-neighbor unsharp mask
      if (u_sharpness > 0.001) {
        vec3 n = texture2D(u_tex, v_uv + vec2(0.0, -u_texel.y)).rgb;
        vec3 s = texture2D(u_tex, v_uv + vec2(0.0,  u_texel.y)).rgb;
        vec3 e = texture2D(u_tex, v_uv + vec2( u_texel.x, 0.0)).rgb;
        vec3 w = texture2D(u_tex, v_uv + vec2(-u_texel.x, 0.0)).rgb;
        vec3 blur = (n + s + e + w) * 0.25;
        vec3 detail = center - blur;
        float mag = abs(detail.r) + abs(detail.g) + abs(detail.b);
        float mask = smoothstep(0.02, 0.08, mag);
        center = clamp(center + detail * (u_sharpness * 2.2) * mask, 0.0, 1.0);
      }

      // Clarity / contrast & brightness
      center = clamp((center - 0.5) * u_contrast + 0.5 + u_brightness, 0.0, 1.0);

      // Natural vibrance (boosts less-saturated colors more gently)
      float luma = dot(center, vec3(0.299, 0.587, 0.114));
      float maxC = max(center.r, max(center.g, center.b));
      float minC = min(center.r, min(center.g, center.b));
      float sat = maxC - minC;
      float boost = u_vibrance * (1.0 - sat * 0.65);
      center = clamp(mix(vec3(luma), center, 1.0 + boost), 0.0, 1.0);

      gl_FragColor = vec4(center, 1.0);
    }
  `;

  const compile = (type: number, src: string): WebGLShader | null => {
    const shader = gl.createShader(type);
    if (!shader) return null;
    gl.shaderSource(shader, src);
    gl.compileShader(shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
      gl.deleteShader(shader);
      return null;
    }
    return shader;
  };

  const vs = compile(gl.VERTEX_SHADER, vertSrc);
  const fs = compile(gl.FRAGMENT_SHADER, fragSrc);
  if (!vs || !fs) {
    if (vs) gl.deleteShader(vs);
    if (fs) gl.deleteShader(fs);
    return null;
  }

  const program = gl.createProgram();
  if (!program) return null;
  gl.attachShader(program, vs);
  gl.attachShader(program, fs);
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    gl.deleteProgram(program);
    gl.deleteShader(vs);
    gl.deleteShader(fs);
    return null;
  }

  const buffer = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
  gl.bufferData(
    gl.ARRAY_BUFFER,
    new Float32Array([-1, -1, 1, -1, -1, 1, -1, 1, 1, -1, 1, 1]),
    gl.STATIC_DRAW
  );

  const texture = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, texture);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);

  const posLoc = gl.getAttribLocation(program, 'a_pos');
  const texLoc = gl.getUniformLocation(program, 'u_tex');
  const texelLoc = gl.getUniformLocation(program, 'u_texel');
  const sharpLoc = gl.getUniformLocation(program, 'u_sharpness');
  const contrastLoc = gl.getUniformLocation(program, 'u_contrast');
  const vibranceLoc = gl.getUniformLocation(program, 'u_vibrance');
  const brightnessLoc = gl.getUniformLocation(program, 'u_brightness');

  gl.useProgram(program);
  gl.enableVertexAttribArray(posLoc);
  gl.vertexAttribPointer(posLoc, 2, gl.FLOAT, false, 0, 0);
  gl.uniform1i(texLoc, 0);

  return {
    renderFrame(video: HTMLVideoElement, opts: VideoShaderEnhanceOptions) {
      if (video.readyState < 2 || video.videoWidth === 0 || video.videoHeight === 0) return;
      gl.viewport(0, 0, canvas.width, canvas.height);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, texture);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, video);

      gl.uniform2f(texelLoc, 1.0 / Math.max(1, video.videoWidth), 1.0 / Math.max(1, video.videoHeight));
      gl.uniform1f(sharpLoc, Math.max(0, Math.min(1, opts.sharpness / 100)));
      gl.uniform1f(contrastLoc, 1.0 + (opts.clarity / 100) * 0.24);
      gl.uniform1f(vibranceLoc, (opts.vibrance / 100) * 0.35);
      gl.uniform1f(brightnessLoc, (opts.clarity / 100) * 0.025);

      gl.drawArrays(gl.TRIANGLES, 0, 6);
    },
    dispose() {
      if (texture) gl.deleteTexture(texture);
      if (buffer) gl.deleteBuffer(buffer);
      gl.deleteProgram(program);
      gl.deleteShader(vs);
      gl.deleteShader(fs);
    },
  };
}
