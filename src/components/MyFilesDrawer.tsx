import React from 'react';
import { Clock, Download, FolderClock, Trash2, X } from 'lucide-react';
import { CATEGORY_MAP } from '../data/tools';
import { SavedFileRecord } from '../types';
import { formatBytes, formatTimeRemaining, triggerDownload } from '../utils/myFiles';

interface MyFilesDrawerProps {
  open: boolean;
  files: SavedFileRecord[];
  onClose: () => void;
  onRemoveFile: (id: string) => void;
  onClearAll: () => void;
}

export function MyFilesDrawer({
  open,
  files,
  onClose,
  onRemoveFile,
  onClearAll,
}: MyFilesDrawerProps) {
  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-slate-900/45 backdrop-blur-xs"
      onClick={onClose}
    >
      <aside
        className="w-full max-w-md bg-white dark:bg-[#161B22] h-full shadow-2xl border-l border-slate-200 dark:border-slate-800 flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200 dark:border-slate-800">
          <div className="flex items-center gap-2.5">
            <FolderClock className="w-5 h-5 text-[#FF6B00]" />
            <h2 className="font-display text-lg font-bold text-[#1E2330] dark:text-white">
              My Files
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 text-slate-500 hover:text-slate-900 dark:hover:text-white rounded-lg"
            aria-label="Close My Files"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="px-6 py-3 bg-[#FFF6EC] dark:bg-[#FF6B00]/10 border-b border-orange-200/60 dark:border-slate-800 text-xs text-slate-600 dark:text-slate-300 flex items-center gap-2">
          <Clock className="w-4 h-4 text-[#FF6B00] shrink-0" />
          <span>Processed files are kept for quick re-download and auto-deleted after 1 hour.</span>
        </div>

        <div className="flex-1 overflow-y-auto p-6">
          {files.length === 0 ? (
            <div className="text-center py-16 space-y-2">
              <FolderClock className="w-10 h-10 text-slate-300 dark:text-slate-700 mx-auto" />
              <p className="text-sm font-semibold text-slate-700 dark:text-slate-300">
                No processed files yet
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400 max-w-xs mx-auto">
                Files you convert, compress, or generate with any Tool Base tool will appear here for 60 minutes.
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {files.map((item) => {
                const cat = CATEGORY_MAP[item.category];
                return (
                  <div
                    key={item.id}
                    className="p-4 rounded-xl bg-slate-50 dark:bg-[#0F141D] border border-slate-200 dark:border-slate-800 space-y-2.5"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                          {item.fileName}
                        </p>
                        <p className="text-xs text-slate-500 dark:text-slate-400 tabular-nums mt-0.5">
                          <span className={cat.textClass}>{item.toolName}</span>
                          {' · '}
                          <span>{formatBytes(item.sizeBytes)}</span>
                          {' · '}
                          <span>{formatTimeRemaining(item.expiresAt)}</span>
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => onRemoveFile(item.id)}
                        className="p-1 text-slate-400 hover:text-red-500 shrink-0"
                        aria-label="Delete file"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                    <button
                      type="button"
                      onClick={() => triggerDownload(item.downloadUrl, item.fileName)}
                      className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#FF6B00] hover:underline"
                    >
                      <Download className="w-3.5 h-3.5" />
                      <span>Download again</span>
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {files.length > 0 && (
          <div className="px-6 py-4 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between">
            <span className="text-xs text-slate-500 tabular-nums">
              {files.length} {files.length === 1 ? 'file' : 'files'} stored locally
            </span>
            <button
              type="button"
              onClick={onClearAll}
              className="text-xs font-semibold text-red-600 hover:underline"
            >
              Delete all now
            </button>
          </div>
        )}
      </aside>
    </div>
  );
}
