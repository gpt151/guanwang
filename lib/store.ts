import { promises as fs } from "fs";
import path from "path";

import { neon, type NeonQueryFunction } from "@neondatabase/serverless";

// ============================================================================
// 数据层：优先使用 Neon PostgreSQL（Vercel 生产环境持久化），
// 本地无 DATABASE_URL 时自动回退到 JSON 文件（data/site.json）。
//
// 站点数据（友链、评论、访问计数、后台密码）在两套后端之间保持相同的
// 对外接口，业务代码（API 路由 / 组件）无需感知底层实现。
//
// 关键点：
// - 生产（Vercel）通过 DATABASE_URL 连接 Neon，数据真正持久化。
// - 本地开发无 DATABASE_URL 时回退 JSON，便于离线调试。
// ============================================================================

// 后台默认密码（数据库 / JSON 中均未显式设置时使用）。
const DEFAULT_ADMIN_PASSWORD = "Gpt15183056898";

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

export type BlogPost = {
  id: number;
  title: string;
  content: string;
  summary: string;
  createdAt: number;
  updatedAt: number;
};

export type SiteData = {
  friendLinks: FriendLink[];
  comments: Comment[];
  blogPosts: BlogPost[];
  visits: number;
  adminPassword: string;
  proxyPassword?: string;
  proxyEnabled?: boolean;
  announcement: string;
};

// 默认 5 条友链种子数据（首次初始化时写入）
const DEFAULT_FRIEND_LINKS: FriendLink[] = [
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
];

// ============================================================================
// 后端探测：有 DATABASE_URL（或 POSTGRES_URL）则走 Neon 数据库，否则走 JSON。
// ============================================================================

const DATABASE_URL =
  process.env.DATABASE_URL ||
  process.env.POSTGRES_URL ||
  process.env.POSTGRES_URL_NON_POOLING ||
  "";

const USE_DATABASE = Boolean(DATABASE_URL);

// ============================================================================
// JSON 后端（本地 / 无数据库时的回退实现）
// ============================================================================

const DATA_DIR = path.join(process.cwd(), "data");
const DATA_FILE = path.join(DATA_DIR, "site.json");

type JsonCache = {
  friendLinks: FriendLink[];
  comments: Comment[];
  blogPosts: BlogPost[];
  visits: number;
  adminPassword: string;
  proxyPassword?: string;
  proxyEnabled?: boolean;
  announcement: string;
};

let jsonCache: JsonCache | null = null;

async function jsonLoad(): Promise<JsonCache> {
  if (jsonCache) {
    return jsonCache;
  }
  try {
    const raw = await fs.readFile(DATA_FILE, "utf-8");
    const parsed = JSON.parse(raw) as Partial<JsonCache>;
    jsonCache = {
      friendLinks: Array.isArray(parsed.friendLinks)
        ? parsed.friendLinks
        : DEFAULT_FRIEND_LINKS,
      comments: Array.isArray(parsed.comments) ? parsed.comments : [],
      blogPosts: Array.isArray(parsed.blogPosts) ? parsed.blogPosts : [],
      visits: typeof parsed.visits === "number" ? parsed.visits : 0,
      adminPassword:
        typeof parsed.adminPassword === "string" && parsed.adminPassword
          ? parsed.adminPassword
          : DEFAULT_ADMIN_PASSWORD,
      proxyPassword:
        typeof parsed.proxyPassword === "string" ? parsed.proxyPassword : "",
      proxyEnabled:
        typeof parsed.proxyEnabled === "boolean" ? parsed.proxyEnabled : true,
      announcement:
        typeof parsed.announcement === "string" ? parsed.announcement : "",
    };
  } catch {
    jsonCache = {
      friendLinks: DEFAULT_FRIEND_LINKS,
      comments: [],
      blogPosts: [],
      visits: 0,
      adminPassword: DEFAULT_ADMIN_PASSWORD,
      proxyPassword: "",
      proxyEnabled: true,
      announcement: "",
    };
    await jsonPersist().catch(() => {
      /* 忽略写盘失败 */
    });
  }
  return jsonCache;
}

async function jsonPersist(): Promise<void> {
  if (!jsonCache) {
    return;
  }
  await fs.mkdir(DATA_DIR, { recursive: true });
  await fs.writeFile(DATA_FILE, JSON.stringify(jsonCache, null, 2), "utf-8");
}

// ============================================================================
// Neon 数据库后端
// ============================================================================

let sql: NeonQueryFunction<false, false> | null = null;
let schemaReady = false;

function getSql(): NeonQueryFunction<false, false> {
  if (!sql) {
    sql = neon(DATABASE_URL);
  }
  return sql;
}

// 首次访问时建表（幂等）并确保种子数据存在
async function ensureSchema(): Promise<void> {
  if (schemaReady) {
    return;
  }
  const client = getSql();

  await client`
    CREATE TABLE IF NOT EXISTS friend_links (
      id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
      label TEXT NOT NULL,
      href TEXT NOT NULL,
      icon TEXT,
      created_at TIMESTAMPTZ NOT NULL DEFAULT now()
    )`;
  await client`
    CREATE TABLE IF NOT EXISTS comments (
      id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
      nickname TEXT NOT NULL,
      content TEXT NOT NULL,
      created_at TIMESTAMPTZ NOT NULL DEFAULT now()
    )`;
  await client`
    CREATE TABLE IF NOT EXISTS site_stats (
      id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
      visits BIGINT NOT NULL DEFAULT 0,
      created_at TIMESTAMPTZ NOT NULL DEFAULT now()
    )`;
  await client`
    CREATE TABLE IF NOT EXISTS settings (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL
    )`;
  await client`
    CREATE TABLE IF NOT EXISTS blog_posts (
      id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
      title TEXT NOT NULL,
      content TEXT NOT NULL DEFAULT '',
      summary TEXT NOT NULL DEFAULT '',
      created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
    )`;

  // 初始化 site_stats 单行
  const stats = await client`SELECT id FROM site_stats LIMIT 1`;
  if (stats.length === 0) {
    await client`INSERT INTO site_stats (visits) VALUES (0)`;
  }

  // 初始化默认友链（仅当表为空时）
  const links = await client`SELECT id FROM friend_links LIMIT 1`;
  if (links.length === 0) {
    for (const link of DEFAULT_FRIEND_LINKS) {
      await client`
        INSERT INTO friend_links (label, href, icon)
        VALUES (${link.label}, ${link.href}, ${link.icon})`;
    }
  }

  // 初始化后台密码（settings 无 admin_password 时写入默认值）
  const pwd = await client`
    SELECT value FROM settings WHERE key = 'admin_password'`;
  if (pwd.length === 0) {
    await client`
      INSERT INTO settings (key, value) VALUES ('admin_password', ${DEFAULT_ADMIN_PASSWORD})`;
  }

  schemaReady = true;
}

// 数据库行 → 业务类型
// Neon 驱动返回 Record<string, unknown>，这里用宽松类型兼容。
type DbRow = Record<string, unknown>;

function toFriendLink(row: DbRow): FriendLink {
  return {
    id: Number(row.id),
    label: String(row.label ?? ""),
    href: String(row.href ?? ""),
    icon: row.icon ? String(row.icon) : null,
  };
}

function toComment(row: DbRow): Comment {
  const raw = row.created_at;
  const createdAt =
    raw instanceof Date
      ? raw.getTime()
      : typeof raw === "string" || typeof raw === "number"
        ? new Date(raw).getTime()
        : Date.now();
  return {
    id: Number(row.id),
    nickname: String(row.nickname ?? ""),
    content: String(row.content ?? ""),
    createdAt,
  };
}

function toBlogPost(row: DbRow): BlogPost {
  const rawCreated = row.created_at;
  const createdAt =
    rawCreated instanceof Date
      ? rawCreated.getTime()
      : typeof rawCreated === "string" || typeof rawCreated === "number"
        ? new Date(rawCreated).getTime()
        : Date.now();
  const rawUpdated = row.updated_at;
  const updatedAt =
    rawUpdated instanceof Date
      ? rawUpdated.getTime()
      : typeof rawUpdated === "string" || typeof rawUpdated === "number"
        ? new Date(rawUpdated).getTime()
        : createdAt;
  return {
    id: Number(row.id),
    title: String(row.title ?? ""),
    content: String(row.content ?? ""),
    summary: String(row.summary ?? ""),
    createdAt,
    updatedAt,
  };
}

// ============================================================================
// 统一对外接口（自动路由到数据库或 JSON）
// ============================================================================

// 读取站点数据（友链 + 评论 + 访问数 + 密码）。由 app/page.tsx 服务端渲染调用。
export async function readData(): Promise<SiteData> {
  if (USE_DATABASE) {
    await ensureSchema();
    const client = getSql();
    const [links, comments, posts, stats, pwd, ann] = await Promise.all([
      client`SELECT * FROM friend_links ORDER BY id ASC`,
      client`SELECT * FROM comments ORDER BY created_at DESC LIMIT 200`,
      client`SELECT * FROM blog_posts ORDER BY created_at DESC LIMIT 100`,
      client`SELECT visits FROM site_stats LIMIT 1`,
      client`SELECT value FROM settings WHERE key = 'admin_password'`,
      client`SELECT value FROM settings WHERE key = 'announcement'`,
    ]);
    return {
      friendLinks: links.map(toFriendLink),
      comments: comments.map(toComment),
      blogPosts: posts.map(toBlogPost),
      visits: stats.length > 0 ? Number(stats[0].visits) : 0,
      adminPassword:
        pwd.length > 0 ? String(pwd[0].value) : DEFAULT_ADMIN_PASSWORD,
      announcement: ann.length > 0 ? String(ann[0].value) : "",
    };
  }

  const data = await jsonLoad();
  return {
    friendLinks: data.friendLinks,
    comments: data.comments,
    blogPosts: [...data.blogPosts].sort((a, b) => b.createdAt - a.createdAt),
    visits: data.visits,
    adminPassword: data.adminPassword,
    announcement: data.announcement,
  };
}

export async function readFriendLinks(): Promise<FriendLink[]> {
  if (USE_DATABASE) {
    await ensureSchema();
    const client = getSql();
    const rows = await client`SELECT * FROM friend_links ORDER BY id ASC`;
    return rows.map(toFriendLink);
  }
  const data = await jsonLoad();
  return data.friendLinks;
}

export async function readComments(limit = 200): Promise<Comment[]> {
  if (USE_DATABASE) {
    await ensureSchema();
    const client = getSql();
    const rows = await client`
      SELECT * FROM comments ORDER BY created_at DESC, id DESC LIMIT ${limit}`;
    return rows.map(toComment);
  }
  const data = await jsonLoad();
  return [...data.comments]
    .sort((a, b) => b.createdAt - a.createdAt)
    .slice(0, limit);
}

// ===== 评论写操作 =====

export async function addComment(
  nickname: string,
  content: string,
): Promise<Comment> {
  if (USE_DATABASE) {
    await ensureSchema();
    const client = getSql();
    const rows = await client`
      INSERT INTO comments (nickname, content)
      VALUES (${nickname}, ${content})
      RETURNING *`;
    return toComment(rows[0]);
  }

  const data = await jsonLoad();
  const maxId = data.comments.reduce((m, c) => Math.max(m, c.id), 0);
  const comment: Comment = {
    id: maxId + 1,
    nickname,
    content,
    createdAt: Date.now(),
  };
  data.comments.push(comment);
  if (data.comments.length > 500) {
    data.comments.sort((a, b) => b.createdAt - a.createdAt);
    data.comments = data.comments.slice(0, 500);
  }
  await jsonPersist();
  return comment;
}

export async function updateComment(
  id: number,
  nickname: string,
  content: string,
): Promise<Comment | null> {
  if (USE_DATABASE) {
    await ensureSchema();
    const client = getSql();
    const rows = await client`
      UPDATE comments SET nickname = ${nickname}, content = ${content}
      WHERE id = ${id}
      RETURNING *`;
    return rows.length > 0 ? toComment(rows[0]) : null;
  }

  const data = await jsonLoad();
  const target = data.comments.find((c) => c.id === id);
  if (!target) {
    return null;
  }
  target.nickname = nickname;
  target.content = content;
  await jsonPersist();
  return { ...target };
}

export async function deleteComment(id: number): Promise<void> {
  if (USE_DATABASE) {
    await ensureSchema();
    const client = getSql();
    await client`DELETE FROM comments WHERE id = ${id}`;
    return;
  }

  const data = await jsonLoad();
  data.comments = data.comments.filter((c) => c.id !== id);
  await jsonPersist();
}

// ===== 友链写操作 =====

export async function addFriendLink(
  label: string,
  href: string,
  icon?: string,
): Promise<FriendLink> {
  if (USE_DATABASE) {
    await ensureSchema();
    const client = getSql();
    const rows = await client`
      INSERT INTO friend_links (label, href, icon)
      VALUES (${label}, ${href}, ${icon ?? null})
      RETURNING *`;
    return toFriendLink(rows[0]);
  }

  const data = await jsonLoad();
  const maxId = data.friendLinks.reduce((m, l) => Math.max(m, l.id), 0);
  const link: FriendLink = {
    id: maxId + 1,
    label,
    href,
    icon: icon || null,
  };
  data.friendLinks.push(link);
  await jsonPersist();
  return link;
}

export async function removeFriendLink(id: number): Promise<void> {
  if (USE_DATABASE) {
    await ensureSchema();
    const client = getSql();
    await client`DELETE FROM friend_links WHERE id = ${id}`;
    return;
  }

  const data = await jsonLoad();
  data.friendLinks = data.friendLinks.filter((l) => l.id !== id);
  await jsonPersist();
}

// ===== 访问计数 =====

export async function incrementVisits(): Promise<number> {
  if (USE_DATABASE) {
    await ensureSchema();
    const client = getSql();
    const rows = await client`
      UPDATE site_stats SET visits = visits + 1
      WHERE id = (SELECT id FROM site_stats LIMIT 1)
      RETURNING visits`;
    return Number(rows[0].visits);
  }

  const data = await jsonLoad();
  data.visits += 1;
  await jsonPersist();
  return data.visits;
}

export async function readVisits(): Promise<number> {
  if (USE_DATABASE) {
    await ensureSchema();
    const client = getSql();
    const rows = await client`SELECT visits FROM site_stats LIMIT 1`;
    return rows.length > 0 ? Number(rows[0].visits) : 0;
  }

  const data = await jsonLoad();
  return data.visits;
}

// ===== 后台密码 =====

export async function readAdminPassword(): Promise<string> {
  if (USE_DATABASE) {
    await ensureSchema();
    const client = getSql();
    const rows = await client`
      SELECT value FROM settings WHERE key = 'admin_password'`;
    return rows.length > 0 ? String(rows[0].value) : DEFAULT_ADMIN_PASSWORD;
  }

  const data = await jsonLoad();
  return data.adminPassword;
}

export async function updateAdminPassword(password: string): Promise<void> {
  if (USE_DATABASE) {
    await ensureSchema();
    const client = getSql();
    await client`
      INSERT INTO settings (key, value)
      VALUES ('admin_password', ${password})
      ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value`;
    return;
  }

  const data = await jsonLoad();
  data.adminPassword = password;
  await jsonPersist();
}

// ===== 首页公告 =====

export async function readAnnouncement(): Promise<string> {
  if (USE_DATABASE) {
    await ensureSchema();
    const client = getSql();
    const rows = await client`
      SELECT value FROM settings WHERE key = 'announcement'`;
    return rows.length > 0 ? String(rows[0].value) : "";
  }

  const data = await jsonLoad();
  return data.announcement;
}

export async function updateAnnouncement(content: string): Promise<void> {
  if (USE_DATABASE) {
    await ensureSchema();
    const client = getSql();
    await client`
      INSERT INTO settings (key, value)
      VALUES ('announcement', ${content})
      ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value`;
    return;
  }

  const data = await jsonLoad();
  data.announcement = content;
  await jsonPersist();
}

// ===== 代理访问密码 =====

export async function readProxyPassword(): Promise<string> {
  // 1. 优先从环境变量读取
  if (process.env.PROXY_PASSWORD) {
    return process.env.PROXY_PASSWORD;
  }

  // 2. 数据库或 JSON 中的自定义 proxyPassword
  if (USE_DATABASE) {
    await ensureSchema();
    const client = getSql();
    const rows = await client`
      SELECT value FROM settings WHERE key = 'proxy_password'`;
    if (rows.length > 0 && rows[0].value) {
      return String(rows[0].value);
    }
  } else {
    const data = await jsonLoad();
    if (data.proxyPassword) {
      return data.proxyPassword;
    }
  }

  // 3. 未单独设置时，默认使用后台管理员密码
  return readAdminPassword();
}

export async function updateProxyPassword(password: string): Promise<void> {
  if (USE_DATABASE) {
    await ensureSchema();
    const client = getSql();
    await client`
      INSERT INTO settings (key, value)
      VALUES ('proxy_password', ${password})
      ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value`;
    return;
  }

  const data = await jsonLoad();
  data.proxyPassword = password;
  await jsonPersist();
}

// ===== 代理开关控制 =====

export async function readProxyEnabled(): Promise<boolean> {
  // 1. 优先读取环境变量 PROXY_ENABLED (如 "true" / "false")
  if (process.env.PROXY_ENABLED !== undefined) {
    return process.env.PROXY_ENABLED === "true" || process.env.PROXY_ENABLED === "1";
  }

  // 2. 从数据库读取
  if (USE_DATABASE) {
    await ensureSchema();
    const client = getSql();
    const rows = await client`
      SELECT value FROM settings WHERE key = 'proxy_enabled'`;
    if (rows.length > 0) {
      return rows[0].value === "true" || rows[0].value === "1";
    }
    return true;
  }

  // 3. 从 JSON 读取（默认为 true 开启）
  const data = await jsonLoad();
  return data.proxyEnabled !== false;
}

export async function updateProxyEnabled(enabled: boolean): Promise<void> {
  if (USE_DATABASE) {
    await ensureSchema();
    const client = getSql();
    await client`
      INSERT INTO settings (key, value)
      VALUES ('proxy_enabled', ${enabled ? "true" : "false"})
      ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value`;
    return;
  }

  const data = await jsonLoad();
  data.proxyEnabled = enabled;
  await jsonPersist();
}

// ===== 博客文章 =====

export async function readBlogPosts(limit = 100): Promise<BlogPost[]> {
  if (USE_DATABASE) {
    await ensureSchema();
    const client = getSql();
    const rows = await client`
      SELECT * FROM blog_posts ORDER BY created_at DESC LIMIT ${limit}`;
    return rows.map(toBlogPost);
  }
  const data = await jsonLoad();
  return [...data.blogPosts]
    .sort((a, b) => b.createdAt - a.createdAt)
    .slice(0, limit);
}

export async function readBlogPost(id: number): Promise<BlogPost | null> {
  if (USE_DATABASE) {
    await ensureSchema();
    const client = getSql();
    const rows = await client`
      SELECT * FROM blog_posts WHERE id = ${id}`;
    return rows.length > 0 ? toBlogPost(rows[0]) : null;
  }
  const data = await jsonLoad();
  const post = data.blogPosts.find((p) => p.id === id);
  return post ? { ...post } : null;
}

export async function addBlogPost(
  title: string,
  content: string,
  summary: string,
): Promise<BlogPost> {
  if (USE_DATABASE) {
    await ensureSchema();
    const client = getSql();
    const rows = await client`
      INSERT INTO blog_posts (title, content, summary)
      VALUES (${title}, ${content}, ${summary})
      RETURNING *`;
    return toBlogPost(rows[0]);
  }

  const data = await jsonLoad();
  const maxId = data.blogPosts.reduce((m, p) => Math.max(m, p.id), 0);
  const now = Date.now();
  const post: BlogPost = {
    id: maxId + 1,
    title,
    content,
    summary,
    createdAt: now,
    updatedAt: now,
  };
  data.blogPosts.push(post);
  await jsonPersist();
  return post;
}

export async function updateBlogPost(
  id: number,
  title: string,
  content: string,
  summary: string,
): Promise<BlogPost | null> {
  if (USE_DATABASE) {
    await ensureSchema();
    const client = getSql();
    const rows = await client`
      UPDATE blog_posts
      SET title = ${title}, content = ${content}, summary = ${summary}, updated_at = now()
      WHERE id = ${id}
      RETURNING *`;
    return rows.length > 0 ? toBlogPost(rows[0]) : null;
  }

  const data = await jsonLoad();
  const target = data.blogPosts.find((p) => p.id === id);
  if (!target) {
    return null;
  }
  target.title = title;
  target.content = content;
  target.summary = summary;
  target.updatedAt = Date.now();
  await jsonPersist();
  return { ...target };
}

export async function deleteBlogPost(id: number): Promise<void> {
  if (USE_DATABASE) {
    await ensureSchema();
    const client = getSql();
    await client`DELETE FROM blog_posts WHERE id = ${id}`;
    return;
  }

  const data = await jsonLoad();
  data.blogPosts = data.blogPosts.filter((p) => p.id !== id);
  await jsonPersist();
}
