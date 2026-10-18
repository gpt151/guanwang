import { createWorkBuddyCloud } from "@tencent-ai/workbuddy-cloud-sdk";

// 数据层：从本地 JSON 文件切换到 WorkBuddy 云数据库（PostgreSQL）。
// 原因：Vercel 等无状态 Serverless 环境文件系统只读，本地写文件会导致 500。
//
// endpoint / publishableKey 来自云服务开通后下发的 publicConfig。
// 它们都是前端安全值（publishableKey 只标识应用、无权限），可放入代码或环境变量。
// 这里通过环境变量注入，便于不同部署环境切换；未配置时回退到默认值。

const ENDPOINT =
  process.env.WORKBUDDY_CLOUD_ENDPOINT ??
  "https://youzai-home.app.workbuddy.host";

const PUBLISHABLE_KEY =
  process.env.WORKBUDDY_CLOUD_PUBLISHABLE_KEY ??
  "wbpk_024MXHSia951bEUQsAAPSQ_z0p83h7AHrCqbgBpWx233IGqPYs2koDV";

// 数据库表结构（public schema）
type Database = {
  friend_links: {
    Row: {
      id: number;
      label: string;
      href: string;
      icon: string | null;
      created_at: string;
    };
    Insert: { label: string; href: string; icon?: string | null };
    Update: { label?: string; href?: string; icon?: string | null };
  };
  comments: {
    Row: {
      id: number;
      nickname: string;
      content: string;
      created_at: string;
    };
    Insert: { nickname: string; content: string };
    Update: { nickname?: string; content?: string };
  };
  site_stats: {
    Row: { id: number; visits: number; created_at: string };
    Insert: { visits?: number };
    Update: { visits?: number };
  };
};

const cloud = createWorkBuddyCloud<Database>({
  endpoint: ENDPOINT,
  publishableKey: PUBLISHABLE_KEY,
});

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
};

// 把数据库行转换为前端友好的结构（时间戳统一为毫秒数）
function mapComment(row: {
  id: number;
  nickname: string;
  content: string;
  created_at: string;
}): Comment {
  return {
    id: row.id,
    nickname: row.nickname,
    content: row.content,
    createdAt: new Date(row.created_at).getTime(),
  };
}

function mapFriendLink(row: {
  id: number;
  label: string;
  href: string;
  icon: string | null;
}): FriendLink {
  return {
    id: row.id,
    label: row.label,
    href: row.href,
    icon: row.icon,
  };
}

// 读取站点数据（友链 + 访问数）。评论由 comments API 单独读取。
export async function readData(): Promise<SiteData> {
  const [linksResult, statsResult] = await Promise.all([
    cloud.database.from("friend_links").select("*").order("id", { ascending: true }),
    cloud.database.from("site_stats").select("visits").order("id", { ascending: true }).limit(1),
  ]);

  const friendLinks = (linksResult.data ?? []).map(mapFriendLink);

  let visits = 0;
  if (statsResult.data && statsResult.data.length > 0) {
    visits = Number(statsResult.data[0].visits) || 0;
  }

  return { friendLinks, comments: [], visits };
}

// 读取友链列表
export async function readFriendLinks(): Promise<FriendLink[]> {
  const { data, error } = await cloud.database
    .from("friend_links")
    .select("*")
    .order("id", { ascending: true });

  if (error) {
    throw error;
  }

  return (data ?? []).map(mapFriendLink);
}

// 读取评论列表（按时间倒序）
export async function readComments(limit = 200): Promise<Comment[]> {
  const { data, error } = await cloud.database
    .from("comments")
    .select("*")
    .order("created_at", { ascending: false })
    .limit(limit);

  if (error) {
    throw error;
  }

  return (data ?? []).map(mapComment);
}

// 新增评论
export async function addComment(nickname: string, content: string): Promise<Comment> {
  const { data, error } = await cloud.database
    .from("comments")
    .insert({ nickname, content })
    .select()
    .single();

  if (error) {
    throw error;
  }

  return mapComment(data);
}

// 编辑评论（后台用）
export async function updateComment(
  id: number,
  nickname: string,
  content: string,
): Promise<Comment | null> {
  const { data, error } = await cloud.database
    .from("comments")
    .update({ nickname, content })
    .eq("id", id)
    .select()
    .single();

  if (error) {
    throw error;
  }

  return data ? mapComment(data) : null;
}

// 删除评论（后台用）
export async function deleteComment(id: number): Promise<void> {
  const { error } = await cloud.database.from("comments").delete().eq("id", id);
  if (error) {
    throw error;
  }
}

// 新增友链
export async function addFriendLink(
  label: string,
  href: string,
  icon?: string,
): Promise<FriendLink> {
  const { data, error } = await cloud.database
    .from("friend_links")
    .insert({ label, href, icon: icon || null })
    .select()
    .single();

  if (error) {
    throw error;
  }

  return mapFriendLink(data);
}

// 删除友链
export async function removeFriendLink(id: number): Promise<void> {
  const { error } = await cloud.database.from("friend_links").delete().eq("id", id);
  if (error) {
    throw error;
  }
}

// 访问计数 +1
export async function incrementVisits(): Promise<number> {
  const { data: current, error: readError } = await cloud.database
    .from("site_stats")
    .select("id, visits")
    .order("id", { ascending: true })
    .limit(1);

  if (readError) {
    throw readError;
  }

  if (!current || current.length === 0) {
    // 无统计行时创建一条
    const { data: inserted, error: insertError } = await cloud.database
      .from("site_stats")
      .insert({ visits: 1 })
      .select("visits")
      .single();
    if (insertError) {
      throw insertError;
    }
    return Number(inserted.visits) || 1;
  }

  const row = current[0];
  const next = Number(row.visits) + 1;
  const { error: updateError } = await cloud.database
    .from("site_stats")
    .update({ visits: next })
    .eq("id", row.id);

  if (updateError) {
    throw updateError;
  }

  return next;
}

// 查询访问人数（不递增）
export async function readVisits(): Promise<number> {
  const { data, error } = await cloud.database
    .from("site_stats")
    .select("visits")
    .order("id", { ascending: true })
    .limit(1);

  if (error) {
    throw error;
  }

  if (!data || data.length === 0) {
    return 0;
  }

  return Number(data[0].visits) || 0;
}

