"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";

type FriendLink = {
  id: string;
  label: string;
  href: string;
  icon?: string;
};

type Stats = {
  visits: number;
  commentCount: number;
  friendLinkCount: number;
};

function useToast() {
  const [toast, setToast] = useState("");
  const [visible, setVisible] = useState(false);

  const notify = useCallback((text: string) => {
    setToast(text);
    setVisible(true);
    window.setTimeout(() => setVisible(false), 2200);
  }, []);

  return { notify, toast, visible };
}

export default function AdminPage() {
  const [links, setLinks] = useState<FriendLink[]>([]);
  const [stats, setStats] = useState<Stats>({
    visits: 0,
    commentCount: 0,
    friendLinkCount: 0,
  });
  const [label, setLabel] = useState("");
  const [href, setHref] = useState("");
  const [icon, setIcon] = useState("");
  const [loading, setLoading] = useState(true);
  const { notify, toast, visible } = useToast();

  const loadData = useCallback(async () => {
    try {
      const [linksRes, visitsRes, commentsRes] = await Promise.all([
        fetch("/api/friend-links"),
        fetch("/api/visits"),
        fetch("/api/comments"),
      ]);

      const linksData = (await linksRes.json()) as { friendLinks?: FriendLink[] };
      const visitsData = (await visitsRes.json()) as { visits?: number };
      const commentsData = (await commentsRes.json()) as { comments?: unknown[] };

      const friendLinks = linksData.friendLinks ?? [];
      setLinks(friendLinks);
      setStats({
        visits: visitsData.visits ?? 0,
        commentCount: commentsData.comments?.length ?? 0,
        friendLinkCount: friendLinks.length,
      });
    } catch {
      notify("数据加载失败");
    } finally {
      setLoading(false);
    }
  }, [notify]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const handleAdd = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();

    if (!label.trim() || !href.trim()) {
      notify("请填写名称和链接");
      return;
    }

    try {
      const res = await fetch("/api/friend-links", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          label: label.trim(),
          href: href.trim(),
          icon: icon.trim() || undefined,
        }),
      });

      const data = (await res.json()) as { link?: FriendLink; error?: string };

      if (!res.ok || !data.link) {
        notify(data.error ?? "添加失败");
        return;
      }

      setLinks((prev) => [...prev, data.link as FriendLink]);
      setStats((prev) => ({ ...prev, friendLinkCount: prev.friendLinkCount + 1 }));
      setLabel("");
      setHref("");
      setIcon("");
      notify("友链已添加");
    } catch {
      notify("添加失败");
    }
  };

  const handleDelete = async (id: string) => {
    if (!window.confirm("确定删除这条友链吗？")) {
      return;
    }

    try {
      const res = await fetch("/api/friend-links", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id }),
      });

      const data = (await res.json()) as { ok?: boolean; error?: string };

      if (!res.ok) {
        notify(data.error ?? "删除失败");
        return;
      }

      setLinks((prev) => prev.filter((link) => link.id !== id));
      setStats((prev) => ({ ...prev, friendLinkCount: prev.friendLinkCount - 1 }));
      notify("友链已删除");
    } catch {
      notify("删除失败");
    }
  };

  return (
    <div className="min-h-screen bg-zinc-50 px-5 py-10 font-sans dark:bg-zinc-950 sm:px-6">
      <div className="mx-auto flex w-full max-w-3xl flex-col gap-6">
        <header className="flex items-center justify-between">
          <h1 className="text-2xl font-semibold text-zinc-950 dark:text-zinc-50">
            后台管理
          </h1>
          <Link
            href="/"
            className="text-sm text-zinc-500 transition-colors hover:text-zinc-950 dark:text-zinc-400 dark:hover:text-zinc-50"
          >
            ← 返回主页
          </Link>
        </header>

        {/* 访问统计 */}
        <section className="rounded-3xl border border-black/[.08] bg-white p-5 shadow-sm dark:border-white/[.12] dark:bg-[#262624]">
          <h2 className="mb-4 text-sm font-medium text-zinc-500 dark:text-zinc-400">
            数据统计
          </h2>
          {loading ? (
            <p className="text-sm text-zinc-400 dark:text-zinc-500">加载中…</p>
          ) : (
            <div className="grid grid-cols-3 gap-3">
              <div className="rounded-2xl bg-zinc-100 p-4 text-center dark:bg-white/[.05]">
                <div className="text-2xl font-semibold text-zinc-950 dark:text-zinc-50">
                  {stats.visits.toLocaleString()}
                </div>
                <div className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">
                  访问人数
                </div>
              </div>
              <div className="rounded-2xl bg-zinc-100 p-4 text-center dark:bg-white/[.05]">
                <div className="text-2xl font-semibold text-zinc-950 dark:text-zinc-50">
                  {stats.commentCount}
                </div>
                <div className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">
                  评论数
                </div>
              </div>
              <div className="rounded-2xl bg-zinc-100 p-4 text-center dark:bg-white/[.05]">
                <div className="text-2xl font-semibold text-zinc-950 dark:text-zinc-50">
                  {stats.friendLinkCount}
                </div>
                <div className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">
                  友链数
                </div>
              </div>
            </div>
          )}
        </section>

        {/* 友链管理 */}
        <section className="rounded-3xl border border-black/[.08] bg-white p-5 shadow-sm dark:border-white/[.12] dark:bg-[#262624]">
          <h2 className="mb-4 text-sm font-medium text-zinc-500 dark:text-zinc-400">
            友链管理
          </h2>

          <form onSubmit={handleAdd} className="mb-5 flex flex-col gap-3">
            <input
              type="text"
              value={label}
              onChange={(e) => setLabel(e.target.value)}
              placeholder="站点名称"
              className="w-full rounded-xl border border-black/[.08] bg-zinc-100 px-3 py-2 text-sm text-zinc-800 placeholder:text-zinc-400 focus:outline-2 focus:outline-zinc-500 dark:border-white/[.145] dark:bg-white/[.05] dark:text-zinc-200 dark:placeholder:text-zinc-500"
            />
            <input
              type="text"
              value={href}
              onChange={(e) => setHref(e.target.value)}
              placeholder="链接地址（https://…）"
              className="w-full rounded-xl border border-black/[.08] bg-zinc-100 px-3 py-2 text-sm text-zinc-800 placeholder:text-zinc-400 focus:outline-2 focus:outline-zinc-500 dark:border-white/[.145] dark:bg-white/[.05] dark:text-zinc-200 dark:placeholder:text-zinc-500"
            />
            <input
              type="text"
              value={icon}
              onChange={(e) => setIcon(e.target.value)}
              placeholder="图标地址（可选，如 /images/xxx.png）"
              className="w-full rounded-xl border border-black/[.08] bg-zinc-100 px-3 py-2 text-sm text-zinc-800 placeholder:text-zinc-400 focus:outline-2 focus:outline-zinc-500 dark:border-white/[.145] dark:bg-white/[.05] dark:text-zinc-200 dark:placeholder:text-zinc-500"
            />
            <button
              type="submit"
              className="self-end rounded-full bg-zinc-950 px-5 py-2 text-sm font-medium text-white transition-opacity hover:opacity-90 dark:bg-white dark:text-zinc-950"
            >
              添加友链
            </button>
          </form>

          {links.length === 0 ? (
            <p className="py-2 text-center text-sm text-zinc-400 dark:text-zinc-500">
              暂无友链
            </p>
          ) : (
            <ul className="flex flex-col gap-2">
              {links.map((link) => (
                <li
                  key={link.id}
                  className="flex items-center justify-between rounded-xl border border-black/[.06] bg-zinc-50 px-3 py-2.5 dark:border-white/[.08] dark:bg-white/[.03]"
                >
                  <div className="flex min-w-0 items-center gap-2">
                    {link.icon && (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={link.icon}
                        alt=""
                        className="h-4 w-4 shrink-0 rounded-full"
                      />
                    )}
                    <span className="truncate text-sm font-medium text-zinc-800 dark:text-zinc-200">
                      {link.label}
                    </span>
                    <span className="truncate text-xs text-zinc-400 dark:text-zinc-500">
                      {link.href}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleDelete(link.id)}
                    className="ml-3 shrink-0 rounded-full px-3 py-1 text-xs font-medium text-red-600 transition-colors hover:bg-red-50 dark:text-red-400 dark:hover:bg-red-500/10"
                  >
                    删除
                  </button>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      {/* Toast */}
      <div
        className={`fixed left-1/2 top-6 z-50 -translate-x-1/2 rounded-full bg-zinc-900 px-5 py-2 text-sm font-medium text-white shadow-lg transition-all duration-300 dark:bg-white dark:text-zinc-900 ${
          visible ? "translate-y-0 opacity-100" : "-translate-y-4 opacity-0"
        }`}
        role="status"
        aria-live="polite"
      >
        {toast}
      </div>
    </div>
  );
}
