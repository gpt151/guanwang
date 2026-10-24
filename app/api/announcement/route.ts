import { revalidatePath } from "next/cache";
import { NextResponse } from "next/server";

import { isAdmin } from "@/lib/auth";
import { readAnnouncement, updateAnnouncement } from "@/lib/store";

export const dynamic = "force-dynamic";

// 公开读取公告
export async function GET() {
  try {
    const announcement = await readAnnouncement();
    return NextResponse.json({ announcement });
  } catch {
    return NextResponse.json({ error: "公告加载失败" }, { status: 500 });
  }
}

// 后台更新公告（需管理员登录）
export async function PUT(request: Request) {
  if (!(await isAdmin())) {
    return NextResponse.json({ error: "未授权" }, { status: 401 });
  }

  let body: { content?: unknown };

  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "请求格式错误" }, { status: 400 });
  }

  const content = typeof body.content === "string" ? body.content.trim() : "";

  // 允许清空公告（content 为空字符串），支持 HTML 格式，上限扩展为 5000 字符
  if (content.length > 5000) {
    return NextResponse.json(
      { error: "公告内容不能超过 5000 字" },
      { status: 400 },
    );
  }

  try {
    await updateAnnouncement(content);
    revalidatePath("/");
    return NextResponse.json({ ok: true, announcement: content });
  } catch {
    return NextResponse.json({ error: "公告更新失败" }, { status: 500 });
  }
}
