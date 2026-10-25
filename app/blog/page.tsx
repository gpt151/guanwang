import type { Metadata } from "next";
import Link from "next/link";

import { readBlogPosts } from "@/lib/store";

export const metadata: Metadata = {
  title: "博客 | Youzai の个人主页",
  description: "Youzai 的博客文章列表，分享技术心得与日常。",
};

export const dynamic = "force-dynamic";

function formatDate(timestamp: number): string {
  const date = new Date(timestamp);
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export default async function BlogPage() {
  const posts = await readBlogPosts();

  return (
    <div className="flex min-h-screen flex-col bg-gradient-to-b from-zinc-100 via-zinc-50 to-zinc-100 font-sans dark:from-zinc-950 dark:via-[#1b1a18] dark:to-zinc-950">
      {/* 顶栏 */}
      <header className="sticky top-0 z-30 border-b border-black/[.06] bg-white/80 backdrop-blur-xl dark:border-white/[.08] dark:bg-[#1f1e1d]/80">
        <div className="mx-auto flex h-14 max-w-3xl items-center justify-between px-5">
          <Link
            href="/"
            className="text-sm font-medium text-zinc-500 transition-colors hover:text-zinc-950 dark:text-zinc-400 dark:hover:text-zinc-50"
          >
            ← 返回主页
          </Link>
          <h1 className="font-serif text-lg font-semibold tracking-tight text-zinc-950 dark:text-zinc-50">
            博客
          </h1>
          <div className="w-16" />
        </div>
      </header>

      {/* 文章列表 */}
      <main className="mx-auto w-full max-w-3xl flex-1 px-5 py-8 sm:py-12">
        {posts.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-24">
            <div className="mb-4 text-5xl opacity-30">📝</div>
            <p className="text-sm text-zinc-400 dark:text-zinc-500">
              暂无文章，敬请期待
            </p>
          </div>
        ) : (
          <div className="flex flex-col gap-4">
            {posts.map((post, index) => (
              <Link
                key={post.id}
                href={`/blog/${post.id}`}
                className="group relative rounded-2xl border border-black/[.06] bg-white p-5 shadow-[0_1px_8px_rgba(60,50,30,0.04)] transition-all duration-300 hover:-translate-y-0.5 hover:shadow-[0_4px_20px_rgba(60,50,30,0.1)] dark:border-white/[.1] dark:bg-[#262624] dark:shadow-[0_1px_8px_rgba(0,0,0,0.2)] dark:hover:shadow-[0_4px_20px_rgba(0,0,0,0.4)] sm:p-6"
                style={{ animationDelay: `${index * 60}ms` }}
              >
                {/* 悬停时的左侧强调线 */}
                <span className="absolute left-0 top-4 bottom-4 w-[3px] rounded-full bg-accent opacity-0 transition-opacity duration-300 group-hover:opacity-100" />

                <div className="flex items-start justify-between gap-4">
                  <div className="min-w-0 flex-1">
                    <h2 className="mb-1.5 text-base font-semibold text-zinc-950 transition-colors group-hover:text-accent dark:text-zinc-50 sm:text-lg">
                      {post.title}
                    </h2>
                    {post.summary && (
                      <p className="line-clamp-2 text-sm leading-relaxed text-zinc-500 dark:text-zinc-400">
                        {post.summary}
                      </p>
                    )}
                  </div>
                  <svg
                    className="mt-1 h-4 w-4 shrink-0 text-zinc-300 transition-all duration-300 group-hover:translate-x-0.5 group-hover:text-accent dark:text-zinc-600"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                    aria-hidden="true"
                  >
                    <polyline points="9 18 15 12 9 6" />
                  </svg>
                </div>

                <div className="mt-3 flex items-center gap-3 text-xs text-zinc-400 dark:text-zinc-500">
                  <time dateTime={new Date(post.createdAt).toISOString()}>
                    {formatDate(post.createdAt)}
                  </time>
                  {post.updatedAt > post.createdAt + 60000 && (
                    <span className="flex items-center gap-1">
                      <span className="inline-block h-1 w-1 rounded-full bg-zinc-300 dark:bg-zinc-600" />
                      编辑于 {formatDate(post.updatedAt)}
                    </span>
                  )}
                </div>
              </Link>
            ))}
          </div>
        )}
      </main>

      {/* 底部 */}
      <footer className="border-t border-black/[.04] py-6 text-center dark:border-white/[.06]">
        <p className="text-xs text-zinc-400 dark:text-zinc-500">
          Youzai の博客
        </p>
      </footer>
    </div>
  );
}
