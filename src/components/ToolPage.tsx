import React, { useMemo } from 'react';
import { ArrowRight, ChevronRight, Lock, ShieldCheck, Zap } from 'lucide-react';
import { CATEGORY_MAP, getToolsByCategory } from '../data/tools';
import { ToolCategoryId, ToolItem } from '../types';
import { ToolIcon } from './ToolIcon';
import { PdfToolWorkspace } from './tools/PdfToolWorkspace';
import { ImageToolWorkspace } from './tools/ImageToolWorkspace';
import { VideoToolWorkspace } from './tools/VideoToolWorkspace';
import { FileToolWorkspace } from './tools/FileToolWorkspace';
import { AiToolWorkspace } from './tools/AiToolWorkspace';

interface ToolPageProps {
  tool: ToolItem;
  onGoHome: () => void;
  onSelectCategory: (categoryId: ToolCategoryId) => void;
  onSelectTool: (toolId: string) => void;
  onFileProduced: (blob: Blob, fileName: string, tool: ToolItem) => void;
}

export function ToolPage({
  tool,
  onGoHome,
  onSelectCategory,
  onSelectTool,
  onFileProduced,
}: ToolPageProps) {
  const category = CATEGORY_MAP[tool.category];

  const relatedTools = useMemo(() => {
    return getToolsByCategory(tool.category)
      .filter((t) => t.id !== tool.id)
      .slice(0, 4);
  }, [tool.category, tool.id]);

  const handleProduced = (blob: Blob, fileName: string) => {
    onFileProduced(blob, fileName, tool);
  };

  const renderWorkspace = () => {
    if (tool.engine === 'ai-write' || tool.engine === 'image-ocr') {
      return <AiToolWorkspace tool={tool} onFileProduced={handleProduced} />;
    }
    if (tool.engine.startsWith('pdf-') || tool.engine === 'image-to-pdf' || tool.engine === 'text-to-pdf') {
      return <PdfToolWorkspace tool={tool} onFileProduced={handleProduced} />;
    }
    if (tool.engine.startsWith('image-')) {
      return <ImageToolWorkspace tool={tool} onFileProduced={handleProduced} />;
    }
    if (tool.engine.startsWith('video-') || tool.engine.startsWith('audio-')) {
      return <VideoToolWorkspace tool={tool} onFileProduced={handleProduced} />;
    }
    return <FileToolWorkspace tool={tool} onFileProduced={handleProduced} />;
  };

  return (
    <div className="min-h-[75vh] bg-[#F8FAFC] dark:bg-[#0F141D] pb-16">
      {/* Top Breadcrumb & Title Header */}
      <div className="bg-white dark:bg-[#0D1117] border-b border-slate-200 dark:border-slate-800">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 pt-6 pb-8">
          <nav className="flex flex-wrap items-center gap-1.5 text-xs font-medium text-slate-500 dark:text-slate-400 mb-5">
            <button type="button" onClick={onGoHome} className="hover:text-[#FF6B00]">
              Home
            </button>
            <ChevronRight className="w-3.5 h-3.5 opacity-60 shrink-0" />
            <button
              type="button"
              onClick={() => onSelectCategory(tool.category)}
              className="hover:text-[#FF6B00]"
            >
              {category.name}
            </button>
            <ChevronRight className="w-3.5 h-3.5 opacity-60 shrink-0" />
            <span className="text-slate-800 dark:text-slate-200">{tool.name}</span>
          </nav>

          <div className="text-center max-w-2xl mx-auto">
            <div className="inline-flex items-center justify-center mb-3">
              <span
                className={`w-12 h-12 rounded-2xl flex items-center justify-center ${category.softBgClass} ${category.textClass}`}
              >
                <ToolIcon name={tool.icon} className="w-6 h-6" />
              </span>
            </div>
            <h1 className="font-display text-2xl sm:text-4xl font-extrabold tracking-tight text-[#1E2330] dark:text-white">
              {tool.name}
            </h1>
            <p className="mt-2.5 text-sm sm:text-base text-slate-600 dark:text-slate-400">
              {tool.description}
            </p>
          </div>
        </div>
      </div>

      {/* Main Tool Workspace */}
      <div className="max-w-5xl mx-auto px-3 sm:px-6 -mt-4">
        <div className="bg-white dark:bg-[#161B22] border border-slate-200 dark:border-slate-800 rounded-2xl shadow-sm p-4 sm:p-8">
          {renderWorkspace()}
        </div>

        {/* Privacy & Trust Row */}
        <div className="mt-8 grid grid-cols-1 md:grid-cols-3 gap-4 text-sm">
          <div className="flex items-start gap-3 p-4 rounded-xl bg-white dark:bg-[#161B22] border border-slate-200/80 dark:border-slate-800">
            <ShieldCheck className="w-5 h-5 text-[#0D9488] shrink-0 mt-0.5" />
            <div>
              <p className="font-semibold text-slate-900 dark:text-white">1-Hour Auto-Delete</p>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Processed files expire from My Files after 60 minutes automatically.
              </p>
            </div>
          </div>
          <div className="flex items-start gap-3 p-4 rounded-xl bg-white dark:bg-[#161B22] border border-slate-200/80 dark:border-slate-800">
            <Zap className="w-5 h-5 text-[#FF6B00] shrink-0 mt-0.5" />
            <div>
              <p className="font-semibold text-slate-900 dark:text-white">Zero Ads or Limits</p>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Clean, distraction-free workspace with no sign-up walls or watermarks.
              </p>
            </div>
          </div>
          <div className="flex items-start gap-3 p-4 rounded-xl bg-white dark:bg-[#161B22] border border-slate-200/80 dark:border-slate-800">
            <Lock className="w-5 h-5 text-[#6C47FF] shrink-0 mt-0.5" />
            <div>
              <p className="font-semibold text-slate-900 dark:text-white">Secure Processing</p>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Works smoothly across desktop, tablet, and mobile browsers.
              </p>
            </div>
          </div>
        </div>

        {/* Related Tools */}
        {relatedTools.length > 0 && (
          <div className="mt-14">
            <div className="flex items-center justify-between mb-5">
              <h2 className="font-display text-xl font-bold text-[#1E2330] dark:text-white">
                More {category.name}
              </h2>
              <button
                type="button"
                onClick={() => onSelectCategory(tool.category)}
                className="text-sm font-semibold text-[#FF6B00] hover:underline"
              >
                View all →
              </button>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              {relatedTools.map((rel) => (
                <button
                  key={rel.id}
                  type="button"
                  onClick={() => onSelectTool(rel.id)}
                  className="group text-left bg-white dark:bg-[#161B22] border border-slate-200 dark:border-slate-800 hover:border-[#FF6B00]/50 rounded-2xl p-4 transition-all hover:shadow-sm"
                >
                  <span
                    className={`w-9 h-9 rounded-xl flex items-center justify-center ${category.softBgClass} ${category.textClass}`}
                  >
                    <ToolIcon name={rel.icon} className="w-4 h-4" />
                  </span>
                  <h3 className="mt-3 font-display text-sm font-bold text-[#1E2330] dark:text-white group-hover:text-[#FF6B00]">
                    {rel.name}
                  </h3>
                  <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 line-clamp-2">
                    {rel.description}
                  </p>
                  <span className="mt-3 inline-flex items-center text-xs font-semibold text-slate-400 group-hover:text-[#FF6B00]">
                    Open <ArrowRight className="w-3 h-3 ml-1" />
                  </span>
                </button>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
