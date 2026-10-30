"use client";

import { useEffect, useRef, useState } from "react";

import { useToast } from "./toast";

type Song = {
  id: string;
  name: string;
  src: string;
};

const SONGS: Song[] = [
  { id: "1", name: "ANGEL", src: "/music/1.mp3" },
  { id: "2", name: "SacredPlaySecretPlace", src: "/music/2.mp3" },
  { id: "3", name: "星茶会", src: "/music/3.mp3" },
  { id: "4", name: "志铭", src: "/music/4.mp3" },
];

function pickRandomSong(): Song {
  return SONGS[Math.floor(Math.random() * SONGS.length)];
}

export function MusicToggle() {
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentSong, setCurrentSong] = useState<Song | null>(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const menuRef = useRef<HTMLDivElement | null>(null);
  const notify = useToast();

  useEffect(() => {
    const audio = new Audio();
    audio.preload = "none";

    const handleEnded = () => {
      const next = pickRandomSong();
      playSong(next);
    };

    audio.addEventListener("ended", handleEnded);
    audioRef.current = audio;

    return () => {
      audio.removeEventListener("ended", handleEnded);
      audio.pause();
      audio.src = "";
      audioRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [notify]);

  // 点击菜单外区域时关闭菜单
  useEffect(() => {
    if (!menuOpen) {
      return;
    }

    const handleClickOutside = (event: MouseEvent | TouchEvent) => {
      if (
        menuRef.current &&
        !menuRef.current.contains(event.target as Node)
      ) {
        setMenuOpen(false);
      }
    };

    document.addEventListener("mousedown", handleClickOutside);
    document.addEventListener("touchstart", handleClickOutside, { passive: true });
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
      document.removeEventListener("touchstart", handleClickOutside);
    };
  }, [menuOpen]);

  const playSong = (song: Song) => {
    const audio = audioRef.current;
    if (!audio) {
      return;
    }

    audio.src = song.src;
    setCurrentSong(song);
    void audio.play().then(
      () => {
        setIsPlaying(true);
      },
      () => {
        setIsPlaying(false);
        notify("资源不存在或阻止自动播放");
      },
    );
  };

  const toggleMusic = async () => {
    if (menuOpen) {
      setMenuOpen(false);
    }

    const audio = audioRef.current;
    if (!audio) {
      return;
    }

    if (isPlaying) {
      audio.pause();
      setIsPlaying(false);
      notify("音频已暂停");
      return;
    }

    if (!audio.src) {
      playSong(pickRandomSong());
      return;
    }

    try {
      await audio.play();
      setIsPlaying(true);
    } catch {
      setIsPlaying(false);
      notify("资源不存在或阻止自动播放");
    }
  };

  const selectSong = (song: Song) => {
    setMenuOpen(false);
    playSong(song);
  };

  return (
    <div className="relative" ref={menuRef}>
      <button
        type="button"
        onClick={() => void toggleMusic()}
        aria-label={isPlaying ? "暂停音乐" : "播放音乐"}
        aria-pressed={isPlaying}
        className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full border transition-all hover:scale-105 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-zinc-500 ${
          isPlaying
            ? "border-transparent bg-zinc-950 text-white dark:bg-white dark:text-zinc-950"
            : "border-black/[.08] bg-zinc-100 text-zinc-700 hover:bg-zinc-200 dark:border-white/[.145] dark:bg-white/[.05] dark:text-zinc-200 dark:hover:bg-white/[.1]"
        }`}
      >
        <svg
          width="18"
          height="18"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <path d="M9 18V5l12-2v13" />
          <circle cx="6" cy="18" r="3" />
          <circle cx="18" cy="16" r="3" />
        </svg>
      </button>

      {/* 选歌按钮：添加 data-badge 与 !h-4.5 !w-4.5 !min-h-0 !min-w-0 防止移动端 pointer: coarse 强制 44px 撑大遮盖主按钮 */}
      <button
        type="button"
        data-badge="true"
        data-no-min="true"
        onClick={(e) => {
          e.stopPropagation();
          setMenuOpen((open) => !open);
        }}
        aria-label="选择歌曲"
        aria-expanded={menuOpen}
        className="absolute -right-1 -top-1 z-10 flex !h-4.5 !w-4.5 !min-h-0 !min-w-0 items-center justify-center rounded-full border border-black/[.08] bg-zinc-100 text-zinc-500 shadow-xs transition-colors hover:bg-zinc-200 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-zinc-500 dark:border-white/[.145] dark:bg-white/[.15] dark:text-zinc-300 dark:hover:bg-white/[.2] sm:!h-4 sm:!w-4 before:absolute before:-inset-2.5 before:content-['']"
      >
        <svg
          width="10"
          height="10"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="3"
          strokeLinecap="round"
          aria-hidden="true"
          className={`transition-transform duration-200 ${menuOpen ? "rotate-180" : ""}`}
        >
          <polyline points="6 9 12 15 18 9" />
        </svg>
      </button>

      {/* 选歌下拉菜单 */}
      {menuOpen && (
        <div className="absolute bottom-full mb-2 right-0 z-20 w-40 overflow-hidden rounded-xl border border-black/[.08] bg-white py-1 shadow-lg dark:border-white/[.12] dark:bg-[#262624]">
          <div className="px-3 py-1.5 text-[10px] font-medium uppercase tracking-wide text-zinc-400 dark:text-zinc-500">
            选择曲目
          </div>
          {SONGS.map((song) => {
            const active = currentSong?.id === song.id;
            return (
              <button
                key={song.id}
                type="button"
                data-no-min="true"
                onClick={() => selectSong(song)}
                className={`flex w-full items-center justify-between px-3 py-2 text-left text-sm transition-colors hover:bg-black/[.03] focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-zinc-500 dark:hover:bg-white/[.05] ${
                  active
                    ? "font-medium text-zinc-950 dark:text-zinc-50"
                    : "text-zinc-600 dark:text-zinc-300"
                }`}
              >
                <span>{song.name}</span>
                {active && isPlaying && (
                  <span className="flex h-3 items-end gap-[2px]" aria-hidden="true">
                    <span className="w-[2px] animate-pulse bg-current" style={{ height: "6px" }} />
                    <span className="w-[2px] animate-pulse bg-current" style={{ height: "10px", animationDelay: "0.2s" }} />
                    <span className="w-[2px] animate-pulse bg-current" style={{ height: "8px", animationDelay: "0.4s" }} />
                  </span>
                )}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
