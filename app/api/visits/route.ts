import { NextResponse } from "next/server";

import { incrementVisits, readVisits } from "@/lib/store";

export const dynamic = "force-dynamic";

// 记录一次访问（POST 用于递增计数）
export async function POST() {
  try {
    const visits = await incrementVisits();
    return NextResponse.json({ visits });
  } catch {
    return NextResponse.json({ error: "访问计数失败" }, { status: 500 });
  }
}

// 查询访问人数（GET 不递增）
export async function GET() {
  try {
    const visits = await readVisits();
    return NextResponse.json({ visits });
  } catch {
    return NextResponse.json({ error: "访问统计加载失败" }, { status: 500 });
  }
}
