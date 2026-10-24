import { NextResponse } from "next/server";

import { isAdmin } from "@/lib/auth";
import {
  readAdminPassword,
  readProxyEnabled,
  readProxyPassword,
  updateProxyEnabled,
  updateProxyPassword,
} from "@/lib/store";

export const dynamic = "force-dynamic";

export async function GET() {
  const authed = await isAdmin();
  if (!authed) {
    return NextResponse.json({ error: "未登录" }, { status: 401 });
  }

  const isEnvSet = Boolean(process.env.PROXY_PASSWORD);
  const currentProxyPassword = await readProxyPassword();
  const adminPassword = await readAdminPassword();
  const proxyEnabled = await readProxyEnabled();

  return NextResponse.json({
    isEnvSet,
    isUsingAdminPassword: currentProxyPassword === adminPassword,
    proxyPassword: currentProxyPassword,
    proxyEnabled,
  });
}

export async function PUT(request: Request) {
  const authed = await isAdmin();
  if (!authed) {
    return NextResponse.json({ error: "未登录" }, { status: 401 });
  }

  let body: { password?: unknown; enabled?: unknown };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "请求格式错误" }, { status: 400 });
  }

  // 1. 处理代理开启/关闭状态切换
  if (typeof body.enabled === "boolean") {
    await updateProxyEnabled(body.enabled);
  }

  // 2. 处理代理密码修改
  if (typeof body.password === "string") {
    if (process.env.PROXY_PASSWORD) {
      return NextResponse.json(
        { error: "已通过环境变量 PROXY_PASSWORD 配置密码，无法在后台修改" },
        { status: 400 },
      );
    }
    await updateProxyPassword(body.password.trim());
  }

  const activePassword = await readProxyPassword();
  const activeEnabled = await readProxyEnabled();

  return NextResponse.json({
    ok: true,
    proxyPassword: activePassword,
    proxyEnabled: activeEnabled,
  });
}
