import { NextResponse, type NextRequest } from "next/server";

const LOCAL_HOST_PATTERN = /^(localhost|127\.0\.0\.1|\[::1\]|::1)(:\d+)?$/i;

// 经 HTTPS 反向代理（Nginx / CDN 等）转发时，依据 x-forwarded-proto
// 将明文 HTTP 请求 308 重定向到 HTTPS。
// Next 服务器会为明文请求自动填充 x-forwarded-proto，
// 因此本机直连（开发环境）需按 host 跳过，避免重定向循环。
export function proxy(request: NextRequest) {
  const host = request.headers.get("host") ?? "";

  if (LOCAL_HOST_PATTERN.test(host)) {
    return NextResponse.next();
  }

  const forwardedProto = request.headers
    .get("x-forwarded-proto")
    ?.split(",")[0]
    ?.trim();

  if (forwardedProto && forwardedProto !== "https") {
    const httpsUrl = request.nextUrl.clone();
    httpsUrl.protocol = "https:";
    return NextResponse.redirect(httpsUrl, 308);
  }

  return NextResponse.next();
}

export const config = {
  // 排除 Next 内部资源与 public 静态目录：
  // 图片优化器 /_next/image 会经内部 HTTP 回源获取 /images/... 原图，
  // 该请求同样被自动填上 x-forwarded-proto: http，若被重定向会导致优化失败。
  matcher: ["/((?!_next/|favicon.ico|images/|music/).*)"],
};
