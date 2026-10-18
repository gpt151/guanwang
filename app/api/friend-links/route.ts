import { NextResponse } from "next/server";

import {
  createId,
  readData,
  writeData,
  type FriendLink,
} from "@/lib/store";

export const dynamic = "force-dynamic";

export async function GET() {
  const data = await readData();
  return NextResponse.json({ friendLinks: data.friendLinks });
}

// 后台新增友链
export async function POST(request: Request) {
  let body: { label?: unknown; href?: unknown; icon?: unknown };

  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "请求格式错误" }, { status: 400 });
  }

  const label = typeof body.label === "string" ? body.label.trim() : "";
  const href = typeof body.href === "string" ? body.href.trim() : "";
  const icon =
    typeof body.icon === "string" && body.icon.trim()
      ? body.icon.trim()
      : undefined;

  if (!label || !href) {
    return NextResponse.json({ error: "名称和链接不能为空" }, { status: 400 });
  }

  const data = await readData();
  const link: FriendLink = {
    id: createId(),
    label,
    href,
    icon,
  };
  data.friendLinks.push(link);
  await writeData(data);

  return NextResponse.json({ link }, { status: 201 });
}

// 后台删除友链（通过 id）
export async function DELETE(request: Request) {
  let body: { id?: unknown };

  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "请求格式错误" }, { status: 400 });
  }

  const id = typeof body.id === "string" ? body.id : "";

  if (!id) {
    return NextResponse.json({ error: "缺少 id" }, { status: 400 });
  }

  const data = await readData();
  const before = data.friendLinks.length;
  data.friendLinks = data.friendLinks.filter((link) => link.id !== id);
  await writeData(data);

  if (data.friendLinks.length === before) {
    return NextResponse.json({ error: "未找到该友链" }, { status: 404 });
  }

  return NextResponse.json({ ok: true });
}
