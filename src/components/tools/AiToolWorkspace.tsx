import React, { useEffect, useState } from 'react';
import {
  Check,
  Copy,
  Download,
  Loader2,
  ScanText,
  Sparkles,
} from 'lucide-react';
import { ToolItem } from '../../types';
import { triggerDownload } from '../../utils/myFiles';
import { FileDropZone } from './FileDropZone';

interface AiToolWorkspaceProps {
  tool: ToolItem;
  onFileProduced: (blob: Blob, fileName: string) => void;
}

const TONES = ['Professional', 'Casual', 'Academic', 'Persuasive', 'Friendly', 'Concise'];
const LENGTHS = ['Short', 'Medium', 'Long'];
const LANGUAGES = [
  'English',
  'Hindi',
  'Spanish',
  'French',
  'German',
  'Portuguese',
  'Japanese',
  'Arabic',
];

export function AiToolWorkspace({ tool, onFileProduced }: AiToolWorkspaceProps) {
  const [prompt, setPrompt] = useState('');
  const [extraContext, setExtraContext] = useState('');
  const [tone, setTone] = useState('Professional');
  const [length, setLength] = useState('Medium');
  const [language, setLanguage] = useState('English');
  const [output, setOutput] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [copied, setCopied] = useState(false);

  // OCR / Image Describer state
  const [imageFile, setImageFile] = useState<File | null>(null);
  const [imagePreview, setImagePreview] = useState('');

  useEffect(() => {
    setPrompt('');
    setExtraContext('');
    setOutput('');
    setError('');
    setImageFile(null);
    setImagePreview('');
    if (tool.id === 'ai-translator') {
      setLanguage('Hindi');
    } else {
      setLanguage('English');
    }
  }, [tool.id]);

  const handleCopy = () => {
    if (!output) return;
    navigator.clipboard.writeText(output);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  const handleDownloadTxt = () => {
    if (!output) return;
    const blob = new Blob([output], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const fileName = `${tool.id}-output.txt`;
    onFileProduced(blob, fileName);
    triggerDownload(url, fileName);
  };

  const parseApiResponse = async (res: Response, fallbackError: string) => {
    const rawText = await res.text();
    let data: { text?: string; error?: string } | null = null;
    try {
      data = rawText ? (JSON.parse(rawText) as { text?: string; error?: string }) : null;
    } catch {
      data = null;
    }

    if (!data) {
      if (res.status === 404) {
        throw new Error(
          'AI backend route (/api/ai) was not found on this host. If deployed on Vercel, ensure the latest code with /api functions and OPENROUTER_API_KEY in Environment Variables is deployed.'
        );
      }
      if (res.status === 504 || res.status === 502) {
        throw new Error('The AI server took too long to respond. Please try again in a moment.');
      }
      throw new Error(fallbackError);
    }

    if (!res.ok) {
      throw new Error(data.error || fallbackError);
    }
    return data;
  };

  const handleGenerateWrite = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!prompt.trim()) {
      setError('Please enter your topic or text first.');
      return;
    }
    setLoading(true);
    setError('');
    try {
      const res = await fetch('/api/ai/write', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          toolId: tool.id,
          prompt,
          tone,
          length,
          language,
          extraContext,
        }),
      });
      const data = await parseApiResponse(res, 'Failed to generate content.');
      setOutput(data.text || '');
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Unable to reach AI service.');
    } finally {
      setLoading(false);
    }
  };

  const [imageMime, setImageMime] = useState('image/png');

  const handleOcrFileSelected = (files: File[]) => {
    const f = files[0];
    if (!f) return;
    setImageFile(f);
    setOutput('');
    setError('');
    const reader = new FileReader();
    reader.onload = () => {
      const rawDataUrl = String(reader.result || '');
      const allowedMimes = new Set(['image/png', 'image/jpeg', 'image/webp', 'image/gif']);
      const detectedMime = f.type === 'image/jpg' ? 'image/jpeg' : f.type;

      // Normalize unsupported types or very large phone photos via canvas so OCR is fast & reliable
      if (!allowedMimes.has(detectedMime) || f.size > 3_500_000) {
        const img = new Image();
        img.onload = () => {
          const maxDim = 2048;
          let { width, height } = img;
          if (width > maxDim || height > maxDim) {
            const scale = maxDim / Math.max(width, height);
            width = Math.round(width * scale);
            height = Math.round(height * scale);
          }
          const canvas = document.createElement('canvas');
          canvas.width = width;
          canvas.height = height;
          const ctx = canvas.getContext('2d');
          if (ctx) {
            ctx.drawImage(img, 0, 0, width, height);
            setImagePreview(canvas.toDataURL('image/jpeg', 0.9));
            setImageMime('image/jpeg');
            return;
          }
          setImagePreview(rawDataUrl);
          setImageMime(allowedMimes.has(detectedMime) ? detectedMime : 'image/png');
        };
        img.onerror = () => {
          setImagePreview(rawDataUrl);
          setImageMime(allowedMimes.has(detectedMime) ? detectedMime : 'image/png');
        };
        img.src = rawDataUrl;
      } else {
        setImagePreview(rawDataUrl);
        setImageMime(detectedMime);
      }
    };
    reader.readAsDataURL(f);
  };

  const handleRunOcr = async () => {
    if (!imageFile || !imagePreview) return;
    setLoading(true);
    setError('');
    try {
      const res = await fetch('/api/ai/ocr', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          imageBase64: imagePreview,
          mimeType: imageMime || 'image/png',
          mode: tool.config?.defaultMode || 'ocr',
        }),
      });
      const data = await parseApiResponse(res, 'Failed to analyze image.');
      setOutput(data.text || '');
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Image analysis failed.');
    } finally {
      setLoading(false);
    }
  };

  // ---- IMAGE TO TEXT (OCR) / AI IMAGE DESCRIBER ----
  if (tool.engine === 'image-ocr') {
    return (
      <div className="space-y-6">
        {!imageFile ? (
          <FileDropZone
            category="image"
            accept="image/*"
            label="Upload Image to Scan"
            sublabel="Supports screenshots, scanned receipts, documents, and photos"
            onFilesSelected={handleOcrFileSelected}
          />
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="space-y-4">
              <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0F141D] p-4 flex items-center justify-center">
                <img
                  src={imagePreview}
                  alt="Uploaded for OCR"
                  className="max-h-[340px] object-contain rounded-lg"
                />
              </div>
              <div className="flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  disabled={loading}
                  onClick={handleRunOcr}
                  className="inline-flex items-center gap-2 px-6 py-3 bg-[#F97316] hover:bg-[#EA580C] disabled:opacity-60 text-white text-sm font-semibold rounded-xl"
                >
                  {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <ScanText className="w-4 h-4" />}
                  <span>
                    {loading
                      ? 'Analyzing Image...'
                      : tool.config?.defaultMode === 'describe'
                        ? 'Describe Image'
                        : 'Extract Text Now'}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setImageFile(null);
                    setImagePreview('');
                    setOutput('');
                  }}
                  className="text-xs font-semibold text-slate-500 hover:text-red-500"
                >
                  Choose another image
                </button>
              </div>
              {error && (
                <p className="text-sm text-red-600 dark:text-red-400 bg-red-50 dark:bg-red-950/30 px-4 py-3 rounded-xl">
                  {error}
                </p>
              )}
            </div>

            <div className="flex flex-col">
              <div className="flex items-center justify-between mb-2">
                <span className="text-sm font-semibold text-slate-700 dark:text-slate-300">
                  {tool.config?.defaultMode === 'describe' ? 'AI Image Description' : 'Extracted Text'}
                </span>
                {output && (
                  <div className="flex items-center gap-3">
                    <button
                      type="button"
                      onClick={handleCopy}
                      className="inline-flex items-center gap-1 text-xs font-semibold text-[#FF6B00] hover:underline"
                    >
                      {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                      <span>{copied ? 'Copied' : 'Copy'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={handleDownloadTxt}
                      className="inline-flex items-center gap-1 text-xs font-semibold text-[#0D9488] hover:underline"
                    >
                      <Download className="w-3.5 h-3.5" />
                      <span>Download .txt</span>
                    </button>
                  </div>
                )}
              </div>
              <textarea
                readOnly
                rows={13}
                value={output}
                placeholder="Extracted text will appear here..."
                className="w-full flex-1 p-4 rounded-2xl bg-slate-50 dark:bg-[#0F141D] border border-slate-200 dark:border-slate-800 text-sm leading-relaxed"
              />
            </div>
          </div>
        )}
      </div>
    );
  }

  // ---- AI WRITE TOOLS ----
  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
      <form onSubmit={handleGenerateWrite} className="space-y-4">
        <div>
          <label className="block text-sm font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
            {tool.config?.promptLabel || 'Topic or Input Text'}
          </label>
          <textarea
            rows={6}
            value={prompt}
            onChange={(e) => setPrompt(e.target.value)}
            placeholder={tool.config?.promptPlaceholder || 'Enter your topic or paste your text here...'}
            className="w-full p-4 rounded-xl bg-slate-50 dark:bg-[#0F141D] border border-slate-200 dark:border-slate-700 text-sm leading-relaxed focus:outline-none focus:border-[#FF6B00]"
          />
        </div>

        {tool.config?.extraFieldLabel && (
          <div>
            <label className="block text-sm font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
              {tool.config.extraFieldLabel}
            </label>
            <input
              type="text"
              value={extraContext}
              onChange={(e) => setExtraContext(e.target.value)}
              placeholder={tool.config.extraFieldPlaceholder}
              className="w-full px-4 py-2.5 rounded-xl bg-slate-50 dark:bg-[#0F141D] border border-slate-200 dark:border-slate-700 text-sm focus:outline-none focus:border-[#FF6B00]"
            />
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div>
            <label className="block text-xs font-semibold text-slate-500 mb-1">Tone of Voice</label>
            <select
              value={tone}
              onChange={(e) => setTone(e.target.value)}
              className="w-full px-3 py-2.5 rounded-xl bg-slate-50 dark:bg-[#0F141D] border border-slate-200 dark:border-slate-700 text-sm"
            >
              {TONES.map((t) => (
                <option key={t} value={t}>
                  {t}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-500 mb-1">Length</label>
            <select
              value={length}
              onChange={(e) => setLength(e.target.value)}
              className="w-full px-3 py-2.5 rounded-xl bg-slate-50 dark:bg-[#0F141D] border border-slate-200 dark:border-slate-700 text-sm"
            >
              {LENGTHS.map((l) => (
                <option key={l} value={l}>
                  {l}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-500 mb-1">
              {tool.id === 'ai-translator' ? 'Target Language' : 'Language'}
            </label>
            <select
              value={language}
              onChange={(e) => setLanguage(e.target.value)}
              className="w-full px-3 py-2.5 rounded-xl bg-slate-50 dark:bg-[#0F141D] border border-slate-200 dark:border-slate-700 text-sm"
            >
              {LANGUAGES.map((lang) => (
                <option key={lang} value={lang}>
                  {lang}
                </option>
              ))}
            </select>
          </div>
        </div>

        {error && (
          <p className="text-sm text-red-600 dark:text-red-400 bg-red-50 dark:bg-red-950/30 px-4 py-3 rounded-xl">
            {error}
          </p>
        )}

        <button
          type="submit"
          disabled={loading}
          className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-7 py-3 bg-[#FF6B00] hover:bg-[#E65A00] disabled:opacity-60 text-white text-sm font-semibold rounded-xl transition-colors"
        >
          {loading ? (
            <>
              <Loader2 className="w-4 h-4 animate-spin" />
              <span>Generating...</span>
            </>
          ) : (
            <>
              <Sparkles className="w-4 h-4" />
              <span>Generate</span>
            </>
          )}
        </button>
      </form>

      {/* Output Area */}
      <div className="flex flex-col">
        <div className="flex items-center justify-between mb-1.5">
          <span className="text-sm font-semibold text-slate-700 dark:text-slate-300">
            Generated Output
          </span>
          {output && (
            <div className="flex items-center gap-3">
              <span className="text-xs text-slate-400 tabular-nums">
                {output.trim().split(/\s+/).length} words
              </span>
              <button
                type="button"
                onClick={handleCopy}
                className="inline-flex items-center gap-1 text-xs font-semibold text-[#FF6B00] hover:underline"
              >
                {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                <span>{copied ? 'Copied' : 'Copy'}</span>
              </button>
              <button
                type="button"
                onClick={handleDownloadTxt}
                className="inline-flex items-center gap-1 text-xs font-semibold text-[#0D9488] hover:underline"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Download .txt</span>
              </button>
            </div>
          )}
        </div>
        <textarea
          value={output}
          onChange={(e) => setOutput(e.target.value)}
          rows={14}
          placeholder="Your generated content will appear here. You can edit, copy, or download it directly."
          className="w-full flex-1 p-4 rounded-2xl bg-slate-50 dark:bg-[#0F141D] border border-slate-200 dark:border-slate-800 text-sm leading-relaxed focus:outline-none focus:border-[#FF6B00]"
        />
      </div>
    </div>
  );
}
