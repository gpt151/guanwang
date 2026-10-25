import type { NextConfig } from "next";

const securityHeaders = [
  {
    key: "Strict-Transport-Security",
    value: "max-age=63072000; includeSubDomains; preload",
  },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  {
    key: "Permissions-Policy",
    value: "camera=(), microphone=(), geolocation=(), payment=()",
  },
];

// CSP 依赖 'unsafe-inline' 运行防主题闪烁的内联脚本与 React 内联样式；
// 开发模式的 HMR 需要 eval，因此 CSP 仅在生产环境启用。
// 注意：不加 upgrade-insecure-requests —— HTTPS 强制已由 HSTS 与
// proxy.ts 的 308 重定向负责，该指令会把 http 预览环境的同源子资源
// （next/image 的 /_next/image 等）升级到不存在的 https 端点导致加载失败。
const contentSecurityPolicy = [
  "default-src 'self'",
  "script-src 'self' 'unsafe-inline'",
  "style-src 'self' 'unsafe-inline'",
  "font-src 'self' data:",
  "img-src 'self' data: blob: https:",
  "connect-src 'self' https://v1.hitokoto.cn",
  "frame-ancestors 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "object-src 'none'",
].join("; ");

const nextConfig: NextConfig = {
  images: {
    formats: ["image/avif", "image/webp"],
    remotePatterns: [
      {
        protocol: "https",
        hostname: "**",
      },
      {
        protocol: "http",
        hostname: "**",
      },
    ],
  },
  async headers() {
    return [
      {
        // 仅对非 yzproxy 路由启用严格安全头与 CSP（避免破坏代理目标网页与搜索引擎的正常脚本执行）
        source: "/((?!yzproxy).*)",
        headers:
          process.env.NODE_ENV === "production"
            ? [
                ...securityHeaders,
                { key: "Content-Security-Policy", value: contentSecurityPolicy },
              ]
            : securityHeaders,
      },
    ];
  },
};

export default nextConfig;
