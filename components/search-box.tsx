"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";

import { useToast } from "./toast";

const SEARCH_ENGINES = [
  { label: "必应", query: "https://www.bing.com/search?q=" },
  { label: "谷歌", query: "https://www.google.com/search?q=" },
  { label: "百度", query: "https://www.baidu.com/s?wd=" },
  { label: "GitHub", query: "https://github.com/search?type=repositories&q=" },
] as const;

const ENGINE_STORAGE_KEY = "search-engine";

function subscribeToStorage(callback: () => void) {
  window.addEventListener("storage", callback);
  return () => {
    window.removeEventListener("storage", callback);
  };
}

function getStoredEngineIndex(): number {
  try {
    const stored = localStorage.getItem(ENGINE_STORAGE_KEY);
    const index = SEARCH_ENGINES.findIndex(
      (engine) => engine.label === stored,
    );

    return index >= 0 ? index : 0;
  } catch {
    return 0;
  }
}

export function SearchBox() {
  const storedIndex = useSyncExternalStore(
    subscribeToStorage,
    getStoredEngineIndex,
    () => 0,
  );
  const [selectedIndex, setSelectedIndex] = useState<number | null>(null);
  const engineIndex = selectedIndex ?? storedIndex;
  const [searchQuery, setSearchQuery] = useState("");
  const inputRef = useRef<HTMLInputElement | null>(null);
  const notify = useToast();

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;

      if (
        event.key === "/" &&
        !event.ctrlKey &&
        !event.metaKey &&
        !event.altKey &&
        !(target?.tagName === "INPUT" || target?.tagName === "TEXTAREA" || target?.isContentEditable)
      ) {
        event.preventDefault();
        inputRef.current?.focus();
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => {
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, []);

  const selectEngine = (index: number) => {
    setSelectedIndex(index);

    try {
      localStorage.setItem(ENGINE_STORAGE_KEY, SEARCH_ENGINES[index].label);
    } catch {
      // 忽略存储失败
    }
  };

  const handleSearch = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();

    const query = searchQuery.trim();

    if (!query) {
      notify("请输入搜索内容");
      return;
    }

    window.open(
      `${SEARCH_ENGINES[engineIndex].query}${encodeURIComponent(query)}`,
      "_blank",
      "noopener,noreferrer",
    );
    setSearchQuery("");
  };

  return (
    <form
      onSubmit={handleSearch}
      className="flex items-center gap-1.5 rounded-full border border-black/[.08] bg-white p-1 pl-3 shadow-[0_2px_16px_rgba(60,50,30,0.06)] transition focus-within:border-accent/60 dark:border-white/[.12] dark:bg-[#262624] dark:shadow-[0_2px_16px_rgba(0,0,0,0.4)] dark:focus-within:border-accent/70 sm:gap-2 sm:p-1.5 sm:pl-4"
    >
      <svg
        className="h-4 w-4 shrink-0 text-zinc-400"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2.2"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
      >
        <circle cx="11" cy="11" r="8" />
        <line x1="21" y1="21" x2="16.65" y2="16.65" />
      </svg>
      <select
        value={engineIndex}
        onChange={(event) => selectEngine(Number(event.target.value))}
        aria-label="选择搜索引擎"
        className="shrink-0 cursor-pointer appearance-none bg-transparent py-1 text-xs font-medium text-zinc-500 outline-none dark:text-zinc-400"
      >
        {SEARCH_ENGINES.map((engine, index) => (
          <option key={engine.label} value={index} className="text-zinc-950">
            {engine.label}
          </option>
        ))}
      </select>
      <input
        ref={inputRef}
        type="text"
        placeholder="搜索…"
        value={searchQuery}
        onChange={(event) => setSearchQuery(event.target.value)}
        autoComplete="off"
        aria-label="搜索关键字"
        className="min-w-0 flex-1 bg-transparent text-sm text-zinc-950 outline-none placeholder:text-zinc-400 dark:text-zinc-50"
      />
      <button
        type="submit"
        className="shrink-0 rounded-full bg-accent px-3 py-1.5 text-xs font-medium text-white transition-colors hover:bg-accent-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent sm:px-4 sm:py-2"
      >
        搜索
      </button>
    </form>
  );
}
