import type { Metadata, Viewport } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "Youzai の个人主页 | 聚合搜索、博客与项目导航",
  description:
    "Youzai 的个人主页：一站式聚合必应、谷歌、百度和 GitHub 搜索，收录个人博客、开源项目、公共 API 服务与游戏联机社区等常用站点导航，支持一言金句、深浅色主题与快捷键操作。",
  keywords: ["Youzai", "个人主页", "聚合搜索", "站点导航", "开发者"],
  authors: [{ name: "Youzai" }],
  openGraph: {
    title: "Youzai の个人主页 | 聚合搜索、博客与项目导航",
    description:
      "一站式聚合必应、谷歌、百度和 GitHub 搜索，收录个人博客、开源项目与常用站点导航。",
    type: "website",
    locale: "zh_CN",
    siteName: "Youzai の个人主页",
  },
  twitter: {
    card: "summary",
    title: "Youzai の个人主页 | 聚合搜索、博客与项目导航",
    description:
      "一站式聚合必应、谷歌、百度和 GitHub 搜索，收录个人博客、开源项目与常用站点导航。",
  },
  robots: { index: true, follow: true },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

const THEME_INIT_SCRIPT = `(function(){try{var t=localStorage.getItem("theme");var d=t==="dark"||(!t&&window.matchMedia("(prefers-color-scheme: dark)").matches);document.documentElement.classList.toggle("dark",d)}catch(e){}})()`;

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="zh-CN"
      suppressHydrationWarning
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col">
        <script dangerouslySetInnerHTML={{ __html: THEME_INIT_SCRIPT }} />
        {children}
      </body>
    </html>
  );
}
