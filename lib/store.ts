import { promises as fs } from "fs";
import path from "path";

// 数据层：基于 JSON 文件的本地持久化。
// 所有站点数据（友链、评论、访问计数、后台密码）统一存在 data/site.json。
//
// 该目录需保证可写。若部署到 Vercel 等无状态 Serverless 平台，文件系统只读，
// 写入会失败；此类平台请改用持久化数据库。单机 Node 部署（pm2 / docker / 裸 VPS）可正常使用。

const DATA_DIR = path.join(process.cwd(), "data");
const DATA_FILE = path.join(DATA_DIR, "site.json");

// 后台默认密码（未在 data/site.json 中显式设置时使用）。
// 避免依赖 .env 环境变量，防止敏感信息暴露。
const DEFAULT_ADMIN_PASSWORD = "admin123";

export type FriendLink = {
  id: number;
  label: string;
  href: string;
  icon: string | null;
};

export type Comment = {
  id: number;
  nickname: string;
  content: string;
  createdAt: number;
};

export type SiteData = {
  friendLinks: FriendLink[];
  comments: Comment[];
  visits: number;
  adminPassword: string;
};

// 种子数据：首次运行（data/site.json 不存在）时初始化
const DEFAULT_DATA: SiteData = {
  friendLinks: [
    {
      id: 1,
      label: "EnderLink 联机",
      href: "https://www.teft.cn",
      icon: "/images/enderlink.png",
    },
    {
      id: 2,
      label: "酷柏云IDC",
      href: "https://www.opsmrt.com",
      icon: "/images/coolpo.ico",
    },
    {
      id: 3,
      label: "daiyuhan的个人主页",
      href: "https://www.daiyuhan.com/",
      icon: "/images/Daiyuhan.jpg",
    },
    {
      id: 4,
      label: "muhan的个人主页",
      href: "https://www.muhan.wiki/",
      icon: "/images/muhan.png",
    },
    {
      id: 5,
      label: "夜轻Blog",
      href: "https://www.yeqing.net/",
      icon: "/images/yeqing.webp",
    },
  ],
  comments: [],
  visits: 0,
  adminPassword: DEFAULT_ADMIN_PASSWORD,
};

// 内存缓存，减少磁盘读取；写操作会更新缓存并落盘
let cache: SiteData | null = null;

// 读入内存（首次从磁盘加载，后续用缓存）
async function load(): Promise<SiteData> {
  if (cache) {
    return cache;
  }

  try {
    const raw = await fs.readFile(DATA_FILE, "utf-8");
    const parsed = JSON.parse(raw) as Partial<SiteData>;
    cache = normalize(parsed);
  } catch {
    // 文件不存在或解析失败时，用默认数据（并尝试写盘初始化）
    cache = { ...DEFAULT_DATA };
    await persist().catch(() => {
      /* 忽略写盘失败 */
    });
  }

  return cache;
}

// 补齐字段，保证结构完整
function normalize(data: Partial<SiteData>): SiteData {
  return {
    friendLinks: Array.isArray(data.friendLinks) ? data.friendLinks : [],
    comments: Array.isArray(data.comments) ? data.comments : [],
    visits: typeof data.visits === "number" ? data.visits : 0,
    adminPassword:
      typeof data.adminPassword === "string" && data.adminPassword
        ? data.adminPassword
        : DEFAULT_ADMIN_PASSWORD,
  };
}

// 写盘
async function persist(): Promise<void> {
  if (!cache) {
    return;
  }
  await fs.mkdir(DATA_DIR, { recursive: true });
  const tmp = `${DATA_FILE}.tmp`;
  await fs.writeFile(tmp, JSON.stringify(cache, null, 2), "utf-8");
  await fs.rename(tmp, DATA_FILE);
}

// 生成自增 id（取当前最大值 + 1）
function nextId<T extends { id: number }>(items: T[]): number {
  return items.reduce((max, item) => Math.max(max, item.id), 0) + 1;
}

// ===== 读取 =====

// 读取站点数据（友链 + 访问数）。评论由 comments API 单独读取。
export async function readData(): Promise<SiteData> {
  const data = await load();
  return {
    friendLinks: data.friendLinks,
    comments: data.comments,
    visits: data.visits,
    adminPassword: data.adminPassword,
  };
}

export async function readFriendLinks(): Promise<FriendLink[]> {
  const data = await load();
  return data.friendLinks;
}

export async function readComments(limit = 200): Promise<Comment[]> {
  const data = await load();
  // 按创建时间倒序返回最新 limit 条
  return [...data.comments]
    .sort((a, b) => b.createdAt - a.createdAt)
    .slice(0, limit);
}

// ===== 评论 =====

export async function addComment(
  nickname: string,
  content: string,
): Promise<Comment> {
  const data = await load();
  const comment: Comment = {
    id: nextId(data.comments),
    nickname,
    content,
    createdAt: Date.now(),
  };
  data.comments.push(comment);

  // 最多保留 500 条，超出裁掉最旧的
  if (data.comments.length > 500) {
    data.comments.sort((a, b) => b.createdAt - a.createdAt);
    data.comments = data.comments.slice(0, 500);
  }

  await persist();
  return comment;
}

export async function updateComment(
  id: number,
  nickname: string,
  content: string,
): Promise<Comment | null> {
  const data = await load();
  const target = data.comments.find((c) => c.id === id);
  if (!target) {
    return null;
  }
  target.nickname = nickname;
  target.content = content;
  await persist();
  return { ...target };
}

export async function deleteComment(id: number): Promise<void> {
  const data = await load();
  data.comments = data.comments.filter((c) => c.id !== id);
  await persist();
}

// ===== 友链 =====

export async function addFriendLink(
  label: string,
  href: string,
  icon?: string,
): Promise<FriendLink> {
  const data = await load();
  const link: FriendLink = {
    id: nextId(data.friendLinks),
    label,
    href,
    icon: icon || null,
  };
  data.friendLinks.push(link);
  await persist();
  return link;
}

export async function removeFriendLink(id: number): Promise<void> {
  const data = await load();
  data.friendLinks = data.friendLinks.filter((l) => l.id !== id);
  await persist();
}

// ===== 访问计数 =====

export async function incrementVisits(): Promise<number> {
  const data = await load();
  data.visits += 1;
  await persist();
  return data.visits;
}

export async function readVisits(): Promise<number> {
  const data = await load();
  return data.visits;
}

// ===== 后台密码 =====

export async function readAdminPassword(): Promise<string> {
  const data = await load();
  return data.adminPassword;
}

export async function updateAdminPassword(password: string): Promise<void> {
  const data = await load();
  data.adminPassword = password;
  await persist();
}
