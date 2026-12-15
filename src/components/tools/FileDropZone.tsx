import React, { useRef, useState } from 'react';
import { ShieldCheck, Upload } from 'lucide-react';
import { CATEGORY_MAP } from '../../data/tools';
import { ToolCategoryId } from '../../types';

interface FileDropZoneProps {
  accept?: string;
  multiple?: boolean;
  category: ToolCategoryId;
  label?: string;
  sublabel?: string;
  onFilesSelected: (files: File[]) => void;
}

export function FileDropZone({
  accept,
  multiple = false,
  category,
  label = 'Upload from PC or Mobile',
  sublabel = 'or drag and drop your files here',
  onFilesSelected,
}: FileDropZoneProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [isDragging, setIsDragging] = useState(false);
  const catMeta = CATEGORY_MAP[category];

  const handleFiles = (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0) return;
    onFilesSelected(Array.from(fileList));
  };

  return (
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
      className={`cursor-pointer rounded-2xl border-2 border-dashed p-10 sm:p-14 text-center transition-all ${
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

      <div className="mt-6 inline-flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400">
        <ShieldCheck className="w-4 h-4 text-[#0D9488]" />
        <span>Files stay private and are auto-removed after 1 hour</span>
      </div>
    </div>
  );
}
