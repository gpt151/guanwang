import { revalidatePath } from "next/cache";
import { NextResponse } from "next/server";

import { isAdmin } from "@/lib/auth";
import {
  addBlogPost,
  deleteBlogPost,
  readBlogPosts,
  updateBlogPost,
} from "@/lib/store";

export const dynamic = "force-dynamic";

// 公开读取博客列表
export async function GET() {
  try {
    const posts = await readBlogPosts();
    return NextResponse.json({ posts });
  } catch {
    return NextResponse.json({ error: "博客加载失败" }, { status: 500 });
  }
}

// 后台新建文章（需管理员登录）
export async function POST(request: Request) {
  if (!(await isAdmin())) {
    return NextResponse.json({ error: "未授权" }, { status: 401 });
  }

  let body: { title?: unknown; content?: unknown; summary?: unknown };

  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "请求格式错误" }, { status: 400 });
  }

  const title = typeof body.title === "string" ? body.title.trim() : "";
  const content = typeof body.content === "string" ? body.content.trim() : "";
  const summary = typeof body.summary === "string" ? body.summary.trim() : "";

  if (!title) {
    return NextResponse.json({ error: "标题不能为空" }, { status: 400 });
  }

  if (title.length > 200) {
    return NextResponse.json(
      { error: "标题不能超过 200 字" },
      { status: 400 },
    );
  }

  if (content.length > 50000) {
    return NextResponse.json(
      { error: "内容不能超过 50000 字" },
      { status: 400 },
    );
  }

  try {
    const post = await addBlogPost(title, content, summary.slice(0, 500));
    revalidatePath("/blog");
    return NextResponse.json({ ok: true, post });
  } catch {
    return NextResponse.json({ error: "文章创建失败" }, { status: 500 });
  }
}

// 后台编辑文章（需管理员登录）
export async function PATCH(request: Request) {
  if (!(await isAdmin())) {
    return NextResponse.json({ error: "未授权" }, { status: 401 });
  }

  let body: { id?: unknown; title?: unknown; content?: unknown; summary?: unknown };

  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "请求格式错误" }, { status: 400 });
  }

  const id = typeof body.id === "number" ? body.id : Number(body.id);
  const title = typeof body.title === "string" ? body.title.trim() : "";
  const content = typeof body.content === "string" ? body.content.trim() : "";
  const summary = typeof body.summary === "string" ? body.summary.trim() : "";

  if (!id || Number.isNaN(id)) {
    return NextResponse.json({ error: "缺少文章 ID" }, { status: 400 });
  }

  if (!title) {
    return NextResponse.json({ error: "标题不能为空" }, { status: 400 });
  }

  try {
    const post = await updateBlogPost(id, title, content, summary.slice(0, 500));
    if (!post) {
      return NextResponse.json({ error: "文章不存在" }, { status: 404 });
    }
    revalidatePath("/blog");
    revalidatePath(`/blog/${id}`);
    return NextResponse.json({ ok: true, post });
  } catch {
    return NextResponse.json({ error: "文章更新失败" }, { status: 500 });
  }
}

// 后台删除文章（需管理员登录）
export async function DELETE(request: Request) {
  if (!(await isAdmin())) {
    return NextResponse.json({ error: "未授权" }, { status: 401 });
  }

  let body: { id?: unknown };

  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "请求格式错误" }, { status: 400 });
  }

  const id = typeof body.id === "number" ? body.id : Number(body.id);

  if (!id || Number.isNaN(id)) {
    return NextResponse.json({ error: "缺少文章 ID" }, { status: 400 });
  }

  try {
    await deleteBlogPost(id);
    revalidatePath("/blog");
    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json({ error: "删除失败" }, { status: 500 });
  }
}
