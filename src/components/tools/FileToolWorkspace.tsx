import React, { useEffect, useMemo, useState } from 'react';
import JSZip from 'jszip';
import QRCode from 'qrcode';
import {
  Check,
  Copy,
  Download,
  FileArchive,
  RefreshCw,
  Trash2,
} from 'lucide-react';
import { ToolItem } from '../../types';
import { formatBytes, triggerDownload } from '../../utils/myFiles';
import { FileDropZone } from './FileDropZone';

interface FileToolWorkspaceProps {
  tool: ToolItem;
  onFileProduced: (blob: Blob, fileName: string) => void;
}

function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let inQuotes = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (inQuotes) {
      if (ch === '"' && text[i + 1] === '"') {
        cell += '"';
        i++;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        cell += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      row.push(cell);
      cell = '';
    } else if (ch === '\n') {
      row.push(cell);
      rows.push(row);
      row = [];
      cell = '';
    } else if (ch !== '\r') {
      cell += ch;
    }
  }
  if (cell.length > 0 || row.length > 0) {
    row.push(cell);
    rows.push(row);
  }
  return rows.filter((r) => r.some((c) => c.trim() !== ''));
}

function xmlNodeToObj(node: Element): unknown {
  const children = Array.from(node.children);
  const attrs: Record<string, string> = {};
  Array.from(node.attributes).forEach((a) => {
    attrs[`@${a.name}`] = a.value;
  });
  if (children.length === 0) {
    const val = node.textContent?.trim() ?? '';
    return Object.keys(attrs).length > 0 ? { ...attrs, '#text': val } : val;
  }
  const obj: Record<string, unknown> = { ...attrs };
  for (const child of children) {
    const key = child.nodeName;
    const childVal = xmlNodeToObj(child);
    if (key in obj) {
      if (!Array.isArray(obj[key])) obj[key] = [obj[key]];
      (obj[key] as unknown[]).push(childVal);
    } else {
      obj[key] = childVal;
    }
  }
  return obj;
}

function objToXml(obj: unknown, rootName = 'root', indent = ''): string {
  if (obj === null || obj === undefined) return `${indent}<${rootName}/>`;
  if (typeof obj !== 'object') {
    const esc = String(obj)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;');
    return `${indent}<${rootName}>${esc}</${rootName}>`;
  }
  if (Array.isArray(obj)) {
    return obj.map((item) => objToXml(item, 'item', indent)).join('\n');
  }
  const entries = Object.entries(obj as Record<string, unknown>);
  if (entries.length === 0) return `${indent}<${rootName}/>`;
  const inner = entries
    .map(([k, v]) => objToXml(v, k.replace(/[^a-zA-Z0-9_-]/g, '_'), `${indent}  `))
    .join('\n');
  return `${indent}<${rootName}>\n${inner}\n${indent}</${rootName}>`;
}

function markdownToSimpleHtml(md: string): string {
  const esc = (s: string) =>
    s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  return md
    .split('\n')
    .map((line) => {
      if (line.startsWith('### ')) return `<h3>${esc(line.slice(4))}</h3>`;
      if (line.startsWith('## ')) return `<h2>${esc(line.slice(3))}</h2>`;
      if (line.startsWith('# ')) return `<h1>${esc(line.slice(2))}</h1>`;
      if (line.startsWith('- ') || line.startsWith('* ')) return `<li>${esc(line.slice(2))}</li>`;
      if (!line.trim()) return '';
      const formatted = esc(line)
        .replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
        .replace(/\*(.+?)\*/g, '<em>$1</em>')
        .replace(/`(.+?)`/g, '<code>$1</code>');
      return `<p>${formatted}</p>`;
    })
    .filter(Boolean)
    .join('\n');
}

export function FileToolWorkspace({ tool, onFileProduced }: FileToolWorkspaceProps) {
  const [inputA, setInputA] = useState('');
  const [inputB, setInputB] = useState('');
  const [output, setOutput] = useState('');
  const [error, setError] = useState('');
  const [copied, setCopied] = useState(false);

  // Split CSV
  const [csvFile, setCsvFile] = useState<File | null>(null);
  const [rowsPerChunk, setRowsPerChunk] = useState(100);
  const [splitZipUrl, setSplitZipUrl] = useState('');

  // QR Code
  const [qrText, setQrText] = useState('https://toolbase.app');
  const [qrFg, setQrFg] = useState('#0F172A');
  const [qrBg, setQrBg] = useState('#FFFFFF');
  const [qrPngUrl, setQrPngUrl] = useState('');
  const [qrSvg, setQrSvg] = useState('');

  // ZIP Create & Extract
  const [zipFiles, setZipFiles] = useState<File[]>([]);
  const [extractedEntries, setExtractedEntries] = useState<
    { name: string; size: number; blob: Blob; url: string }[]
  >([]);

  // Base64 mode
  const [b64Mode, setB64Mode] = useState<'encode' | 'decode'>('encode');

  // Password Generator
  const [pwLength, setPwLength] = useState(18);
  const [pwUpper, setPwUpper] = useState(true);
  const [pwNumbers, setPwNumbers] = useState(true);
  const [pwSymbols, setPwSymbols] = useState(true);
  const [generatedPw, setGeneratedPw] = useState('');

  useEffect(() => {
    setError('');
    setOutput('');
    setCsvFile(null);
    setSplitZipUrl('');
    setZipFiles([]);
    setExtractedEntries([]);

    // Helpful domain-realistic sample defaults so users can test immediately
    if (tool.engine === 'file-csv-json' || tool.engine === 'file-csv-excel') {
      setInputA('name,role,department,city\nAarav Mehta,Designer,Product,Mumbai\nMaya Lin,Engineer,Platform,Singapore\nLiam Brooks,Analyst,Growth,London');
    } else if (tool.engine === 'file-json-csv' || tool.engine === 'file-json-xml' || tool.engine === 'file-json-format') {
      setInputA('[\n  {"name": "Aarav Mehta", "role": "Designer", "city": "Mumbai"},\n  {"name": "Maya Lin", "role": "Engineer", "city": "Singapore"}\n]');
    } else if (tool.engine === 'file-xml-json') {
      setInputA('<team>\n  <member id="1"><name>Aarav Mehta</name><role>Designer</role></member>\n  <member id="2"><name>Maya Lin</name><role>Engineer</role></member>\n</team>');
    } else if (tool.engine === 'file-markdown-html') {
      setInputA('# Project Summary\n\nTool Base makes **file conversions** and *daily tasks* effortless.\n\n## Highlights\n- Fast browser processing\n- Zero ads or popups\n- Automatic `1-hour` privacy purge');
    } else if (tool.engine === 'file-diff-checker') {
      setInputA('Line 1: Welcome to Tool Base\nLine 2: Free online PDF tools\nLine 3: Files are kept for 24 hours');
      setInputB('Line 1: Welcome to Tool Base\nLine 2: Free online PDF, Image & AI tools\nLine 3: Files are deleted after 1 hour');
    } else {
      setInputA('');
      setInputB('');
    }
  }, [tool.id, tool.engine]);

  // Live QR code generation
  useEffect(() => {
    if (tool.engine !== 'file-qr-code') return;
    const text = qrText.trim() || 'https://toolbase.app';
    QRCode.toDataURL(text, {
      width: 360,
      margin: 2,
      color: { dark: qrFg, light: qrBg },
    })
      .then(setQrPngUrl)
      .catch(() => {});
    QRCode.toString(text, {
      type: 'svg',
      margin: 2,
      color: { dark: qrFg, light: qrBg },
    })
      .then(setQrSvg)
      .catch(() => {});
  }, [tool.engine, qrText, qrFg, qrBg]);

  const generatePassword = () => {
    let chars = 'abcdefghijklmnopqrstuvwxyz';
    if (pwUpper) chars += 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
    if (pwNumbers) chars += '0123456789';
    if (pwSymbols) chars += '!@#$%^&*()-_=+[]{}';
    const arr = new Uint32Array(pwLength);
    crypto.getRandomValues(arr);
    const pw = Array.from(arr, (n) => chars[n % chars.length]).join('');
    setGeneratedPw(pw);
  };

  useEffect(() => {
    if (tool.engine === 'file-password-gen') generatePassword();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tool.engine, pwLength, pwUpper, pwNumbers, pwSymbols]);

  const copyToClipboard = (text: string) => {
    navigator.clipboard.writeText(text);
    setCopied(true);
    setTimeout(() => setCopied(false), 1600);
  };

  const downloadText = (text: string, filename: string, mime = 'text/plain;charset=utf-8') => {
    const blob = new Blob([text], { type: mime });
    const url = URL.createObjectURL(blob);
    onFileProduced(blob, filename);
    triggerDownload(url, filename);
  };

  const handleLoadTextFile = (files: File[]) => {
    const f = files[0];
    if (!f) return;
    const reader = new FileReader();
    reader.onload = () => setInputA(String(reader.result || ''));
    reader.readAsText(f);
  };

  // Word counter stats
  const wordStats = useMemo(() => {
    const trimmed = inputA.trim();
    const words = trimmed ? trimmed.split(/\s+/).length : 0;
    const chars = inputA.length;
    const charsNoSpaces = inputA.replace(/\s/g, '').length;
    const sentences = trimmed ? trimmed.split(/[.!?]+/).filter((s) => s.trim()).length : 0;
    const paragraphs = trimmed ? trimmed.split(/\n\s*\n/).filter((p) => p.trim()).length : 0;
    const readMins = Math.max(1, Math.ceil(words / 200));
    return { words, chars, charsNoSpaces, sentences, paragraphs, readMins };
  }, [inputA]);

  // Diff lines
  const diffLines = useMemo(() => {
    if (tool.engine !== 'file-diff-checker') return [];
    const a = inputA.split('\n');
    const b = inputB.split('\n');
    const maxLen = Math.max(a.length, b.length);
    const rows: { line: number; left: string; right: string; changed: boolean }[] = [];
    for (let i = 0; i < maxLen; i++) {
      const left = a[i] ?? '';
      const right = b[i] ?? '';
      rows.push({ line: i + 1, left, right, changed: left !== right });
    }
    return rows;
  }, [tool.engine, inputA, inputB]);

  // ---- SPLIT CSV ----
  if (tool.engine === 'file-split-csv') {
    const handleSplitCsv = async () => {
      if (!csvFile) return;
      setError('');
      try {
        const text = await csvFile.text();
        const rows = parseCsv(text);
        if (rows.length < 2) throw new Error('CSV must include a header row and at least 1 data row.');
        const header = rows[0];
        const dataRows = rows.slice(1);
        const zip = new JSZip();
        const chunk = Math.max(1, rowsPerChunk);
        let part = 1;
        for (let i = 0; i < dataRows.length; i += chunk) {
          const slice = [header, ...dataRows.slice(i, i + chunk)];
          const csvContent = slice
            .map((r) => r.map((c) => (c.includes(',') || c.includes('"') ? `"${c.replace(/"/g, '""')}"` : c)).join(','))
            .join('\n');
          zip.file(`part-${part}.csv`, csvContent);
          part++;
        }
        const blob = await zip.generateAsync({ type: 'blob' });
        const url = URL.createObjectURL(blob);
        setSplitZipUrl(url);
        const name = `${csvFile.name.replace(/\.csv$/i, '')}-split.zip`;
        onFileProduced(blob, name);
        triggerDownload(url, name);
      } catch (e: unknown) {
        setError(e instanceof Error ? e.message : 'Failed to split CSV.');
      }
    };

    return (
      <div className="space-y-6">
        {!csvFile ? (
          <FileDropZone
            category="file"
            accept=".csv,text/csv"
            label="Upload CSV File"
            sublabel="Split large spreadsheets into smaller CSV parts bundled as a ZIP"
            onFilesSelected={(f) => setCsvFile(f[0])}
          />
        ) : (
          <div className="p-6 rounded-2xl bg-slate-50 dark:bg-[#0F141D] border border-slate-200 dark:border-slate-800 space-y-4">
            <div className="flex items-center justify-between">
              <span className="text-sm font-semibold text-slate-900 dark:text-white">
                {csvFile.name} ({formatBytes(csvFile.size)})
              </span>
              <button
                type="button"
                onClick={() => {
                  setCsvFile(null);
                  setSplitZipUrl('');
                }}
                className="text-xs text-slate-500 hover:text-red-500"
              >
                Change file
              </button>
            </div>
            <div>
              <label className="block text-sm font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                Rows per Split File
              </label>
              <input
                type="number"
                min={1}
                max={100000}
                value={rowsPerChunk}
                onChange={(e) => setRowsPerChunk(Number(e.target.value))}
                className="w-44 px-4 py-2.5 rounded-xl bg-white dark:bg-[#161B22] border border-slate-200 dark:border-slate-700 text-sm font-mono"
              />
            </div>
            {error && <p className="text-sm text-red-600">{error}</p>}
            <button
              type="button"
              onClick={handleSplitCsv}
              className="inline-flex items-center gap-2 px-6 py-3 bg-[#0D9488] hover:bg-[#0F766E] text-white text-sm font-semibold rounded-xl"
            >
              <Download className="w-4 h-4" />
              <span>Split CSV &amp; Download ZIP</span>
            </button>
            {splitZipUrl && (
              <p className="text-xs text-emerald-600 dark:text-emerald-400">
                ZIP archive generated and saved to My Files.
              </p>
            )}
          </div>
        )}
      </div>
    );
  }

  // ---- QR CODE GENERATOR ----
  if (tool.engine === 'file-qr-code') {
    return (
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="space-y-4">
          <div>
            <label className="block text-sm font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
              URL, Text, Email, or Wi-Fi String
            </label>
            <textarea
              rows={4}
              value={qrText}
              onChange={(e) => setQrText(e.target.value)}
              placeholder="https://example.com"
              className="w-full p-4 rounded-xl bg-slate-50 dark:bg-[#0F141D] border border-slate-200 dark:border-slate-700 text-sm focus:outline-none focus:border-[#0D9488]"
            />
          </div>
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1">
                Foreground Color
              </label>
              <input
                type="color"
                value={qrFg}
                onChange={(e) => setQrFg(e.target.value)}
                className="w-full h-10 rounded-lg cursor-pointer"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1">
                Background Color
              </label>
              <input
                type="color"
                value={qrBg}
                onChange={(e) => setQrBg(e.target.value)}
                className="w-full h-10 rounded-lg cursor-pointer"
              />
            </div>
          </div>
          <div className="flex flex-wrap gap-3 pt-2">
            <button
              type="button"
              onClick={async () => {
                if (!qrPngUrl) return;
                const blob = await fetch(qrPngUrl).then((r) => r.blob());
                onFileProduced(blob, 'toolbase-qrcode.png');
                triggerDownload(qrPngUrl, 'toolbase-qrcode.png');
              }}
              className="inline-flex items-center gap-2 px-5 py-2.5 bg-[#0D9488] hover:bg-[#0F766E] text-white text-sm font-semibold rounded-xl"
            >
              <Download className="w-4 h-4" />
              <span>Download PNG</span>
            </button>
            <button
              type="button"
              onClick={() => downloadText(qrSvg, 'toolbase-qrcode.svg', 'image/svg+xml')}
              className="inline-flex items-center gap-2 px-5 py-2.5 bg-slate-900 dark:bg-white text-white dark:text-slate-900 text-sm font-semibold rounded-xl"
            >
              <Download className="w-4 h-4" />
              <span>Download SVG</span>
            </button>
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0F141D] p-5 sm:p-8 flex items-center justify-center">
          {qrPngUrl && (
            <img
              src={qrPngUrl}
              alt="Generated QR code"
              className="w-48 h-48 sm:w-60 sm:h-60 rounded-xl shadow-sm border border-slate-200 dark:border-slate-700"
            />
          )}
        </div>
      </div>
    );
  }

  // ---- CREATE ZIP ----
  if (tool.engine === 'file-zip-create') {
    const handleCreateZip = async () => {
      if (zipFiles.length === 0) return;
      const zip = new JSZip();
      for (const f of zipFiles) {
        zip.file(f.name, await f.arrayBuffer());
      }
      const blob = await zip.generateAsync({ type: 'blob' });
      const url = URL.createObjectURL(blob);
      onFileProduced(blob, 'toolbase-archive.zip');
      triggerDownload(url, 'toolbase-archive.zip');
    };

    return (
      <div className="space-y-5">
        <FileDropZone
          category="file"
          multiple
          label="Select Files to Compress into ZIP"
          sublabel="Add any mix of documents, images, or folders"
          onFilesSelected={(incoming) => setZipFiles((prev) => [...prev, ...incoming])}
        />
        {zipFiles.length > 0 && (
          <div className="space-y-4">
            <div className="divide-y divide-slate-200 dark:divide-slate-800 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
              {zipFiles.map((f, idx) => (
                <div key={`${f.name}-${idx}`} className="flex items-center justify-between px-4 py-3 text-sm">
                  <div className="flex items-center gap-2 min-w-0">
                    <FileArchive className="w-4 h-4 text-[#0D9488] shrink-0" />
                    <span className="truncate font-medium">{f.name}</span>
                    <span className="text-xs text-slate-400 tabular-nums">{formatBytes(f.size)}</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setZipFiles((p) => p.filter((_, i) => i !== idx))}
                    className="text-slate-400 hover:text-red-500"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              ))}
            </div>
            <button
              type="button"
              onClick={handleCreateZip}
              className="inline-flex items-center gap-2 px-6 py-3 bg-[#0D9488] hover:bg-[#0F766E] text-white text-sm font-semibold rounded-xl"
            >
              <Download className="w-4 h-4" />
              <span>Create &amp; Download ZIP ({zipFiles.length} files)</span>
            </button>
          </div>
        )}
      </div>
    );
  }

  // ---- EXTRACT ZIP ----
  if (tool.engine === 'file-zip-extract') {
    const handleUnzip = async (files: File[]) => {
      const f = files[0];
      if (!f) return;
      setError('');
      try {
        const zip = await JSZip.loadAsync(await f.arrayBuffer());
        const list: { name: string; size: number; blob: Blob; url: string }[] = [];
        for (const [name, entry] of Object.entries(zip.files)) {
          if (entry.dir) continue;
          const blob = await entry.async('blob');
          list.push({ name, size: blob.size, blob, url: URL.createObjectURL(blob) });
        }
        setExtractedEntries(list);
      } catch {
        setError('Could not read this ZIP archive. Ensure it is a valid .zip file.');
      }
    };

    return (
      <div className="space-y-5">
        <FileDropZone
          category="file"
          accept=".zip,application/zip"
          label="Upload ZIP Archive to Extract"
          sublabel="Inspect contents and download any file individually"
          onFilesSelected={handleUnzip}
        />
        {error && <p className="text-sm text-red-600">{error}</p>}
        {extractedEntries.length > 0 && (
          <div className="divide-y divide-slate-200 dark:divide-slate-800 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
            {extractedEntries.map((entry) => (
              <div key={entry.name} className="flex items-center justify-between px-4 py-3 text-sm">
                <div className="min-w-0">
                  <p className="font-medium truncate">{entry.name}</p>
                  <p className="text-xs text-slate-400 tabular-nums">{formatBytes(entry.size)}</p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    onFileProduced(entry.blob, entry.name.split('/').pop() || entry.name);
                    triggerDownload(entry.url, entry.name.split('/').pop() || entry.name);
                  }}
                  className="text-xs font-semibold text-[#0D9488] hover:underline shrink-0"
                >
                  Download
                </button>
              </div>
            ))}
          </div>
        )}
      </div>
    );
  }

  // ---- WORD COUNTER ----
  if (tool.engine === 'file-word-counter') {
    return (
      <div className="space-y-5">
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
          {[
            ['Words', wordStats.words],
            ['Characters', wordStats.chars],
            ['No Spaces', wordStats.charsNoSpaces],
            ['Sentences', wordStats.sentences],
            ['Paragraphs', wordStats.paragraphs],
            ['Read Time', `${wordStats.readMins} min`],
          ].map(([label, val]) => (
            <div
              key={String(label)}
              className="p-4 rounded-xl bg-slate-50 dark:bg-[#0F141D] border border-slate-200 dark:border-slate-800 text-center"
            >
              <p className="font-display text-2xl font-extrabold text-[#0D9488] dark:text-[#2DD4BF] tabular-nums">
                {val}
              </p>
              <p className="text-xs text-slate-500 mt-1">{label}</p>
            </div>
          ))}
        </div>
        <textarea
          rows={10}
          value={inputA}
          onChange={(e) => setInputA(e.target.value)}
          placeholder="Start typing or paste your document here to analyze word count and readability..."
          className="w-full p-4 rounded-xl bg-slate-50 dark:bg-[#0F141D] border border-slate-200 dark:border-slate-700 text-sm leading-relaxed focus:outline-none focus:border-[#0D9488]"
        />
      </div>
    );
  }

  // ---- CASE CONVERTER ----
  if (tool.engine === 'file-case-converter') {
    const applyCase = (mode: string) => {
      let res = inputA;
      if (mode === 'upper') res = inputA.toUpperCase();
      else if (mode === 'lower') res = inputA.toLowerCase();
      else if (mode === 'title') {
        res = inputA.replace(/\w\S*/g, (w) => w[0].toUpperCase() + w.slice(1).toLowerCase());
      } else if (mode === 'sentence') {
        res = inputA.toLowerCase().replace(/(^\s*\w|[.!?]\s*\w)/g, (c) => c.toUpperCase());
      } else if (mode === 'camel') {
        res = inputA
          .toLowerCase()
          .replace(/[^a-zA-Z0-9]+(.)/g, (_, chr) => chr.toUpperCase());
      } else if (mode === 'snake') {
        res = inputA
          .trim()
          .toLowerCase()
          .replace(/[^a-zA-Z0-9]+/g, '_');
      }
      setInputA(res);
    };

    return (
      <div className="space-y-4">
        <div className="flex flex-wrap gap-2">
          {[
            ['upper', 'UPPERCASE'],
            ['lower', 'lowercase'],
            ['title', 'Title Case'],
            ['sentence', 'Sentence case'],
            ['camel', 'camelCase'],
            ['snake', 'snake_case'],
          ].map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => applyCase(id)}
              className="px-4 py-2 text-xs font-semibold rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-[#0D9488] hover:text-white transition-colors"
            >
              {label}
            </button>
          ))}
        </div>
        <textarea
          rows={9}
          value={inputA}
          onChange={(e) => setInputA(e.target.value)}
          placeholder="Paste text to convert its casing..."
          className="w-full p-4 rounded-xl bg-slate-50 dark:bg-[#0F141D] border border-slate-200 dark:border-slate-700 text-sm focus:outline-none focus:border-[#0D9488]"
        />
        <button
          type="button"
          onClick={() => copyToClipboard(inputA)}
          className="inline-flex items-center gap-2 px-5 py-2.5 bg-[#0D9488] text-white text-sm font-semibold rounded-xl"
        >
          {copied ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
          <span>{copied ? 'Copied' : 'Copy Text'}</span>
        </button>
      </div>
    );
  }

  // ---- PASSWORD GENERATOR ----
  if (tool.engine === 'file-password-gen') {
    return (
      <div className="max-w-xl mx-auto space-y-5">
        <div className="flex items-center gap-2 p-4 rounded-2xl bg-slate-50 dark:bg-[#0F141D] border border-slate-200 dark:border-slate-700">
          <input
            type="text"
            readOnly
            value={generatedPw}
            className="w-full bg-transparent font-mono text-lg font-semibold text-slate-900 dark:text-white focus:outline-none"
          />
          <button
            type="button"
            onClick={() => copyToClipboard(generatedPw)}
            className="p-2.5 rounded-xl bg-[#0D9488] text-white hover:bg-[#0F766E] shrink-0"
            aria-label="Copy password"
          >
            {copied ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
          </button>
          <button
            type="button"
            onClick={generatePassword}
            className="p-2.5 rounded-xl bg-slate-200 dark:bg-slate-800 hover:bg-slate-300 dark:hover:bg-slate-700 shrink-0"
            aria-label="Regenerate password"
          >
            <RefreshCw className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 rounded-2xl bg-slate-50 dark:bg-[#0F141D] border border-slate-200 dark:border-slate-800 space-y-4">
          <div>
            <label className="block text-sm font-semibold text-slate-700 dark:text-slate-300 mb-1">
              Password Length ({pwLength} characters)
            </label>
            <input
              type="range"
              min={8}
              max={64}
              value={pwLength}
              onChange={(e) => setPwLength(Number(e.target.value))}
              className="w-full accent-[#0D9488]"
            />
          </div>
          <div className="flex flex-wrap gap-5 text-sm">
            <label className="flex items-center gap-2 cursor-pointer">
              <input type="checkbox" checked={pwUpper} onChange={(e) => setPwUpper(e.target.checked)} className="accent-[#0D9488]" />
              <span>Uppercase (A-Z)</span>
            </label>
            <label className="flex items-center gap-2 cursor-pointer">
              <input type="checkbox" checked={pwNumbers} onChange={(e) => setPwNumbers(e.target.checked)} className="accent-[#0D9488]" />
              <span>Numbers (0-9)</span>
            </label>
            <label className="flex items-center gap-2 cursor-pointer">
              <input type="checkbox" checked={pwSymbols} onChange={(e) => setPwSymbols(e.target.checked)} className="accent-[#0D9488]" />
              <span>Symbols (!@#$)</span>
            </label>
          </div>
        </div>
      </div>
    );
  }

  // ---- DIFF CHECKER ----
  if (tool.engine === 'file-diff-checker') {
    return (
      <div className="space-y-5">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-semibold text-slate-500 mb-1.5">Original Text</label>
            <textarea
              rows={7}
              value={inputA}
              onChange={(e) => setInputA(e.target.value)}
              className="w-full p-3.5 rounded-xl bg-slate-50 dark:bg-[#0F141D] border border-slate-200 dark:border-slate-700 text-sm font-mono"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-500 mb-1.5">Modified Text</label>
            <textarea
              rows={7}
              value={inputB}
              onChange={(e) => setInputB(e.target.value)}
              className="w-full p-3.5 rounded-xl bg-slate-50 dark:bg-[#0F141D] border border-slate-200 dark:border-slate-700 text-sm font-mono"
            />
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 overflow-x-auto font-mono text-xs">
          {diffLines.map((row) => (
            <div
              key={row.line}
              className={`grid grid-cols-1 sm:grid-cols-2 border-b border-slate-100 dark:border-slate-800/80 ${
                row.changed ? 'bg-amber-50/70 dark:bg-amber-950/20' : ''
              }`}
            >
              <div className={`px-3 py-2 border-b sm:border-b-0 sm:border-r border-slate-200 dark:border-slate-800 break-words ${row.changed ? 'text-red-700 dark:text-red-400' : 'text-slate-600 dark:text-slate-400'}`}>
                <span className="inline-block w-6 text-slate-400 select-none">{row.line}</span>
                {row.left}
              </div>
              <div className={`px-3 py-2 break-words ${row.changed ? 'text-emerald-700 dark:text-emerald-400' : 'text-slate-600 dark:text-slate-400'}`}>
                <span className="inline-block w-6 text-slate-400 select-none">{row.line}</span>
                {row.right}
              </div>
            </div>
          ))}
        </div>
      </div>
    );
  }

  // ---- STRUCTURED DATA CONVERTERS (CSV/JSON/XML/Markdown/Base64) ----
  const runConversion = () => {
    setError('');
    try {
      if (tool.engine === 'file-csv-json') {
        const rows = parseCsv(inputA);
        if (rows.length < 2) throw new Error('Provide a CSV with at least a header row and one data row.');
        const headers = rows[0];
        const json = rows.slice(1).map((r) => {
          const obj: Record<string, string> = {};
          headers.forEach((h, i) => {
            obj[h.trim() || `col_${i + 1}`] = r[i] ?? '';
          });
          return obj;
        });
        setOutput(JSON.stringify(json, null, 2));
      } else if (tool.engine === 'file-json-csv') {
        const parsed = JSON.parse(inputA);
        const arr = Array.isArray(parsed) ? parsed : [parsed];
        const keys = Array.from(new Set(arr.flatMap((item) => Object.keys(item || {}))));
        const lines = [
          keys.join(','),
          ...arr.map((item) =>
            keys
              .map((k) => {
                const v = item?.[k] === undefined || item?.[k] === null ? '' : String(item[k]);
                return v.includes(',') || v.includes('"') || v.includes('\n')
                  ? `"${v.replace(/"/g, '""')}"`
                  : v;
              })
              .join(',')
          ),
        ];
        setOutput(lines.join('\n'));
      } else if (tool.engine === 'file-csv-excel') {
        const rows = parseCsv(inputA);
        const tableRows = rows
          .map(
            (r, idx) =>
              `<tr>${r
                .map((c) => {
                  const tag = idx === 0 ? 'th' : 'td';
                  return `<${tag}>${c.replace(/&/g, '&amp;').replace(/</g, '&lt;')}</${tag}>`;
                })
                .join('')}</tr>`
          )
          .join('');
        const xlsHtml = `<html><head><meta charset="utf-8"></head><body><table>${tableRows}</table></body></html>`;
        setOutput(xlsHtml);
        downloadText(xlsHtml, 'converted-toolbase.xls', 'application/vnd.ms-excel');
      } else if (tool.engine === 'file-xml-json') {
        const doc = new DOMParser().parseFromString(inputA, 'application/xml');
        if (doc.querySelector('parsererror')) throw new Error('Invalid XML syntax.');
        const root = doc.documentElement;
        setOutput(JSON.stringify({ [root.nodeName]: xmlNodeToObj(root) }, null, 2));
      } else if (tool.engine === 'file-json-xml') {
        const parsed = JSON.parse(inputA);
        setOutput(`<?xml version="1.0" encoding="UTF-8"?>\n${objToXml(parsed, 'root')}`);
      } else if (tool.engine === 'file-json-format') {
        const parsed = JSON.parse(inputA);
        setOutput(JSON.stringify(parsed, null, 2));
      } else if (tool.engine === 'file-markdown-html') {
        setOutput(markdownToSimpleHtml(inputA));
      } else if (tool.engine === 'file-base64') {
        if (b64Mode === 'encode') {
          const bytes = new TextEncoder().encode(inputA);
          let bin = '';
          bytes.forEach((b) => (bin += String.fromCharCode(b)));
          setOutput(btoa(bin));
        } else {
          const bin = atob(inputA.trim());
          const bytes = Uint8Array.from(bin, (c) => c.charCodeAt(0));
          setOutput(new TextDecoder().decode(bytes));
        }
      }
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : 'Conversion failed. Please check your input format.');
    }
  };

  const outExt =
    tool.engine.endsWith('json') || tool.engine === 'file-json-format'
      ? 'json'
      : tool.engine.endsWith('csv')
        ? 'csv'
        : tool.engine.endsWith('xml')
          ? 'xml'
          : tool.engine === 'file-markdown-html'
            ? 'html'
            : 'txt';

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          {tool.engine === 'file-base64' && (
            <div className="inline-flex p-1 bg-slate-100 dark:bg-slate-800 rounded-xl">
              {(['encode', 'decode'] as const).map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => setB64Mode(m)}
                  className={`px-3.5 py-1.5 text-xs font-semibold capitalize rounded-lg ${
                    b64Mode === m
                      ? 'bg-[#0D9488] text-white'
                      : 'text-slate-600 dark:text-slate-300'
                  }`}
                >
                  {m}
                </button>
              ))}
            </div>
          )}
          <label className="text-xs font-semibold text-[#0D9488] hover:underline cursor-pointer">
            Load from file...
            <input
              type="file"
              className="hidden"
              onChange={(e) => {
                if (e.target.files) handleLoadTextFile(Array.from(e.target.files));
              }}
            />
          </label>
        </div>

        <button
          type="button"
          onClick={runConversion}
          className="px-5 py-2.5 bg-[#0D9488] hover:bg-[#0F766E] text-white text-sm font-semibold rounded-xl transition-colors"
        >
          Convert Now
        </button>
      </div>

      {error && (
        <p className="text-sm text-red-600 dark:text-red-400 bg-red-50 dark:bg-red-950/30 px-4 py-2.5 rounded-xl">
          {error}
        </p>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div>
          <label className="block text-xs font-semibold text-slate-500 mb-1.5">Input</label>
          <textarea
            rows={12}
            value={inputA}
            onChange={(e) => setInputA(e.target.value)}
            placeholder="Paste your data here or load a file..."
            className="w-full p-4 rounded-xl bg-slate-50 dark:bg-[#0F141D] border border-slate-200 dark:border-slate-700 text-xs sm:text-sm font-mono leading-relaxed focus:outline-none focus:border-[#0D9488]"
          />
        </div>
        <div>
          <div className="flex items-center justify-between mb-1.5">
            <label className="text-xs font-semibold text-slate-500">Output</label>
            {output && (
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={() => copyToClipboard(output)}
                  className="inline-flex items-center gap-1 text-xs font-semibold text-[#0D9488] hover:underline"
                >
                  {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                  <span>{copied ? 'Copied' : 'Copy'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => downloadText(output, `${tool.id}-output.${outExt}`)}
                  className="inline-flex items-center gap-1 text-xs font-semibold text-[#0D9488] hover:underline"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Download .{outExt}</span>
                </button>
              </div>
            )}
          </div>
          <textarea
            readOnly
            rows={12}
            value={output}
            placeholder="Converted result will appear here..."
            className="w-full p-4 rounded-xl bg-slate-50 dark:bg-[#0F141D] border border-slate-200 dark:border-slate-700 text-xs sm:text-sm font-mono leading-relaxed"
          />
        </div>
      </div>
    </div>
  );
}
