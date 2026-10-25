"use client";

import { useEffect, useState } from "react";

import type { BlogPost } from "@/lib/store";

const VISIBLE_COUNT = 5;

function formatDate(timestamp: number): string {
  const date = new Date(timestamp);
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function formatDateTime(timestamp: number): string {
  const date = new Date(timestamp);
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  const hh = String(date.getHours()).padStart(2, "0");
  const mm = String(date.getMinutes()).padStart(2, "0");
  return `${y}-${m}-${d} ${hh}:${mm}`;
}

export function BlogSection({
  initialPosts = [],
}: {
  initialPosts?: BlogPost[];
}) {
  const [posts, setPosts] = useState<BlogPost[]>(initialPosts);
  const [activePostId, setActivePostId] = useState<number | null>(null);
  const [expanded, setExpanded] = useState(false);

  // 同步 URL 参数（?post=xxx 或 #post-xxx）支持直接定位到某篇文章阅读
  useEffect(() => {
    const handleUrlState = () => {
      const searchParams = new URLSearchParams(window.location.search);
      const postParam = searchParams.get("post");
      const hash = window.location.hash;

      if (postParam && !Number.isNaN(Number(postParam))) {
        setActivePostId(Number(postParam));
      } else if (hash.startsWith("#post-")) {
        const id = Number(hash.replace("#post-", ""));
        if (!Number.isNaN(id)) {
          setActivePostId(id);
        }
      } else {
        setActivePostId(null);
      }
    };

    handleUrlState();
    window.addEventListener("popstate", handleUrlState);
    return () => window.removeEventListener("popstate", handleUrlState);
  }, []);

  // 如果初始数据为空，尝试从客户端获取
  useEffect(() => {
    if (initialPosts.length === 0) {
      fetch("/api/blog")
        .then((res) => res.json())
        .then((data: { posts?: BlogPost[] }) => {
          if (Array.isArray(data.posts)) {
            setPosts(data.posts);
          }
        })
        .catch(() => {
          /* 忽略加载失败 */
        });
    }
  }, [initialPosts.length]);

  const activePost =
    activePostId !== null ? posts.find((p) => p.id === activePostId) : null;

  const handleOpenPost = (id: number) => {
    setActivePostId(id);
    const newUrl = `/?post=${id}#blog`;
    window.history.pushState({ postId: id }, "", newUrl);

    // 平滑滚动到文章区域顶部
    const element = document.getElementById("blog");
    if (element) {
      element.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  };

  const handleBackToList = () => {
    setActivePostId(null);
    window.history.pushState(null, "", "/#blog");

    const element = document.getElementById("blog");
    if (element) {
      element.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  };

  const visiblePosts = expanded ? posts : posts.slice(0, VISIBLE_COUNT);
  const hiddenCount = posts.length - visiblePosts.length;

  return (
    <div className="flex flex-col p-3 sm:p-4">
      {/* 顶栏：标题与状态 */}
      <div className="mb-3 flex items-center justify-between border-b border-black/[.06] pb-2.5 dark:border-white/[.08]">
        <div className="flex items-center gap-2">
          <span className="text-xs font-medium text-zinc-400 dark:text-zinc-500">
            {activePost ? "文章正文" : "个人博客"}
          </span>
          {posts.length > 0 && !activePost && (
            <span className="rounded-full bg-black/[.04] px-2 py-0.5 text-[10px] font-medium text-zinc-500 dark:bg-white/[.06] dark:text-zinc-400">
              {posts.length} 篇
            </span>
          )}
        </div>

        {activePost && (
          <button
            type="button"
            onClick={handleBackToList}
            className="group flex items-center gap-1 text-xs font-medium text-zinc-500 transition-colors hover:text-zinc-950 dark:text-zinc-400 dark:hover:text-zinc-50"
          >
            <svg
              className="h-3.5 w-3.5 transition-transform group-hover:-translate-x-0.5"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              aria-hidden="true"
            >
              <polyline points="15 18 9 12 15 6" />
            </svg>
            <span>返回列表</span>
          </button>
        )}
      </div>

      {/* 模式一：文章阅读模式 */}
      {activePost ? (
        <article className="animate-fadeIn flex flex-col py-2">
          <header className="mb-4">
            <h2 className="mb-2 font-serif text-xl font-bold leading-snug tracking-tight text-zinc-950 dark:text-zinc-50 sm:text-2xl">
              {activePost.title}
            </h2>
            <div className="flex flex-wrap items-center gap-3 text-[11px] text-zinc-400 dark:text-zinc-500">
              <time dateTime={new Date(activePost.createdAt).toISOString()}>
                发布于 {formatDateTime(activePost.createdAt)}
              </time>
              {activePost.updatedAt > activePost.createdAt + 60000 && (
                <span className="flex items-center gap-1">
                  <span className="inline-block h-1 w-1 rounded-full bg-zinc-300 dark:bg-zinc-600" />
                  编辑于 {formatDateTime(activePost.updatedAt)}
                </span>
              )}
            </div>
          </header>

          <div
            className="prose-custom whitespace-pre-wrap break-words text-[14px] leading-relaxed text-zinc-700 dark:text-zinc-300
              [&_a]:font-medium [&_a]:text-accent [&_a]:underline [&_a]:underline-offset-2 hover:[&_a]:opacity-80
              [&_b]:font-semibold [&_strong]:font-semibold
              [&_h1]:mt-6 [&_h1]:mb-3 [&_h1]:text-lg [&_h1]:font-bold [&_h1]:text-zinc-950 dark:[&_h1]:text-zinc-50
              [&_h2]:mt-5 [&_h2]:mb-2 [&_h2]:text-base [&_h2]:font-bold [&_h2]:text-zinc-950 dark:[&_h2]:text-zinc-50
              [&_h3]:mt-4 [&_h3]:mb-2 [&_h3]:text-sm [&_h3]:font-bold [&_h3]:text-zinc-950 dark:[&_h3]:text-zinc-50
              [&_img]:my-3 [&_img]:max-w-full [&_img]:rounded-xl [&_img]:shadow-sm
              [&_ul]:my-2.5 [&_ul]:list-disc [&_ul]:pl-5
              [&_ol]:my-2.5 [&_ol]:list-decimal [&_ol]:pl-5
              [&_li]:my-1
              [&_blockquote]:my-3 [&_blockquote]:border-l-[3px] [&_blockquote]:border-accent/40 [&_blockquote]:pl-3 [&_blockquote]:italic [&_blockquote]:text-zinc-500 dark:[&_blockquote]:text-zinc-400
              [&_code]:rounded [&_code]:bg-zinc-200/60 [&_code]:px-1.5 [&_code]:py-0.5 [&_code]:font-mono [&_code]:text-xs dark:[&_code]:bg-white/10
              [&_pre]:my-3 [&_pre]:overflow-x-auto [&_pre]:rounded-xl [&_pre]:bg-zinc-900 [&_pre]:p-3.5 [&_pre]:text-xs [&_pre]:text-zinc-200 dark:[&_pre]:bg-zinc-800
              [&_pre_code]:bg-transparent [&_pre_code]:p-0
              [&_hr]:my-6 [&_hr]:border-zinc-200 dark:[&_hr]:border-zinc-800
              [&_table]:my-3 [&_table]:w-full [&_table]:border-collapse
              [&_th]:border [&_th]:border-zinc-200 [&_th]:bg-zinc-100 [&_th]:px-2.5 [&_th]:py-1.5 [&_th]:text-left [&_th]:text-xs [&_th]:font-semibold dark:[&_th]:border-zinc-700 dark:[&_th]:bg-zinc-800
              [&_td]:border [&_td]:border-zinc-200 [&_td]:px-2.5 [&_td]:py-1.5 [&_td]:text-xs dark:[&_td]:border-zinc-700"
            dangerouslySetInnerHTML={{ __html: activePost.content }}
          />

          <div className="mt-8 flex items-center justify-between border-t border-black/[.06] pt-4 dark:border-white/[.08]">
            <button
              type="button"
              onClick={handleBackToList}
              className="inline-flex items-center gap-1.5 rounded-full border border-black/[.08] bg-zinc-100 px-3.5 py-1.5 text-xs font-medium text-zinc-700 transition-colors hover:bg-zinc-200 dark:border-white/[.12] dark:bg-white/[.05] dark:text-zinc-300 dark:hover:bg-white/[.1]"
            >
              <svg
                className="h-3.5 w-3.5"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                aria-hidden="true"
              >
                <polyline points="15 18 9 12 15 6" />
              </svg>
              返回文章列表
            </button>
            <span className="text-[10px] text-zinc-400 dark:text-zinc-500">
              Youzai の博客
            </span>
          </div>
        </article>
      ) : (
        /* 模式二：文章列表模式 */
        <div className="flex flex-col gap-2.5">
          {posts.length === 0 ? (
            <div className="py-6 text-center">
              <span className="text-2xl opacity-40">✍️</span>
              <p className="mt-1 text-xs text-zinc-400 dark:text-zinc-500">
                暂无文章，敬请期待
              </p>
            </div>
          ) : (
            <>
              <ul className="flex flex-col gap-2">
                {visiblePosts.map((post) => (
                  <li key={post.id}>
                    <button
                      type="button"
                      onClick={() => handleOpenPost(post.id)}
                      className="group w-full rounded-2xl border border-black/[.05] bg-zinc-50/80 p-3.5 text-left transition-all duration-200 hover:border-black/[.12] hover:bg-zinc-100/90 dark:border-white/[.07] dark:bg-white/[.02] dark:hover:border-white/[.15] dark:hover:bg-white/[.05]"
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0 flex-1">
                          <h3 className="text-sm font-semibold text-zinc-900 transition-colors group-hover:text-accent dark:text-zinc-100">
                            {post.title}
                          </h3>
                          {post.summary && (
                            <p className="mt-1 line-clamp-2 text-xs leading-relaxed text-zinc-500 dark:text-zinc-400">
                              {post.summary}
                            </p>
                          )}
                        </div>
                        <svg
                          className="mt-0.5 h-4 w-4 shrink-0 text-zinc-300 transition-all duration-200 group-hover:translate-x-0.5 group-hover:text-accent dark:text-zinc-600"
                          viewBox="0 0 24 24"
                          fill="none"
                          stroke="currentColor"
                          strokeWidth="2"
                          aria-hidden="true"
                        >
                          <polyline points="9 18 15 12 9 6" />
                        </svg>
                      </div>

                      <div className="mt-2.5 flex items-center justify-between text-[11px] text-zinc-400 dark:text-zinc-500">
                        <time dateTime={new Date(post.createdAt).toISOString()}>
                          {formatDate(post.createdAt)}
                        </time>
                        <span className="font-medium text-accent opacity-0 transition-opacity group-hover:opacity-100">
                          阅读全文 →
                        </span>
                      </div>
                    </button>
                  </li>
                ))}
              </ul>

              {hiddenCount > 0 && (
                <button
                  type="button"
                  onClick={() => setExpanded(true)}
                  className="self-center mt-1 rounded-full border border-black/[.08] bg-zinc-100 px-4 py-1.5 text-xs font-medium text-zinc-600 transition-colors hover:bg-zinc-200 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-zinc-500 dark:border-white/[.145] dark:bg-white/[.05] dark:text-zinc-300 dark:hover:bg-white/[.1]"
                >
                  展开其余 {hiddenCount} 篇文章
                </button>
              )}

              {expanded && posts.length > VISIBLE_COUNT && (
                <button
                  type="button"
                  onClick={() => setExpanded(false)}
                  className="self-center mt-1 rounded-full border border-black/[.08] bg-zinc-100 px-4 py-1.5 text-xs font-medium text-zinc-600 transition-colors hover:bg-zinc-200 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-zinc-500 dark:border-white/[.145] dark:bg-white/[.05] dark:text-zinc-300 dark:hover:bg-white/[.1]"
                >
                  收起部分文章
                </button>
              )}
            </>
          )}
        </div>
      )}
    </div>
  );
}
