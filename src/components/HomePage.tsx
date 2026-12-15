import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  FileText,
  Film,
  FolderCog,
  Image as ImageIcon,
  LayoutGrid,
  PenTool,
  PlaySquare,
  Search,
} from 'lucide-react';
import {
  CATEGORIES,
  CATEGORY_MAP,
  TOOLS,
  getPopularTools,
} from '../data/tools';
import { ToolCategoryId } from '../types';
import { ToolIcon } from './ToolIcon';

interface HomePageProps {
  onSelectCategory: (categoryId: ToolCategoryId) => void;
  onSelectTool: (toolId: string) => void;
}

const ROTATING_PHRASES: { text: string; bg: string }[] = [
  { text: 'Your Life', bg: '#DC1D57' },
  { text: 'Business', bg: '#6F4EF6' },
  { text: 'Education', bg: '#1665DB' },
  { text: 'Everything', bg: '#F95807' },
];

const CATEGORY_CARD_ICONS: Record<ToolCategoryId, React.ReactNode> = {
  pdf: <FileText className="w-6 h-6 text-white" />,
  image: <ImageIcon className="w-6 h-6 text-white" />,
  video: <Film className="w-6 h-6 text-white" />,
  write: <FileText className="w-6 h-6 text-white" />,
  file: <FolderCog className="w-6 h-6 text-white" />,
};

type PopularTabId = 'all' | 'pdf' | 'video' | 'image' | 'converter' | 'other' | 'write';

const POPULAR_TABS: { id: PopularTabId; label: string; icon: React.ReactNode }[] = [
  { id: 'all', label: 'All Tools', icon: <LayoutGrid className="w-4 h-4" /> },
  { id: 'pdf', label: 'Pdf Tools', icon: <FileText className="w-4 h-4" /> },
  { id: 'video', label: 'Video Tools', icon: <PlaySquare className="w-4 h-4" /> },
  { id: 'image', label: 'Image Tools', icon: <ImageIcon className="w-4 h-4" /> },
  { id: 'converter', label: 'Converter Tools', icon: <LayoutGrid className="w-4 h-4" /> },
  { id: 'other', label: 'Other Tools', icon: <LayoutGrid className="w-4 h-4" /> },
  { id: 'write', label: 'AI Write', icon: <PenTool className="w-4 h-4" /> },
];

const CATEGORY_DISPLAY_LABEL: Record<ToolCategoryId, string> = {
  pdf: 'Pdf Tools',
  image: 'Image Tools',
  video: 'Video Tools',
  write: 'AI Write',
  file: 'File Tools',
};

const PASTEL_FALLBACKS = [
  { bg: 'bg-[#E6F8E8] dark:bg-emerald-950/60', text: 'text-[#43B65B]' },
  { bg: 'bg-[#FDF6DD] dark:bg-amber-950/60', text: 'text-[#D6A621]' },
  { bg: 'bg-[#FDEEE5] dark:bg-orange-950/60', text: 'text-[#F26D21]' },
  { bg: 'bg-[#EFEAFF] dark:bg-violet-950/60', text: 'text-[#7B5BF9]' },
  { bg: 'bg-[#E9F2FF] dark:bg-blue-950/60', text: 'text-[#3282F6]' },
  { bg: 'bg-[#E4F8F8] dark:bg-cyan-950/60', text: 'text-[#18B0B0]' },
];

export function HomePage({
  onSelectCategory,
  onSelectTool,
}: HomePageProps) {
  const [wordIndex, setWordIndex] = useState(0);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchFocused, setSearchFocused] = useState(false);
  const [activeTab, setActiveTab] = useState<PopularTabId>('all');
  const [showAllTools, setShowAllTools] = useState(false);
  const carouselRef = useRef<HTMLDivElement>(null);
  const popularRef = useRef<HTMLElement>(null);

  useEffect(() => {
    const timer = window.setInterval(() => {
      setWordIndex((prev) => (prev + 1) % ROTATING_PHRASES.length);
    }, 2800);
    return () => window.clearInterval(timer);
  }, []);

  const searchResults = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return [];
    return TOOLS.filter(
      (t) =>
        t.name.toLowerCase().includes(q) ||
        t.description.toLowerCase().includes(q) ||
        CATEGORY_MAP[t.category].name.toLowerCase().includes(q)
    ).slice(0, 8);
  }, [searchQuery]);

  const displayedTools = useMemo(() => {
    if (showAllTools && activeTab === 'all') {
      return TOOLS;
    }
    return getPopularTools(activeTab);
  }, [activeTab, showAllTools]);

  const handleHeroSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (searchResults.length > 0) {
      onSelectTool(searchResults[0].id);
    }
  };

  const scrollCarousel = (dir: -1 | 1) => {
    carouselRef.current?.scrollBy({ left: dir * 410, behavior: 'smooth' });
  };

  const currentPhrase = ROTATING_PHRASES[wordIndex];

  return (
    <div className="bg-white dark:bg-[#0D1117]">
      {/* ==================== SECTION 1: HERO + 5 CARDS + STATS ==================== */}
      <section className="relative tinywow-hero-bg pt-8 pb-10 sm:pt-20 sm:pb-20 overflow-hidden">
        {/* Exact Floating Geometric Confetti Shapes from Screenshot 1 */}
        <div className="pointer-events-none select-none hidden md:block" aria-hidden="true">
          <svg className="absolute top-3 left-[10%] w-10 h-10 opacity-90" viewBox="0 0 36 36">
            <polygon points="4,4 30,10 14,32" fill="#F6AA48" />
            <polygon points="4,4 14,32 8,19" fill="#E68A2E" />
          </svg>
          <span className="absolute top-[175px] left-[7.5%] w-2.5 h-2.5 rounded-full bg-[#F45B5B]" />
          <svg className="absolute top-[195px] left-[20%] w-6 h-6" viewBox="0 0 24 24">
            <polygon points="12,2 21,7 12,12 3,7" fill="#F46FA4" />
            <polygon points="3,7 12,12 12,22 3,17" fill="#D94580" />
            <polygon points="21,7 12,12 12,22 21,17" fill="#B52B65" />
          </svg>
          <svg className="absolute top-[290px] left-[13.5%] w-5 h-5" viewBox="0 0 20 20">
            <polygon points="2,4 16,6 10,18" fill="#5A8DF7" />
          </svg>
          <svg className="absolute top-[52px] right-[8%] w-11 h-11" viewBox="0 0 32 32">
            <polygon points="16,3 28,10 16,17 4,10" fill="#F272A8" />
            <polygon points="4,10 16,17 16,30 4,23" fill="#D84A86" />
            <polygon points="28,10 16,17 16,30 28,23" fill="#BA326C" />
          </svg>
          <span className="absolute top-[235px] right-[7.5%] w-2.5 h-2.5 rounded-full bg-[#D9468E]" />
          <span className="absolute top-[265px] right-[17%] w-3.5 h-3.5 bg-[#F6B24C] rotate-12 rounded-[2px]" />
          <svg className="absolute bottom-[190px] left-[6.5%] w-11 h-11" viewBox="0 0 36 36">
            <polygon points="6,6 32,14 14,32" fill="#7CA7F8" />
            <polygon points="6,6 14,32 10,20" fill="#5282EC" />
          </svg>
          <svg className="absolute bottom-[140px] left-[27%] w-8 h-8" viewBox="0 0 28 28">
            <polygon points="14,2 25,8 14,14 3,8" fill="#8B7CF6" />
            <polygon points="3,8 14,14 14,26 3,20" fill="#6F5BE8" />
            <polygon points="25,8 14,14 14,26 25,20" fill="#5541CF" />
          </svg>
        </div>

        <div className="relative max-w-[1320px] mx-auto px-4 sm:px-8">
          {/* Hero Headline — Responsive across phones, tablets, and desktop */}
          <div className="text-center max-w-6xl mx-auto">
            <h1 className="font-display text-[30px] sm:text-5xl lg:text-[54px] xl:text-[64px] font-extrabold tracking-tight text-[#1E2330] dark:text-white leading-[1.2] sm:leading-[1.18] flex flex-wrap items-center justify-center gap-x-2.5 sm:gap-x-4 gap-y-2 sm:gap-y-2.5">
              <span>Free Tools to Make</span>
              <span
                style={{ backgroundColor: currentPhrase.bg }}
                className="inline-block px-3.5 sm:px-5 xl:px-6 py-1 sm:py-1.5 text-white font-extrabold transition-colors duration-300"
              >
                {currentPhrase.text}
              </span>
              <span>Simple</span>
            </h1>
            <p className="mt-4 sm:mt-6 text-[14.5px] sm:text-[18.5px] text-[#5B6270] dark:text-slate-400 max-w-xl sm:max-w-none mx-auto">
              We offer PDF, video, image and other online tools to make your life easier
            </p>

            {/* Responsive Floating Pill Search Bar */}
            <form
              onSubmit={handleHeroSearchSubmit}
              className="mt-7 sm:mt-10 relative max-w-[680px] mx-auto"
            >
              <div className="flex items-center bg-white dark:bg-[#161B22] rounded-full p-1.5 pl-4 sm:p-2.5 sm:pl-7 shadow-[0_14px_42px_rgba(30,64,128,0.09)] border border-slate-100 dark:border-slate-800 focus-within:ring-4 focus-within:ring-[#FF6B00]/15 transition-all">
                <Search className="w-5 h-5 sm:w-7 sm:h-7 text-[#FF6B00] shrink-0" strokeWidth={2} />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  onFocus={() => setSearchFocused(true)}
                  onBlur={() => setTimeout(() => setSearchFocused(false), 180)}
                  placeholder="Search"
                  className="w-full min-w-0 px-3 sm:px-5 py-2 sm:py-3 bg-transparent text-[15px] sm:text-[17px] text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none"
                />
                <button
                  type="submit"
                  className="px-5 sm:px-10 py-2.5 sm:py-3.5 bg-[#FF6B00] hover:bg-[#E65A00] text-white text-[14px] sm:text-[16px] font-semibold rounded-full transition-colors whitespace-nowrap shrink-0 shadow-xs"
                >
                  Search
                </button>
              </div>

              {searchFocused && searchQuery.trim().length > 0 && (
                <div className="absolute left-0 right-0 top-full mt-2.5 bg-white dark:bg-[#161B22] border border-slate-200 dark:border-slate-700 rounded-2xl shadow-xl overflow-hidden z-30 text-left">
                  {searchResults.length > 0 ? (
                    <div className="divide-y divide-slate-100 dark:divide-slate-800">
                      {searchResults.map((tool, i) => {
                        const cat = CATEGORY_MAP[tool.category];
                        const fallback = PASTEL_FALLBACKS[i % PASTEL_FALLBACKS.length];
                        return (
                          <button
                            key={tool.id}
                            type="button"
                            onMouseDown={() => onSelectTool(tool.id)}
                            className="w-full flex items-center justify-between gap-3 px-5 py-3.5 hover:bg-slate-50 dark:hover:bg-slate-800/70 transition-colors"
                          >
                            <div className="flex items-center gap-3.5 min-w-0">
                              <span
                                className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                                  tool.pastelBg || fallback.bg
                                } ${tool.pastelText || fallback.text}`}
                              >
                                <ToolIcon name={tool.icon} className="w-5 h-5" />
                              </span>
                              <div className="min-w-0">
                                <p className="text-[15px] font-semibold text-slate-900 dark:text-white truncate">
                                  {tool.name}
                                </p>
                                <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                                  {tool.description}
                                </p>
                              </div>
                            </div>
                            <span className={`text-xs font-semibold shrink-0 ${cat.textClass}`}>
                              {cat.shortLabel}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  ) : (
                    <div className="px-5 py-6 text-center text-sm text-slate-500 dark:text-slate-400">
                      No tools matched &ldquo;{searchQuery}&rdquo;. Try PDF, Image, Essay, or CSV.
                    </div>
                  )}
                </div>
              )}
            </form>
          </div>

          {/* 5 FULL-SIZE TWO-TONE CATEGORY CARDS */}
          <div className="relative mt-10 sm:mt-14 grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-4 sm:gap-5">
            <svg
              className="hidden lg:block pointer-events-none absolute -top-6 right-8 w-10 h-10 z-10"
              viewBox="0 0 36 36"
              aria-hidden="true"
            >
              <polygon points="8,4 32,26 4,30" fill="#7D6BF6" />
            </svg>

            {CATEGORIES.map((cat) => (
              <div
                key={cat.id}
                onClick={() => onSelectCategory(cat.id)}
                role="button"
                tabIndex={0}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    onSelectCategory(cat.id);
                  }
                }}
                className="group rounded-2xl bg-white dark:bg-[#161B22] tinywow-card-shadow overflow-hidden cursor-pointer transition-transform duration-200 hover:-translate-y-1 flex flex-col"
              >
                {/* Top Colored Block */}
                <div
                  className={`bg-gradient-to-br ${cat.gradientClass} px-5 pt-5 pb-6 text-white flex-1 flex flex-col justify-between min-h-[172px] sm:min-h-[205px]`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="w-[52px] h-[52px] rounded-full bg-white/25 flex items-center justify-center shrink-0">
                      {CATEGORY_CARD_ICONS[cat.id]}
                    </span>
                    <span className="px-3.5 py-1.5 rounded-full bg-white/20 text-[13px] font-medium text-white whitespace-nowrap tabular-nums">
                      {cat.countLabel}
                    </span>
                  </div>

                  <div className="mt-8 flex items-end justify-between gap-2">
                    <div className="min-w-0">
                      <h2 className="font-display text-[21px] font-bold tracking-tight leading-snug">
                        {cat.name}
                      </h2>
                      <p className="mt-1 text-[13.5px] text-white/90 leading-snug">
                        {cat.tagline}
                      </p>
                    </div>
                    <ArrowRight className="w-5 h-5 text-white/90 shrink-0 mb-1 group-hover:translate-x-1 transition-transform" />
                  </div>
                </div>

                {/* Bottom White Strip with Pastel Featured Tool Bar */}
                <div className="p-3.5 xl:p-4 bg-white dark:bg-[#161B22]">
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onSelectTool(cat.featuredToolId);
                    }}
                    className={`w-full rounded-xl px-3 xl:px-3.5 py-2.5 xl:py-3 flex items-center justify-between gap-1 text-[11.5px] xl:text-[13px] ${cat.softBgClass} hover:brightness-97 transition-all`}
                  >
                    <span className="text-slate-500 dark:text-slate-400 whitespace-nowrap">
                      Featured Tool :
                    </span>
                    <span className={`font-semibold truncate ${cat.textClass}`}>
                      {cat.featuredToolName}
                    </span>
                  </button>
                </div>
              </div>
            ))}
          </div>

          {/* FULL-SCALE STATS STRIP */}
          <div className="mt-10 sm:mt-16 rounded-2xl bg-[#FFF6EC] dark:bg-[#1A1612] px-4 sm:px-14 py-6 sm:py-9">
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-5 sm:gap-8 lg:gap-0 lg:divide-x divide-orange-200/70 dark:divide-slate-700/70">
              {[
                { num: '1m', line1: 'Active', line2: 'Users' },
                { num: '10m', line1: 'Files', line2: 'Converted' },
                { num: '200+', line1: 'Online', line2: 'Tools' },
                { num: '500k', line1: 'PDFs', line2: 'Created' },
              ].map((stat) => (
                <div
                  key={stat.num}
                  className="flex items-center justify-center gap-2.5 sm:gap-5 lg:px-8"
                >
                  <span className="font-display text-[28px] sm:text-[48px] xl:text-[52px] font-extrabold text-[#FF6B00] leading-none tabular-nums">
                    {stat.num}
                  </span>
                  <div className="text-left text-[12.5px] sm:text-[16.5px] font-medium text-[#3E4554] dark:text-slate-300 leading-snug">
                    <span className="block">{stat.line1}</span>
                    <span className="block">{stat.line2}</span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* ==================== SECTION 2: OUR MOST POPULAR TOOLS ==================== */}
      <section
        ref={popularRef}
        className="mx-2 sm:mx-8 my-4 sm:my-6 rounded-[24px] sm:rounded-[40px] bg-[#FFF5EB] dark:bg-[#161210] py-12 sm:py-24"
      >
        <div className="max-w-[1320px] mx-auto px-4 sm:px-8">
          <div className="text-center max-w-3xl mx-auto">
            <h2 className="font-display text-[28px] sm:text-[48px] xl:text-[52px] font-extrabold tracking-tight text-[#1E2330] dark:text-white leading-tight">
              Our Most Popular Tools
            </h2>
            <p className="mt-3 sm:mt-4 text-[14.5px] sm:text-[18px] text-[#5B6270] dark:text-slate-400">
              We present the best of the best. All free, no catch
            </p>
          </div>

          {/* Floating White Pill Category Tab Bar (horizontally swipeable on phones) */}
          <div className="mt-8 sm:mt-12 flex justify-center">
            <div className="w-full sm:w-auto max-w-full overflow-x-auto no-scrollbar flex sm:inline-flex items-center sm:justify-center flex-nowrap lg:flex-wrap gap-1 xl:gap-1.5 p-1.5 sm:p-2 xl:p-2.5 bg-white dark:bg-[#161B22] rounded-full shadow-[0_10px_35px_rgba(25,55,110,0.06)] border border-slate-100 dark:border-slate-800">
              {POPULAR_TABS.map((tab) => {
                const isActive = activeTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => {
                      setActiveTab(tab.id);
                      setShowAllTools(false);
                    }}
                    className={`inline-flex items-center gap-1.5 sm:gap-2 px-3.5 sm:px-4 xl:px-5 py-2 sm:py-2.5 xl:py-3 rounded-full text-[13px] sm:text-[13.5px] xl:text-[14.5px] font-semibold transition-colors whitespace-nowrap shrink-0 ${
                      isActive
                        ? 'bg-[#FF6B00] text-white shadow-xs'
                        : 'text-[#373D4A] dark:text-slate-300 hover:text-[#FF6B00] hover:bg-orange-50/70 dark:hover:bg-slate-800'
                    }`}
                  >
                    <span className={isActive ? 'text-white' : 'text-slate-500 dark:text-slate-400'}>
                      {tab.icon}
                    </span>
                    <span>{tab.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Full-Scale 4-Column White Tool Cards Grid (Zero Ads) */}
          <div className="mt-8 sm:mt-12 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 sm:gap-6">
            {displayedTools.map((tool, index) => {
              const cat = CATEGORY_MAP[tool.category];
              const fallback = PASTEL_FALLBACKS[index % PASTEL_FALLBACKS.length];
              const iconBg = tool.pastelBg || fallback.bg;
              const iconText = tool.pastelText || fallback.text;

              return (
                <button
                  key={tool.id}
                  type="button"
                  onClick={() => onSelectTool(tool.id)}
                  className="group text-left bg-white dark:bg-[#161B22] rounded-2xl p-6 min-h-[156px] shadow-[0_6px_22px_rgba(25,45,85,0.04)] hover:shadow-[0_12px_32px_rgba(255,107,0,0.14)] border border-transparent hover:border-[#FF6B00]/30 transition-all duration-150 hover:-translate-y-0.5 flex flex-col justify-start"
                >
                  <div className="flex items-start gap-4">
                    <span
                      className={`w-[52px] h-[52px] rounded-xl flex items-center justify-center shrink-0 ${iconBg} ${iconText}`}
                    >
                      <ToolIcon name={tool.icon} className="w-6 h-6" />
                    </span>
                    <div className="min-w-0">
                      <h3 className="font-display text-[17.5px] font-bold text-[#1E2330] dark:text-white group-hover:text-[#FF6B00] transition-colors truncate">
                        {tool.name}
                      </h3>
                      <p className={`text-[13px] font-medium mt-0.5 ${cat.textClass}`}>
                        {CATEGORY_DISPLAY_LABEL[tool.category]}
                      </p>
                    </div>
                  </div>
                  <p className="mt-4 text-[14.5px] text-[#666E7C] dark:text-slate-400 leading-relaxed line-clamp-2">
                    {tool.description}
                  </p>
                </button>
              );
            })}
          </div>

          {/* Outlined Blue "All Tools" Button */}
          <div className="mt-14 text-center">
            <button
              type="button"
              onClick={() => {
                if (activeTab !== 'all') {
                  setActiveTab('all');
                  setShowAllTools(true);
                } else {
                  setShowAllTools((v) => !v);
                }
              }}
              className="px-12 py-3.5 rounded-xl border border-[#FF6B00] text-[#FF6B00] hover:bg-[#FF6B00] hover:text-white text-[15px] font-semibold transition-colors"
            >
              {showAllTools && activeTab === 'all' ? 'Show Popular Tools' : 'All Tools'}
            </button>
          </div>
        </div>
      </section>

      {/* ==================== SECTION 3: FREE TOOLS YOU'D USUALLY PAY FOR ==================== */}
      <section className="py-12 sm:py-24 bg-white dark:bg-[#0D1117]">
        <div className="max-w-[1320px] mx-auto px-4 sm:px-8">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-5 sm:gap-6">
            <div>
              <h2 className="font-display text-[28px] sm:text-[46px] xl:text-[50px] font-extrabold tracking-tight text-[#1E2330] dark:text-white leading-tight">
                Free Tools You&rsquo;d Usually Pay For
              </h2>
              <p className="mt-3 sm:mt-4 text-[15px] sm:text-[17.5px] text-[#5B6270] dark:text-slate-400">
                No Limits, No Sign-Up
              </p>
              <p className="mt-1 text-[15px] sm:text-[17.5px] text-[#5B6270] dark:text-slate-400">
                Here&rsquo;s our featured tools
              </p>
            </div>

            {/* Carousel Left / Right Circular Buttons */}
            <div className="flex items-center gap-3 sm:gap-3.5 shrink-0">
              <button
                type="button"
                onClick={() => scrollCarousel(-1)}
                className="w-11 h-11 sm:w-[52px] sm:h-[52px] rounded-full bg-white dark:bg-[#161B22] border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:border-[#FF6B00] hover:text-[#FF6B00] flex items-center justify-center shadow-xs transition-colors"
                aria-label="Scroll featured tools left"
              >
                <ArrowLeft className="w-5 h-5" />
              </button>
              <button
                type="button"
                onClick={() => scrollCarousel(1)}
                className="w-11 h-11 sm:w-[52px] sm:h-[52px] rounded-full bg-[#FF6B00] hover:bg-[#E65A00] text-white flex items-center justify-center shadow-sm transition-colors"
                aria-label="Scroll featured tools right"
              >
                <ArrowRight className="w-5 h-5" />
              </button>
            </div>
          </div>

          {/* Full-Scale 4 Featured Tool Showcase Cards */}
          <div
            ref={carouselRef}
            className="mt-8 sm:mt-12 flex gap-4 sm:gap-7 overflow-x-auto pb-4 no-scrollbar snap-x snap-mandatory"
          >
            {/* Card 1: Background Remover */}
            <div
              onClick={() => onSelectTool('remove-background')}
              role="button"
              tabIndex={0}
              onKeyDown={(e) => e.key === 'Enter' && onSelectTool('remove-background')}
              className="snap-start shrink-0 w-[84vw] max-w-[340px] sm:max-w-none sm:w-[375px] xl:w-[395px] bg-white dark:bg-[#161B22] rounded-2xl tinywow-card-shadow border border-slate-100 dark:border-slate-800 p-4 sm:p-5 cursor-pointer group hover:-translate-y-1 transition-transform"
            >
              <div className="h-[268px] rounded-xl bg-[#E4E1FF] dark:bg-[#231F44] pt-7 px-5 overflow-hidden flex items-end justify-center">
                <div className="w-full h-full bg-white rounded-t-xl shadow-sm p-3.5 text-center flex flex-col">
                  <div className="flex items-center justify-between text-[8px] text-slate-400 pb-2 border-b border-slate-100">
                    <span className="font-bold text-slate-700">Tool <span className="text-[#FF6B00]">Base</span></span>
                    <span>PDF · Image · Video · Write</span>
                    <span className="px-2 py-0.5 rounded bg-[#FF6B00] text-white">My Files</span>
                  </div>
                  <p className="mt-3.5 text-[11.5px] font-bold text-slate-800">
                    Remove the Background From an Image
                  </p>
                  <p className="text-[8px] text-slate-400">Easily Remove the Background from an image</p>
                  <div className="mt-3 flex-1 rounded-lg border border-slate-100 checkerboard-bg flex items-end justify-center overflow-hidden">
                    <svg viewBox="0 0 120 88" className="w-28 h-24">
                      <ellipse cx="60" cy="42" rx="34" ry="20" fill="#D5A667" />
                      <ellipse cx="60" cy="36" rx="22" ry="18" fill="#E3B97D" />
                      <circle cx="60" cy="54" r="17" fill="#F0C29E" />
                      <path d="M48 64 Q60 76 72 64 L78 88 L42 88 Z" fill="#8A6444" />
                    </svg>
                  </div>
                </div>
              </div>
              <div className="pt-6 px-1 pb-1">
                <h3 className="font-display text-[20px] font-bold text-[#1E2330] dark:text-white">
                  Background Remover
                </h3>
                <p className="mt-2 text-[14.5px] text-[#666E7C] dark:text-slate-400 min-h-[44px] leading-relaxed">
                  Remove or change the background on a photo
                </p>
                <span className="mt-4 inline-flex items-center gap-2 text-[14.5px] font-semibold text-[#FF6B00] group-hover:underline">
                  <span>Learn more</span>
                  <ArrowRight className="w-4 h-4 group-hover:translate-x-0.5 transition-transform" />
                </span>
              </div>
            </div>

            {/* Card 2: Photo Cleanup */}
            <div
              onClick={() => onSelectTool('photo-cleanup')}
              role="button"
              tabIndex={0}
              onKeyDown={(e) => e.key === 'Enter' && onSelectTool('photo-cleanup')}
              className="snap-start shrink-0 w-[84vw] max-w-[340px] sm:max-w-none sm:w-[375px] xl:w-[395px] bg-white dark:bg-[#161B22] rounded-2xl tinywow-card-shadow border border-slate-100 dark:border-slate-800 p-4 sm:p-5 cursor-pointer group hover:-translate-y-1 transition-transform"
            >
              <div className="h-[268px] rounded-xl bg-[#DDFDE3] dark:bg-[#153122] pt-7 px-5 overflow-hidden flex items-end justify-center">
                <div className="w-full h-full bg-white rounded-t-xl shadow-sm p-3.5 text-center flex flex-col">
                  <div className="flex items-center justify-between text-[8px] text-slate-400 pb-2 border-b border-slate-100">
                    <span className="font-bold text-slate-700">Tool <span className="text-[#FF6B00]">Base</span></span>
                    <span>PDF · Image · Video · Write</span>
                    <span className="px-2 py-0.5 rounded bg-[#FF6B00] text-white">My Files</span>
                  </div>
                  <p className="mt-3.5 text-[11.5px] font-bold text-slate-800">
                    Remove Objects From a Photo
                  </p>
                  <div className="mt-2.5 flex items-center gap-2 px-2">
                    <span className="text-[7px] text-slate-400">Brush size</span>
                    <div className="h-1.5 flex-1 rounded-full bg-orange-100 overflow-hidden">
                      <div className="w-2/5 h-full bg-[#FF6B00]" />
                    </div>
                    <span className="px-2 py-0.5 rounded bg-[#FF6B00] text-[7px] text-white">Remove</span>
                  </div>
                  <div className="mt-2.5 flex-1 rounded-lg overflow-hidden bg-[#1D6996] relative">
                    <svg viewBox="0 0 180 78" className="w-full h-full" preserveAspectRatio="none">
                      <rect width="180" height="78" fill="#1C6895" />
                      <circle cx="92" cy="48" r="16" fill="#FDE047" />
                      <path d="M0 78 Q40 42 75 68 T180 62 L180 78 Z" fill="#134D73" />
                      <circle cx="38" cy="22" r="2" fill="#BAE6FD" />
                      <circle cx="136" cy="18" r="2.5" fill="#BAE6FD" />
                    </svg>
                  </div>
                </div>
              </div>
              <div className="pt-6 px-1 pb-1">
                <h3 className="font-display text-[20px] font-bold text-[#1E2330] dark:text-white">
                  Photo Cleanup
                </h3>
                <p className="mt-2 text-[14.5px] text-[#666E7C] dark:text-slate-400 min-h-[44px] leading-relaxed">
                  Remove unwanted objects, watermarks, or items from an image
                </p>
                <span className="mt-4 inline-flex items-center gap-2 text-[14.5px] font-semibold text-[#FF6B00] group-hover:underline">
                  <span>Learn more</span>
                  <ArrowRight className="w-4 h-4 group-hover:translate-x-0.5 transition-transform" />
                </span>
              </div>
            </div>

            {/* Card 3: AI Image Studio */}
            <div
              onClick={() => onSelectTool('image-describer')}
              role="button"
              tabIndex={0}
              onKeyDown={(e) => e.key === 'Enter' && onSelectTool('image-describer')}
              className="snap-start shrink-0 w-[84vw] max-w-[340px] sm:max-w-none sm:w-[375px] xl:w-[395px] bg-white dark:bg-[#161B22] rounded-2xl tinywow-card-shadow border border-slate-100 dark:border-slate-800 p-4 sm:p-5 cursor-pointer group hover:-translate-y-1 transition-transform"
            >
              <div className="h-[268px] rounded-xl bg-[#FCDDFD] dark:bg-[#351B3A] pt-6 px-5 overflow-hidden flex items-end justify-center">
                <div className="w-full h-full bg-white rounded-t-xl shadow-sm p-3.5 flex flex-col">
                  <div className="flex items-center justify-between text-[8px] text-slate-400 pb-2 border-b border-slate-100">
                    <span className="font-bold text-slate-700">Tool <span className="text-[#FF6B00]">Base</span></span>
                    <span className="font-semibold text-slate-700">AI Image Studio</span>
                    <span className="px-2 py-0.5 rounded bg-[#FF6B00] text-white">AI</span>
                  </div>
                  <div className="mt-3 grid grid-cols-3 gap-2 flex-1">
                    <div className="rounded-md bg-gradient-to-br from-emerald-400 to-teal-600" />
                    <div className="rounded-md bg-gradient-to-br from-amber-300 to-orange-500" />
                    <div className="rounded-md bg-gradient-to-br from-violet-400 to-indigo-600" />
                    <div className="rounded-md bg-gradient-to-br from-sky-400 to-blue-600" />
                    <div className="rounded-md bg-gradient-to-br from-rose-400 to-pink-600" />
                    <div className="rounded-md bg-gradient-to-br from-lime-400 to-emerald-600" />
                  </div>
                </div>
              </div>
              <div className="pt-6 px-1 pb-1">
                <h3 className="font-display text-[20px] font-bold text-[#1E2330] dark:text-white">
                  AI Image Studio
                </h3>
                <p className="mt-2 text-[14.5px] text-[#666E7C] dark:text-slate-400 min-h-[44px] leading-relaxed">
                  Analyze, extract OCR text, and enhance images using AI
                </p>
                <span className="mt-4 inline-flex items-center gap-2 text-[14.5px] font-semibold text-[#FF6B00] group-hover:underline">
                  <span>Learn more</span>
                  <ArrowRight className="w-4 h-4 group-hover:translate-x-0.5 transition-transform" />
                </span>
              </div>
            </div>

            {/* Card 4: PDF Editor */}
            <div
              onClick={() => onSelectTool('edit-pdf')}
              role="button"
              tabIndex={0}
              onKeyDown={(e) => e.key === 'Enter' && onSelectTool('edit-pdf')}
              className="snap-start shrink-0 w-[84vw] max-w-[340px] sm:max-w-none sm:w-[375px] xl:w-[395px] bg-white dark:bg-[#161B22] rounded-2xl tinywow-card-shadow border border-slate-100 dark:border-slate-800 p-4 sm:p-5 cursor-pointer group hover:-translate-y-1 transition-transform"
            >
              <div className="h-[268px] rounded-xl bg-[#DCEBFF] dark:bg-[#192842] pt-6 px-5 overflow-hidden flex items-end justify-center">
                <div className="w-full h-full bg-white rounded-t-xl shadow-sm p-3.5 flex flex-col">
                  <div className="flex items-center justify-between text-[8px] text-slate-400 pb-2 border-b border-slate-100">
                    <span className="font-bold text-slate-700">Tool Base Edit PDF</span>
                    <span className="text-slate-400">Text · Sign · Stamp</span>
                  </div>
                  <div className="mt-3 flex gap-2.5 flex-1">
                    <div className="w-12 rounded bg-slate-100 p-1.5 space-y-1.5">
                      <div className="h-8 rounded bg-white border border-orange-400" />
                      <div className="h-8 rounded bg-white border border-slate-200" />
                    </div>
                    <div className="flex-1 rounded border border-slate-100 p-2.5 text-left space-y-2">
                      <div className="h-2.5 w-3/4 bg-slate-800 rounded-xs" />
                      <div className="h-2 w-full bg-slate-200 rounded-xs" />
                      <div className="h-2 w-5/6 bg-slate-200 rounded-xs" />
                      <div className="h-2 w-full bg-slate-200 rounded-xs" />
                      <div className="pt-3 flex justify-end">
                        <span className="text-[9px] font-bold text-[#FF6B00] italic">Signed ✓</span>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
              <div className="pt-6 px-1 pb-1">
                <h3 className="font-display text-[20px] font-bold text-[#1E2330] dark:text-white">
                  PDF Editor
                </h3>
                <p className="mt-2 text-[14.5px] text-[#666E7C] dark:text-slate-400 min-h-[44px] leading-relaxed">
                  Edit an existing PDF and download with no sign-up required
                </p>
                <span className="mt-4 inline-flex items-center gap-2 text-[14.5px] font-semibold text-[#FF6B00] group-hover:underline">
                  <span>Learn more</span>
                  <ArrowRight className="w-4 h-4 group-hover:translate-x-0.5 transition-transform" />
                </span>
              </div>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
