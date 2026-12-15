import React, { useMemo, useState } from 'react';
import { ArrowLeft, ArrowRight, Search } from 'lucide-react';
import { CATEGORIES, CATEGORY_MAP, getToolsByCategory } from '../data/tools';
import { ToolCategoryId } from '../types';
import { ToolIcon } from './ToolIcon';

interface CategoryPageProps {
  categoryId: ToolCategoryId;
  onGoHome: () => void;
  onSelectCategory: (categoryId: ToolCategoryId) => void;
  onSelectTool: (toolId: string) => void;
}

export function CategoryPage({
  categoryId,
  onGoHome,
  onSelectCategory,
  onSelectTool,
}: CategoryPageProps) {
  const [filterText, setFilterText] = useState('');
  const category = CATEGORY_MAP[categoryId];
  const allTools = useMemo(() => getToolsByCategory(categoryId), [categoryId]);

  const filteredTools = useMemo(() => {
    const q = filterText.trim().toLowerCase();
    if (!q) return allTools;
    return allTools.filter(
      (t) => t.name.toLowerCase().includes(q) || t.description.toLowerCase().includes(q)
    );
  }, [allTools, filterText]);

  return (
    <div className="min-h-[70vh] bg-[#F8FAFC] dark:bg-[#0F141D]">
      {/* Category Header Banner */}
      <div className={`bg-gradient-to-r ${category.gradientClass} text-white`}>
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8 sm:py-12">
          <button
            type="button"
            onClick={onGoHome}
            className="inline-flex items-center gap-1.5 text-sm font-medium text-white/85 hover:text-white transition-colors mb-5"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Back to Home</span>
          </button>

          <div className="flex flex-col md:flex-row md:items-end justify-between gap-6">
            <div className="max-w-2xl">
              <h1 className="font-display text-2xl sm:text-4xl font-extrabold tracking-tight">
                {category.name}
              </h1>
              <p className="mt-2.5 text-sm sm:text-base text-white/90 leading-relaxed">
                {category.description}
              </p>
            </div>

            <div className="relative w-full md:w-80 shrink-0">
              <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={filterText}
                onChange={(e) => setFilterText(e.target.value)}
                placeholder={`Filter ${category.name.toLowerCase()}...`}
                className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-white text-slate-900 placeholder:text-slate-400 text-sm focus:outline-none focus:ring-4 focus:ring-white/25"
              />
            </div>
          </div>
        </div>
      </div>

      {/* Category Switcher Tabs */}
      <div className="bg-white dark:bg-[#0D1117] border-b border-slate-200 dark:border-slate-800">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-3 flex items-center gap-2 overflow-x-auto no-scrollbar">
          {CATEGORIES.map((cat) => (
            <button
              key={cat.id}
              type="button"
              onClick={() => {
                setFilterText('');
                onSelectCategory(cat.id);
              }}
              className={`px-3.5 py-1.5 rounded-lg text-sm font-semibold whitespace-nowrap shrink-0 transition-colors ${
                cat.id === categoryId
                  ? `${cat.softBgClass} ${cat.textClass}`
                  : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
              }`}
            >
              {cat.name}
            </button>
          ))}
        </div>
      </div>

      {/* Tool Grid */}
      <div className="max-w-7xl mx-auto px-4 sm:px-6 py-10">
        <div className="flex items-center justify-between mb-6 text-sm text-slate-500 dark:text-slate-400">
          <span className="tabular-nums">
            Showing {filteredTools.length} of {allTools.length} tools
          </span>
          <span>100% Free · No Ads · Private</span>
        </div>

        {filteredTools.length === 0 ? (
          <div className="text-center py-16 bg-white dark:bg-[#161B22] rounded-2xl border border-slate-200 dark:border-slate-800">
            <p className="text-slate-600 dark:text-slate-300 font-medium">
              No {category.name.toLowerCase()} matched &ldquo;{filterText}&rdquo;.
            </p>
            <button
              type="button"
              onClick={() => setFilterText('')}
              className="mt-3 text-sm font-semibold text-[#FF6B00] hover:underline"
            >
              Clear filter
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {filteredTools.map((tool) => (
              <button
                key={tool.id}
                type="button"
                onClick={() => onSelectTool(tool.id)}
                className="group text-left bg-white dark:bg-[#161B22] border border-slate-200 dark:border-slate-800 hover:border-[#FF6B00]/50 rounded-2xl p-5 transition-all hover:shadow-md flex flex-col justify-between"
              >
                <div>
                  <span
                    className={`w-11 h-11 rounded-xl flex items-center justify-center ${category.softBgClass} ${category.textClass}`}
                  >
                    <ToolIcon name={tool.icon} className="w-5 h-5" />
                  </span>
                  <h2 className="mt-4 font-display text-base font-bold text-[#1E2330] dark:text-white group-hover:text-[#FF6B00] transition-colors">
                    {tool.name}
                  </h2>
                  <p className="mt-1.5 text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                    {tool.description}
                  </p>
                </div>
                <div className="mt-4 flex items-center text-xs font-semibold text-slate-500 dark:text-slate-400 group-hover:text-[#FF6B00]">
                  <span>Launch tool</span>
                  <ArrowRight className="w-3.5 h-3.5 ml-1 group-hover:translate-x-1 transition-transform" />
                </div>
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
