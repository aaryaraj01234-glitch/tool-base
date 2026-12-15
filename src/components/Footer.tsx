import React from 'react';
import { InfoPageId, ToolCategoryId } from '../types';

interface FooterProps {
  onGoHome: () => void;
  onSelectCategory: (categoryId: ToolCategoryId) => void;
  onSelectTool: (toolId: string) => void;
  onOpenInfo: (pageId: InfoPageId) => void;
}

const TOOLS_COL_1 = [
  { id: 'content-improver', label: 'Content Improver' },
  { id: 'essay-writer', label: 'Essay Writer' },
  { id: 'paragraph-writer', label: 'Paragraph Writer' },
  { id: 'image-describer', label: 'AI Image Studio' },
];

const TOOLS_COL_2 = [
  { id: 'merge-pdf', label: 'Merge PDF' },
  { id: 'remove-background', label: 'Remove Background from Image' },
  { id: 'edit-pdf', label: 'Edit PDF' },
  { id: 'compress-pdf', label: 'Compress PDF' },
];

const TOOLS_COL_3 = [
  { id: 'pdf-to-jpg', label: 'PDF to JPG' },
  { id: 'upscale-image', label: 'Upscale Image' },
  { id: 'jpg-to-pdf', label: 'JPG to PDF' },
  { id: 'remove-watermark', label: 'Remove watermark' },
];

const TOOLS_COL_4 = [
  { id: 'paragraph-completer', label: 'Paragraph Completer' },
  { id: 'pdf-to-word', label: 'PDF to Word' },
  { id: 'split-pdf', label: 'Split PDF' },
];

export function Footer({
  onGoHome,
  onSelectCategory,
  onSelectTool,
  onOpenInfo,
}: FooterProps) {
  return (
    <footer className="bg-white dark:bg-[#0D1117] border-t border-slate-100 dark:border-slate-800">
      <div className="max-w-[1320px] mx-auto px-4 sm:px-8 py-12 sm:py-20">
        <div className="grid grid-cols-1 md:grid-cols-12 gap-8 sm:gap-12">
          {/* Left Brand & 1-Hour Privacy Statement (Exact Screenshot 5) */}
          <div className="md:col-span-4 space-y-5">
            <button type="button" onClick={onGoHome} className="text-left">
              <span className="font-display text-[26px] font-extrabold tracking-tight text-[#1E2330] dark:text-white">
                Tool <span className="text-[#FF6B00]">Base</span>
              </span>
            </button>
            <p className="text-[14.5px] text-[#666E7C] dark:text-slate-400 leading-relaxed max-w-sm">
              Tool Base provides free online conversion, pdf, and other handy tools to help you solve problems of all types. All files both processed and unprocessed are deleted after 1 hour
            </p>
          </div>

          {/* Navigate Column */}
          <div className="md:col-span-2">
            <h3 className="font-display text-[16.5px] font-bold text-[#1E2330] dark:text-white mb-5">
              Navigate
            </h3>
            <ul className="space-y-3.5 text-[14.5px] text-[#5B6270] dark:text-slate-400">
              <li>
                <button type="button" onClick={onGoHome} className="hover:text-[#FF6B00] transition-colors">
                  Home
                </button>
              </li>
              <li>
                <button type="button" onClick={() => onOpenInfo('privacy')} className="hover:text-[#FF6B00] transition-colors">
                  Privacy Policy
                </button>
              </li>
              <li>
                <button type="button" onClick={() => onOpenInfo('tos')} className="hover:text-[#FF6B00] transition-colors">
                  TOS
                </button>
              </li>
              <li>
                <button type="button" onClick={() => onOpenInfo('blog')} className="hover:text-[#FF6B00] transition-colors">
                  Blog
                </button>
              </li>
              <li>
                <button type="button" onClick={() => onOpenInfo('about')} className="hover:text-[#FF6B00] transition-colors">
                  About
                </button>
              </li>
            </ul>
          </div>

          {/* Tools Spanning 4 Clean Columns (Exact Screenshot 5) */}
          <div className="md:col-span-6">
            <h3 className="font-display text-[16.5px] font-bold text-[#1E2330] dark:text-white mb-5">
              Tools
            </h3>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-6 text-[14.5px] text-[#5B6270] dark:text-slate-400">
              <ul className="space-y-3.5">
                {TOOLS_COL_1.map((item) => (
                  <li key={item.id}>
                    <button
                      type="button"
                      onClick={() => onSelectTool(item.id)}
                      className="text-left hover:text-[#FF6B00] transition-colors"
                    >
                      {item.label}
                    </button>
                  </li>
                ))}
              </ul>

              <ul className="space-y-3.5">
                {TOOLS_COL_2.map((item) => (
                  <li key={item.id}>
                    <button
                      type="button"
                      onClick={() => onSelectTool(item.id)}
                      className="text-left hover:text-[#FF6B00] transition-colors"
                    >
                      {item.label}
                    </button>
                  </li>
                ))}
              </ul>

              <ul className="space-y-3.5">
                {TOOLS_COL_3.map((item) => (
                  <li key={item.id}>
                    <button
                      type="button"
                      onClick={() => onSelectTool(item.id)}
                      className="text-left hover:text-[#FF6B00] transition-colors"
                    >
                      {item.label}
                    </button>
                  </li>
                ))}
              </ul>

              <ul className="space-y-3.5">
                {TOOLS_COL_4.map((item) => (
                  <li key={item.id}>
                    <button
                      type="button"
                      onClick={() => onSelectTool(item.id)}
                      className="text-left hover:text-[#FF6B00] transition-colors"
                    >
                      {item.label}
                    </button>
                  </li>
                ))}
                <li>
                  <button
                    type="button"
                    onClick={() => onSelectCategory('file')}
                    className="text-left font-medium text-[#FF6B00] hover:underline"
                  >
                    Others
                  </button>
                </li>
              </ul>
            </div>
          </div>
        </div>
      </div>

      {/* Bottom Brand Attribution & Copyright Bar */}
      <div className="bg-[#FFF5EB] dark:bg-[#0A0F18] border-t border-orange-100/80 dark:border-slate-800/80">
        <div className="max-w-[1320px] mx-auto px-5 sm:px-8 py-5 flex flex-col sm:flex-row items-center justify-between gap-4">
          <div className="flex flex-wrap items-center justify-center sm:justify-start gap-3">
            <div className="flex items-center gap-2">
              <svg
                width="20"
                height="20"
                viewBox="0 0 24 24"
                fill="none"
                xmlns="http://www.w3.org/2000/svg"
                aria-hidden="true"
                className="shrink-0"
              >
                <rect x="6" y="3" width="12" height="15" rx="3" fill="#D94E00" />
                <path d="M4 9C4 7.89543 4.89543 7 6 7H11C13.7614 7 16 9.23858 16 12V19C16 20.1046 15.1046 21 14 21H7C5.34315 21 4 19.6569 4 18V9Z" fill="#FF7A00" />
              </svg>
              <span className="font-serif text-[20px] font-bold tracking-tight text-[#1E2330] dark:text-white leading-none">
                Aaryx
              </span>
            </div>
            <span className="text-[13.5px] text-[#666E7C] dark:text-slate-400">
              Tool Base is an <span className="text-[#FF6B00] font-medium">Aaryx AI</span> Company
            </span>
          </div>

          <p className="text-[13.5px] text-[#666E7C] dark:text-slate-400 text-center sm:text-right">
            @ 2026 Tool Base. All rights reserved
          </p>
        </div>
      </div>
    </footer>
  );
}
