import React from 'react';
import { ArrowLeft } from 'lucide-react';
import { InfoPageId } from '../types';

interface InfoPageProps {
  pageId: InfoPageId;
  onGoHome: () => void;
}

export function InfoPage({ pageId, onGoHome }: InfoPageProps) {

  return (
    <div className="min-h-[70vh] bg-[#F8FAFC] dark:bg-[#0F141D] py-12">
      <div className="max-w-3xl mx-auto px-4 sm:px-6">
        <button
          type="button"
          onClick={onGoHome}
          className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#FF6B00] hover:underline mb-6"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Back to Home</span>
        </button>

        <div className="bg-white dark:bg-[#161B22] border border-slate-200 dark:border-slate-800 rounded-2xl p-8 sm:p-10 space-y-6">
          {pageId === 'privacy' && (
            <>
              <h1 className="font-display text-3xl font-extrabold text-[#1E2330] dark:text-white">
                Privacy Policy
              </h1>
              <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                Your privacy is fundamental to Tool Base. We built our entire PDF, Image, Video, ZIP, and File conversion suite to run directly inside your web browser whenever possible—meaning your documents never leave your computer.
              </p>
              <div className="space-y-3 text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                <h2 className="font-display text-lg font-bold text-[#1E2330] dark:text-white">
                  1-Hour Automatic File Removal
                </h2>
                <p>
                  Any processed output stored in your temporary My Files drawer is automatically purged after 60 minutes (or immediately when you click Delete or close your browser session).
                </p>
                <h2 className="font-display text-lg font-bold text-[#1E2330] dark:text-white pt-2">
                  Zero Ads &amp; Zero Tracking Networks
                </h2>
                <p>
                  This edition of Tool Base operates completely ad-free. We do not embed third-party ad networks, retargeting pixels, or intrusive popups.
                </p>
              </div>
            </>
          )}

          {pageId === 'tos' && (
            <>
              <h1 className="font-display text-3xl font-extrabold text-[#1E2330] dark:text-white">
                Terms of Service
              </h1>
              <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                Tool Base provides free online document, image, video, AI writing, and data conversion tools for personal, educational, and commercial workflows without requiring registration.
              </p>
              <div className="space-y-3 text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                <h2 className="font-display text-lg font-bold text-[#1E2330] dark:text-white">
                  Ownership of Your Content
                </h2>
                <p>
                  You retain 100% ownership and copyright over every file you upload, convert, or generate using Tool Base tools.
                </p>
                <h2 className="font-display text-lg font-bold text-[#1E2330] dark:text-white pt-2">
                  Responsible Use
                </h2>
                <p>
                  Please ensure you have the necessary rights to process any documents, images, or media files you edit on the platform.
                </p>
              </div>
            </>
          )}

          {pageId === 'about' && (
            <>
              <h1 className="font-display text-3xl font-extrabold text-[#1E2330] dark:text-white">
                About Tool Base
              </h1>
              <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                Tool Base was created with one straightforward mission: make everyday file problems—merging PDFs, removing image backgrounds, trimming videos, splitting CSVs, and polishing writing—fast, simple, and free for everyone.
              </p>
              <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                Every tool on this site is built to run cleanly with zero ads, zero paywalls, and full light and dark mode support.
              </p>
            </>
          )}

          {pageId === 'blog' && (
            <>
              <h1 className="font-display text-3xl font-extrabold text-[#1E2330] dark:text-white">
                Tool Base Guides &amp; Blog
              </h1>
              <div className="divide-y divide-slate-200 dark:divide-slate-800">
                {[
                  {
                    title: 'How to Compress PDF Files Without Losing Readability',
                    date: 'March 2026',
                    summary:
                      'Learn when to choose lossless stream optimization vs. image re-encoding to cut PDF sizes by up to 75%.',
                  },
                  {
                    title: 'Removing Image Backgrounds Cleanly Right in Your Browser',
                    date: 'February 2026',
                    summary:
                      'Tips on edge tolerance, feathering, and choosing transparent vs. solid backdrops for product photos.',
                  },
                  {
                    title: 'Splitting Large CSV & Excel Exports for Faster Imports',
                    date: 'January 2026',
                    summary:
                      'Break massive spreadsheets into clean row-limited chunks packaged automatically in a single ZIP archive.',
                  },
                ].map((post) => (
                  <article key={post.title} className="py-5 first:pt-2">
                    <p className="text-xs text-slate-400">{post.date}</p>
                    <h2 className="mt-1 font-display text-lg font-bold text-[#1E2330] dark:text-white">
                      {post.title}
                    </h2>
                    <p className="mt-1.5 text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                      {post.summary}
                    </p>
                  </article>
                ))}
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
