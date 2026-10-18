import { cookies } from "next/headers";

import { readAdminPassword } from "@/lib/store";

// 后台鉴权：基于 JSON 数据文件中的密码（data/site.json 的 adminPassword 字段）。
// 不依赖 .env 环境变量，避免敏感信息暴露。
//
// 登录成功后签发一个 httpOnly、带签名（HMAC）的 cookie，有效期 7 天。
// 所有后台写操作 API 都通过 isAdmin() 校验该 cookie，避免被绕过页面直接调用接口。

const COOKIE_NAME = "admin_token";
const SESSION_SECRET = "youzai-home-admin-secret";

// 用 Web Crypto 做 HMAC-SHA256 签名，避免引入额外依赖。
async function sign(value: string): Promise<string> {
  const encoder = new TextEncoder();
  const key = await crypto.subtle.importKey(
    "raw",
    encoder.encode(SESSION_SECRET),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const sig = await crypto.subtle.sign("HMAC", key, encoder.encode(value));
  return Array.from(new Uint8Array(sig))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

// 校验密码是否正确（从 JSON 数据文件读取期望密码）
export async function verifyPassword(input: string): Promise<boolean> {
  const expected = await readAdminPassword();
  if (!expected) {
    return false;
  }
  // 使用常量时间比较，降低时序攻击风险
  const a = input;
  const b = expected;
  if (a.length !== b.length) {
    return false;
  }
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

// 生成登录令牌（时间戳 + 签名）
async function createToken(): Promise<string> {
  const timestamp = Date.now().toString();
  const signature = await sign(timestamp);
  return `${timestamp}.${signature}`;
}

// 校验令牌是否有效
async function verifyToken(token: string): Promise<boolean> {
  const [timestamp, signature] = token.split(".");
  if (!timestamp || !signature) {
    return false;
  }

  const expected = await sign(timestamp);
  if (signature !== expected) {
    return false;
  }

  // 有效期 7 天
  const age = Date.now() - Number(timestamp);
  if (Number.isNaN(age) || age < 0 || age > 7 * 24 * 60 * 60 * 1000) {
    return false;
  }

  return true;
}

// 判断当前请求是否为已登录管理员
export async function isAdmin(): Promise<boolean> {
  const cookieStore = await cookies();
  const token = cookieStore.get(COOKIE_NAME)?.value;
  if (!token) {
    return false;
  }
  return verifyToken(token);
}

// 登录成功后写入 cookie（在 Route Handler 中调用）
export async function setAdminCookie(): Promise<void> {
  const cookieStore = await cookies();
  const token = await createToken();
  cookieStore.set(COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 7 * 24 * 60 * 60, // 7 天
  });
}

// 登出：清除 cookie
export async function clearAdminCookie(): Promise<void> {
  const cookieStore = await cookies();
  cookieStore.set(COOKIE_NAME, "", {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 0,
  });
}
