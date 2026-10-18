import { NextResponse } from "next/server";

import { isAdmin } from "@/lib/auth";
import {
  addFriendLink,
  readFriendLinks,
  removeFriendLink,
} from "@/lib/store";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const friendLinks = await readFriendLinks();
    return NextResponse.json({ friendLinks });
  } catch {
    return NextResponse.json({ error: "友链加载失败" }, { status: 500 });
  }
}

// 后台新增友链（需管理员登录）
export async function POST(request: Request) {
  if (!(await isAdmin())) {
    return NextResponse.json({ error: "未授权" }, { status: 401 });
  }

  let body: { label?: unknown; href?: unknown; icon?: unknown };

  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "请求格式错误" }, { status: 400 });
  }

  const label = typeof body.label === "string" ? body.label.trim() : "";
  const href = typeof body.href === "string" ? body.href.trim() : "";
  const icon =
    typeof body.icon === "string" && body.icon.trim()
      ? body.icon.trim()
      : undefined;

  if (!label || !href) {
    return NextResponse.json({ error: "名称和链接不能为空" }, { status: 400 });
  }

  try {
    const link = await addFriendLink(label, href, icon);
    return NextResponse.json({ link }, { status: 201 });
  } catch {
    return NextResponse.json({ error: "友链添加失败" }, { status: 500 });
  }
}

// 后台删除友链（需管理员登录）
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
    return NextResponse.json({ error: "缺少有效的友链 id" }, { status: 400 });
  }

  try {
    await removeFriendLink(id);
    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json({ error: "友链删除失败" }, { status: 500 });
  }
}
