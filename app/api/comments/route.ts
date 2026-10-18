import { NextResponse } from "next/server";

import { isAdmin } from "@/lib/auth";
import {
  addComment,
  deleteComment,
  readComments,
  updateComment,
} from "@/lib/store";

export const dynamic = "force-dynamic";

const MAX_COMMENTS = 200;
const NICKNAME_MAX = 20;
const CONTENT_MAX = 500;

export async function GET() {
  try {
    const comments = await readComments(MAX_COMMENTS);
    return NextResponse.json({ comments });
  } catch {
    return NextResponse.json(
      { error: "评论加载失败" },
      { status: 500 },
    );
  }
}

export async function POST(request: Request) {
  let body: { nickname?: unknown; content?: unknown };

  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "请求格式错误" }, { status: 400 });
  }

  const nickname = typeof body.nickname === "string" ? body.nickname.trim() : "";
  const content = typeof body.content === "string" ? body.content.trim() : "";

  if (!nickname || !content) {
    return NextResponse.json({ error: "昵称和内容不能为空" }, { status: 400 });
  }

  if (nickname.length > NICKNAME_MAX) {
    return NextResponse.json(
      { error: `昵称最多 ${NICKNAME_MAX} 个字符` },
      { status: 400 },
    );
  }

  if (content.length > CONTENT_MAX) {
    return NextResponse.json(
      { error: `内容最多 ${CONTENT_MAX} 个字符` },
      { status: 400 },
    );
  }

  try {
    const comment = await addComment(nickname, content);
    return NextResponse.json({ comment }, { status: 201 });
  } catch {
    return NextResponse.json({ error: "评论提交失败" }, { status: 500 });
  }
}

// 编辑评论（后台用，需管理员登录）
export async function PATCH(request: Request) {
  if (!(await isAdmin())) {
    return NextResponse.json({ error: "未授权" }, { status: 401 });
  }

  let body: { id?: unknown; nickname?: unknown; content?: unknown };

  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "请求格式错误" }, { status: 400 });
  }

  const id = typeof body.id === "number" ? body.id : Number(body.id);
  const nickname = typeof body.nickname === "string" ? body.nickname.trim() : "";
  const content = typeof body.content === "string" ? body.content.trim() : "";

  if (!Number.isFinite(id) || id <= 0) {
    return NextResponse.json({ error: "缺少有效的评论 id" }, { status: 400 });
  }

  if (!nickname || !content) {
    return NextResponse.json({ error: "昵称和内容不能为空" }, { status: 400 });
  }

  try {
    const comment = await updateComment(id, nickname, content);
    if (!comment) {
      return NextResponse.json({ error: "评论不存在" }, { status: 404 });
    }
    return NextResponse.json({ comment });
  } catch {
    return NextResponse.json({ error: "评论编辑失败" }, { status: 500 });
  }
}

// 删除评论（后台用，需管理员登录）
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

  if (!Number.isFinite(id) || id <= 0) {
    return NextResponse.json({ error: "缺少有效的评论 id" }, { status: 400 });
  }

  try {
    await deleteComment(id);
    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json({ error: "评论删除失败" }, { status: 500 });
  }
}
