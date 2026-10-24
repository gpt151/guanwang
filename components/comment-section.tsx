"use client";

import { useEffect, useState } from "react";

import { useToast } from "./toast";

type Comment = {
  id: number;
  nickname: string;
  content: string;
  createdAt: number;
};

// 默认展开的评论条数，超过则折叠
const VISIBLE_COUNT = 5;

function formatTime(timestamp: number): string {
  const date = new Date(timestamp);
  const now = new Date();
  const diff = now.getTime() - timestamp;

  if (diff < 60_000) {
    return "刚刚";
  }
  if (diff < 3_600_000) {
    return `${Math.floor(diff / 60_000)} 分钟前`;
  }
  if (diff < 86_400_000) {
    return `${Math.floor(diff / 3_600_000)} 小时前`;
  }
  if (diff < 7 * 86_400_000) {
    return `${Math.floor(diff / 86_400_000)} 天前`;
  }

  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function CommentSection() {
  const [comments, setComments] = useState<Comment[]>([]);
  const [nickname, setNickname] = useState("");
  const [content, setContent] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const notify = useToast();

  useEffect(() => {
    fetch("/api/comments")
      .then((res) => res.json())
      .then((data: { comments?: Comment[] }) =>
        setComments(data.comments ?? []),
      )
      .catch(() => {
        /* 忽略加载失败 */
      });
  }, []);

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();

    if (!nickname.trim() || !content.trim()) {
      notify("请填写昵称和评论内容");
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch("/api/comments", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ nickname: nickname.trim(), content: content.trim() }),
      });

      const data = (await res.json()) as {
        comment?: Comment;
        error?: string;
      };

      if (!res.ok || !data.comment) {
        notify(data.error ?? "评论提交失败");
        return;
      }

      setComments((prev) => [data.comment as Comment, ...prev]);
      setNickname("");
      setContent("");
      setExpanded(true);
      notify("评论已提交");
    } catch {
      notify("评论提交失败");
    } finally {
      setSubmitting(false);
    }
  };

  const visibleComments = expanded
    ? comments
    : comments.slice(0, VISIBLE_COUNT);
  const hiddenCount = comments.length - visibleComments.length;

  return (
    <section className="flex flex-col gap-3 p-3 sm:gap-4 sm:p-4">
      <span className="text-xs font-medium text-zinc-400 dark:text-zinc-500">
        评论区
      </span>

      <form onSubmit={handleSubmit} className="flex flex-col gap-3">
        <input
          type="text"
          value={nickname}
          onChange={(e) => setNickname(e.target.value)}
          maxLength={20}
          placeholder="昵称（最多 20 字）"
          className="w-full rounded-xl border border-black/[.08] bg-zinc-100 px-3 py-2 text-sm text-zinc-800 placeholder:text-zinc-400 focus:outline-2 focus:outline-offset-0 focus:outline-zinc-500 dark:border-white/[.145] dark:bg-white/[.05] dark:text-zinc-200 dark:placeholder:text-zinc-500"
        />
        <textarea
          value={content}
          onChange={(e) => setContent(e.target.value)}
          maxLength={500}
          rows={3}
          placeholder="说点什么吧…（最多 500 字）"
          className="w-full resize-none rounded-xl border border-black/[.08] bg-zinc-100 px-3 py-2 text-sm text-zinc-800 placeholder:text-zinc-400 focus:outline-2 focus:outline-offset-0 focus:outline-zinc-500 dark:border-white/[.145] dark:bg-white/[.05] dark:text-zinc-200 dark:placeholder:text-zinc-500"
        />
        <button
          type="submit"
          disabled={submitting}
          className="self-end rounded-full bg-zinc-950 px-4 py-2 text-sm font-medium text-white transition-opacity hover:opacity-90 disabled:opacity-50 dark:bg-white dark:text-zinc-950"
        >
          {submitting ? "提交中…" : "发表评论"}
        </button>
      </form>

      {comments.length === 0 ? (
        <p className="py-2 text-center text-xs text-zinc-400 dark:text-zinc-500">
          还没有评论，来抢沙发吧～
        </p>
      ) : (
        <>
          <ul className="flex flex-col gap-3">
            {visibleComments.map((comment) => (
              <li
                key={comment.id}
                className="rounded-xl border border-black/[.06] bg-zinc-50 px-3 py-2.5 dark:border-white/[.08] dark:bg-white/[.03]"
              >
                <div className="mb-1 flex items-center gap-2">
                  <span className="text-sm font-medium text-zinc-800 dark:text-zinc-200">
                    {comment.nickname}
                  </span>
                  <span className="text-[10px] text-zinc-400 dark:text-zinc-500">
                    {formatTime(comment.createdAt)}
                  </span>
                </div>
                <p className="whitespace-pre-wrap break-words text-sm text-zinc-600 dark:text-zinc-300">
                  {comment.content}
                </p>
              </li>
            ))}
          </ul>

          {hiddenCount > 0 && (
            <button
              type="button"
              onClick={() => setExpanded((prev) => !prev)}
              className="self-center rounded-full border border-black/[.08] bg-zinc-100 px-4 py-1.5 text-xs font-medium text-zinc-600 transition-colors hover:bg-zinc-200 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-zinc-500 dark:border-white/[.145] dark:bg-white/[.05] dark:text-zinc-300 dark:hover:bg-white/[.1]"
            >
              {expanded ? "收起评论" : `展开其余 ${hiddenCount} 条评论`}
            </button>
          )}
        </>
      )}
    </section>
  );
}
