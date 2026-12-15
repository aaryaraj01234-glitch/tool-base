import React, { useEffect, useRef, useState } from 'react';
import {
  Check,
  ChevronDown,
  Menu,
  Moon,
  Search,
  Share2,
  Sun,
  X,
} from 'lucide-react';
import { CATEGORIES, getToolsByCategory } from '../data/tools';
import { ToolCategoryId } from '../types';
import { ToolIcon } from './ToolIcon';

interface HeaderProps {
  isHome: boolean;
  activeCategory: ToolCategoryId | null;
  darkMode: boolean;
  savedFilesCount: number;
  onToggleDarkMode: () => void;
  onGoHome: () => void;
  onSelectCategory: (catId: ToolCategoryId) => void;
  onSelectTool: (toolId: string) => void;
  onOpenSearch: () => void;
  onOpenMyFiles: () => void;
}

// Header nav order matches tinywow.com screenshot: PDF, Image, Write, Video, File
const HEADER_NAV_ORDER: ToolCategoryId[] = ['pdf', 'image', 'write', 'video', 'file'];

export function ToolBaseMark({ className = 'w-11 h-11' }: { className?: string }) {
  return (
    <span
      className={`relative inline-flex items-center justify-center overflow-hidden shrink-0 ${className}`}
    >
      <img
        src="/assets/aistudio/WhatsApp_Image_2026-12-15_at_11.22.42_AM-remove-background_6b5dbb68.png"
        alt="Tool Base Logo"
        className="w-full h-full object-contain scale-[2.45]"
      />
    </span>
  );
}

export function Header({
  isHome,
  activeCategory,
  darkMode,
  savedFilesCount,
  onToggleDarkMode,
  onGoHome,
  onSelectCategory,
  onSelectTool,
  onOpenSearch,
  onOpenMyFiles,
}: HeaderProps) {
  const [openMenu, setOpenMenu] = useState<ToolCategoryId | null>(null);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [sharedCopied, setSharedCopied] = useState(false);
  const navRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (navRef.current && !navRef.current.contains(e.target as Node)) {
        setOpenMenu(null);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const handleShare = () => {
    navigator.clipboard?.writeText(window.location.href).catch(() => {});
    setSharedCopied(true);
    setTimeout(() => setSharedCopied(false), 1800);
  };

  const orderedCategories = HEADER_NAV_ORDER.map(
    (id) => CATEGORIES.find((c) => c.id === id)!
  );

  return (
    <header className="sticky top-0 z-40 bg-white dark:bg-[#0D1117] border-b border-slate-100 dark:border-slate-800/90 shadow-[0_2px_14px_rgba(20,40,80,0.03)]">
      <div
        ref={navRef}
        className="max-w-[1360px] mx-auto px-3 sm:px-6 lg:px-8 h-[68px] sm:h-[84px] flex items-center justify-between gap-2 sm:gap-6"
      >
        {/* Left: Tool Base Logo */}
        <button
          type="button"
          onClick={() => {
            setOpenMenu(null);
            setMobileMenuOpen(false);
            onGoHome();
          }}
          className="flex items-center gap-2 sm:gap-3 whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF6B00] rounded-lg"
          aria-label="Tool Base Home"
        >
          <ToolBaseMark className="w-9 h-9 sm:w-11 sm:h-11" />
          <div className="flex flex-col leading-none text-left">
            <span className="font-display text-[19px] sm:text-[23px] font-extrabold tracking-tight text-[#1E2330] dark:text-white">
              Tool <span className="text-[#FF6B00]">Base</span>
            </span>
            <span className="text-[10px] sm:text-[11px] font-medium text-slate-500 dark:text-slate-400 self-end -mt-0.5 tracking-tight">
              by <strong className="font-bold text-slate-700 dark:text-slate-300">Aaryx</strong>
            </span>
          </div>
        </button>

        {/* Center: Home + 5 Dropdown Links (PDF, Image, Write, Video, File) */}
        <nav className="hidden lg:flex items-center gap-1.5 xl:gap-5" aria-label="Tool Categories">
          <button
            type="button"
            onClick={() => {
              setOpenMenu(null);
              onGoHome();
            }}
            className={`px-3 py-2 text-[16px] font-medium rounded-lg whitespace-nowrap shrink-0 transition-colors ${
              isHome
                ? 'text-[#FF6B00]'
                : 'text-[#2B303A] dark:text-slate-200 hover:text-[#FF6B00]'
            }`}
          >
            Home
          </button>

          {orderedCategories.map((cat) => {
            const isOpen = openMenu === cat.id;
            const isActive = activeCategory === cat.id;
            const catTools = getToolsByCategory(cat.id);

            return (
              <div
                key={cat.id}
                className="relative"
                onMouseEnter={() => setOpenMenu(cat.id)}
                onMouseLeave={() => setOpenMenu(null)}
              >
                <button
                  type="button"
                  onClick={() => {
                    setOpenMenu(null);
                    onSelectCategory(cat.id);
                  }}
                  className={`flex items-center gap-1.5 px-3 py-2 text-[16px] font-medium rounded-lg whitespace-nowrap shrink-0 transition-colors ${
                    isActive || isOpen
                      ? 'text-[#FF6B00]'
                      : 'text-[#2B303A] dark:text-slate-200 hover:text-[#FF6B00]'
                  }`}
                >
                  <span>{cat.shortLabel}</span>
                  <ChevronDown
                    className={`w-4 h-4 text-slate-400 transition-transform duration-150 ${
                      isOpen ? 'rotate-180 text-[#FF6B00]' : ''
                    }`}
                  />
                </button>

                {isOpen && (
                  <div className="absolute left-0 top-full pt-2 w-[560px] z-50">
                    <div className="bg-white dark:bg-[#161B22] rounded-2xl shadow-xl border border-slate-200/80 dark:border-slate-800 p-5">
                      <div className="flex items-center justify-between pb-3 mb-3 border-b border-slate-100 dark:border-slate-800">
                        <div>
                          <p className={`text-sm font-bold ${cat.textClass}`}>{cat.name}</p>
                          <p className="text-xs text-slate-500 dark:text-slate-400">
                            {cat.tagline} · {catTools.length} tools
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            setOpenMenu(null);
                            onSelectCategory(cat.id);
                          }}
                          className="text-xs font-semibold text-[#FF6B00] hover:underline whitespace-nowrap shrink-0"
                        >
                          All {cat.name} →
                        </button>
                      </div>
                      <div className="grid grid-cols-2 gap-1.5 max-h-[340px] overflow-y-auto pr-1">
                        {catTools.slice(0, 12).map((tool) => (
                          <button
                            key={tool.id}
                            type="button"
                            onClick={() => {
                              setOpenMenu(null);
                              onSelectTool(tool.id);
                            }}
                            className="flex items-center gap-2.5 p-2 rounded-xl text-left hover:bg-slate-50 dark:hover:bg-slate-800/70 transition-colors group"
                          >
                            <span
                              className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${
                                tool.pastelBg || cat.softBgClass
                              } ${tool.pastelText || cat.textClass}`}
                            >
                              <ToolIcon name={tool.icon} className="w-4 h-4" />
                            </span>
                            <span className="text-sm font-medium text-slate-800 dark:text-slate-200 group-hover:text-[#FF6B00] truncate">
                              {tool.name}
                            </span>
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </nav>

        {/* Right: Moon Circle, Share Circle, Divider, Search Box, My Files Button */}
        <div className="flex items-center gap-1.5 sm:gap-3 shrink-0">
          <button
            type="button"
            onClick={onToggleDarkMode}
            className="w-9 h-9 sm:w-11 sm:h-11 rounded-full border border-slate-200 dark:border-slate-700 flex items-center justify-center text-slate-600 dark:text-slate-300 hover:border-[#FF6B00] hover:text-[#FF6B00] transition-colors shrink-0"
            aria-label={darkMode ? 'Switch to light mode' : 'Switch to dark mode'}
            title={darkMode ? 'Light mode' : 'Dark mode'}
          >
            {darkMode ? <Sun className="w-4 h-4 sm:w-[18px] sm:h-[18px]" /> : <Moon className="w-4 h-4 sm:w-[18px] sm:h-[18px]" />}
          </button>

          <button
            type="button"
            onClick={handleShare}
            className="relative w-9 h-9 sm:w-11 sm:h-11 rounded-full border border-slate-200 dark:border-slate-700 flex items-center justify-center text-slate-600 dark:text-slate-300 hover:border-[#FF6B00] hover:text-[#FF6B00] transition-colors shrink-0"
            aria-label="Share Tool Base"
            title="Copy page link"
          >
            {sharedCopied ? (
              <Check className="w-4 h-4 sm:w-[18px] sm:h-[18px] text-emerald-500" />
            ) : (
              <Share2 className="w-4 h-4 sm:w-[18px] sm:h-[18px]" />
            )}
          </button>

          <span
            className="hidden sm:block h-7 w-px bg-slate-200 dark:bg-slate-700 mx-1"
            aria-hidden="true"
          />

          <button
            type="button"
            onClick={onOpenSearch}
            className="hidden sm:flex items-center gap-2.5 sm:gap-3 w-36 md:w-44 lg:w-48 xl:w-64 px-3.5 sm:px-4 py-2.5 sm:py-3 rounded-xl bg-[#F4F5F7] dark:bg-slate-800/90 hover:bg-[#EBEEF2] dark:hover:bg-slate-800 text-slate-500 dark:text-slate-400 text-[14px] sm:text-[15px] transition-colors text-left"
          >
            <Search className="w-[17px] h-[17px] sm:w-[18px] sm:h-[18px] text-slate-500 shrink-0" />
            <span>Search</span>
          </button>

          <button
            type="button"
            onClick={onOpenSearch}
            className="sm:hidden w-9 h-9 rounded-full border border-slate-200 dark:border-slate-700 flex items-center justify-center text-slate-600 dark:text-slate-300"
            aria-label="Search tools"
          >
            <Search className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={onOpenMyFiles}
            className="px-3 sm:px-6 xl:px-8 py-2 sm:py-3 bg-[#FF6B00] hover:bg-[#E65A00] text-white text-[13px] sm:text-[15px] font-semibold rounded-xl transition-colors whitespace-nowrap shrink-0"
          >
            {savedFilesCount > 0 ? `My Files (${savedFilesCount})` : 'My Files'}
          </button>

          <button
            type="button"
            onClick={() => setMobileMenuOpen((v) => !v)}
            className="lg:hidden p-1.5 sm:p-2 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg transition-colors shrink-0"
            aria-label="Toggle navigation menu"
          >
            {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>
      </div>

      {/* Mobile Navigation Drawer */}
      {mobileMenuOpen && (
        <div className="lg:hidden border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1117] px-4 py-3 space-y-1 max-h-[calc(100vh-68px)] overflow-y-auto shadow-lg">
          <button
            type="button"
            onClick={() => {
              setMobileMenuOpen(false);
              onGoHome();
            }}
            className={`w-full flex items-center justify-between px-3 py-2.5 rounded-xl text-left hover:bg-slate-50 dark:hover:bg-slate-800/70 transition-colors ${
              isHome ? 'text-[#FF6B00] font-semibold' : 'text-slate-800 dark:text-slate-200 font-semibold'
            }`}
          >
            <span className="text-sm">Home</span>
          </button>
          {orderedCategories.map((cat) => (
            <button
              key={cat.id}
              type="button"
              onClick={() => {
                setMobileMenuOpen(false);
                onSelectCategory(cat.id);
              }}
              className="w-full flex items-center justify-between px-3 py-2.5 rounded-xl text-left hover:bg-slate-50 dark:hover:bg-slate-800/70 transition-colors"
            >
              <div>
                <span className={`font-semibold text-sm ${cat.textClass}`}>{cat.name}</span>
                <span className="block text-xs text-slate-500 dark:text-slate-400">
                  {cat.tagline}
                </span>
              </div>
              <span className="text-xs text-slate-400 tabular-nums">{cat.countLabel}</span>
            </button>
          ))}
        </div>
      )}
    </header>
  );
}
