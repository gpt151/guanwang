"use client";

import { useState } from "react";

export function Announcement({ content }: { content: string }) {
  const [dismissed, setDismissed] = useState(false);

  if (!content || dismissed) {
    return null;
  }

  return (
    <div className="relative flex w-full items-start gap-3 rounded-2xl border border-accent/20 bg-accent/[.06] px-4 py-3 text-sm leading-relaxed text-zinc-700 dark:border-accent/25 dark:bg-accent/[.08] dark:text-zinc-200">
      {/* 小喇叭图标 */}
      <svg
        className="mt-0.5 h-4 w-4 shrink-0 text-accent"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
      >
        <path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9" />
        <path d="M13.73 21a2 2 0 0 1-3.46 0" />
      </svg>
      <p className="min-w-0 flex-1 whitespace-pre-wrap break-words">
        {content}
      </p>
      <button
        type="button"
        onClick={() => setDismissed(true)}
        aria-label="关闭公告"
        className="mt-0.5 shrink-0 rounded-full p-0.5 text-zinc-400 transition-colors hover:text-zinc-700 dark:text-zinc-500 dark:hover:text-zinc-200"
      >
        <svg
          className="h-3.5 w-3.5"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2.5"
          strokeLinecap="round"
          aria-hidden="true"
        >
          <line x1="18" y1="6" x2="6" y2="18" />
          <line x1="6" y1="6" x2="18" y2="18" />
        </svg>
      </button>
    </div>
  );
}
