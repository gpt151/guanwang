"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";

type FriendLink = {
  id: number;
  label: string;
  href: string;
  icon: string | null;
};

type Comment = {
  id: number;
  nickname: string;
  content: string;
  createdAt: number;
};

type BlogPost = {
  id: number;
  title: string;
  content: string;
  summary: string;
  createdAt: number;
  updatedAt: number;
};

type Stats = {
  visits: number;
  commentCount: number;
  friendLinkCount: number;
  blogPostCount: number;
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

function formatTime(timestamp: number): string {
  const date = new Date(timestamp);
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  const hh = String(date.getHours()).padStart(2, "0");
  const mm = String(date.getMinutes()).padStart(2, "0");
  return `${y}-${m}-${d} ${hh}:${mm}`;
}

export default function AdminPage() {
  const [authed, setAuthed] = useState(false);
  const [checkingAuth, setCheckingAuth] = useState(true);
  const [password, setPassword] = useState("");
  const [loggingIn, setLoggingIn] = useState(false);
  const [links, setLinks] = useState<FriendLink[]>([]);
  const [comments, setComments] = useState<Comment[]>([]);
  const [stats, setStats] = useState<Stats>({
    visits: 0,
    commentCount: 0,
    friendLinkCount: 0,
    blogPostCount: 0,
  });
  const [label, setLabel] = useState("");
  const [href, setHref] = useState("");
  const [icon, setIcon] = useState("");
  const [loading, setLoading] = useState(true);
  // 评论编辑状态
  const [editingId, setEditingId] = useState<number | null>(null);
  const [editNickname, setEditNickname] = useState("");
  const [editContent, setEditContent] = useState("");
  // 公告状态
  const [announcement, setAnnouncement] = useState("");
  const [announcementDraft, setAnnouncementDraft] = useState("");
  const [savingAnnouncement, setSavingAnnouncement] = useState(false);
  const [showAnnouncementPreview, setShowAnnouncementPreview] = useState(false);
  // 代理安全配置状态
  const [proxyPwd, setProxyPwd] = useState("");
  const [proxyPwdDraft, setProxyPwdDraft] = useState("");
  const [isEnvSet, setIsEnvSet] = useState(false);
  const [isUsingAdminPwd, setIsUsingAdminPwd] = useState(true);
  const [savingProxyPwd, setSavingProxyPwd] = useState(false);
  const [showProxyPwd, setShowProxyPwd] = useState(false);
  const [proxyEnabled, setProxyEnabled] = useState(true);
  const [togglingProxy, setTogglingProxy] = useState(false);
  // 博客状态
  const [blogPosts, setBlogPosts] = useState<BlogPost[]>([]);
  const [blogTitle, setBlogTitle] = useState("");
  const [blogSummary, setBlogSummary] = useState("");
  const [blogContent, setBlogContent] = useState("");
  const [editingPostId, setEditingPostId] = useState<number | null>(null);
  const [savingPost, setSavingPost] = useState(false);
  const [showBlogPreview, setShowBlogPreview] = useState(false);
  const { notify, toast, visible } = useToast();

  // 检查登录状态
  useEffect(() => {
    fetch("/api/auth")
      .then((res) => res.json())
      .then((data: { authed?: boolean }) => {
        setAuthed(data.authed ?? false);
        setCheckingAuth(false);
      })
      .catch(() => {
        setAuthed(false);
        setCheckingAuth(false);
      });
  }, []);

  const loadData = useCallback(async () => {
    try {
      const [linksRes, visitsRes, commentsRes, annRes, proxyRes, blogRes] = await Promise.all([
        fetch("/api/friend-links"),
        fetch("/api/visits"),
        fetch("/api/comments"),
        fetch("/api/announcement"),
        fetch("/api/proxy-password"),
        fetch("/api/blog"),
      ]);

      const linksData = (await linksRes.json()) as { friendLinks?: FriendLink[] };
      const visitsData = (await visitsRes.json()) as { visits?: number };
      const commentsData = (await commentsRes.json()) as { comments?: Comment[] };
      const annData = (await annRes.json()) as { announcement?: string };

      const friendLinks = linksData.friendLinks ?? [];
      const commentList = commentsData.comments ?? [];
      const annText = annData.announcement ?? "";
      setLinks(friendLinks);
      setComments(commentList);
      setAnnouncement(annText);
      setAnnouncementDraft(annText);

      if (proxyRes.ok) {
        const proxyData = (await proxyRes.json()) as {
          proxyPassword?: string;
          isEnvSet?: boolean;
          isUsingAdminPassword?: boolean;
          proxyEnabled?: boolean;
        };
        const activePwd = proxyData.proxyPassword ?? "";
        setProxyPwd(activePwd);
        setProxyPwdDraft(activePwd);
        setIsEnvSet(proxyData.isEnvSet ?? false);
        setIsUsingAdminPwd(proxyData.isUsingAdminPassword ?? false);
        setProxyEnabled(proxyData.proxyEnabled ?? true);
      }

      const blogData = (await blogRes.json()) as { posts?: BlogPost[] };
      const postList = blogData.posts ?? [];
      setBlogPosts(postList);

      setStats({
        visits: visitsData.visits ?? 0,
        commentCount: commentList.length,
        friendLinkCount: friendLinks.length,
        blogPostCount: postList.length,
      });
    } catch {
      notify("数据加载失败");
    } finally {
      setLoading(false);
    }
  }, [notify]);

  useEffect(() => {
    if (authed) {
      void loadData();
    }
  }, [authed, loadData]);

  // ===== 登录 / 登出 =====
  const handleLogin = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();

    if (!password) {
      notify("请输入密码");
      return;
    }

    setLoggingIn(true);
    try {
      const res = await fetch("/api/auth", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ password }),
      });

      const data = (await res.json()) as { ok?: boolean; error?: string };

      if (!res.ok || !data.ok) {
        notify(data.error ?? "登录失败");
        return;
      }

      setAuthed(true);
      setPassword("");
      notify("登录成功");
    } catch {
      notify("登录失败");
    } finally {
      setLoggingIn(false);
    }
  };

  const handleLogout = async () => {
    try {
      await fetch("/api/auth", { method: "DELETE" });
    } catch {
      /* 忽略 */
    }
    setAuthed(false);
    notify("已退出登录");
  };

  // 统一处理 401：会话过期时跳回登录态
  const handleUnauthorized = (status: number): boolean => {
    if (status === 401) {
      setAuthed(false);
      notify("登录已过期，请重新登录");
      return true;
    }
    return false;
  };

  // ===== 公告 =====
  const handleSaveAnnouncement = async () => {
    setSavingAnnouncement(true);
    try {
      const res = await fetch("/api/announcement", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ content: announcementDraft.trim() }),
      });

      const data = (await res.json()) as { ok?: boolean; announcement?: string; error?: string };

      if (handleUnauthorized(res.status)) {
        return;
      }

      if (!res.ok || !data.ok) {
        notify(data.error ?? "公告保存失败");
        return;
      }

      const saved = data.announcement ?? announcementDraft.trim();
      setAnnouncement(saved);
      setAnnouncementDraft(saved);
      notify(announcementDraft.trim() ? "公告已更新" : "公告已清除");
    } catch {
      notify("公告保存失败");
    } finally {
      setSavingAnnouncement(false);
    }
  };

  // ===== 代理密钥 =====
  const handleSaveProxyPassword = async () => {
    setSavingProxyPwd(true);
    try {
      const res = await fetch("/api/proxy-password", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ password: proxyPwdDraft.trim() }),
      });

      const data = (await res.json()) as { ok?: boolean; proxyPassword?: string; error?: string };

      if (handleUnauthorized(res.status)) {
        return;
      }

      if (!res.ok || !data.ok) {
        notify(data.error ?? "代理密钥更新失败");
        return;
      }

      const updated = data.proxyPassword ?? proxyPwdDraft.trim();
      setProxyPwd(updated);
      setProxyPwdDraft(updated);
      setIsUsingAdminPwd(false);
      notify("代理密钥已更新");
    } catch {
      notify("代理密钥更新失败");
    } finally {
      setSavingProxyPwd(false);
    }
  };

  // ===== 代理服务开启/关闭切换 =====
  const handleToggleProxy = async (nextState: boolean) => {
    setTogglingProxy(true);
    try {
      const res = await fetch("/api/proxy-password", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ enabled: nextState }),
      });

      const data = (await res.json()) as { ok?: boolean; proxyEnabled?: boolean; error?: string };

      if (handleUnauthorized(res.status)) {
        return;
      }

      if (!res.ok || !data.ok) {
        notify(data.error ?? "切换代理状态失败");
        return;
      }

      const active = data.proxyEnabled ?? nextState;
      setProxyEnabled(active);
      notify(active ? "代理服务已开启" : "代理服务已关闭（完全阻断）");
    } catch {
      notify("切换代理状态失败");
    } finally {
      setTogglingProxy(false);
    }
  };

  // ===== 友链 =====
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

      if (handleUnauthorized(res.status)) {
        return;
      }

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

  const handleDeleteLink = async (id: number) => {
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

      if (handleUnauthorized(res.status)) {
        return;
      }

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

  // ===== 评论 =====
  const startEdit = (comment: Comment) => {
    setEditingId(comment.id);
    setEditNickname(comment.nickname);
    setEditContent(comment.content);
  };

  const cancelEdit = () => {
    setEditingId(null);
    setEditNickname("");
    setEditContent("");
  };

  const handleSaveComment = async () => {
    if (editingId === null) {
      return;
    }

    if (!editNickname.trim() || !editContent.trim()) {
      notify("昵称和内容不能为空");
      return;
    }

    try {
      const res = await fetch("/api/comments", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: editingId,
          nickname: editNickname.trim(),
          content: editContent.trim(),
        }),
      });

      const data = (await res.json()) as { comment?: Comment; error?: string };

      if (handleUnauthorized(res.status)) {
        return;
      }

      if (!res.ok || !data.comment) {
        notify(data.error ?? "编辑失败");
        return;
      }

      setComments((prev) =>
        prev.map((c) => (c.id === editingId ? (data.comment as Comment) : c)),
      );
      cancelEdit();
      notify("评论已更新");
    } catch {
      notify("编辑失败");
    }
  };

  const handleDeleteComment = async (id: number) => {
    if (!window.confirm("确定删除这条评论吗？")) {
      return;
    }

    try {
      const res = await fetch("/api/comments", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id }),
      });

      const data = (await res.json()) as { ok?: boolean; error?: string };

      if (handleUnauthorized(res.status)) {
        return;
      }

      if (!res.ok) {
        notify(data.error ?? "删除失败");
        return;
      }

      setComments((prev) => prev.filter((c) => c.id !== id));
      setStats((prev) => ({ ...prev, commentCount: prev.commentCount - 1 }));
      if (editingId === id) {
        cancelEdit();
      }
      notify("评论已删除");
    } catch {
      notify("删除失败");
    }
  };

  // ===== 博客文章 =====
  const resetBlogForm = () => {
    setEditingPostId(null);
    setBlogTitle("");
    setBlogSummary("");
    setBlogContent("");
  };

  const startEditPost = (post: BlogPost) => {
    setEditingPostId(post.id);
    setBlogTitle(post.title);
    setBlogSummary(post.summary ?? "");
    setBlogContent(post.content);
  };

  const handleSavePost = async () => {
    if (!blogTitle.trim()) {
      notify("文章标题不能为空");
      return;
    }

    setSavingPost(true);
    try {
      const isEditing = editingPostId !== null;
      const res = await fetch("/api/blog", {
        method: isEditing ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(
          isEditing
            ? {
                id: editingPostId,
                title: blogTitle.trim(),
                summary: blogSummary.trim(),
                content: blogContent,
              }
            : {
                title: blogTitle.trim(),
                summary: blogSummary.trim(),
                content: blogContent,
              }
        ),
      });

      const data = (await res.json()) as {
        ok?: boolean;
        post?: BlogPost;
        error?: string;
      };

      if (handleUnauthorized(res.status)) {
        return;
      }

      if (!res.ok || !data.post) {
        notify(data.error ?? "保存失败");
        return;
      }

      const savedPost = data.post;
      if (isEditing) {
        setBlogPosts((prev) =>
          prev.map((p) => (p.id === savedPost.id ? savedPost : p))
        );
        notify("文章已更新");
      } else {
        setBlogPosts((prev) => [savedPost, ...prev]);
        setStats((prev) => ({
          ...prev,
          blogPostCount: prev.blogPostCount + 1,
        }));
        notify("文章已发布");
      }

      resetBlogForm();
    } catch {
      notify("保存失败");
    } finally {
      setSavingPost(false);
    }
  };

  const handleDeletePost = async (id: number) => {
    if (!confirm("确定要删除此文章吗？此操作不可逆。")) {
      return;
    }

    try {
      const res = await fetch("/api/blog", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id }),
      });

      const data = (await res.json()) as { ok?: boolean; error?: string };

      if (handleUnauthorized(res.status)) {
        return;
      }

      if (!res.ok) {
        notify(data.error ?? "删除失败");
        return;
      }

      setBlogPosts((prev) => prev.filter((p) => p.id !== id));
      setStats((prev) => ({
        ...prev,
        blogPostCount: Math.max(0, prev.blogPostCount - 1),
      }));
      if (editingPostId === id) {
        resetBlogForm();
      }
      notify("文章已删除");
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
          <div className="flex items-center gap-3">
            {authed && (
              <button
                type="button"
                onClick={handleLogout}
                className="text-sm text-zinc-500 transition-colors hover:text-zinc-950 dark:text-zinc-400 dark:hover:text-zinc-50"
              >
                退出登录
              </button>
            )}
            <Link
              href="/"
              className="text-sm text-zinc-500 transition-colors hover:text-zinc-950 dark:text-zinc-400 dark:hover:text-zinc-50"
            >
              ← 返回主页
            </Link>
          </div>
        </header>

        {checkingAuth ? (
          <p className="py-16 text-center text-sm text-zinc-400 dark:text-zinc-500">
            加载中…
          </p>
        ) : !authed ? (
          /* 登录表单 */
          <section className="mx-auto mt-10 w-full max-w-sm rounded-3xl border border-black/[.08] bg-white p-6 shadow-sm dark:border-white/[.12] dark:bg-[#262624]">
            <h2 className="mb-1 text-lg font-semibold text-zinc-950 dark:text-zinc-50">
              管理员登录
            </h2>
            <p className="mb-5 text-xs text-zinc-400 dark:text-zinc-500">
              请输入后台管理密码以继续
            </p>
            <form onSubmit={handleLogin} className="flex flex-col gap-3">
              <input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="密码"
                autoFocus
                className="w-full rounded-xl border border-black/[.08] bg-zinc-100 px-3 py-2 text-sm text-zinc-800 placeholder:text-zinc-400 focus:outline-2 focus:outline-zinc-500 dark:border-white/[.145] dark:bg-white/[.05] dark:text-zinc-200 dark:placeholder:text-zinc-500"
              />
              <button
                type="submit"
                disabled={loggingIn}
                className="rounded-full bg-zinc-950 px-4 py-2 text-sm font-medium text-white transition-opacity hover:opacity-90 disabled:opacity-50 dark:bg-white dark:text-zinc-950"
              >
                {loggingIn ? "登录中…" : "登录"}
              </button>
            </form>
          </section>
        ) : (
          <>
        {/* 访问统计 */}
        <section className="rounded-3xl border border-black/[.08] bg-white p-5 shadow-sm dark:border-white/[.12] dark:bg-[#262624]">
          <h2 className="mb-4 text-sm font-medium text-zinc-500 dark:text-zinc-400">
            数据统计
          </h2>
          {loading ? (
            <p className="text-sm text-zinc-400 dark:text-zinc-500">加载中…</p>
          ) : (
            <div className="grid grid-cols-4 gap-3">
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
              <div className="rounded-2xl bg-zinc-100 p-4 text-center dark:bg-white/[.05]">
                <div className="text-2xl font-semibold text-zinc-950 dark:text-zinc-50">
                  {stats.blogPostCount}
                </div>
                <div className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">
                  文章数
                </div>
              </div>
            </div>
          )}
        </section>

        {/* 公告管理 */}
        <section className="rounded-3xl border border-black/[.08] bg-white p-5 shadow-sm dark:border-white/[.12] dark:bg-[#262624]">
          <div className="mb-4 flex items-center justify-between">
            <div>
              <h2 className="text-sm font-medium text-zinc-950 dark:text-zinc-50">
                首页公告管理
              </h2>
              <p className="mt-0.5 text-xs text-zinc-400 dark:text-zinc-500">
                支持纯文本及 HTML 标签（如链接、图片、加粗、颜色），首页以弹窗展示
              </p>
            </div>
            <button
              type="button"
              onClick={() => setShowAnnouncementPreview((prev) => !prev)}
              className="rounded-full border border-black/[.08] bg-zinc-100 px-3 py-1 text-xs font-medium text-zinc-700 transition-colors hover:bg-zinc-200 dark:border-white/[.12] dark:bg-white/[.06] dark:text-zinc-300 dark:hover:bg-white/[.1]"
            >
              {showAnnouncementPreview ? "隐藏预览" : "实时 HTML 预览"}
            </button>
          </div>

          {loading ? (
            <p className="text-sm text-zinc-400 dark:text-zinc-500">加载中…</p>
          ) : (
            <div className="flex flex-col gap-3">
              {/* HTML 快捷标签插入条 */}
              <div className="flex flex-wrap items-center gap-1.5 text-xs">
                <span className="text-zinc-400 dark:text-zinc-500">快捷插入:</span>
                <button
                  type="button"
                  onClick={() =>
                    setAnnouncementDraft(
                      (prev) => prev + '<a href="https://" target="_blank">链接文字</a>',
                    )
                  }
                  className="rounded-md bg-zinc-100 px-2 py-1 text-zinc-700 hover:bg-zinc-200 dark:bg-white/[.05] dark:text-zinc-300 dark:hover:bg-white/[.1]"
                  title="插入超链接"
                >
                  + 超链接
                </button>
                <button
                  type="button"
                  onClick={() =>
                    setAnnouncementDraft((prev) => prev + "<b>加粗文字</b>")
                  }
                  className="rounded-md bg-zinc-100 px-2 py-1 text-zinc-700 hover:bg-zinc-200 dark:bg-white/[.05] dark:text-zinc-300 dark:hover:bg-white/[.1]"
                  title="插入加粗"
                >
                  + 加粗
                </button>
                <button
                  type="button"
                  onClick={() =>
                    setAnnouncementDraft(
                      (prev) => prev + '<span style="color:#d97757">强调文字</span>',
                    )
                  }
                  className="rounded-md bg-zinc-100 px-2 py-1 text-zinc-700 hover:bg-zinc-200 dark:bg-white/[.05] dark:text-zinc-300 dark:hover:bg-white/[.1]"
                  title="插入主题色文字"
                >
                  + 强调色
                </button>
                <button
                  type="button"
                  onClick={() =>
                    setAnnouncementDraft((prev) => prev + "<br/>")
                  }
                  className="rounded-md bg-zinc-100 px-2 py-1 text-zinc-700 hover:bg-zinc-200 dark:bg-white/[.05] dark:text-zinc-300 dark:hover:bg-white/[.1]"
                  title="插入换行"
                >
                  + 换行
                </button>
                <button
                  type="button"
                  onClick={() =>
                    setAnnouncementDraft(
                      (prev) => prev + '<img src="https://" alt="图片" style="max-width:100%;border-radius:12px;" />',
                    )
                  }
                  className="rounded-md bg-zinc-100 px-2 py-1 text-zinc-700 hover:bg-zinc-200 dark:bg-white/[.05] dark:text-zinc-300 dark:hover:bg-white/[.1]"
                  title="插入图片"
                >
                  + 图片
                </button>
              </div>

              <textarea
                value={announcementDraft}
                onChange={(e) => setAnnouncementDraft(e.target.value)}
                maxLength={5000}
                rows={5}
                placeholder="输入公告内容，支持普通文本及 <a>、<b>、<span>、<br>、<img> 等 HTML 标签（留空则关闭弹窗）…"
                className="w-full resize-none font-mono rounded-xl border border-black/[.08] bg-zinc-100 px-3 py-2 text-sm text-zinc-800 placeholder:text-zinc-400 focus:outline-2 focus:outline-zinc-500 dark:border-white/[.145] dark:bg-white/[.05] dark:text-zinc-200 dark:placeholder:text-zinc-500"
              />

              {/* 实时 HTML 预览框 */}
              {showAnnouncementPreview && (
                <div className="rounded-2xl border border-black/[.08] bg-zinc-50/80 p-4 dark:border-white/[.1] dark:bg-white/[.02]">
                  <div className="mb-2 text-xs font-medium text-zinc-400 dark:text-zinc-500">
                    弹窗渲染预览效果:
                  </div>
                  <div
                    className="whitespace-pre-wrap break-words rounded-xl bg-white p-4 text-sm leading-relaxed text-zinc-700 shadow-sm dark:bg-[#1f1e1d] dark:text-zinc-200 [&_a]:font-medium [&_a]:text-accent [&_a]:underline [&_a]:underline-offset-2 hover:[&_a]:opacity-80 [&_b]:font-semibold [&_strong]:font-semibold [&_h1]:text-lg [&_h1]:font-bold [&_h2]:text-base [&_h2]:font-bold [&_h3]:text-sm [&_h3]:font-bold [&_img]:my-2 [&_img]:max-w-full [&_img]:rounded-xl [&_ul]:my-2 [&_ul]:list-disc [&_ul]:pl-5 [&_ol]:my-2 [&_ol]:list-decimal [&_ol]:pl-5 [&_blockquote]:my-2 [&_blockquote]:border-l-2 [&_blockquote]:border-accent/40 [&_blockquote]:pl-3 [&_blockquote]:italic [&_code]:rounded [&_code]:bg-zinc-200/60 [&_code]:px-1.5 [&_code]:py-0.5 [&_code]:font-mono [&_code]:text-xs dark:[&_code]:bg-white/10"
                    dangerouslySetInnerHTML={{
                      __html: announcementDraft || "<span class='text-zinc-400'>（暂无内容）</span>",
                    }}
                  />
                </div>
              )}

              <div className="flex items-center justify-between">
                <span className="text-xs text-zinc-400 dark:text-zinc-500">
                  {announcementDraft.length} / 5000
                  {announcement !== announcementDraft.trim() && (
                    <span className="ml-2 text-accent">· 未保存</span>
                  )}
                </span>
                <div className="flex gap-2">
                  {announcement && (
                    <button
                      type="button"
                      onClick={() => {
                        setAnnouncementDraft("");
                      }}
                      className="rounded-full px-4 py-2 text-sm font-medium text-red-600 transition-colors hover:bg-red-50 dark:text-red-400 dark:hover:bg-red-500/10"
                    >
                      清空内容
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => void handleSaveAnnouncement()}
                    disabled={savingAnnouncement || announcement === announcementDraft.trim()}
                    className="rounded-full bg-zinc-950 px-5 py-2 text-sm font-medium text-white transition-opacity hover:opacity-90 disabled:opacity-50 dark:bg-white dark:text-zinc-950"
                  >
                    {savingAnnouncement ? "保存中…" : "保存公告"}
                  </button>
                </div>
              </div>
            </div>
          )}
        </section>

        {/* 代理安全与备案防扫描配置 */}
        <section className="rounded-3xl border border-black/[.08] bg-white p-5 shadow-sm dark:border-white/[.12] dark:bg-[#262624]">
          <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-sm font-medium text-zinc-950 dark:text-zinc-50">
                  代理服务与防扫描控制
                </h2>
                <span
                  className={`rounded-full px-2.5 py-0.5 text-[11px] font-medium transition-colors ${
                    proxyEnabled
                      ? "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400"
                      : "bg-red-500/10 text-red-600 dark:text-red-400"
                  }`}
                >
                  {proxyEnabled ? "● 服务开启中 (404伪装保护)" : "○ 服务已关闭 (彻底阻断)"}
                </span>
              </div>
              <p className="mt-0.5 text-xs text-zinc-400 dark:text-zinc-500">
                支持随时一键关闭代理；未授权或关闭时全量返回真实 404，全链路 URL 动态加密
              </p>
            </div>
            <div className="flex items-center gap-3">
              {/* 开关 Switch */}
              <div className="flex items-center gap-2">
                <span className="text-xs font-medium text-zinc-500 dark:text-zinc-400">
                  {proxyEnabled ? "开启" : "关闭"}
                </span>
                <button
                  type="button"
                  onClick={() => void handleToggleProxy(!proxyEnabled)}
                  disabled={togglingProxy}
                  className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none ${
                    proxyEnabled ? "bg-emerald-600 dark:bg-emerald-500" : "bg-zinc-300 dark:bg-zinc-700"
                  } ${togglingProxy ? "opacity-50" : ""}`}
                  role="switch"
                  aria-checked={proxyEnabled}
                  title={proxyEnabled ? "点击关闭代理服务" : "点击开启代理服务"}
                >
                  <span className="sr-only">切换代理服务开启状态</span>
                  <span
                    className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow ring-0 transition duration-200 ease-in-out ${
                      proxyEnabled ? "translate-x-5" : "translate-x-0"
                    }`}
                  />
                </button>
              </div>

              <button
                type="button"
                onClick={async () => {
                  if (!proxyEnabled) {
                    notify("代理服务当前已关闭，请先开启");
                    return;
                  }
                  try {
                    // 后台静默为当前浏览器签发 30 天免密凭据，直接进入，无需在 URL 携带密码
                    await fetch("/api/proxy-password", { method: "POST" });
                    window.open("/yzproxy", "_blank");
                  } catch {
                    window.open(`/yzproxy?pwd=${encodeURIComponent(proxyPwd)}`, "_blank");
                  }
                }}
                disabled={!proxyEnabled}
                className="rounded-full border border-black/[.08] bg-zinc-100 px-3.5 py-1.5 text-xs font-medium text-zinc-700 transition-colors hover:bg-zinc-200 disabled:cursor-not-allowed disabled:opacity-40 dark:border-white/[.12] dark:bg-white/[.06] dark:text-zinc-300 dark:hover:bg-white/[.1]"
              >
                授权并打开终端 ↗
              </button>
            </div>
          </div>

          {loading ? (
            <p className="text-sm text-zinc-400 dark:text-zinc-500">加载中…</p>
          ) : (
            <div className="flex flex-col gap-4">
              {/* 关闭状态提示条 */}
              {!proxyEnabled && (
                <div className="flex items-start gap-2.5 rounded-2xl border border-red-500/20 bg-red-500/5 p-3.5 text-xs leading-relaxed text-red-700 dark:text-red-400">
                  <span className="mt-0.5 text-sm">🔒</span>
                  <div>
                    <b>代理服务当前已彻底关闭</b>：外部任何请求（包括携带密码或尝试激活）均被强制重定向为真实的 404 伪装页面，任何代理流量均无法穿透，确保域名在检查期间 100% 安全。
                  </div>
                </div>
              )}
              <div className="rounded-2xl bg-zinc-50 p-4 dark:bg-white/[.03]">
                <label className="mb-1.5 block text-xs font-medium text-zinc-700 dark:text-zinc-300">
                  代理访问密钥 (Proxy Key)
                  {isEnvSet && (
                    <span className="ml-2 text-xs text-amber-600 dark:text-amber-400">
                      (由环境变量 PROXY_PASSWORD 设定)
                    </span>
                  )}
                  {!isEnvSet && isUsingAdminPwd && (
                    <span className="ml-2 text-xs text-zinc-400 dark:text-zinc-500">
                      (当前默认同步管理员密码)
                    </span>
                  )}
                </label>
                <div className="flex gap-2">
                  <div className="relative flex-1">
                    <input
                      type={showProxyPwd ? "text" : "password"}
                      value={proxyPwdDraft}
                      onChange={(e) => setProxyPwdDraft(e.target.value)}
                      disabled={isEnvSet}
                      placeholder="设置独立代理访问密钥，留空恢复同步管理员密码"
                      className="w-full rounded-xl border border-black/[.08] bg-white px-3.5 py-2 pr-16 text-sm text-zinc-950 placeholder:text-zinc-400 focus:outline-2 focus:outline-zinc-500 disabled:cursor-not-allowed disabled:opacity-60 dark:border-white/[.145] dark:bg-white/[.05] dark:text-zinc-50"
                    />
                    <button
                      type="button"
                      onClick={() => setShowProxyPwd((prev) => !prev)}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 text-xs text-zinc-400 hover:text-zinc-600 dark:hover:text-zinc-200"
                    >
                      {showProxyPwd ? "隐藏" : "显示"}
                    </button>
                  </div>
                  {!isEnvSet && (
                    <button
                      type="button"
                      onClick={() => void handleSaveProxyPassword()}
                      disabled={savingProxyPwd || proxyPwdDraft.trim() === proxyPwd}
                      className="shrink-0 rounded-xl bg-zinc-950 px-4 py-2 text-sm font-medium text-white transition-opacity hover:opacity-90 disabled:opacity-50 dark:bg-white dark:text-zinc-950"
                    >
                      {savingProxyPwd ? "保存中…" : "更新密钥"}
                    </button>
                  )}
                </div>
              </div>

              {/* 使用安全说明 */}
              <div className="rounded-2xl border border-black/[.06] bg-zinc-50/70 p-4 text-xs leading-relaxed text-zinc-500 dark:border-white/[.08] dark:bg-white/[.02] dark:text-zinc-400">
                <div className="mb-1 font-semibold text-zinc-700 dark:text-zinc-300">
                  🛡️ 备案域名防扫描指南：
                </div>
                <ul className="list-inside list-disc space-y-1">
                  <li>
                    <b>纯净 404 伪装阻断</b>：未授权访问返回 100% 官方标准 404 页面，<b>彻底剔除任何输入框、弹窗和脚本</b>，查看网页源码 (View Source) 毫无破绽，爬虫与巡检完全无法感知代理。
                  </li>
                  <li>
                    <b>后台一键零痕迹打开</b>：直接点击右上角「授权并打开终端」，当前浏览器自动获发 30 天 HttpOnly 凭据，URL 不暴露任何密码参数。
                  </li>
                  <li>
                    <b>外部免后台访问</b>：在私密窗口或其他设备访问 <code>/yzproxy?pwd=密钥</code>，验证成功后自动 302 重定向并<b>立即擦除地址栏密码</b>，写入 30 天长效免密 Cookie。
                  </li>
                  <li>
                    <b>全量密文混淆</b>：网页所有请求自动走 RC4 动态随机盐加密，CDN 访问日志与网关防火墙无法嗅探实际访问的目标域名。
                  </li>
                </ul>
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
                    onClick={() => handleDeleteLink(link.id)}
                    className="ml-3 shrink-0 rounded-full px-3 py-1 text-xs font-medium text-red-600 transition-colors hover:bg-red-50 dark:text-red-400 dark:hover:bg-red-500/10"
                  >
                    删除
                  </button>
                </li>
              ))}
            </ul>
          )}
        </section>

        {/* 评论管理 */}
        <section className="rounded-3xl border border-black/[.08] bg-white p-5 shadow-sm dark:border-white/[.12] dark:bg-[#262624]">
          <h2 className="mb-4 text-sm font-medium text-zinc-500 dark:text-zinc-400">
            评论管理
          </h2>

          {comments.length === 0 ? (
            <p className="py-2 text-center text-sm text-zinc-400 dark:text-zinc-500">
              暂无评论
            </p>
          ) : (
            <ul className="flex flex-col gap-2">
              {comments.map((comment) => (
                <li
                  key={comment.id}
                  className="rounded-xl border border-black/[.06] bg-zinc-50 px-3 py-2.5 dark:border-white/[.08] dark:bg-white/[.03]"
                >
                  {editingId === comment.id ? (
                    <div className="flex flex-col gap-2">
                      <input
                        type="text"
                        value={editNickname}
                        onChange={(e) => setEditNickname(e.target.value)}
                        maxLength={20}
                        className="w-full rounded-lg border border-black/[.08] bg-white px-2 py-1.5 text-sm text-zinc-800 focus:outline-2 focus:outline-zinc-500 dark:border-white/[.145] dark:bg-white/[.05] dark:text-zinc-200"
                      />
                      <textarea
                        value={editContent}
                        onChange={(e) => setEditContent(e.target.value)}
                        maxLength={500}
                        rows={2}
                        className="w-full resize-none rounded-lg border border-black/[.08] bg-white px-2 py-1.5 text-sm text-zinc-800 focus:outline-2 focus:outline-zinc-500 dark:border-white/[.145] dark:bg-white/[.05] dark:text-zinc-200"
                      />
                      <div className="flex gap-2 self-end">
                        <button
                          type="button"
                          onClick={cancelEdit}
                          className="rounded-full px-3 py-1 text-xs font-medium text-zinc-500 transition-colors hover:bg-zinc-200 dark:text-zinc-400 dark:hover:bg-white/[.1]"
                        >
                          取消
                        </button>
                        <button
                          type="button"
                          onClick={handleSaveComment}
                          className="rounded-full bg-zinc-950 px-3 py-1 text-xs font-medium text-white transition-opacity hover:opacity-90 dark:bg-white dark:text-zinc-950"
                        >
                          保存
                        </button>
                      </div>
                    </div>
                  ) : (
                    <>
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
                      <div className="mt-2 flex gap-2">
                        <button
                          type="button"
                          onClick={() => startEdit(comment)}
                          className="rounded-full px-3 py-1 text-xs font-medium text-zinc-500 transition-colors hover:bg-zinc-200 dark:text-zinc-400 dark:hover:bg-white/[.1]"
                        >
                          编辑
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteComment(comment.id)}
                          className="rounded-full px-3 py-1 text-xs font-medium text-red-600 transition-colors hover:bg-red-50 dark:text-red-400 dark:hover:bg-red-500/10"
                        >
                          删除
                        </button>
                      </div>
                    </>
                  )}
                </li>
              ))}
            </ul>
          )}
        </section>

        {/* 博客管理 */}
        <section className="rounded-3xl border border-black/[.08] bg-white p-5 shadow-sm dark:border-white/[.12] dark:bg-[#262624]">
          <div className="mb-4 flex items-center justify-between">
            <div>
              <h2 className="text-sm font-medium text-zinc-950 dark:text-zinc-50">
                博客管理
              </h2>
              <p className="mt-0.5 text-xs text-zinc-400 dark:text-zinc-500">
                支持 HTML 富文本编写，文章公开展示在主页博客专区
              </p>
            </div>
            <div className="flex items-center gap-2">
              <Link
                href="/#blog"
                target="_blank"
                className="rounded-full border border-black/[.08] bg-zinc-100 px-3 py-1 text-xs font-medium text-zinc-700 transition-colors hover:bg-zinc-200 dark:border-white/[.12] dark:bg-white/[.06] dark:text-zinc-300 dark:hover:bg-white/[.1]"
              >
                查看博客 ↗
              </Link>
              <button
                type="button"
                onClick={() => setShowBlogPreview((prev) => !prev)}
                className="rounded-full border border-black/[.08] bg-zinc-100 px-3 py-1 text-xs font-medium text-zinc-700 transition-colors hover:bg-zinc-200 dark:border-white/[.12] dark:bg-white/[.06] dark:text-zinc-300 dark:hover:bg-white/[.1]"
              >
                {showBlogPreview ? "隐藏预览" : "实时预览"}
              </button>
            </div>
          </div>

          {loading ? (
            <p className="text-sm text-zinc-400 dark:text-zinc-500">加载中…</p>
          ) : (
            <div className="flex flex-col gap-4">
              {/* 文章编辑表单 */}
              <div className="rounded-2xl border border-black/[.06] bg-zinc-50/80 p-4 dark:border-white/[.08] dark:bg-white/[.02]">
                <div className="mb-3 flex items-center justify-between">
                  <span className="text-xs font-medium text-zinc-700 dark:text-zinc-300">
                    {editingPostId !== null ? "✏️ 编辑文章" : "📝 新建文章"}
                  </span>
                  {editingPostId !== null && (
                    <button
                      type="button"
                      onClick={resetBlogForm}
                      className="text-xs text-zinc-500 transition-colors hover:text-zinc-950 dark:text-zinc-400 dark:hover:text-zinc-50"
                    >
                      取消编辑 → 新建
                    </button>
                  )}
                </div>

                <div className="flex flex-col gap-2.5">
                  <input
                    type="text"
                    value={blogTitle}
                    onChange={(e) => setBlogTitle(e.target.value)}
                    placeholder="文章标题"
                    maxLength={200}
                    className="w-full rounded-xl border border-black/[.08] bg-white px-3.5 py-2 text-sm font-medium text-zinc-950 placeholder:text-zinc-400 focus:outline-2 focus:outline-zinc-500 dark:border-white/[.145] dark:bg-white/[.05] dark:text-zinc-50"
                  />
                  <input
                    type="text"
                    value={blogSummary}
                    onChange={(e) => setBlogSummary(e.target.value)}
                    placeholder="文章摘要（可选，用于列表展示）"
                    maxLength={500}
                    className="w-full rounded-xl border border-black/[.08] bg-white px-3.5 py-2 text-sm text-zinc-800 placeholder:text-zinc-400 focus:outline-2 focus:outline-zinc-500 dark:border-white/[.145] dark:bg-white/[.05] dark:text-zinc-200"
                  />

                  {/* HTML 快捷标签 */}
                  <div className="flex flex-wrap items-center gap-1.5 text-xs">
                    <span className="text-zinc-400 dark:text-zinc-500">插入:</span>
                    {[
                      { label: "标题", tag: "<h2>标题</h2>" },
                      { label: "加粗", tag: "<b>加粗文字</b>" },
                      { label: "链接", tag: '<a href="https://" target="_blank">链接文字</a>' },
                      { label: "图片", tag: '<img src="https://" alt="图片" style="max-width:100%;border-radius:12px;" />' },
                      { label: "代码", tag: "<code>code</code>" },
                      { label: "引用", tag: "<blockquote>引用文字</blockquote>" },
                      { label: "分割线", tag: "<hr/>" },
                      { label: "换行", tag: "<br/>" },
                    ].map((item) => (
                      <button
                        key={item.label}
                        type="button"
                        onClick={() => setBlogContent((prev) => prev + item.tag)}
                        className="rounded-md bg-zinc-100 px-2 py-1 text-zinc-700 hover:bg-zinc-200 dark:bg-white/[.05] dark:text-zinc-300 dark:hover:bg-white/[.1]"
                      >
                        + {item.label}
                      </button>
                    ))}
                  </div>

                  <textarea
                    value={blogContent}
                    onChange={(e) => setBlogContent(e.target.value)}
                    placeholder="文章正文（支持 HTML 标签）…"
                    rows={12}
                    maxLength={50000}
                    className="w-full resize-y font-mono rounded-xl border border-black/[.08] bg-white px-3.5 py-2.5 text-sm text-zinc-800 placeholder:text-zinc-400 focus:outline-2 focus:outline-zinc-500 dark:border-white/[.145] dark:bg-white/[.05] dark:text-zinc-200"
                  />

                  {/* 实时预览 */}
                  {showBlogPreview && (
                    <div className="rounded-2xl border border-black/[.08] bg-white p-5 dark:border-white/[.1] dark:bg-[#1f1e1d]">
                      <div className="mb-2 text-xs font-medium text-zinc-400 dark:text-zinc-500">
                        文章渲染预览:
                      </div>
                      {blogTitle && (
                        <h2 className="mb-3 font-serif text-xl font-bold text-zinc-950 dark:text-zinc-50">
                          {blogTitle}
                        </h2>
                      )}
                      <div
                        className="whitespace-pre-wrap break-words text-sm leading-relaxed text-zinc-700 dark:text-zinc-300 [&_a]:font-medium [&_a]:text-accent [&_a]:underline [&_a]:underline-offset-2 hover:[&_a]:opacity-80 [&_b]:font-semibold [&_strong]:font-semibold [&_h1]:text-lg [&_h1]:font-bold [&_h2]:text-base [&_h2]:font-bold [&_h3]:text-sm [&_h3]:font-bold [&_img]:my-2 [&_img]:max-w-full [&_img]:rounded-xl [&_ul]:my-2 [&_ul]:list-disc [&_ul]:pl-5 [&_ol]:my-2 [&_ol]:list-decimal [&_ol]:pl-5 [&_blockquote]:my-2 [&_blockquote]:border-l-2 [&_blockquote]:border-accent/40 [&_blockquote]:pl-3 [&_blockquote]:italic [&_code]:rounded [&_code]:bg-zinc-200/60 [&_code]:px-1.5 [&_code]:py-0.5 [&_code]:font-mono [&_code]:text-xs dark:[&_code]:bg-white/10"
                        dangerouslySetInnerHTML={{
                          __html: blogContent || "<span class='text-zinc-400'>（暂无内容）</span>",
                        }}
                      />
                    </div>
                  )}

                  <div className="flex items-center justify-between">
                    <span className="text-xs text-zinc-400 dark:text-zinc-500">
                      {blogContent.length} / 50000
                    </span>
                    <button
                      type="button"
                      onClick={() => void handleSavePost()}
                      disabled={savingPost || !blogTitle.trim()}
                      className="rounded-full bg-zinc-950 px-5 py-2 text-sm font-medium text-white transition-opacity hover:opacity-90 disabled:opacity-50 dark:bg-white dark:text-zinc-950"
                    >
                      {savingPost
                        ? "保存中…"
                        : editingPostId !== null
                          ? "更新文章"
                          : "发布文章"}
                    </button>
                  </div>
                </div>
              </div>

              {/* 已有文章列表 */}
              {blogPosts.length === 0 ? (
                <p className="py-2 text-center text-sm text-zinc-400 dark:text-zinc-500">
                  暂无文章
                </p>
              ) : (
                <ul className="flex flex-col gap-2">
                  {blogPosts.map((post) => (
                    <li
                      key={post.id}
                      className="rounded-xl border border-black/[.06] bg-zinc-50 px-4 py-3 dark:border-white/[.08] dark:bg-white/[.03]"
                    >
                      <div className="mb-1 flex items-start justify-between gap-3">
                        <div className="min-w-0 flex-1">
                          <h3 className="truncate text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                            {post.title}
                          </h3>
                          {post.summary && (
                            <p className="mt-0.5 line-clamp-1 text-xs text-zinc-500 dark:text-zinc-400">
                              {post.summary}
                            </p>
                          )}
                        </div>
                        <span className="shrink-0 text-[10px] text-zinc-400 dark:text-zinc-500">
                          {formatTime(post.createdAt)}
                        </span>
                      </div>
                      <div className="mt-2 flex gap-2">
                        <Link
                          href={`/?post=${post.id}#blog`}
                          target="_blank"
                          className="rounded-full px-3 py-1 text-xs font-medium text-zinc-500 transition-colors hover:bg-zinc-200 dark:text-zinc-400 dark:hover:bg-white/[.1]"
                        >
                          查看
                        </Link>
                        <button
                          type="button"
                          onClick={() => startEditPost(post)}
                          className="rounded-full px-3 py-1 text-xs font-medium text-zinc-500 transition-colors hover:bg-zinc-200 dark:text-zinc-400 dark:hover:bg-white/[.1]"
                        >
                          编辑
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeletePost(post.id)}
                          className="rounded-full px-3 py-1 text-xs font-medium text-red-600 transition-colors hover:bg-red-50 dark:text-red-400 dark:hover:bg-red-500/10"
                        >
                          删除
                        </button>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}
        </section>
          </>
        )}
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
