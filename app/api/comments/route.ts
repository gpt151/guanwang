import { NextResponse } from "next/server";

import { createId, readData, writeData, type Comment } from "@/lib/store";

export const dynamic = "force-dynamic";

const MAX_COMMENTS = 200;
const NICKNAME_MAX = 20;
const CONTENT_MAX = 500;

export async function GET() {
  const data = await readData();
  const comments = [...data.comments]
    .sort((a, b) => b.createdAt - a.createdAt)
    .slice(0, MAX_COMMENTS);

  return NextResponse.json({ comments });
}

export async function POST(request: Request) {
  let body: { nickname?: unknown; content?: unknown };

  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "请求格式错误" }, { status: 400 });
  }

  const nickname = typeof body.nickname === "string" ? body.nickname.trim() : "";
  const content = typeof body.content === "string" ? body.content.trim() : "";

  if (!nickname || !content) {
    return NextResponse.json({ error: "昵称和内容不能为空" }, { status: 400 });
  }

  if (nickname.length > NICKNAME_MAX) {
    return NextResponse.json(
      { error: `昵称最多 ${NICKNAME_MAX} 个字符` },
      { status: 400 },
    );
  }

  if (content.length > CONTENT_MAX) {
    return NextResponse.json(
      { error: `内容最多 ${CONTENT_MAX} 个字符` },
      { status: 400 },
    );
  }

  const comment: Comment = {
    id: createId(),
    nickname,
    content,
    createdAt: Date.now(),
  };

  const data = await readData();
  data.comments.push(comment);
  // 仅保留最近 MAX_COMMENTS 条，避免文件无限膨胀
  data.comments = data.comments
    .sort((a, b) => b.createdAt - a.createdAt)
    .slice(0, MAX_COMMENTS);
  await writeData(data);

  return NextResponse.json({ comment }, { status: 201 });
}
