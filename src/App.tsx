import React, { useCallback, useEffect, useState } from 'react';
import { ChevronUp } from 'lucide-react';
import { CATEGORY_MAP, TOOL_MAP } from './data/tools';
import { AppView, InfoPageId, SavedFileRecord, ToolCategoryId, ToolItem } from './types';
import { createSavedFile } from './utils/myFiles';
import { Header } from './components/Header';
import { HomePage } from './components/HomePage';
import { CategoryPage } from './components/CategoryPage';
import { ToolPage } from './components/ToolPage';
import { Footer } from './components/Footer';
import { SearchModal } from './components/SearchModal';
import { MyFilesDrawer } from './components/MyFilesDrawer';
import { InfoPage } from './components/InfoPage';

function parseHashToView(): AppView {
  const hash = window.location.hash.replace(/^#\/?/, '');
  if (!hash) return { type: 'home' };
  const [section, slug] = hash.split('/');
  if (section === 'category' && slug && slug in CATEGORY_MAP) {
    return { type: 'category', categoryId: slug as ToolCategoryId };
  }
  if (section === 'tool' && slug && slug in TOOL_MAP) {
    return { type: 'tool', toolId: slug };
  }
  if (
    section === 'info' &&
    (slug === 'privacy' || slug === 'tos' || slug === 'about' || slug === 'blog')
  ) {
    return { type: 'info', pageId: slug };
  }
  return { type: 'home' };
}

export default function App() {
  const [view, setView] = useState<AppView>(() => parseHashToView());
  const [darkMode, setDarkMode] = useState<boolean>(() => {
    try {
      return localStorage.getItem('tinywow-theme') === 'dark';
    } catch {
      return false;
    }
  });
  const [searchOpen, setSearchOpen] = useState(false);
  const [myFilesOpen, setMyFilesOpen] = useState(false);
  const [savedFiles, setSavedFiles] = useState<SavedFileRecord[]>([]);
  const [showScrollTop, setShowScrollTop] = useState(false);

  useEffect(() => {
    const onScroll = () => setShowScrollTop(window.scrollY > 260);
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  // Sync dark mode class on <html>
  useEffect(() => {
    document.documentElement.classList.toggle('dark', darkMode);
    try {
      localStorage.setItem('tinywow-theme', darkMode ? 'dark' : 'light');
    } catch {
      // ignore storage errors
    }
  }, [darkMode]);

  // Listen to browser hash navigation
  useEffect(() => {
    const onHashChange = () => {
      setView(parseHashToView());
      window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
    };
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, []);

  // Global Cmd+K / Ctrl+K shortcut and Escape handler
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setSearchOpen((v) => !v);
      } else if (e.key === 'Escape') {
        setSearchOpen(false);
        setMyFilesOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  // Automatic 1-hour expiry purge for My Files
  useEffect(() => {
    const interval = window.setInterval(() => {
      const now = Date.now();
      setSavedFiles((prev) => {
        const kept: SavedFileRecord[] = [];
        for (const f of prev) {
          if (f.expiresAt <= now) {
            URL.revokeObjectURL(f.downloadUrl);
          } else {
            kept.push(f);
          }
        }
        return kept.length === prev.length ? prev : kept;
      });
    }, 30_000);
    return () => window.clearInterval(interval);
  }, []);

  const navigate = useCallback((nextView: AppView) => {
    setView(nextView);
    if (nextView.type === 'home') {
      window.location.hash = '#/';
    } else if (nextView.type === 'category') {
      window.location.hash = `#/category/${nextView.categoryId}`;
    } else if (nextView.type === 'tool') {
      window.location.hash = `#/tool/${nextView.toolId}`;
    } else if (nextView.type === 'info') {
      window.location.hash = `#/info/${nextView.pageId}`;
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  const handleGoHome = useCallback(() => navigate({ type: 'home' }), [navigate]);
  const handleSelectCategory = useCallback(
    (categoryId: ToolCategoryId) => navigate({ type: 'category', categoryId }),
    [navigate]
  );
  const handleSelectTool = useCallback(
    (toolId: string) => {
      if (toolId in TOOL_MAP) navigate({ type: 'tool', toolId });
    },
    [navigate]
  );
  const handleOpenInfo = useCallback(
    (pageId: InfoPageId) => navigate({ type: 'info', pageId }),
    [navigate]
  );

  const handleFileProduced = useCallback((blob: Blob, fileName: string, tool: ToolItem) => {
    const record = createSavedFile({
      blob,
      fileName,
      toolId: tool.id,
      toolName: tool.name,
      category: tool.category,
    });
    setSavedFiles((prev) => [record, ...prev].slice(0, 30));
  }, []);

  const handleRemoveFile = useCallback((id: string) => {
    setSavedFiles((prev) => {
      const target = prev.find((f) => f.id === id);
      if (target) URL.revokeObjectURL(target.downloadUrl);
      return prev.filter((f) => f.id !== id);
    });
  }, []);

  const handleClearAllFiles = useCallback(() => {
    setSavedFiles((prev) => {
      prev.forEach((f) => URL.revokeObjectURL(f.downloadUrl));
      return [];
    });
  }, []);

  const activeCategory: ToolCategoryId | null =
    view.type === 'category'
      ? view.categoryId
      : view.type === 'tool'
        ? TOOL_MAP[view.toolId]?.category ?? null
        : null;

  return (
    <div className="min-h-screen flex flex-col overflow-x-hidden bg-white dark:bg-[#0D1117] text-[#1E2330] dark:text-[#F1F5F9]">
      <Header
        isHome={view.type === 'home'}
        activeCategory={activeCategory}
        darkMode={darkMode}
        savedFilesCount={savedFiles.length}
        onToggleDarkMode={() => setDarkMode((v) => !v)}
        onGoHome={handleGoHome}
        onSelectCategory={handleSelectCategory}
        onSelectTool={handleSelectTool}
        onOpenSearch={() => setSearchOpen(true)}
        onOpenMyFiles={() => setMyFilesOpen(true)}
      />

      <main className="flex-1">
        {view.type === 'home' && (
          <HomePage
            onSelectCategory={handleSelectCategory}
            onSelectTool={handleSelectTool}
          />
        )}

        {view.type === 'category' && (
          <CategoryPage
            categoryId={view.categoryId}
            onGoHome={handleGoHome}
            onSelectCategory={handleSelectCategory}
            onSelectTool={handleSelectTool}
          />
        )}

        {view.type === 'tool' && TOOL_MAP[view.toolId] && (
          <ToolPage
            tool={TOOL_MAP[view.toolId]}
            onGoHome={handleGoHome}
            onSelectCategory={handleSelectCategory}
            onSelectTool={handleSelectTool}
            onFileProduced={handleFileProduced}
          />
        )}

        {view.type === 'info' && (
          <InfoPage pageId={view.pageId} onGoHome={handleGoHome} />
        )}
      </main>

      <Footer
        onGoHome={handleGoHome}
        onSelectCategory={handleSelectCategory}
        onSelectTool={handleSelectTool}
        onOpenInfo={handleOpenInfo}
      />

      {showScrollTop && (
        <button
          type="button"
          onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
          aria-label="Scroll to top"
          className="fixed bottom-4 right-4 sm:bottom-6 sm:right-6 z-30 w-11 h-11 sm:w-12 sm:h-12 rounded-full bg-[#FF6B00] hover:bg-[#E65A00] text-white shadow-lg flex items-center justify-center transition-transform hover:-translate-y-0.5"
        >
          <ChevronUp className="w-5 h-5" />
        </button>
      )}

      <SearchModal
        open={searchOpen}
        onClose={() => setSearchOpen(false)}
        onSelectTool={handleSelectTool}
      />

      <MyFilesDrawer
        open={myFilesOpen}
        files={savedFiles}
        onClose={() => setMyFilesOpen(false)}
        onRemoveFile={handleRemoveFile}
        onClearAll={handleClearAllFiles}
      />
    </div>
  );
}
