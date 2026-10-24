"use client";

import { useState } from "react";

export function Hitokoto({ initialQuote }: { initialQuote: string }) {
  const [quote, setQuote] = useState(initialQuote);
  const [isLoading, setIsLoading] = useState(false);

  const refreshQuote = async () => {
    if (isLoading) {
      return;
    }

    setIsLoading(true);

    try {
      const response = await fetch("/api/hitokoto", { cache: "no-store" });

      if (response.ok) {
        const data: { hitokoto?: string } = await response.json();

        if (data.hitokoto?.trim()) {
          setQuote(data.hitokoto.trim());
        }
      }
    } catch {
      // 请求失败时保留当前一言
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <button
      type="button"
      onClick={() => void refreshQuote()}
      title="点击换一句"
      aria-label="换一句一言"
      className="group max-w-full cursor-pointer rounded-2xl border border-black/[.06] bg-zinc-100 px-3 py-2 font-serif text-[0.8125rem] leading-relaxed text-zinc-600 transition-colors hover:bg-zinc-200/70 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent dark:border-white/[.08] dark:bg-white/[.06] dark:text-zinc-300 dark:hover:bg-white/[.1] sm:px-4 sm:py-2.5 sm:text-[0.875rem]"
    >
      <span className="inline-flex items-center gap-1.5">
        <span className={isLoading ? "animate-pulse" : undefined}>{quote}</span>
        <svg
          className={`h-3 w-3 shrink-0 text-zinc-400 transition-transform group-hover:rotate-90 dark:text-zinc-500 ${
            isLoading ? "animate-spin" : undefined
          }`}
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <path d="M21 12a9 9 0 1 1-2.64-6.36" />
          <polyline points="21 3 21 9 15 9" />
        </svg>
      </span>
    </button>
  );
}
