import { NextResponse } from "next/server";

import {
  clearAdminCookie,
  isAdmin,
  setAdminCookie,
  verifyPassword,
} from "@/lib/auth";

export const dynamic = "force-dynamic";

// 登录：校验密码，成功后签发 cookie
export async function POST(request: Request) {
  let body: { password?: unknown };

  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "请求格式错误" }, { status: 400 });
  }

  const password = typeof body.password === "string" ? body.password : "";

  if (!password) {
    return NextResponse.json({ error: "请输入密码" }, { status: 400 });
  }

  if (!(await verifyPassword(password))) {
    return NextResponse.json({ error: "密码错误" }, { status: 401 });
  }

  await setAdminCookie();
  return NextResponse.json({ ok: true });
}

// 登出：清除 cookie
export async function DELETE() {
  await clearAdminCookie();
  return NextResponse.json({ ok: true });
}

// 查询当前是否已登录（供 admin 页判断）
export async function GET() {
  const authed = await isAdmin();
  return NextResponse.json({ authed });
}
