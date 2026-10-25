import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";

import { readBlogPost } from "@/lib/store";

export const dynamic = "force-dynamic";

function formatDateTime(timestamp: number): string {
  const date = new Date(timestamp);
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  const hh = String(date.getHours()).padStart(2, "0");
  const mm = String(date.getMinutes()).padStart(2, "0");
  return `${y}-${m}-${d} ${hh}:${mm}`;
}

type Props = {
  params: Promise<{ id: string }>;
};

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { id } = await params;
  const post = await readBlogPost(Number(id));
  if (!post) {
    return { title: "文章未找到 | Youzai の博客" };
  }
  return {
    title: `${post.title} | Youzai の博客`,
    description: post.summary || post.title,
  };
}

export default async function BlogPostPage({ params }: Props) {
  const { id } = await params;
  const post = await readBlogPost(Number(id));

  if (!post) {
    notFound();
  }

  return (
    <div className="flex min-h-screen flex-col bg-gradient-to-b from-zinc-100 via-zinc-50 to-zinc-100 font-sans dark:from-zinc-950 dark:via-[#1b1a18] dark:to-zinc-950">
      {/* 顶栏 */}
      <header className="sticky top-0 z-30 border-b border-black/[.06] bg-white/80 backdrop-blur-xl dark:border-white/[.08] dark:bg-[#1f1e1d]/80">
        <div className="mx-auto flex h-14 max-w-3xl items-center justify-between px-5">
          <Link
            href="/blog"
            className="text-sm font-medium text-zinc-500 transition-colors hover:text-zinc-950 dark:text-zinc-400 dark:hover:text-zinc-50"
          >
            ← 返回博客
          </Link>
          <Link
            href="/"
            className="text-sm font-medium text-zinc-500 transition-colors hover:text-zinc-950 dark:text-zinc-400 dark:hover:text-zinc-50"
          >
            主页
          </Link>
        </div>
      </header>

      {/* 文章内容 */}
      <main className="mx-auto w-full max-w-3xl flex-1 px-5 py-8 sm:py-12">
        <article>
          {/* 标题 */}
          <header className="mb-8">
            <h1 className="mb-3 font-serif text-2xl font-bold leading-tight tracking-tight text-zinc-950 dark:text-zinc-50 sm:text-3xl">
              {post.title}
            </h1>
            <div className="flex flex-wrap items-center gap-3 text-xs text-zinc-400 dark:text-zinc-500">
              <time dateTime={new Date(post.createdAt).toISOString()}>
                发布于 {formatDateTime(post.createdAt)}
              </time>
              {post.updatedAt > post.createdAt + 60000 && (
                <span className="flex items-center gap-1.5">
                  <span className="inline-block h-1 w-1 rounded-full bg-zinc-300 dark:bg-zinc-600" />
                  编辑于 {formatDateTime(post.updatedAt)}
                </span>
              )}
            </div>
          </header>

          {/* 正文 */}
          <div
            className="prose-custom whitespace-pre-wrap break-words text-[15px] leading-[1.85] text-zinc-700 dark:text-zinc-300
              [&_a]:font-medium [&_a]:text-accent [&_a]:underline [&_a]:underline-offset-2 hover:[&_a]:opacity-80
              [&_b]:font-semibold [&_strong]:font-semibold
              [&_h1]:mt-8 [&_h1]:mb-4 [&_h1]:text-xl [&_h1]:font-bold [&_h1]:text-zinc-950 dark:[&_h1]:text-zinc-50
              [&_h2]:mt-7 [&_h2]:mb-3 [&_h2]:text-lg [&_h2]:font-bold [&_h2]:text-zinc-950 dark:[&_h2]:text-zinc-50
              [&_h3]:mt-6 [&_h3]:mb-2 [&_h3]:text-base [&_h3]:font-bold [&_h3]:text-zinc-950 dark:[&_h3]:text-zinc-50
              [&_img]:my-4 [&_img]:max-w-full [&_img]:rounded-xl [&_img]:shadow-sm
              [&_ul]:my-3 [&_ul]:list-disc [&_ul]:pl-6
              [&_ol]:my-3 [&_ol]:list-decimal [&_ol]:pl-6
              [&_li]:my-1
              [&_blockquote]:my-4 [&_blockquote]:border-l-[3px] [&_blockquote]:border-accent/40 [&_blockquote]:pl-4 [&_blockquote]:italic [&_blockquote]:text-zinc-500 dark:[&_blockquote]:text-zinc-400
              [&_code]:rounded [&_code]:bg-zinc-200/60 [&_code]:px-1.5 [&_code]:py-0.5 [&_code]:font-mono [&_code]:text-[13px] dark:[&_code]:bg-white/10
              [&_pre]:my-4 [&_pre]:overflow-x-auto [&_pre]:rounded-xl [&_pre]:bg-zinc-900 [&_pre]:p-4 [&_pre]:text-sm [&_pre]:text-zinc-200 dark:[&_pre]:bg-zinc-800
              [&_pre_code]:bg-transparent [&_pre_code]:p-0
              [&_hr]:my-8 [&_hr]:border-zinc-200 dark:[&_hr]:border-zinc-800
              [&_table]:my-4 [&_table]:w-full [&_table]:border-collapse
              [&_th]:border [&_th]:border-zinc-200 [&_th]:bg-zinc-100 [&_th]:px-3 [&_th]:py-2 [&_th]:text-left [&_th]:text-sm [&_th]:font-semibold dark:[&_th]:border-zinc-700 dark:[&_th]:bg-zinc-800
              [&_td]:border [&_td]:border-zinc-200 [&_td]:px-3 [&_td]:py-2 [&_td]:text-sm dark:[&_td]:border-zinc-700"
            dangerouslySetInnerHTML={{ __html: post.content }}
          />
        </article>

        {/* 底部导航 */}
        <div className="mt-12 border-t border-black/[.06] pt-6 dark:border-white/[.08]">
          <Link
            href="/blog"
            className="inline-flex items-center gap-2 rounded-full border border-black/[.08] bg-white px-4 py-2 text-sm font-medium text-zinc-700 transition-colors hover:bg-zinc-100 dark:border-white/[.12] dark:bg-[#262624] dark:text-zinc-300 dark:hover:bg-white/[.06]"
          >
            <svg
              className="h-4 w-4"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              aria-hidden="true"
            >
              <polyline points="15 18 9 12 15 6" />
            </svg>
            返回文章列表
          </Link>
        </div>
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
