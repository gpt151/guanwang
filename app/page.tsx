import Image from "next/image";

import { Clock } from "@/components/clock";
import { CopyQQButton } from "@/components/copy-qq-button";
import { Hitokoto } from "@/components/hitokoto";
import { MusicToggle } from "@/components/music-toggle";
import { ParticleTrail } from "@/components/particle-trail";
import { SearchBox } from "@/components/search-box";
import { StandbyTitle } from "@/components/standby-title";
import { ThemeToggle } from "@/components/theme-toggle";
import { ToastProvider } from "@/components/toast";
import { fetchHitokoto } from "@/lib/hitokoto";

const QUICK_LINKS = [
  { label: "GitHub 项目", href: "https://github.com/gpt151" },
] as const;

const RELATED_SITES = [
  {
    label: "EnderLink 联机",
    href: "https://www.teft.cn",
    icon: "/images/enderlink.png",
  },
  {
    label: "酷柏云IDC",
    href: "https://www.opsmrt.com",
    icon: "/images/coolpo.ico",
  },
  {
    label: "daiyuhan的个人主页",
    href: "https://www.daiyuhan.com/",
    icon: "/images/Daiyuhan.jpg",
  },
  {
    label: "muhan的个人主页",
    href: "https://www.muhan.wiki/",
    icon: "/images/muhan.png",
  },
  {
    label: "夜轻Blog",
    href: "https://www.yeqing.net/",
    icon: "/images/yeqing.webp",
  },
] as const;

const CARD_CLASS =
  "rounded-3xl border border-black/[.08] bg-white shadow-[0_2px_16px_rgba(60,50,30,0.06)] dark:border-white/[.12] dark:bg-[#262624] dark:shadow-[0_2px_16px_rgba(0,0,0,0.4)]";

export default async function Home() {
  const initialQuote = await fetchHitokoto({ revalidate: 60 });

  return (
    <ToastProvider>
      <StandbyTitle />
      <ParticleTrail />

      <div className="flex min-h-screen flex-col items-center justify-center gap-6 bg-gradient-to-b from-zinc-100 via-zinc-50 to-zinc-100 px-5 py-10 font-sans dark:from-zinc-950 dark:via-[#1b1a18] dark:to-zinc-950 sm:px-6 sm:py-16">
        <main className="relative z-10 grid w-full max-w-3xl gap-5 md:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
          {/* 左栏：身份卡 */}
          <section
            className={`flex flex-col justify-between gap-8 p-7 ${CARD_CLASS}`}
          >
            <div className="flex flex-col items-center gap-3 text-center">
              <Image
                src="/images/avatar.jpg"
                alt="Youzai 的头像"
                width={96}
                height={96}
                priority
                className="h-24 w-24 rounded-full object-cover ring-1 ring-black/10 dark:ring-white/10"
              />
              <div className="flex flex-col gap-1">
                <h1 className="font-serif text-3xl font-semibold tracking-tight text-zinc-950 dark:text-zinc-50">
                  Youzai
                </h1>
                <span className="text-xs font-medium text-zinc-400 dark:text-zinc-500">
                  一个喜欢折腾的开发者
                </span>
              </div>
              <Hitokoto initialQuote={initialQuote} />
            </div>

            {/* 底部：时钟 + 音乐控制 */}
            <div className="flex items-end justify-between border-t border-black/[.06] pt-4 dark:border-white/[.08]">
              <Clock />
              <div className="flex gap-2">
                <MusicToggle />
                <ThemeToggle />
              </div>
            </div>
          </section>

          {/* 右栏：操作区 */}
          <div className="flex flex-col gap-5">
            {/* 聚合搜索 */}
            <SearchBox />

            {/* 快捷入口 */}
            <nav
              aria-label="快捷入口"
              className={`divide-y divide-black/[.06] overflow-hidden dark:divide-white/[.08] ${CARD_CLASS}`}
            >
              {QUICK_LINKS.map((link) => (
                <a
                  key={link.href}
                  href={link.href}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="group flex items-center justify-between px-4 py-3.5 text-sm font-medium text-zinc-950 transition-colors hover:bg-black/[.03] focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-zinc-500 dark:text-zinc-50 dark:hover:bg-white/[.04]"
                >
                  <span>{link.label}</span>
                  <svg
                    className="h-4 w-4 text-zinc-400 transition-transform group-hover:translate-x-0.5"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                    aria-hidden="true"
                  >
                    <polyline points="9 18 15 12 9 6" />
                  </svg>
                </a>
              ))}
              <CopyQQButton />
            </nav>

            {/* 相关站点 */}
            <section
              className={`flex flex-col gap-3 p-4 ${CARD_CLASS}`}
            >
              <span className="text-xs font-medium text-zinc-400 dark:text-zinc-500">
                友链
              </span>
              <div className="flex flex-wrap gap-2">
                {RELATED_SITES.map((site) => (
                  <a
                    key={site.href}
                    href={site.href}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-2 rounded-full border border-black/[.08] bg-zinc-100 px-3 py-1.5 text-xs font-medium text-zinc-700 transition-colors hover:bg-zinc-200 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-zinc-500 dark:border-white/[.145] dark:bg-white/[.05] dark:text-zinc-300 dark:hover:bg-white/[.1]"
                  >
                    <Image
                      src={site.icon}
                      alt={`${site.label} 站点图标`}
                      width={16}
                      height={16}
                    />
                    <span>{site.label}</span>
                  </a>
                ))}
              </div>
            </section>
          </div>
        </main>

        {/* 版权与备案信息 */}
        <footer className="relative z-10 flex flex-col items-center gap-1.5">
          <p className="text-xs text-zinc-400 dark:text-zinc-500">
            Youzai 的个人主页
          </p>
          <a
            href="https://beian.miit.gov.cn/"
            target="_blank"
            rel="noopener noreferrer"
            className="text-center text-xs text-zinc-400 transition-colors hover:text-zinc-950 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-zinc-500 dark:text-zinc-500 dark:hover:text-zinc-50"
          >
            蜀ICP备2026006130号-1
          </a>
          <a
            href="https://icp.gov.moe/?keyword=20266166"
            target="_blank"
            rel="noopener noreferrer"
            className="text-center text-xs text-zinc-400 transition-colors hover:text-zinc-950 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-zinc-500 dark:text-zinc-500 dark:hover:text-zinc-50"
          >
            萌ICP备20266166号
          </a>
        </footer>
      </div>
    </ToastProvider>
  );
}