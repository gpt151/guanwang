"use client";

import { useEffect, useRef, useState } from "react";

import { useToast } from "./toast";

const MUSIC_LIST = ["/music/1.mp3", "/music/2.mp3", "/music/3.mp3", "/music/4.mp3"];

function pickRandomTrack() {
  return MUSIC_LIST[Math.floor(Math.random() * MUSIC_LIST.length)];
}

export function MusicToggle() {
  const [isPlaying, setIsPlaying] = useState(false);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const notify = useToast();

  useEffect(() => {
    const audio = new Audio();
    audio.preload = "none";

    const handleEnded = () => {
      audio.src = pickRandomTrack();
      void audio.play().catch(() => {
        setIsPlaying(false);
        notify("资源不存在或阻止自动播放");
      });
    };

    audio.addEventListener("ended", handleEnded);
    audioRef.current = audio;

    return () => {
      audio.removeEventListener("ended", handleEnded);
      audio.pause();
      audio.src = "";
      audioRef.current = null;
    };
  }, [notify]);

  const toggleMusic = async () => {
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
      audio.src = pickRandomTrack();
    }

    try {
      await audio.play();
      setIsPlaying(true);
      notify("正在播放背景音频");
    } catch {
      setIsPlaying(false);
      notify("资源不存在或阻止自动播放");
    }
  };

  return (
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
  );
}
