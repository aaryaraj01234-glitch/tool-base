import React, { useEffect, useRef, useState } from 'react';
import { PDFDocument, StandardFonts, degrees, rgb } from 'pdf-lib';
import * as pdfjsLib from 'pdfjs-dist';
import JSZip from 'jszip';
import {
  ArrowDown,
  ArrowUp,
  Check,
  Copy,
  Download,
  FileText,
  Loader2,
  PenTool,
  Plus,
  RotateCw,
  Trash2,
} from 'lucide-react';
import { ToolItem } from '../../types';
import { formatBytes, triggerDownload } from '../../utils/myFiles';
import { FileDropZone } from './FileDropZone';

pdfjsLib.GlobalWorkerOptions.workerSrc = new URL(
  'pdfjs-dist/build/pdf.worker.min.mjs',
  import.meta.url
).toString();

interface PdfToolWorkspaceProps {
  tool: ToolItem;
  onFileProduced: (blob: Blob, fileName: string) => void;
}

interface RenderedPage {
  pageNum: number;
  dataUrl: string;
}

export function PdfToolWorkspace({ tool, onFileProduced }: PdfToolWorkspaceProps) {
  const [files, setFiles] = useState<File[]>([]);
  const [pageCount, setPageCount] = useState<number>(0);
  const [processing, setProcessing] = useState(false);
  const [statusMessage, setStatusMessage] = useState('');
  const [error, setError] = useState('');

  // Tool-specific controls
  const [splitRange, setSplitRange] = useState('1-2');
  const [splitAllZip, setSplitAllZip] = useState(false);
  const [rotateAngle, setRotateAngle] = useState<number>(90);
  const [pagesToDelete, setPagesToDelete] = useState<number[]>([]);
  const [pageOrder, setPageOrder] = useState<number[]>([]);
  const [watermarkText, setWatermarkText] = useState('CONFIDENTIAL');
  const [watermarkOpacity, setWatermarkOpacity] = useState(0.25);
  const [pageNumPosition, setPageNumPosition] = useState<'bottom-center' | 'bottom-right' | 'top-right'>('bottom-center');
  const [compressQuality, setCompressQuality] = useState<'standard' | 'strong'>('standard');
  const [compressStats, setCompressStats] = useState<{ before: number; after: number } | null>(null);

  // Text to PDF
  const [docTitle, setDocTitle] = useState('Untitled Document');
  const [docBody, setDocBody] = useState('');
  const [fontSize, setFontSize] = useState(12);

  // PDF to Image & PDF to Text outputs
  const [renderedPages, setRenderedPages] = useState<RenderedPage[]>([]);
  const [extractedText, setExtractedText] = useState('');
  const [copiedText, setCopiedText] = useState(false);

  // PDF Edit (annotate + signature)
  const [editPreviewUrl, setEditPreviewUrl] = useState<string>('');
  const [editPageNum, setEditPageNum] = useState(1);
  const [annotationText, setAnnotationText] = useState('Approved');
  const [annotationX, setAnnotationX] = useState(10);
  const [annotationY, setAnnotationY] = useState(85);
  const [annotationColor, setAnnotationColor] = useState('#FF6B00');
  const sigCanvasRef = useRef<HTMLCanvasElement>(null);
  const [isDrawingSig, setIsDrawingSig] = useState(false);
  const [hasSignature, setHasSignature] = useState(false);

  // Result downloadable output
  const [resultBlob, setResultBlob] = useState<{ blob: Blob; name: string; url: string } | null>(null);

  useEffect(() => {
    setFiles([]);
    setPageCount(0);
    setError('');
    setStatusMessage('');
    setResultBlob(null);
    setRenderedPages([]);
    setExtractedText('');
    setPagesToDelete([]);
    setPageOrder([]);
    setCompressStats(null);
    setEditPreviewUrl('');
    setEditPageNum(1);
    setHasSignature(false);
  }, [tool.id]);

  const inspectPrimaryPdf = async (file: File) => {
    try {
      const buf = await file.arrayBuffer();
      const pdfDoc = await PDFDocument.load(buf, { ignoreEncryption: true });
      const count = pdfDoc.getPageCount();
      setPageCount(count);
      setSplitRange(count > 1 ? `1-${Math.min(2, count)}` : '1');
      setPageOrder(Array.from({ length: count }, (_, i) => i + 1));
      setPagesToDelete([]);

      if (tool.engine === 'pdf-edit') {
        renderSinglePagePreview(file, 1);
      }
    } catch {
      setError('Could not read this PDF file. Please make sure it is a valid, uncorrupted PDF.');
    }
  };

  const renderSinglePagePreview = async (file: File, num: number) => {
    try {
      const buf = await file.arrayBuffer();
      const loadingTask = pdfjsLib.getDocument({ data: new Uint8Array(buf) });
      const pdf = await loadingTask.promise;
      const safePage = Math.max(1, Math.min(num, pdf.numPages));
      const page = await pdf.getPage(safePage);
      const viewport = page.getViewport({ scale: 1.3 });
      const canvas = document.createElement('canvas');
      canvas.width = viewport.width;
      canvas.height = viewport.height;
      const ctx = canvas.getContext('2d');
      if (ctx) {
        await page.render({ canvas, canvasContext: ctx, viewport }).promise;
        setEditPreviewUrl(canvas.toDataURL('image/png'));
      }
    } catch {
      // ignore preview error
    }
  };

  const handleFilesSelected = async (incoming: File[]) => {
    setError('');
    setResultBlob(null);
    setRenderedPages([]);
    setExtractedText('');
    setCompressStats(null);

    if (tool.engine === 'pdf-merge' || tool.engine === 'image-to-pdf') {
      setFiles((prev) => [...prev, ...incoming]);
    } else {
      const first = incoming[0];
      setFiles([first]);
      if (first.name.toLowerCase().endsWith('.pdf') || first.type === 'application/pdf') {
        await inspectPrimaryPdf(first);
      }
    }
  };

  const saveResult = (blob: Blob, name: string) => {
    if (resultBlob) URL.revokeObjectURL(resultBlob.url);
    const url = URL.createObjectURL(blob);
    setResultBlob({ blob, name, url });
    onFileProduced(blob, name);
  };

  const moveItem = (index: number, dir: -1 | 1) => {
    setFiles((prev) => {
      const target = index + dir;
      if (target < 0 || target >= prev.length) return prev;
      const copy = [...prev];
      [copy[index], copy[target]] = [copy[target], copy[index]];
      return copy;
    });
  };

  const movePageOrder = (index: number, dir: -1 | 1) => {
    setPageOrder((prev) => {
      const target = index + dir;
      if (target < 0 || target >= prev.length) return prev;
      const copy = [...prev];
      [copy[index], copy[target]] = [copy[target], copy[index]];
      return copy;
    });
  };

  const parsePageRanges = (input: string, max: number): number[] => {
    const indices = new Set<number>();
    const parts = input.split(',').map((s) => s.trim()).filter(Boolean);
    for (const part of parts) {
      if (part.includes('-')) {
        const [aStr, bStr] = part.split('-');
        const a = Math.max(1, parseInt(aStr, 10));
        const b = Math.min(max, parseInt(bStr, 10));
        if (!Number.isNaN(a) && !Number.isNaN(b) && a <= b) {
          for (let i = a; i <= b; i++) indices.add(i - 1);
        }
      } else {
        const n = parseInt(part, 10);
        if (!Number.isNaN(n) && n >= 1 && n <= max) indices.add(n - 1);
      }
    }
    return Array.from(indices).sort((a, b) => a - b);
  };

  // Signature drawing handlers
  const startDraw = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = sigCanvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.strokeStyle = '#0F172A';
    ctx.lineWidth = 2.5;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(e.clientX - rect.left, e.clientY - rect.top);
    setIsDrawingSig(true);
    setHasSignature(true);
  };

  const moveDraw = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!isDrawingSig) return;
    const canvas = sigCanvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.lineTo(e.clientX - rect.left, e.clientY - rect.top);
    ctx.stroke();
  };

  const clearSignature = () => {
    const canvas = sigCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    ctx?.clearRect(0, 0, canvas.width, canvas.height);
    setHasSignature(false);
  };

  const runPdfAction = async () => {
    setError('');
    setProcessing(true);
    setStatusMessage('Processing PDF...');

    try {
      if (tool.engine === 'pdf-merge') {
        if (files.length < 2) {
          throw new Error('Please upload at least 2 PDF files to merge.');
        }
        const merged = await PDFDocument.create();
        for (const f of files) {
          const bytes = await f.arrayBuffer();
          const src = await PDFDocument.load(bytes, { ignoreEncryption: true });
          const copied = await merged.copyPages(src, src.getPageIndices());
          copied.forEach((p) => merged.addPage(p));
        }
        const outBytes = await merged.save();
        saveResult(new Blob([new Uint8Array(outBytes)], { type: 'application/pdf' }), 'merged-toolbase.pdf');
      } else if (tool.engine === 'pdf-split') {
        const file = files[0];
        const bytes = await file.arrayBuffer();
        const src = await PDFDocument.load(bytes, { ignoreEncryption: true });
        if (splitAllZip) {
          const zip = new JSZip();
          for (let i = 0; i < src.getPageCount(); i++) {
            const single = await PDFDocument.create();
            const [p] = await single.copyPages(src, [i]);
            single.addPage(p);
            const singleBytes = await single.save();
            zip.file(`page-${i + 1}.pdf`, singleBytes);
          }
          const zipBlob = await zip.generateAsync({ type: 'blob' });
          saveResult(zipBlob, `${file.name.replace(/\.pdf$/i, '')}-split-pages.zip`);
        } else {
          const indices = parsePageRanges(splitRange, src.getPageCount());
          if (indices.length === 0) {
            throw new Error(`Enter a valid page range between 1 and ${src.getPageCount()}.`);
          }
          const out = await PDFDocument.create();
          const copied = await out.copyPages(src, indices);
          copied.forEach((p) => out.addPage(p));
          const outBytes = await out.save();
          saveResult(
            new Blob([new Uint8Array(outBytes)], { type: 'application/pdf' }),
            `${file.name.replace(/\.pdf$/i, '')}-extracted.pdf`
          );
        }
      } else if (tool.engine === 'pdf-compress') {
        const file = files[0];
        const bytes = await file.arrayBuffer();
        if (compressQuality === 'standard') {
          const src = await PDFDocument.load(bytes, { ignoreEncryption: true });
          const outBytes = await src.save({ useObjectStreams: true, addDefaultPage: false });
          const blob = new Blob([new Uint8Array(outBytes)], { type: 'application/pdf' });
          setCompressStats({ before: file.size, after: blob.size });
          saveResult(blob, `${file.name.replace(/\.pdf$/i, '')}-compressed.pdf`);
        } else {
          setStatusMessage('Re-encoding pages for stronger compression...');
          const loadingTask = pdfjsLib.getDocument({ data: new Uint8Array(bytes) });
          const pdf = await loadingTask.promise;
          const outPdf = await PDFDocument.create();
          for (let i = 1; i <= pdf.numPages; i++) {
            setStatusMessage(`Compressing page ${i} of ${pdf.numPages}...`);
            const page = await pdf.getPage(i);
            const viewport = page.getViewport({ scale: 1.15 });
            const canvas = document.createElement('canvas');
            canvas.width = viewport.width;
            canvas.height = viewport.height;
            const ctx = canvas.getContext('2d')!;
            await page.render({ canvas, canvasContext: ctx, viewport }).promise;
            const jpgUrl = canvas.toDataURL('image/jpeg', 0.62);
            const jpgBytes = await fetch(jpgUrl).then((r) => r.arrayBuffer());
            const img = await outPdf.embedJpg(jpgBytes);
            const newPage = outPdf.addPage([viewport.width, viewport.height]);
            newPage.drawImage(img, { x: 0, y: 0, width: viewport.width, height: viewport.height });
          }
          const outBytes = await outPdf.save({ useObjectStreams: true });
          const blob = new Blob([new Uint8Array(outBytes)], { type: 'application/pdf' });
          setCompressStats({ before: file.size, after: blob.size });
          saveResult(blob, `${file.name.replace(/\.pdf$/i, '')}-compressed.pdf`);
        }
      } else if (tool.engine === 'pdf-rotate') {
        const file = files[0];
        const src = await PDFDocument.load(await file.arrayBuffer(), { ignoreEncryption: true });
        src.getPages().forEach((page) => {
          const current = page.getRotation().angle;
          page.setRotation(degrees((current + rotateAngle) % 360));
        });
        const outBytes = await src.save();
        saveResult(
          new Blob([new Uint8Array(outBytes)], { type: 'application/pdf' }),
          `${file.name.replace(/\.pdf$/i, '')}-rotated.pdf`
        );
      } else if (tool.engine === 'pdf-delete') {
        const file = files[0];
        const src = await PDFDocument.load(await file.arrayBuffer(), { ignoreEncryption: true });
        const keepIndices = src
          .getPageIndices()
          .filter((idx) => !pagesToDelete.includes(idx + 1));
        if (keepIndices.length === 0) {
          throw new Error('You must keep at least 1 page in the PDF.');
        }
        const out = await PDFDocument.create();
        const copied = await out.copyPages(src, keepIndices);
        copied.forEach((p) => out.addPage(p));
        const outBytes = await out.save();
        saveResult(
          new Blob([new Uint8Array(outBytes)], { type: 'application/pdf' }),
          `${file.name.replace(/\.pdf$/i, '')}-cleaned.pdf`
        );
      } else if (tool.engine === 'pdf-organize') {
        const file = files[0];
        const src = await PDFDocument.load(await file.arrayBuffer(), { ignoreEncryption: true });
        const out = await PDFDocument.create();
        const copied = await out.copyPages(
          src,
          pageOrder.map((p) => p - 1)
        );
        copied.forEach((p) => out.addPage(p));
        const outBytes = await out.save();
        saveResult(
          new Blob([new Uint8Array(outBytes)], { type: 'application/pdf' }),
          `${file.name.replace(/\.pdf$/i, '')}-rearranged.pdf`
        );
      } else if (tool.engine === 'pdf-watermark') {
        const file = files[0];
        const src = await PDFDocument.load(await file.arrayBuffer(), { ignoreEncryption: true });
        const font = await src.embedFont(StandardFonts.HelveticaBold);
        for (const page of src.getPages()) {
          const { width, height } = page.getSize();
          const size = Math.max(24, Math.min(64, width / 10));
          const textWidth = font.widthOfTextAtSize(watermarkText || 'WATERMARK', size);
          page.drawText(watermarkText || 'WATERMARK', {
            x: (width - textWidth * 0.7) / 2,
            y: height / 2 - size / 2,
            size,
            font,
            color: rgb(0.42, 0.28, 0.98),
            opacity: watermarkOpacity,
            rotate: degrees(42),
          });
        }
        const outBytes = await src.save();
        saveResult(
          new Blob([new Uint8Array(outBytes)], { type: 'application/pdf' }),
          `${file.name.replace(/\.pdf$/i, '')}-watermarked.pdf`
        );
      } else if (tool.engine === 'pdf-page-numbers') {
        const file = files[0];
        const src = await PDFDocument.load(await file.arrayBuffer(), { ignoreEncryption: true });
        const font = await src.embedFont(StandardFonts.Helvetica);
        const pages = src.getPages();
        pages.forEach((page, idx) => {
          const { width, height } = page.getSize();
          const label = `Page ${idx + 1} of ${pages.length}`;
          const tw = font.widthOfTextAtSize(label, 11);
          const x =
            pageNumPosition === 'bottom-center' ? (width - tw) / 2 : width - tw - 36;
          const y = pageNumPosition === 'top-right' ? height - 32 : 24;
          page.drawText(label, { x, y, size: 11, font, color: rgb(0.25, 0.28, 0.35) });
        });
        const outBytes = await src.save();
        saveResult(
          new Blob([new Uint8Array(outBytes)], { type: 'application/pdf' }),
          `${file.name.replace(/\.pdf$/i, '')}-numbered.pdf`
        );
      } else if (tool.engine === 'pdf-edit') {
        const file = files[0];
        const src = await PDFDocument.load(await file.arrayBuffer(), { ignoreEncryption: true });
        const pages = src.getPages();
        const target = pages[Math.max(0, Math.min(editPageNum - 1, pages.length - 1))];
        const { width, height } = target.getSize();
        const font = await src.embedFont(StandardFonts.HelveticaBold);

        if (annotationText.trim()) {
          const hex = annotationColor.replace('#', '');
          const r = parseInt(hex.slice(0, 2), 16) / 255;
          const g = parseInt(hex.slice(2, 4), 16) / 255;
          const b = parseInt(hex.slice(4, 6), 16) / 255;
          target.drawText(annotationText.trim(), {
            x: (annotationX / 100) * width,
            y: (annotationY / 100) * height,
            size: 16,
            font,
            color: rgb(r, g, b),
          });
        }

        if (hasSignature && sigCanvasRef.current) {
          const pngUrl = sigCanvasRef.current.toDataURL('image/png');
          const pngBytes = await fetch(pngUrl).then((r) => r.arrayBuffer());
          const sigImg = await src.embedPng(pngBytes);
          target.drawImage(sigImg, {
            x: width - 200,
            y: 42,
            width: 160,
            height: 60,
          });
        }

        const outBytes = await src.save();
        saveResult(
          new Blob([new Uint8Array(outBytes)], { type: 'application/pdf' }),
          `${file.name.replace(/\.pdf$/i, '')}-edited.pdf`
        );
      } else if (tool.engine === 'pdf-to-image') {
        const file = files[0];
        const fmt = tool.config?.targetFormat === 'png' ? 'png' : 'jpeg';
        const mime = fmt === 'png' ? 'image/png' : 'image/jpeg';
        const bytes = await file.arrayBuffer();
        const loadingTask = pdfjsLib.getDocument({ data: new Uint8Array(bytes) });
        const pdf = await loadingTask.promise;
        const outputPages: RenderedPage[] = [];
        const zip = new JSZip();

        for (let i = 1; i <= pdf.numPages; i++) {
          setStatusMessage(`Rendering page ${i} of ${pdf.numPages}...`);
          const page = await pdf.getPage(i);
          const viewport = page.getViewport({ scale: 1.8 });
          const canvas = document.createElement('canvas');
          canvas.width = viewport.width;
          canvas.height = viewport.height;
          const ctx = canvas.getContext('2d')!;
          await page.render({ canvas, canvasContext: ctx, viewport }).promise;
          const dataUrl = canvas.toDataURL(mime, 0.92);
          outputPages.push({ pageNum: i, dataUrl });
          const base64 = dataUrl.split(',')[1];
          zip.file(`page-${i}.${fmt === 'jpeg' ? 'jpg' : 'png'}`, base64, { base64: true });
        }

        setRenderedPages(outputPages);
        const zipBlob = await zip.generateAsync({ type: 'blob' });
        saveResult(zipBlob, `${file.name.replace(/\.pdf$/i, '')}-${fmt}-pages.zip`);
      } else if (tool.engine === 'pdf-to-text' || tool.engine === 'pdf-to-word') {
        const file = files[0];
        const bytes = await file.arrayBuffer();
        const loadingTask = pdfjsLib.getDocument({ data: new Uint8Array(bytes) });
        const pdf = await loadingTask.promise;
        const chunks: string[] = [];
        const htmlPages: string[] = [];
        for (let i = 1; i <= pdf.numPages; i++) {
          setStatusMessage(`Extracting page ${i} of ${pdf.numPages}...`);
          const page = await pdf.getPage(i);
          const content = await page.getTextContent();
          const line = content.items
            .map((item) => ('str' in item ? item.str : ''))
            .join(' ');
          chunks.push(`--- Page ${i} ---\n${line}`);
          const escaped = line
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;');
          htmlPages.push(
            `<section style="margin-bottom:24px;"><h3>Page ${i}</h3><p style="line-height:1.6;">${escaped}</p></section>`
          );
        }
        const fullText = chunks.join('\n\n');
        setExtractedText(fullText);
        if (tool.engine === 'pdf-to-word') {
          const wordHtml = `<!DOCTYPE html><html><head><meta charset="utf-8"><title>${file.name}</title></head><body style="font-family:Calibri,Arial,sans-serif;padding:24px;">${htmlPages.join('')}</body></html>`;
          const docBlob = new Blob([wordHtml], { type: 'application/msword' });
          saveResult(docBlob, `${file.name.replace(/\.pdf$/i, '')}.doc`);
        } else {
          const txtBlob = new Blob([fullText], { type: 'text/plain;charset=utf-8' });
          saveResult(txtBlob, `${file.name.replace(/\.pdf$/i, '')}.txt`);
        }
      } else if (tool.engine === 'image-to-pdf') {
        if (files.length === 0) throw new Error('Please upload at least one image.');
        const out = await PDFDocument.create();
        for (const f of files) {
          const dataUrl = await new Promise<string>((resolve, reject) => {
            const reader = new FileReader();
            reader.onload = () => resolve(String(reader.result));
            reader.onerror = reject;
            reader.readAsDataURL(f);
          });
          // Normalize any image (WEBP/PNG/JPG) via canvas to PNG or JPG
          const imgEl = await new Promise<HTMLImageElement>((resolve, reject) => {
            const img = new Image();
            img.onload = () => resolve(img);
            img.onerror = reject;
            img.src = dataUrl;
          });
          const canvas = document.createElement('canvas');
          canvas.width = imgEl.naturalWidth;
          canvas.height = imgEl.naturalHeight;
          const ctx = canvas.getContext('2d')!;
          ctx.fillStyle = '#FFFFFF';
          ctx.fillRect(0, 0, canvas.width, canvas.height);
          ctx.drawImage(imgEl, 0, 0);
          const jpgBytes = await fetch(canvas.toDataURL('image/jpeg', 0.92)).then((r) =>
            r.arrayBuffer()
          );
          const embedded = await out.embedJpg(jpgBytes);
          const page = out.addPage([embedded.width, embedded.height]);
          page.drawImage(embedded, {
            x: 0,
            y: 0,
            width: embedded.width,
            height: embedded.height,
          });
        }
        const outBytes = await out.save();
        saveResult(new Blob([new Uint8Array(outBytes)], { type: 'application/pdf' }), 'images-to-pdf.pdf');
      } else if (tool.engine === 'text-to-pdf') {
        if (!docBody.trim()) throw new Error('Please enter some text to convert into a PDF.');
        const out = await PDFDocument.create();
        const font = await out.embedFont(StandardFonts.Helvetica);
        const bold = await out.embedFont(StandardFonts.HelveticaBold);
        const pageWidth = 595.28;
        const pageHeight = 841.89;
        const margin = 52;
        const maxWidth = pageWidth - margin * 2;
        const lineHeight = fontSize * 1.48;

        let page = out.addPage([pageWidth, pageHeight]);
        let y = pageHeight - margin;

        if (docTitle.trim()) {
          page.drawText(docTitle.trim(), {
            x: margin,
            y,
            size: fontSize + 6,
            font: bold,
            color: rgb(0.11, 0.14, 0.19),
          });
          y -= (fontSize + 6) * 1.8;
        }

        const paragraphs = docBody.split('\n');
        for (const para of paragraphs) {
          if (!para.trim()) {
            y -= lineHeight * 0.7;
            if (y < margin) {
              page = out.addPage([pageWidth, pageHeight]);
              y = pageHeight - margin;
            }
            continue;
          }
          const words = para.split(/\s+/);
          let line = '';
          for (const word of words) {
            const candidate = line ? `${line} ${word}` : word;
            if (font.widthOfTextAtSize(candidate, fontSize) > maxWidth && line) {
              if (y < margin) {
                page = out.addPage([pageWidth, pageHeight]);
                y = pageHeight - margin;
              }
              page.drawText(line, { x: margin, y, size: fontSize, font, color: rgb(0.15, 0.18, 0.24) });
              y -= lineHeight;
              line = word;
            } else {
              line = candidate;
            }
          }
          if (line) {
            if (y < margin) {
              page = out.addPage([pageWidth, pageHeight]);
              y = pageHeight - margin;
            }
            page.drawText(line, { x: margin, y, size: fontSize, font, color: rgb(0.15, 0.18, 0.24) });
            y -= lineHeight;
          }
        }
        const outBytes = await out.save();
        saveResult(
          new Blob([new Uint8Array(outBytes)], { type: 'application/pdf' }),
          `${(docTitle || 'document').toLowerCase().replace(/[^a-z0-9]+/g, '-')}.pdf`
        );
      }
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Something went wrong while processing your PDF.');
    } finally {
      setProcessing(false);
      setStatusMessage('');
    }
  };

  // Special case: Text to PDF has no file drop required
  if (tool.engine === 'text-to-pdf') {
    return (
      <div className="space-y-5">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div className="sm:col-span-2">
            <label className="block text-sm font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
              Document Title
            </label>
            <input
              type="text"
              value={docTitle}
              onChange={(e) => setDocTitle(e.target.value)}
              className="w-full px-4 py-2.5 rounded-xl bg-slate-50 dark:bg-[#0F141D] border border-slate-200 dark:border-slate-700 text-sm focus:outline-none focus:border-[#6C47FF]"
            />
          </div>
          <div>
            <label className="block text-sm font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
              Font Size ({fontSize}pt)
            </label>
            <input
              type="range"
              min={9}
              max={18}
              value={fontSize}
              onChange={(e) => setFontSize(Number(e.target.value))}
              className="w-full accent-[#6C47FF] mt-2"
            />
          </div>
        </div>

        <div>
          <label className="block text-sm font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
            Document Content
          </label>
          <textarea
            rows={10}
            value={docBody}
            onChange={(e) => setDocBody(e.target.value)}
            placeholder="Paste or type your notes, report, or letter here..."
            className="w-full p-4 rounded-xl bg-slate-50 dark:bg-[#0F141D] border border-slate-200 dark:border-slate-700 text-sm leading-relaxed focus:outline-none focus:border-[#6C47FF]"
          />
        </div>

        {error && (
          <p className="text-sm text-red-600 dark:text-red-400 bg-red-50 dark:bg-red-950/30 px-4 py-2.5 rounded-xl">
            {error}
          </p>
        )}

        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            disabled={processing}
            onClick={runPdfAction}
            className="inline-flex items-center gap-2 px-6 py-3 bg-[#6C47FF] hover:bg-[#5B35F5] disabled:opacity-60 text-white text-sm font-semibold rounded-xl transition-colors"
          >
            {processing ? <Loader2 className="w-4 h-4 animate-spin" /> : <FileText className="w-4 h-4" />}
            <span>Generate PDF</span>
          </button>

          {resultBlob && (
            <button
              type="button"
              onClick={() => triggerDownload(resultBlob.url, resultBlob.name)}
              className="inline-flex items-center gap-2 px-6 py-3 bg-[#0D9488] hover:bg-[#0F766E] text-white text-sm font-semibold rounded-xl transition-colors"
            >
              <Download className="w-4 h-4" />
              <span>Download {resultBlob.name}</span>
            </button>
          )}
        </div>
      </div>
    );
  }

  const accept = tool.engine === 'image-to-pdf' ? 'image/*' : '.pdf,application/pdf';
  const multiple = tool.engine === 'pdf-merge' || tool.engine === 'image-to-pdf';

  return (
    <div className="space-y-6">
      {files.length === 0 ? (
        <FileDropZone
          category="pdf"
          accept={accept}
          multiple={multiple}
          label={tool.engine === 'image-to-pdf' ? 'Upload Images (JPG, PNG, WEBP)' : 'Upload PDF from PC or Mobile'}
          sublabel={multiple ? 'Select multiple files or drag and drop them here' : 'or drag and drop your PDF file here'}
          onFilesSelected={handleFilesSelected}
        />
      ) : (
        <div className="space-y-6">
          {/* Uploaded Files List */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <p className="text-sm font-semibold text-slate-700 dark:text-slate-300">
                {files.length} {files.length === 1 ? 'File' : 'Files'} Loaded
                {pageCount > 0 && ` · ${pageCount} ${pageCount === 1 ? 'page' : 'pages'}`}
              </p>
              <div className="flex items-center gap-2">
                {multiple && (
                  <label className="inline-flex items-center gap-1 text-xs font-semibold text-[#6C47FF] hover:underline cursor-pointer">
                    <Plus className="w-3.5 h-3.5" />
                    <span>Add more</span>
                    <input
                      type="file"
                      accept={accept}
                      multiple
                      className="hidden"
                      onChange={(e) => {
                        if (e.target.files) handleFilesSelected(Array.from(e.target.files));
                        e.target.value = '';
                      }}
                    />
                  </label>
                )}
                <button
                  type="button"
                  onClick={() => {
                    setFiles([]);
                    setPageCount(0);
                    setResultBlob(null);
                    setRenderedPages([]);
                    setExtractedText('');
                  }}
                  className="text-xs font-medium text-slate-500 hover:text-red-600"
                >
                  Clear all
                </button>
              </div>
            </div>

            <div className="divide-y divide-slate-200 dark:divide-slate-800 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden bg-slate-50/70 dark:bg-[#0F141D]">
              {files.map((f, idx) => (
                <div key={`${f.name}-${idx}`} className="flex items-center justify-between gap-3 px-4 py-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <FileText className="w-4 h-4 text-[#6C47FF] shrink-0" />
                    <span className="text-sm font-medium text-slate-800 dark:text-slate-200 truncate">
                      {f.name}
                    </span>
                    <span className="text-xs text-slate-400 tabular-nums shrink-0">
                      {formatBytes(f.size)}
                    </span>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    {multiple && files.length > 1 && (
                      <>
                        <button
                          type="button"
                          onClick={() => moveItem(idx, -1)}
                          disabled={idx === 0}
                          className="p-1.5 text-slate-500 hover:text-slate-900 dark:hover:text-white disabled:opacity-30"
                          aria-label="Move up"
                        >
                          <ArrowUp className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => moveItem(idx, 1)}
                          disabled={idx === files.length - 1}
                          className="p-1.5 text-slate-500 hover:text-slate-900 dark:hover:text-white disabled:opacity-30"
                          aria-label="Move down"
                        >
                          <ArrowDown className="w-3.5 h-3.5" />
                        </button>
                      </>
                    )}
                    <button
                      type="button"
                      onClick={() => setFiles((prev) => prev.filter((_, i) => i !== idx))}
                      className="p-1.5 text-slate-400 hover:text-red-600"
                      aria-label="Remove file"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* TOOL-SPECIFIC OPTIONS */}
          {tool.engine === 'pdf-split' && (
            <div className="space-y-4 p-5 rounded-xl bg-slate-50 dark:bg-[#0F141D] border border-slate-200 dark:border-slate-800">
              <div className="flex flex-wrap gap-3">
                <button
                  type="button"
                  onClick={() => setSplitAllZip(false)}
                  className={`px-4 py-2 text-sm font-semibold rounded-xl border ${
                    !splitAllZip
                      ? 'bg-[#6C47FF] text-white border-[#6C47FF]'
                      : 'bg-white dark:bg-[#161B22] text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700'
                  }`}
                >
                  Extract Page Range
                </button>
                <button
                  type="button"
                  onClick={() => setSplitAllZip(true)}
                  className={`px-4 py-2 text-sm font-semibold rounded-xl border ${
                    splitAllZip
                      ? 'bg-[#6C47FF] text-white border-[#6C47FF]'
                      : 'bg-white dark:bg-[#161B22] text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700'
                  }`}
                >
                  Split Every Page into ZIP
                </button>
              </div>
              {!splitAllZip && (
                <div>
                  <label className="block text-sm font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                    Pages to Extract (1 to {pageCount})
                  </label>
                  <input
                    type="text"
                    value={splitRange}
                    onChange={(e) => setSplitRange(e.target.value)}
                    placeholder="e.g., 1-3, 5"
                    className="w-full sm:w-72 px-4 py-2.5 rounded-xl bg-white dark:bg-[#161B22] border border-slate-200 dark:border-slate-700 text-sm"
                  />
                </div>
              )}
            </div>
          )}

          {tool.engine === 'pdf-compress' && (
            <div className="p-5 rounded-xl bg-slate-50 dark:bg-[#0F141D] border border-slate-200 dark:border-slate-800 space-y-3">
              <p className="text-sm font-semibold text-slate-700 dark:text-slate-300">
                Compression Mode
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <button
                  type="button"
                  onClick={() => setCompressQuality('standard')}
                  className={`p-3.5 text-left rounded-xl border transition-colors ${
                    compressQuality === 'standard'
                      ? 'border-[#6C47FF] bg-[#F3F0FF] dark:bg-[#6C47FF]/15'
                      : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-[#161B22]'
                  }`}
                >
                  <p className="text-sm font-bold text-slate-900 dark:text-white">Lossless Stream Optimization</p>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    Preserves selectable vector text and crisp quality.
                  </p>
                </button>
                <button
                  type="button"
                  onClick={() => setCompressQuality('strong')}
                  className={`p-3.5 text-left rounded-xl border transition-colors ${
                    compressQuality === 'strong'
                      ? 'border-[#6C47FF] bg-[#F3F0FF] dark:bg-[#6C47FF]/15'
                      : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-[#161B22]'
                  }`}
                >
                  <p className="text-sm font-bold text-slate-900 dark:text-white">Strong Image Compression</p>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    Best for heavy scanned PDFs and image-rich decks.
                  </p>
                </button>
              </div>
            </div>
          )}

          {tool.engine === 'pdf-rotate' && (
            <div className="p-5 rounded-xl bg-slate-50 dark:bg-[#0F141D] border border-slate-200 dark:border-slate-800 flex flex-wrap items-center gap-3">
              <span className="text-sm font-semibold text-slate-700 dark:text-slate-300">
                Rotation Angle:
              </span>
              {[90, 180, 270].map((deg) => (
                <button
                  key={deg}
                  type="button"
                  onClick={() => setRotateAngle(deg)}
                  className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-sm font-semibold border ${
                    rotateAngle === deg
                      ? 'bg-[#6C47FF] text-white border-[#6C47FF]'
                      : 'bg-white dark:bg-[#161B22] text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700'
                  }`}
                >
                  <RotateCw className="w-3.5 h-3.5" />
                  <span>{deg}°</span>
                </button>
              ))}
            </div>
          )}

          {tool.engine === 'pdf-delete' && pageCount > 0 && (
            <div className="p-5 rounded-xl bg-slate-50 dark:bg-[#0F141D] border border-slate-200 dark:border-slate-800 space-y-3">
              <p className="text-sm font-semibold text-slate-700 dark:text-slate-300">
                Click pages to mark for deletion ({pagesToDelete.length} selected)
              </p>
              <div className="flex flex-wrap gap-2">
                {Array.from({ length: pageCount }, (_, i) => i + 1).map((p) => {
                  const marked = pagesToDelete.includes(p);
                  return (
                    <button
                      key={p}
                      type="button"
                      onClick={() =>
                        setPagesToDelete((prev) =>
                          prev.includes(p) ? prev.filter((x) => x !== p) : [...prev, p]
                        )
                      }
                      className={`px-3.5 py-2 rounded-xl text-xs font-semibold border tabular-nums transition-colors ${
                        marked
                          ? 'bg-red-600 text-white border-red-600 line-through'
                          : 'bg-white dark:bg-[#161B22] text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:border-red-400'
                      }`}
                    >
                      Page {p}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {tool.engine === 'pdf-organize' && pageOrder.length > 0 && (
            <div className="p-5 rounded-xl bg-slate-50 dark:bg-[#0F141D] border border-slate-200 dark:border-slate-800 space-y-3">
              <p className="text-sm font-semibold text-slate-700 dark:text-slate-300">
                Arrange Page Order
              </p>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                {pageOrder.map((p, idx) => (
                  <div
                    key={`${p}-${idx}`}
                    className="flex items-center justify-between px-3 py-2 bg-white dark:bg-[#161B22] border border-slate-200 dark:border-slate-700 rounded-xl text-sm"
                  >
                    <span className="font-semibold tabular-nums">Page {p}</span>
                    <div className="flex items-center gap-0.5">
                      <button
                        type="button"
                        onClick={() => movePageOrder(idx, -1)}
                        disabled={idx === 0}
                        className="p-1 text-slate-500 hover:text-[#6C47FF] disabled:opacity-30"
                      >
                        <ArrowUp className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => movePageOrder(idx, 1)}
                        disabled={idx === pageOrder.length - 1}
                        className="p-1 text-slate-500 hover:text-[#6C47FF] disabled:opacity-30"
                      >
                        <ArrowDown className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {tool.engine === 'pdf-watermark' && (
            <div className="p-5 rounded-xl bg-slate-50 dark:bg-[#0F141D] border border-slate-200 dark:border-slate-800 grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-sm font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                  Watermark Text
                </label>
                <input
                  type="text"
                  value={watermarkText}
                  onChange={(e) => setWatermarkText(e.target.value)}
                  className="w-full px-4 py-2.5 rounded-xl bg-white dark:bg-[#161B22] border border-slate-200 dark:border-slate-700 text-sm"
                />
              </div>
              <div>
                <label className="block text-sm font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                  Opacity ({Math.round(watermarkOpacity * 100)}%)
                </label>
                <input
                  type="range"
                  min={0.1}
                  max={0.7}
                  step={0.05}
                  value={watermarkOpacity}
                  onChange={(e) => setWatermarkOpacity(Number(e.target.value))}
                  className="w-full accent-[#6C47FF] mt-2"
                />
              </div>
            </div>
          )}

          {tool.engine === 'pdf-page-numbers' && (
            <div className="p-5 rounded-xl bg-slate-50 dark:bg-[#0F141D] border border-slate-200 dark:border-slate-800 flex flex-wrap items-center gap-3">
              <span className="text-sm font-semibold text-slate-700 dark:text-slate-300">
                Position:
              </span>
              {(
                [
                  ['bottom-center', 'Bottom Center'],
                  ['bottom-right', 'Bottom Right'],
                  ['top-right', 'Top Right'],
                ] as const
              ).map(([val, lbl]) => (
                <button
                  key={val}
                  type="button"
                  onClick={() => setPageNumPosition(val)}
                  className={`px-4 py-2 rounded-xl text-sm font-semibold border ${
                    pageNumPosition === val
                      ? 'bg-[#6C47FF] text-white border-[#6C47FF]'
                      : 'bg-white dark:bg-[#161B22] text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700'
                  }`}
                >
                  {lbl}
                </button>
              ))}
            </div>
          )}

          {tool.engine === 'pdf-edit' && (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              <div className="space-y-4 p-5 rounded-xl bg-slate-50 dark:bg-[#0F141D] border border-slate-200 dark:border-slate-800">
                <div className="flex items-center justify-between">
                  <span className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                    <PenTool className="w-4 h-4 text-[#6C47FF]" />
                    <span>Text &amp; Signature Overlay</span>
                  </span>
                  {pageCount > 1 && (
                    <select
                      value={editPageNum}
                      onChange={(e) => {
                        const n = Number(e.target.value);
                        setEditPageNum(n);
                        if (files[0]) renderSinglePagePreview(files[0], n);
                      }}
                      className="text-xs px-2.5 py-1 rounded-lg bg-white dark:bg-[#161B22] border border-slate-200 dark:border-slate-700"
                    >
                      {Array.from({ length: pageCount }, (_, i) => i + 1).map((n) => (
                        <option key={n} value={n}>
                          Page {n}
                        </option>
                      ))}
                    </select>
                  )}
                </div>

                <div className="grid grid-cols-3 gap-3">
                  <div className="col-span-2">
                    <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1">
                      Text Stamp
                    </label>
                    <input
                      type="text"
                      value={annotationText}
                      onChange={(e) => setAnnotationText(e.target.value)}
                      className="w-full px-3 py-2 rounded-lg bg-white dark:bg-[#161B22] border border-slate-200 dark:border-slate-700 text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1">
                      Color
                    </label>
                    <input
                      type="color"
                      value={annotationColor}
                      onChange={(e) => setAnnotationColor(e.target.value)}
                      className="w-full h-9 rounded-lg cursor-pointer"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-slate-500">
                      Horizontal X ({annotationX}%)
                    </label>
                    <input
                      type="range"
                      min={5}
                      max={80}
                      value={annotationX}
                      onChange={(e) => setAnnotationX(Number(e.target.value))}
                      className="w-full accent-[#6C47FF]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-500">
                      Vertical Y ({annotationY}%)
                    </label>
                    <input
                      type="range"
                      min={8}
                      max={92}
                      value={annotationY}
                      onChange={(e) => setAnnotationY(Number(e.target.value))}
                      className="w-full accent-[#6C47FF]"
                    />
                  </div>
                </div>

                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="text-xs font-semibold text-slate-600 dark:text-slate-400">
                      Draw Signature (placed at bottom-right)
                    </label>
                    <button
                      type="button"
                      onClick={clearSignature}
                      className="text-xs text-slate-500 hover:text-red-500"
                    >
                      Clear
                    </button>
                  </div>
                  <canvas
                    ref={sigCanvasRef}
                    width={320}
                    height={110}
                    onPointerDown={startDraw}
                    onPointerMove={moveDraw}
                    onPointerUp={() => setIsDrawingSig(false)}
                    onPointerLeave={() => setIsDrawingSig(false)}
                    className="w-full h-[110px] bg-white rounded-xl border border-slate-300 cursor-crosshair touch-none"
                  />
                </div>
              </div>

              <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-100 dark:bg-[#0D1117] p-4 flex items-center justify-center min-h-[300px]">
                {editPreviewUrl ? (
                  <div className="relative inline-block max-w-full">
                    <img
                      src={editPreviewUrl}
                      alt="PDF page preview"
                      className="max-h-[380px] rounded-lg shadow-sm border border-slate-200"
                    />
                    {annotationText.trim() && (
                      <span
                        style={{
                          left: `${annotationX}%`,
                          bottom: `${annotationY}%`,
                          color: annotationColor,
                        }}
                        className="absolute font-bold text-sm pointer-events-none select-none"
                      >
                        {annotationText}
                      </span>
                    )}
                  </div>
                ) : (
                  <p className="text-xs text-slate-500">Loading page preview...</p>
                )}
              </div>
            </div>
          )}

          {error && (
            <div className="text-sm text-red-600 dark:text-red-400 bg-red-50 dark:bg-red-950/30 px-4 py-3 rounded-xl">
              {error}
            </div>
          )}

          {/* Action Bar */}
          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              disabled={processing}
              onClick={runPdfAction}
              className="inline-flex items-center gap-2 px-6 py-3 bg-[#6C47FF] hover:bg-[#5B35F5] disabled:opacity-60 text-white text-sm font-semibold rounded-xl transition-colors"
            >
              {processing ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>{statusMessage || 'Processing...'}</span>
                </>
              ) : (
                <span>{tool.name} Now</span>
              )}
            </button>

            {resultBlob && (
              <button
                type="button"
                onClick={() => triggerDownload(resultBlob.url, resultBlob.name)}
                className="inline-flex items-center gap-2 px-6 py-3 bg-[#0D9488] hover:bg-[#0F766E] text-white text-sm font-semibold rounded-xl transition-colors"
              >
                <Download className="w-4 h-4" />
                <span>Download {resultBlob.name}</span>
              </button>
            )}
          </div>

          {compressStats && (
            <div className="flex flex-wrap items-center gap-6 p-4 rounded-xl bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-900 text-sm">
              <div>
                <span className="text-slate-500 dark:text-slate-400">Original: </span>
                <span className="font-mono font-semibold tabular-nums">{formatBytes(compressStats.before)}</span>
              </div>
              <div>
                <span className="text-slate-500 dark:text-slate-400">Optimized: </span>
                <span className="font-mono font-semibold text-emerald-700 dark:text-emerald-400 tabular-nums">
                  {formatBytes(compressStats.after)}
                </span>
              </div>
              <div className="font-semibold text-emerald-700 dark:text-emerald-400 tabular-nums">
                {compressStats.after < compressStats.before
                  ? `Saved ${Math.round(((compressStats.before - compressStats.after) / compressStats.before) * 100)}%`
                  : 'Already tightly compressed'}
              </div>
            </div>
          )}

          {/* Rendered Page Gallery for PDF to JPG/PNG */}
          {renderedPages.length > 0 && (
            <div className="space-y-3">
              <p className="text-sm font-semibold text-slate-700 dark:text-slate-300">
                Converted Pages ({renderedPages.length})
              </p>
              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-4">
                {renderedPages.map((pg) => {
                  const ext = tool.config?.targetFormat === 'png' ? 'png' : 'jpg';
                  return (
                    <div
                      key={pg.pageNum}
                      className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F141D] p-2.5 space-y-2"
                    >
                      <img
                        src={pg.dataUrl}
                        alt={`Page ${pg.pageNum}`}
                        className="w-full h-40 object-contain rounded-lg bg-slate-50 dark:bg-slate-900"
                      />
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-medium text-slate-600 dark:text-slate-400">
                          Page {pg.pageNum}
                        </span>
                        <button
                          type="button"
                          onClick={() => triggerDownload(pg.dataUrl, `page-${pg.pageNum}.${ext}`)}
                          className="font-semibold text-[#6C47FF] hover:underline"
                        >
                          Download
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* Extracted Text Output */}
          {extractedText && (
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-sm font-semibold text-slate-700 dark:text-slate-300">
                  Extracted Text
                </span>
                <button
                  type="button"
                  onClick={() => {
                    navigator.clipboard.writeText(extractedText);
                    setCopiedText(true);
                    setTimeout(() => setCopiedText(false), 1800);
                  }}
                  className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#6C47FF] hover:underline"
                >
                  {copiedText ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                  <span>{copiedText ? 'Copied' : 'Copy Text'}</span>
                </button>
              </div>
              <textarea
                readOnly
                rows={10}
                value={extractedText}
                className="w-full p-4 rounded-xl bg-slate-50 dark:bg-[#0F141D] border border-slate-200 dark:border-slate-800 text-sm font-mono leading-relaxed"
              />
            </div>
          )}
        </div>
      )}
    </div>
  );
}
