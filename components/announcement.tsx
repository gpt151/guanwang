"use client";

import { useEffect, useState } from "react";

export function Announcement({
  initialContent = "",
}: {
  initialContent?: string;
}) {
  const [content, setContent] = useState(initialContent);
  const [isOpen, setIsOpen] = useState(false);
  const [hasInitialized, setHasInitialized] = useState(false);

  // 从服务端 API 获取最新公告（确保后台刚保存后首页无须重构也能立即拿到）
  useEffect(() => {
    let ignore = false;
    const fetchLatest = async () => {
      try {
        const res = await fetch("/api/announcement", { cache: "no-store" });
        if (!res.ok) return;
        const data = (await res.json()) as { announcement?: string };
        const latest = (data.announcement ?? "").trim();
        if (!ignore) {
          setContent(latest);
          if (latest) {
            // 检查当前会话是否已手动关闭过该内容的弹窗
            const dismissed = sessionStorage.getItem(
              `dismissed_announcement_${encodeURIComponent(latest)}`,
            );
            if (!dismissed) {
              setIsOpen(true);
            }
          } else {
            setIsOpen(false);
          }
          setHasInitialized(true);
        }
      } catch {
        if (!ignore && initialContent.trim()) {
          const dismissed = sessionStorage.getItem(
            `dismissed_announcement_${encodeURIComponent(initialContent.trim())}`,
          );
          if (!dismissed) {
            setIsOpen(true);
          }
          setHasInitialized(true);
        }
      }
    };

    void fetchLatest();
    return () => {
      ignore = true;
    };
  }, [initialContent]);

  // 如果初始有内容且尚未弹窗，立即展示弹窗（避免等待 fetch 的瞬间空白）
  useEffect(() => {
    if (initialContent.trim() && !hasInitialized) {
      const dismissed = sessionStorage.getItem(
        `dismissed_announcement_${encodeURIComponent(initialContent.trim())}`,
      );
      if (!dismissed) {
        setIsOpen(true);
      }
    }
  }, [initialContent, hasInitialized]);

  // ESC 键关闭弹窗
  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        closeModal();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isOpen, content]);

  const closeModal = () => {
    setIsOpen(false);
    if (content) {
      try {
        sessionStorage.setItem(
          `dismissed_announcement_${encodeURIComponent(content)}`,
          "true",
        );
      } catch {
        // 忽略 storage 配额错误
      }
    }
  };

  const openModal = () => {
    setIsOpen(true);
  };

  if (!content) {
    return null;
  }

  return (
    <>
      {/* 首页右下角常驻悬浮入口：方便用户关闭后随时再次查看公告 */}
      {!isOpen && (
        <aside aria-label="公告入口" className="fixed bottom-5 right-5 z-40 sm:bottom-6 sm:right-6">
          <button
            type="button"
            onClick={openModal}
            className="group relative flex items-center gap-2 rounded-full border border-black/[.08] bg-white/90 px-4 py-2.5 text-xs font-medium text-zinc-800 shadow-[0_4px_20px_rgba(0,0,0,0.12)] backdrop-blur-md transition-all hover:-translate-y-0.5 hover:bg-white hover:shadow-[0_6px_24px_rgba(0,0,0,0.16)] active:scale-95 dark:border-white/[.15] dark:bg-[#262624]/90 dark:text-zinc-200 dark:hover:bg-[#2d2c2a]"
            title="查看网站公告"
          >
            {/* 呼吸脉冲指示点 */}
            <span className="relative flex h-2 w-2">
              <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-accent opacity-75" />
              <span className="relative inline-flex h-2 w-2 rounded-full bg-accent" />
            </span>
            <span className="flex items-center gap-1.5">
              <svg
                className="h-3.5 w-3.5 text-accent"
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
              <span>站点公告</span>
            </span>
          </button>
        </aside>
      )}

      {/* 首页弹窗模态框 (Modal Popup) */}
      {isOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="announcement-modal-title"
          className="fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-6"
        >
          {/* 背景遮罩 */}
          <div
            className="fixed inset-0 bg-black/60 backdrop-blur-sm transition-opacity"
            onClick={closeModal}
            aria-hidden="true"
          />

          {/* 弹窗主体卡片 */}
          <div className="relative z-10 flex w-full max-w-md flex-col overflow-hidden rounded-3xl border border-black/[.08] bg-white p-6 shadow-2xl transition-all dark:border-white/[.12] dark:bg-[#262624] sm:p-7">
            {/* 顶部标题栏 */}
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-accent/15 text-accent ring-1 ring-accent/25">
                  <svg
                    className="h-5 w-5"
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
                </div>
                <div>
                  <h2
                    id="announcement-modal-title"
                    className="font-serif text-lg font-semibold tracking-tight text-zinc-950 dark:text-zinc-50 sm:text-xl"
                  >
                    网站公告
                  </h2>
                  <p className="text-xs text-zinc-400 dark:text-zinc-500">
                    最新通知与动态
                  </p>
                </div>
              </div>

              {/* 右上角关闭按钮 */}
              <button
                type="button"
                onClick={closeModal}
                aria-label="关闭公告"
                className="rounded-full p-2 text-zinc-400 transition-colors hover:bg-zinc-100 hover:text-zinc-700 dark:text-zinc-500 dark:hover:bg-white/[.08] dark:hover:text-zinc-200"
              >
                <svg
                  className="h-4 w-4"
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

            {/* 公告正文内容（支持 HTML 富文本渲染） */}
            <div className="mt-5 max-h-[55vh] overflow-y-auto pr-1">
              <div
                className="whitespace-pre-wrap break-words rounded-2xl bg-zinc-50 p-4 text-sm leading-relaxed text-zinc-700 dark:bg-white/[.04] dark:text-zinc-200 [&_a]:font-medium [&_a]:text-accent [&_a]:underline [&_a]:underline-offset-2 hover:[&_a]:opacity-80 [&_b]:font-semibold [&_strong]:font-semibold [&_h1]:text-lg [&_h1]:font-bold [&_h2]:text-base [&_h2]:font-bold [&_h3]:text-sm [&_h3]:font-bold [&_img]:my-2 [&_img]:max-w-full [&_img]:rounded-xl [&_ul]:my-2 [&_ul]:list-disc [&_ul]:pl-5 [&_ol]:my-2 [&_ol]:list-decimal [&_ol]:pl-5 [&_blockquote]:my-2 [&_blockquote]:border-l-2 [&_blockquote]:border-accent/40 [&_blockquote]:pl-3 [&_blockquote]:italic [&_code]:rounded [&_code]:bg-zinc-200/60 [&_code]:px-1.5 [&_code]:py-0.5 [&_code]:font-mono [&_code]:text-xs dark:[&_code]:bg-white/10"
                dangerouslySetInnerHTML={{ __html: content }}
              />
            </div>

            {/* 底部操作区 */}
            <div className="mt-6 flex flex-col gap-2">
              <button
                type="button"
                onClick={closeModal}
                className="w-full rounded-full bg-zinc-950 py-3 text-sm font-medium text-white shadow-sm transition-all hover:opacity-90 active:scale-[0.98] dark:bg-white dark:text-zinc-950"
              >
                我知道了
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
