import React, { useRef, useState } from 'react';
import { AlertCircle, ShieldCheck, Upload } from 'lucide-react';
import { CATEGORY_MAP } from '../../data/tools';
import { ToolCategoryId } from '../../types';
import { formatBytes } from '../../utils/myFiles';

export const MAX_UPLOAD_SIZE_MB = 80;
export const MAX_UPLOAD_SIZE_BYTES = MAX_UPLOAD_SIZE_MB * 1024 * 1024;

interface FileDropZoneProps {
  accept?: string;
  multiple?: boolean;
  category: ToolCategoryId;
  label?: string;
  sublabel?: string;
  maxFileSizeBytes?: number;
  onFilesSelected: (files: File[]) => void;
}

export function FileDropZone({
  accept,
  multiple = false,
  category,
  label = 'Upload from PC or Mobile',
  sublabel = 'or drag and drop your files here',
  maxFileSizeBytes = MAX_UPLOAD_SIZE_BYTES,
  onFilesSelected,
}: FileDropZoneProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [sizeError, setSizeError] = useState('');
  const catMeta = CATEGORY_MAP[category];

  const maxMb = Math.round(maxFileSizeBytes / (1024 * 1024));

  const handleFiles = (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0) return;
    const files = Array.from(fileList);
    const oversized = files.find((f) => f.size > maxFileSizeBytes);
    if (oversized) {
      setSizeError(
        `"${oversized.name}" is ${formatBytes(oversized.size)}. Maximum upload size is ${maxMb} MB.`
      );
      return;
    }
    setSizeError('');
    onFilesSelected(files);
  };

  return (
    <div className="space-y-3">
      <div
        onDragOver={(e) => {
          e.preventDefault();
          setIsDragging(true);
        }}
        onDragLeave={() => setIsDragging(false)}
        onDrop={(e) => {
          e.preventDefault();
          setIsDragging(false);
          handleFiles(e.dataTransfer.files);
        }}
        onClick={() => inputRef.current?.click()}
        role="button"
        tabIndex={0}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            inputRef.current?.click();
          }
        }}
        className={`cursor-pointer rounded-2xl border-2 border-dashed p-6 sm:p-14 text-center transition-all ${
          isDragging
            ? 'border-[#FF6B00] bg-[#FFF6EC]/80 dark:bg-[#FF6B00]/10 scale-[1.005]'
            : 'border-slate-300 dark:border-slate-700 bg-[#F8FAFC] dark:bg-[#0F141D] hover:border-[#FF6B00]/70'
        }`}
      >
        <input
          ref={inputRef}
          type="file"
          accept={accept}
          multiple={multiple}
          className="hidden"
          onChange={(e) => {
            handleFiles(e.target.files);
            e.target.value = '';
          }}
        />

        <div className="mx-auto w-14 h-14 rounded-2xl bg-white dark:bg-[#161B22] border border-slate-200 dark:border-slate-700 shadow-xs flex items-center justify-center mb-5">
          <Upload className={`w-6 h-6 ${catMeta.textClass}`} />
        </div>

        <span
          className={`inline-flex items-center gap-2 px-6 py-3 rounded-xl font-semibold text-sm shadow-sm transition-colors ${catMeta.buttonClass}`}
        >
          <Upload className="w-4 h-4" />
          <span>{label}</span>
        </span>

        <p className="mt-3 text-sm text-slate-500 dark:text-slate-400">{sublabel}</p>

        <div className="mt-5 flex flex-wrap items-center justify-center gap-x-4 gap-y-1.5 text-xs text-slate-500 dark:text-slate-400">
          <span className="inline-flex items-center gap-1.5">
            <ShieldCheck className="w-4 h-4 text-[#0D9488]" />
            <span>Private browser processing · Auto-removed after 1 hour</span>
          </span>
          <span className="font-semibold text-slate-600 dark:text-slate-300">
            Max {maxMb} MB · Any resolution / quality
          </span>
        </div>
      </div>

      {sizeError && (
        <div className="flex items-start gap-2.5 text-sm text-red-600 dark:text-red-400 bg-red-50 dark:bg-red-950/30 border border-red-200 dark:border-red-900/50 px-4 py-3 rounded-xl">
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
          <span>{sizeError}</span>
        </div>
      )}
    </div>
  );
}
