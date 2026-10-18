import { promises as fs } from "node:fs";
import path from "node:path";

// 基于 JSON 文件的轻量持久化存储，用于评论、友链与访问计数。
// 无需外部数据库，数据保存在项目根目录的 data/ 下（已加入 .gitignore 之外可自行决定）。
// 说明：next dev / next start 运行在单一 Node 进程时数据一致；若部署到无状态
// 平台（如 Vercel Serverless），文件系统不是持久化的，需替换为真实数据库。

const DATA_DIR = path.join(process.cwd(), "data");

export type FriendLink = {
  id: string;
  label: string;
  href: string;
  icon?: string;
};

export type Comment = {
  id: string;
  nickname: string;
  content: string;
  createdAt: number;
};

export type SiteData = {
  friendLinks: FriendLink[];
  comments: Comment[];
  visits: number;
};

const DEFAULT_DATA: SiteData = {
  friendLinks: [
    { id: "enderlink", label: "EnderLink 联机", href: "https://www.teft.cn", icon: "/images/enderlink.png" },
    { id: "coolpo", label: "酷柏云IDC", href: "https://www.opsmrt.com", icon: "/images/coolpo.ico" },
    { id: "daiyuhan", label: "daiyuhan的个人主页", href: "https://www.daiyuhan.com/", icon: "/images/Daiyuhan.jpg" },
    { id: "muhan", label: "muhan的个人主页", href: "https://www.muhan.wiki/", icon: "/images/muhan.png" },
    { id: "yeqing", label: "夜轻Blog", href: "https://www.yeqing.net/", icon: "/images/yeqing.webp" },
  ],
  comments: [],
  visits: 0,
};

async function ensureDataFile(): Promise<string> {
  await fs.mkdir(DATA_DIR, { recursive: true });
  const filePath = path.join(DATA_DIR, "site.json");
  try {
    await fs.access(filePath);
  } catch {
    await fs.writeFile(filePath, JSON.stringify(DEFAULT_DATA, null, 2), "utf-8");
  }
  return filePath;
}

export async function readData(): Promise<SiteData> {
  const filePath = await ensureDataFile();
  const raw = await fs.readFile(filePath, "utf-8");
  try {
    const parsed = JSON.parse(raw) as Partial<SiteData>;
    return {
      friendLinks: parsed.friendLinks ?? DEFAULT_DATA.friendLinks,
      comments: parsed.comments ?? [],
      visits: typeof parsed.visits === "number" ? parsed.visits : 0,
    };
  } catch {
    return structuredClone(DEFAULT_DATA);
  }
}

export async function writeData(data: SiteData): Promise<void> {
  const filePath = await ensureDataFile();
  await fs.writeFile(filePath, JSON.stringify(data, null, 2), "utf-8");
}

export function createId(): string {
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}
